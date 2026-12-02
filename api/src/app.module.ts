import { Module } from '@nestjs/common'
import { AppController } from './app.controller.js'
import { AppService } from './app.service.js'
import { ConfigModule } from '@nestjs/config'
import { DatabaseModule } from './database/database.module.js'
import { AuthModule } from './auth/auth.module.js'
import { UsersModule } from './users/users.module.js'
import { TasksModule } from './tasks/tasks.module.js'
import { GatewayModule } from './gateway/gateway.module.js'
import { ChatModule } from './chat/chat.module.js'
import { PaymentsModule } from './payments/payments.module.js'
import { ReviewsModule } from './reviews/reviews.module.js'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    AuthModule,
    UsersModule,
    TasksModule,
    GatewayModule,
    ChatModule,
    PaymentsModule,
    ReviewsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
