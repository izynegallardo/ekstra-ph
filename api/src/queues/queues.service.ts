import { InjectQueue } from '@nestjs/bullmq'
import { Injectable } from '@nestjs/common'
import { Queue } from 'bullmq'
import {
  NOTIFICATIONS_QUEUE,
  NotificationJobData,
  SEND_NOTIFICATION_JOB,
  TASK_EXPIRATION_JOB,
  TASK_EXPIRATION_QUEUE,
  TaskExpirationJobData,
} from './queues.constants.js'

@Injectable()
export class QueuesService {
  constructor(
    @InjectQueue(TASK_EXPIRATION_QUEUE)
    private readonly taskExpirationQueue: Queue<TaskExpirationJobData>,
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly notificationsQueue: Queue<NotificationJobData>,
  ) {}

  async createTaskExpirationJob(taskId: string, expiresAt: Date) {
    const delayMilliseconds = Math.max(0, expiresAt.getTime() - Date.now())

    return this.taskExpirationQueue.add(
      TASK_EXPIRATION_JOB,
      { taskId },
      {
        jobId: this.buildExpirationJobId(taskId),
        delay: delayMilliseconds,
        removeOnComplete: true,
        removeOnFail: 100,
      },
    )
  }

  async createNotificationJob(notificationJobData: NotificationJobData) {
    return this.notificationsQueue.add(
      SEND_NOTIFICATION_JOB,
      notificationJobData,
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: 100,
      },
    )
  }

  async deleteTaskExpirationJob(taskId: string) {
    const existingJob = await this.taskExpirationQueue.getJob(
      this.buildExpirationJobId(taskId),
    )
    if (existingJob) {
      await existingJob.remove()
    }
  }

  private buildExpirationJobId(taskId: string): string {
    return `expire-task-${taskId}`
  }
}
