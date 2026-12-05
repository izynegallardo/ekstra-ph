import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { EscrowStatus, FailureReason, TaskStatus } from '@prisma/client'
import { Job } from 'bullmq'
import { DatabaseService } from '../../database/database.service.js'
import { EventsGateway } from '../../gateway/events.gateway.js'
import {
  TASK_EXPIRATION_QUEUE,
  TaskExpirationJobData,
} from '../queues.constants.js'
import { QueuesService } from '../queues.service.js'

@Processor(TASK_EXPIRATION_QUEUE)
export class TaskExpirationProcessor extends WorkerHost {
  private readonly logger = new Logger(TaskExpirationProcessor.name)

  constructor(
    private readonly db: DatabaseService,
    private readonly eventsGateway: EventsGateway,
    private readonly queuesService: QueuesService,
  ) {
    super()
  }

  async process(job: Job<TaskExpirationJobData>): Promise<void> {
    const { taskId } = job.data

    const expiredTask = await this.db.$transaction(async (transaction) => {
      const task = await transaction.task.findUnique({
        where: { id: taskId },
        include: { payment: true },
      })

      // Ignore if already accepted, cancelled, completed, or missing
      if (!task || task.status !== TaskStatus.OPEN) {
        return null
      }

      const cancelledAt = new Date()

      const updatedTask = await transaction.task.update({
        where: { id: taskId },
        data: {
          status: TaskStatus.CANCELLED,
          failureReason: FailureReason.EXPIRED,
          failureNote: 'Task expired without being accepted by a worker',
          cancelledAt,
        },
      })

      if (task.payment && task.payment.escrowStatus === EscrowStatus.HELD) {
        await transaction.payment.update({
          where: { id: task.payment.id },
          data: {
            escrowStatus: EscrowStatus.REFUNDED,
            refundedCentavos: task.payment.amountCentavos,
            refundedAt: cancelledAt,
          },
        })
      }

      return updatedTask
    })

    if (!expiredTask) return

    this.eventsGateway.emitTaskStatusChanged(expiredTask.id, {
      taskId: expiredTask.id,
      status: expiredTask.status,
      failureReason: expiredTask.failureReason,
    })

    await this.queuesService.createNotificationJob({
      userId: expiredTask.customerId,
      type: 'TASK_EXPIRED',
      payload: {
        taskId: expiredTask.id,
        title: expiredTask.title,
      },
    })
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<TaskExpirationJobData>, error: Error) {
    this.logger.error(
      `Task expiration job ${job.id} for task ${job.data.taskId} failed: ${error.message}`,
    )
  }
}
