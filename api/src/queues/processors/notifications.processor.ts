import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { Job } from 'bullmq'
import { NotificationsService } from '../../notifications/notifications.service.js'
import {
  NOTIFICATIONS_QUEUE,
  NotificationJobData,
} from '../queues.constants.js'

@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name)

  constructor(private readonly notificationsService: NotificationsService) {
    super()
  }

  async process(job: Job<NotificationJobData>): Promise<void> {
    const { userId, type, payload } = job.data
    await this.notificationsService.create(userId, { type, payload })
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<NotificationJobData>, error: Error) {
    this.logger.error(
      `Notification job ${job.id} (${job.data.type}) failed: ${error.message}`,
    )
  }
}
