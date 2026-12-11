import 'dotenv/config'
import cookieParser from 'cookie-parser'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module.js'
import { ValidationPipe } from '@nestjs/common'
import { RedisIoAdapter } from './gateway/redis-io.adapter.js'
import { NestExpressApplication } from '@nestjs/platform-express'
import { ConfigService } from '@nestjs/config'

async function bootstrap() {
  const application = await NestFactory.create<NestExpressApplication>(
    AppModule,
    { rawBody: true },
  )

  const configService = application.get(ConfigService)
  const redisUrl = configService.getOrThrow<string>('REDIS_URL').trim()
  const port = configService.getOrThrow<string>('API_PORT')
  const allowedOrigins = configService
    .getOrThrow<string>('WEB_URL')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))

  application.use(cookieParser())
  application.enableCors({
    origin: allowedOrigins,
    credentials: true,
  })
  application.setGlobalPrefix('api')
  application.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )

  const redisIoAdapter = new RedisIoAdapter(application)
  await redisIoAdapter.connectToRedis(redisUrl)
  application.useWebSocketAdapter(redisIoAdapter)

  await application.listen(port)
}
await bootstrap()
