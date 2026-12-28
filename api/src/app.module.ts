import { Module } from '@nestjs/common'
import { AppController } from './app.controller.js'
import { AppService } from './app.service.js'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { DatabaseModule } from './database/database.module.js'
import { AuthModule } from './auth/auth.module.js'
import { UsersModule } from './users/users.module.js'
import { TasksModule } from './tasks/tasks.module.js'
import { GatewayModule } from './gateway/gateway.module.js'
import { ChatModule } from './chat/chat.module.js'
import { PaymentsModule } from './payments/payments.module.js'
import { ReviewsModule } from './reviews/reviews.module.js'
import { APP_GUARD } from '@nestjs/core'
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard.js'
import { NotificationsModule } from './notifications/notifications.module.js'
import { QueuesModule } from './queues/queues.module.js'
import { LocationsModule } from './locations/locations.module.js'
import { BullModule } from '@nestjs/bullmq'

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
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const redisUrl = new URL(
          configService.get<string>('REDIS_URL', 'redis://localhost:6379'),
        )
        return {
          connection: {
            host: redisUrl.hostname,
            port: Number(redisUrl.port || 6379),
            password: redisUrl.password || undefined,
            username: redisUrl.username || undefined,
            maxRetriesPerRequest: null,
          },
        }
      },
    }),
    NotificationsModule,
    QueuesModule,
    LocationsModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: JwtAuthGuard }],
})
export class AppModule {}
