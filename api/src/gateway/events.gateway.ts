import { Logger, UseGuards } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets'
import { KycStatus, Role } from '@prisma/client'
import { Server, Socket } from 'socket.io'
import { DatabaseService } from '../database/database.service.js'
import { extractTokenFromSocket, WsJwtGuard } from './ws-jwt.guard.js'
import { ChatService } from '../chat/chat.service.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ALLOWED_CHAT_TYPES = new Set(['TEXT', 'IMAGE'])
const MAX_CHAT_CONTENT_LENGTH = 2000

function resolveCorsOrigin(): string | string[] | boolean {
  const configured = process.env.CORS_ORIGIN?.trim()
  if (configured) {
    const origins = configured
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
    return origins.length === 1 ? origins[0] : origins
  }
  return (process.env.NODE_ENV ?? '').toLowerCase() === 'production'
    ? false
    : 'http://localhost:3001'
}

export interface SocketUser {
  id: string
  activeRole: Role
  kycStatus: KycStatus
  isOnline: boolean
  primaryCity: string | null
  primaryBarangay: string | null
}

@WebSocketGateway({
  cors: {
    origin: resolveCorsOrigin(),
  },
})
export class EventsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(EventsGateway.name)

  @WebSocketServer()
  server!: Server

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly db: DatabaseService,
    private readonly chatService: ChatService,
  ) { }

  afterInit(server: Server): void {
    server.use(async (socket, next) => {
      try {
        const token = extractTokenFromSocket(socket)
        if (!token) return next(new Error('Unauthorized'))

        const payload = await this.jwtService.verifyAsync<{
          sub: string
          exp?: number
        }>(token, { secret: this.config.getOrThrow<string>('JWT_SECRET') })

        const user = await this.db.user.findFirst({
          where: { id: payload.sub, deletedAt: null },
          select: {
            id: true,
            activeRole: true,
            kycStatus: true,
            isOnline: true,
            primaryCity: true,
            primaryBarangay: true,
          },
        })

        if (!user) return next(new Error('Unauthorized'))

        socket.data.user = user
        socket.data.tokenExp = payload.exp
        next()
      } catch {
        next(new Error('Unauthorized'))
      }
    })
  }

  async handleConnection(client: Socket) {
    const user = client.data.user as SocketUser | undefined
    if (!user) {
      client.disconnect(true)
      return
    }

    await client.join(this.userRoom(user.id))

    if (
      user.activeRole === Role.WORKER &&
      user.kycStatus === KycStatus.VERIFIED &&
      user.isOnline &&
      user.primaryCity &&
      user.primaryBarangay
    ) {
      await client.join(this.zoneRoom(user.primaryCity, user.primaryBarangay))
    }

    this.logger.debug(`Connected: ${client.id} (user=${user.id})`)
  }

  handleDisconnect(client: Socket): void {
    const user = client.data.user as SocketUser | undefined
    this.logger.debug(
      `Disconnected: ${client.id} (user=${user?.id ?? 'unknown'})`,
    )
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage(`task:join`)
  async handleJoinTask(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { taskId: string },
  ) {
    const user = client.data.user as SocketUser
    const taskId = body?.taskId
    if (!taskId || !UUID_REGEX.test(taskId)) {
      throw new WsException('Valid taskId UUID is required')
    }

    const task = await this.db.task.findUnique({
      where: { id: taskId },
      select: { customerId: true, workerId: true },
    })

    if (!task || (task.customerId !== user.id && task.workerId !== user.id)) {
      throw new WsException('Forbidden')
    }

    await client.join(this.taskRoom(taskId))
    return { joined: taskId }
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('task:leave')
  async handleLeaveTask(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { taskId: string },
  ) {
    if (body?.taskId && UUID_REGEX.test(body.taskId)) {
      await client.leave(this.taskRoom(body.taskId))
    }
    return { left: body?.taskId ?? null }
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('chat:send')
  async handleSendChat(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: { taskId: string; content: string; type?: 'TEXT' | 'IMAGE' },
  ) {
    const user = client.data.user as SocketUser
    const content = typeof body?.content === 'string' ? body.content.trim() : ''

    if (!body?.taskId || !UUID_REGEX.test(body.taskId)) {
      throw new WsException('Valid taskId UUID is required')
    }
    if (!content) throw new WsException('content is required')
    if (content.length > MAX_CHAT_CONTENT_LENGTH) {
      throw new WsException(
        `content must not exceed ${MAX_CHAT_CONTENT_LENGTH} characters`,
      )
    }
    if (body.type !== undefined && !ALLOWED_CHAT_TYPES.has(body.type)) {
      throw new WsException('type must be TEXT or IMAGE')
    }
    if (body.type === 'IMAGE') {
      try {
        const parsedUrl = new URL(content)
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
          throw new WsException('IMAGE content must be a valid HTTP(S) URL')
        }
      } catch {
        throw new WsException('IMAGE content must be a valid HTTP(S) URL')
      }
    }

    try {
      return await this.chatService.create(body.taskId, user.id, {
        content,
        type: body.type,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      throw new WsException(`Failed to send chat: ${message}`)
    }
  }

  emitNewTaskZone(city: string, barangay: string, task: unknown): void {
    this.server.to(this.zoneRoom(city, barangay)).emit('task:new', task)
  }

  emitTaskStatusChanged(taskId: string, payload: unknown): void {
    this.server.to(this.taskRoom(taskId)).emit('task:status_changed', payload)
  }

  emitChatMessage(taskId: string, message: unknown): void {
    this.server.to(this.taskRoom(taskId)).emit('chat:receive', message)
  }

  emitChatRead(
    taskId: string,
    payload: { taskId: string; readBy: string; readAt: Date },
  ): void {
    this.server.to(this.taskRoom(taskId)).emit('chat:read', payload)
  }

  emitPaymentUpdated(taskId: string, payload: unknown): void {
    this.server.to(this.taskRoom(taskId)).emit('payment:updated', payload)
  }

  emitNotification(userId: string, notification: unknown): void {
    this.server.to(this.userRoom(userId)).emit('notification:new', notification)
  }

  async syncWorkerZone(
    userId: string,
    isOnline: boolean,
    city?: string | null,
    barangay?: string | null,
  ): Promise<void> {
    if (!city || !barangay) return

    const userRoomName = this.userRoom(userId)
    const zoneRoomName = this.zoneRoom(city, barangay)

    if (isOnline) {
      this.server.in(userRoomName).socketsJoin(zoneRoomName)
    } else {
      this.server.in(userRoomName).socketsLeave(zoneRoomName)
    }
  }

  disconnectUserSockets(userId: string): void {
    this.server.in(this.userRoom(userId)).disconnectSockets(true)
  }

  // ── Room Naming Helpers ────────────────────────────────────────────────────

  private userRoom(userId: string): string {
    return `user:${userId}`
  }

  private taskRoom(taskId: string): string {
    return `task:${taskId}`
  }

  private zoneRoom(city: string, barangay: string): string {
    const normalized = (value: string) =>
      value.trim().toLocaleLowerCase().replace(/\s+/g, '_')
    return `zone:${normalized(city)}:${normalized(barangay)}`
  }
}
