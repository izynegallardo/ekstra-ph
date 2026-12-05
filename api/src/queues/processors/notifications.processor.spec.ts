import { Test, TestingModule } from '@nestjs/testing'
import { Job } from 'bullmq'
import { vi } from 'vitest'
import { NotificationsService } from '../../notifications/notifications.service.js'
import { NotificationJobData } from '../queues.constants.js'
import { NotificationsProcessor } from './notifications.processor.js'

describe('NotificationsProcessor', () => {
  let processor: NotificationsProcessor
  let notificationsService: {
    create: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    notificationsService = {
      create: vi.fn(),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsProcessor,
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile()

    processor = module.get<NotificationsProcessor>(NotificationsProcessor)
  })

  it('should be defined', () => {
    expect(processor).toBeDefined()
  })

  it('delegates job data to NotificationsService.create', async () => {
    notificationsService.create.mockResolvedValue({ id: 'notif-1' })

    await processor.process({
      data: {
        userId: 'user-1',
        type: 'REVIEW_RECEIVED',
        payload: { taskId: 'task-1', rating: 5 },
      },
    } as unknown as Job<NotificationJobData>)

    expect(notificationsService.create).toHaveBeenCalledWith('user-1', {
      type: 'REVIEW_RECEIVED',
      payload: { taskId: 'task-1', rating: 5 },
    })
  })
})
