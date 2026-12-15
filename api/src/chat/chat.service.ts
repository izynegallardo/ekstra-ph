import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { TaskStatus } from '@prisma/client'
import { CreateChatDto } from './dto/create-chat.dto.js'
import { DatabaseService } from '../database/database.service.js'
import { USER_NAME_SELECT } from '../database/selects/user.select.js'
import type { EventsGateway } from '../gateway/events.gateway.js'

const CHAT_WRITABLE_TASK_STATUSES = new Set<TaskStatus>([
  TaskStatus.ASSIGNED,
  TaskStatus.PURCHASING,
  TaskStatus.IN_TRANSIT,
  TaskStatus.ARRIVED,
  TaskStatus.IN_PROGRESS,
  TaskStatus.DISPUTED,
])

@Injectable()
export class ChatService {
  private eventsGateway?: EventsGateway

  constructor(
    private readonly db: DatabaseService,
    private readonly moduleRef: ModuleRef,
  ) {}

  private async getEventsGateway(): Promise<EventsGateway | undefined> {
    if (!this.eventsGateway) {
      const { EventsGateway } = await import('../gateway/events.gateway.js')
      this.eventsGateway = this.moduleRef.get(EventsGateway, { strict: false })
    }
    return this.eventsGateway
  }

  async create(taskId: string, userId: string, createChatInput: CreateChatDto) {
    const task = await this.resolveParticipant(taskId, userId)
    if (!CHAT_WRITABLE_TASK_STATUSES.has(task.status)) {
      throw new BadRequestException(
        `Cannot send messages while task is in ${task.status} status`,
      )
    }

    const message = await this.db.message.create({
      data: {
        type: createChatInput.type ?? 'TEXT',
        content: createChatInput.content,
        taskId,
        senderId: userId,
      },
      include: { sender: { select: { id: true, ...USER_NAME_SELECT } } },
    })

    const eventsGateway = await this.getEventsGateway()
    eventsGateway?.emitChatMessage(taskId, message)

    return message
  }

  async findAll(taskId: string, userId: string, cursor?: string, limit = 30) {
    await this.resolveParticipant(taskId, userId)

    const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit)))

    if (cursor) {
      const cursorMessage = await this.db.message.findFirst({
        where: { id: cursor, taskId },
        select: { id: true },
      })
      if (!cursorMessage) {
        throw new BadRequestException('Invalid pagination cursor for this task')
      }
    }

    const messages = await this.db.message.findMany({
      where: { taskId },
      orderBy: {
        createdAt: 'desc',
      },
      take: safeLimit,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      include: { sender: { select: { id: true, ...USER_NAME_SELECT } } },
    })

    return messages
  }

  async updateAsRead(taskId: string, userId: string) {
    await this.resolveParticipant(taskId, userId)

    const readAt = new Date()
    const result = await this.db.message.updateMany({
      where: { taskId, senderId: { not: userId }, readAt: null },
      data: { readAt },
    })

    if (result.count > 0) {
      const eventsGateway = await this.getEventsGateway()
      eventsGateway?.emitChatRead(taskId, { taskId, readBy: userId, readAt })
    }

    return { updatedCount: result.count, readAt }
  }

  private async resolveParticipant(taskId: string, userId: string) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      select: { customerId: true, workerId: true, status: true },
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.customerId !== userId && task.workerId !== userId) {
      throw new ForbiddenException('You are not a participant of this task')
    }

    return task
  }
}
