import { ForbiddenException } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { vi } from 'vitest'
import { ChatService } from './chat.service.js'
import { DatabaseService } from '../database/database.service.js'
import { EventsGateway } from '../gateway/events.gateway.js'

describe('ChatService', () => {
  let chatService: ChatService
  let db: {
    task: { findUnique: ReturnType<typeof vi.fn> }
    message: {
      create: ReturnType<typeof vi.fn>
      findMany: ReturnType<typeof vi.fn>
    }
  }
  let eventsGateway: { emitChatMessage: ReturnType<typeof vi.fn> }

  beforeEach(async () => {
    db = {
      task: { findUnique: vi.fn() },
      message: { create: vi.fn(), findMany: vi.fn() },
    }
    eventsGateway = { emitChatMessage: vi.fn() }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: DatabaseService, useValue: db },
        { provide: EventsGateway, useValue: eventsGateway },
      ],
    }).compile()

    chatService = module.get<ChatService>(ChatService)
  })

  it('throws ForbiddenException when non-participant requests messages', async () => {
    db.task.findUnique.mockResolvedValue({
      id: 'task-1',
      customerId: 'customer-1',
      workerId: 'worker-1',
      status: 'ASSIGNED',
    })

    await expect(chatService.findAll('task-1', 'stranger-1')).rejects.toThrow(
      ForbiddenException,
    )
  })

  it('persists message and emits chat:receive via EventsGateway', async () => {
    db.task.findUnique.mockResolvedValue({
      id: 'task-1',
      customerId: 'customer-1',
      workerId: 'worker-1',
      status: 'ASSIGNED',
    })
    const createdMessage = {
      id: 'msg-1',
      taskId: 'task-1',
      senderId: 'customer-1',
      type: 'TEXT',
      content: 'Pabili po ng tubig',
      createdAt: new Date(),
    }
    db.message.create.mockResolvedValue(createdMessage)

    const result = await chatService.create('task-1', 'customer-1', {
      content: 'Pabili po ng tubig',
    })

    expect(db.message.create).toHaveBeenCalledTimes(1)
    expect(eventsGateway.emitChatMessage).toHaveBeenCalledWith(
      'task-1',
      createdMessage,
    )
    expect(result).toEqual(createdMessage)
  })
})
