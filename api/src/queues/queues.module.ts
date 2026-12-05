import { BullModule } from '@nestjs/bullmq'
import { Global, Module } from '@nestjs/common'
import { NotificationsModule } from '../notifications/notifications.module.js'
import { NotificationsProcessor } from './processors/notifications.processor.js'
import { TaskExpirationProcessor } from './processors/task-expiration.processor.js'
import {
  NOTIFICATIONS_QUEUE,
  TASK_EXPIRATION_QUEUE,
} from './queues.constants.js'
import { QueuesService } from './queues.service.js'

@Global()
@Module({
  imports: [
    BullModule.registerQueue(
      { name: TASK_EXPIRATION_QUEUE },
      { name: NOTIFICATIONS_QUEUE },
    ),
    NotificationsModule,
  ],
  providers: [QueuesService, TaskExpirationProcessor, NotificationsProcessor],
  exports: [QueuesService],
})
export class QueuesModule {}
