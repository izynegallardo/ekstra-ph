import { Module } from '@nestjs/common'
import { PaymentsService } from './payments.service.js'
import { PaymentsController } from './payments.controller.js'
import { ChatModule } from '../chat/chat.module.js'
import { PaymongoClient } from './paymongo.client.js'

@Module({
  imports: [ChatModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymongoClient],
  exports: [PaymentsService],
})
export class PaymentsModule {}
