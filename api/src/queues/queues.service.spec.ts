import { getQueueToken } from '@nestjs/bullmq'
import { Test, TestingModule } from '@nestjs/testing'
import { vi } from 'vitest'
import {
  NOTIFICATIONS_QUEUE,
  SEND_NOTIFICATION_JOB,
  TASK_EXPIRATION_JOB,
  TASK_EXPIRATION_QUEUE,
} from './queues.constants.js'
import { QueuesService } from './queues.service.js'

describe('QueuesService', () => {
  let service: QueuesService
  let taskExpirationQueue: {
    add: ReturnType<typeof vi.fn>
    getJob: ReturnType<typeof vi.fn>
  }
  let notificationsQueue: {
    add: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    taskExpirationQueue = {
      add: vi.fn(),
      getJob: vi.fn(),
    }
    notificationsQueue = {
      add: vi.fn(),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QueuesService,
        {
          provide: getQueueToken(TASK_EXPIRATION_QUEUE),
          useValue: taskExpirationQueue,
        },
        {
          provide: getQueueToken(NOTIFICATIONS_QUEUE),
          useValue: notificationsQueue,
        },
      ],
    }).compile()

    service = module.get<QueuesService>(QueuesService)
  })

  it('should be defined', () => {
    expect(service).toBeDefined()
  })

  describe('createTaskExpirationJob', () => {
    it('schedules a delayed expiration job with a deterministic jobId', async () => {
      vi.useFakeTimers()
      try {
        vi.setSystemTime(new Date('2026-12-06T00:00:00.000Z'))
        const expiresAt = new Date('2026-12-06T00:30:00.000Z')
        taskExpirationQueue.add.mockResolvedValue({ id: 'expire-task-task-1' })

        await service.createTaskExpirationJob('task-1', expiresAt)

        expect(taskExpirationQueue.add).toHaveBeenCalledWith(
          TASK_EXPIRATION_JOB,
          { taskId: 'task-1' },
          {
            jobId: 'expire-task-task-1',
            delay: 30 * 60 * 1000,
            removeOnComplete: true,
            removeOnFail: 100,
          },
        )
      } finally {
        vi.useRealTimers()
      }
    })

    it('clamps delay to 0 when expiresAt is in the past', async () => {
      vi.useFakeTimers()
      try {
        vi.setSystemTime(new Date('2026-12-06T01:00:00.000Z'))
        const expiresAt = new Date('2026-12-06T00:30:00.000Z')

        await service.createTaskExpirationJob('task-1', expiresAt)

        expect(taskExpirationQueue.add).toHaveBeenCalledWith(
          TASK_EXPIRATION_JOB,
          { taskId: 'task-1' },
          expect.objectContaining({ delay: 0 }),
        )
      } finally {
        vi.useRealTimers()
      }
    })
  })

  describe('createNotificationJob', () => {
    it('enqueues a notification job with retry and backoff options', async () => {
      const payload = {
        userId: 'user-1',
        type: 'PAYMENT_RELEASED',
        payload: { taskId: 'task-1' },
      }
      notificationsQueue.add.mockResolvedValue({ id: 'job-1' })

      await service.createNotificationJob(payload)

      expect(notificationsQueue.add).toHaveBeenCalledWith(
        SEND_NOTIFICATION_JOB,
        payload,
        {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: true,
          removeOnFail: 100,
        },
      )
    })
  })

  describe('deleteTaskExpirationJob', () => {
    it('removes an existing expiration job when found', async () => {
      const remove = vi.fn().mockResolvedValue(undefined)
      taskExpirationQueue.getJob.mockResolvedValue({ remove })

      await service.deleteTaskExpirationJob('task-1')

      expect(taskExpirationQueue.getJob).toHaveBeenCalledWith(
        'expire-task-task-1',
      )
      expect(remove).toHaveBeenCalledTimes(1)
    })

    it('does nothing when no matching expiration job exists', async () => {
      taskExpirationQueue.getJob.mockResolvedValue(null)

      await expect(
        service.deleteTaskExpirationJob('task-missing'),
      ).resolves.toBeUndefined()
    })
  })
})
