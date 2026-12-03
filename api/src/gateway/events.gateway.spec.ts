import { Test, TestingModule } from '@nestjs/testing'
import { JwtService } from '@nestjs/jwt'
import { ConfigService } from '@nestjs/config'
import { WsException } from '@nestjs/websockets'
import { vi } from 'vitest'
import { EventsGateway } from './events.gateway.js'
import { DatabaseService } from '../database/database.service.js'
import { ChatService } from '../chat/chat.service.js'

describe('EventsGateway', () => {
  let eventsGateway: EventsGateway
  let jwtService: { verifyAsync: ReturnType<typeof vi.fn> }
  let db: {
    user: { findFirst: ReturnType<typeof vi.fn> }
    task: { findUnique: ReturnType<typeof vi.fn> }
  }
  let mockEmit: ReturnType<typeof vi.fn>
  let mockServer: {
    use: ReturnType<typeof vi.fn>
    to: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    jwtService = { verifyAsync: vi.fn() }
    db = {
      user: { findFirst: vi.fn() },
      task: { findUnique: vi.fn() },
    }
    mockEmit = vi.fn()
    mockServer = {
      use: vi.fn(),
      to: vi.fn().mockReturnValue({ emit: mockEmit }),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsGateway,
        { provide: JwtService, useValue: jwtService },
        {
          provide: ConfigService,
          useValue: { getOrThrow: vi.fn().mockReturnValue('test-secret') },
        },
        { provide: DatabaseService, useValue: db },
        { provide: ChatService, useValue: { create: vi.fn() } },
      ],
    }).compile()

    eventsGateway = module.get<EventsGateway>(EventsGateway)
    eventsGateway.server = mockServer as never
  })

  describe('JWT handshake middleware (afterInit)', () => {
    it('rejects connection when token is missing or invalid', async () => {
      eventsGateway.afterInit(mockServer as never)
      const middleware = mockServer.use.mock.calls[0][0]
      const next = vi.fn()
      const socket = { handshake: { auth: {}, headers: {} }, data: {} }

      await middleware(socket, next)

      expect(next).toHaveBeenCalledWith(expect.any(Error))
      expect(socket.data).toEqual({})
    })

    it('attaches user to socket.data.user when token is valid', async () => {
      const user = {
        id: 'user-1',
        activeRole: 'WORKER',
        isOnline: true,
        primaryCity: 'Malolos',
        primaryBarangay: 'Mojon',
      }
      jwtService.verifyAsync.mockResolvedValue({ sub: 'user-1' })
      db.user.findFirst.mockResolvedValue(user)

      eventsGateway.afterInit(mockServer as never)
      const middleware = mockServer.use.mock.calls[0][0]
      const next = vi.fn()
      const socket = {
        handshake: { auth: { token: 'valid-jwt' }, headers: {} },
        data: {} as Record<string, unknown>,
      }

      await middleware(socket, next)

      expect(socket.data.user).toEqual(user)
      expect(next).toHaveBeenCalledWith()
    })
  })

  describe('task:join participant enforcement', () => {
    const validTaskId = '11111111-1111-4111-8111-111111111111'

    it('throws WsException if user is not task customer or worker', async () => {
      db.task.findUnique.mockResolvedValue({
        id: validTaskId,
        customerId: 'customer-1',
        workerId: 'worker-1',
      })
      const client = { data: { user: { id: 'stranger-1' } }, join: vi.fn() }

      await expect(
        eventsGateway.handleJoinTask(client as never, { taskId: validTaskId }),
      ).rejects.toThrow(WsException)

      expect(client.join).not.toHaveBeenCalled()
    })

    it('joins task:{taskId} room for a valid participant', async () => {
      db.task.findUnique.mockResolvedValue({
        id: validTaskId,
        customerId: 'customer-1',
        workerId: 'worker-1',
      })
      const client = { data: { user: { id: 'worker-1' } }, join: vi.fn() }

      await eventsGateway.handleJoinTask(client as never, {
        taskId: validTaskId,
      })

      expect(client.join).toHaveBeenCalledWith(`task:${validTaskId}`)
    })
  })

  describe('emitChatMessage', () => {
    it('emits chat:receive to the task room', () => {
      const message = {
        id: 'msg-1',
        content: 'Nandito na ako',
        taskId: 'task-1',
      }
      eventsGateway.emitChatMessage('task-1', message)

      expect(mockServer.to).toHaveBeenCalledWith('task:task-1')
      expect(mockEmit).toHaveBeenCalledWith('chat:receive', message)
    })
  })
})
