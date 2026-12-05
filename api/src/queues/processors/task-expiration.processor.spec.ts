import { Test, TestingModule } from '@nestjs/testing'
import { EscrowStatus, FailureReason, TaskStatus } from '@prisma/client'
import { Job } from 'bullmq'
import { vi } from 'vitest'
import { DatabaseService } from '../../database/database.service.js'
import { EventsGateway } from '../../gateway/events.gateway.js'
import { TaskExpirationJobData } from '../queues.constants.js'
import { QueuesService } from '../queues.service.js'
import { TaskExpirationProcessor } from './task-expiration.processor.js'

describe('TaskExpirationProcessor', () => {
  let processor: TaskExpirationProcessor
  let transactionMock: {
    task: {
      findUnique: ReturnType<typeof vi.fn>
      update: ReturnType<typeof vi.fn>
    }
    payment: {
      update: ReturnType<typeof vi.fn>
    }
  }
  let databaseService: {
    $transaction: ReturnType<typeof vi.fn>
  }
  let eventsGateway: {
    emitTaskStatusChanged: ReturnType<typeof vi.fn>
  }
  let queuesService: {
    createNotificationJob: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    transactionMock = {
      task: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      payment: {
        update: vi.fn(),
      },
    }
    databaseService = {
      $transaction: vi.fn((callback) => callback(transactionMock)),
    }
    eventsGateway = {
      emitTaskStatusChanged: vi.fn(),
    }
    queuesService = {
      createNotificationJob: vi.fn(),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TaskExpirationProcessor,
        { provide: DatabaseService, useValue: databaseService },
        { provide: EventsGateway, useValue: eventsGateway },
        { provide: QueuesService, useValue: queuesService },
      ],
    }).compile()

    processor = module.get<TaskExpirationProcessor>(TaskExpirationProcessor)
  })

  it('should be defined', () => {
    expect(processor).toBeDefined()
  })

  it('cancels an OPEN task, refunds HELD escrow, emits status change, and enqueues notification', async () => {
    const openTask = {
      id: 'task-1',
      title: 'Buy groceries',
      customerId: 'customer-1',
      status: TaskStatus.OPEN,
      payment: {
        id: 'pay-1',
        escrowStatus: EscrowStatus.HELD,
        amountCentavos: 25000,
      },
    }
    const updatedTask = {
      ...openTask,
      status: TaskStatus.CANCELLED,
      failureReason: FailureReason.EXPIRED,
    }

    transactionMock.task.findUnique.mockResolvedValue(openTask)
    transactionMock.task.update.mockResolvedValue(updatedTask)
    transactionMock.payment.update.mockResolvedValue({})

    await processor.process({
      data: { taskId: 'task-1' },
    } as unknown as Job<TaskExpirationJobData>)

    expect(transactionMock.task.update).toHaveBeenCalledWith({
      where: { id: 'task-1' },
      data: expect.objectContaining({
        status: TaskStatus.CANCELLED,
        failureReason: FailureReason.EXPIRED,
      }),
    })
    expect(transactionMock.payment.update).toHaveBeenCalledWith({
      where: { id: 'pay-1' },
      data: expect.objectContaining({
        escrowStatus: EscrowStatus.REFUNDED,
        refundedCentavos: 25000,
      }),
    })
    expect(eventsGateway.emitTaskStatusChanged).toHaveBeenCalledWith('task-1', {
      taskId: 'task-1',
      status: TaskStatus.CANCELLED,
      failureReason: FailureReason.EXPIRED,
    })
    expect(queuesService.createNotificationJob).toHaveBeenCalledWith({
      userId: 'customer-1',
      type: 'TASK_EXPIRED',
      payload: {
        taskId: 'task-1',
        title: 'Buy groceries',
      },
    })
  })

  it('skips non-OPEN tasks without updating or emitting events', async () => {
    transactionMock.task.findUnique.mockResolvedValue({
      id: 'task-2',
      status: TaskStatus.ASSIGNED,
      payment: null,
    })

    await processor.process({
      data: { taskId: 'task-2' },
    } as Job<TaskExpirationJobData>)

    expect(transactionMock.task.update).not.toHaveBeenCalled()
    expect(transactionMock.payment.update).not.toHaveBeenCalled()
    expect(eventsGateway.emitTaskStatusChanged).not.toHaveBeenCalled()
    expect(queuesService.createNotificationJob).not.toHaveBeenCalled()
  })

  it('skips missing tasks without updating or emitting events', async () => {
    transactionMock.task.findUnique.mockResolvedValue(null)

    await processor.process({
      data: { taskId: 'task-missing' },
    } as Job<TaskExpirationJobData>)

    expect(transactionMock.task.update).not.toHaveBeenCalled()
    expect(eventsGateway.emitTaskStatusChanged).not.toHaveBeenCalled()
    expect(queuesService.createNotificationJob).not.toHaveBeenCalled()
  })
})
