import 'dotenv/config'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module.js'
import { ValidationPipe } from '@nestjs/common'
import { RedisIoAdapter } from './gateway/redis-io.adapter.js'
import { NestExpressApplication } from '@nestjs/platform-express'

async function bootstrap() {
  const redisUrl = process.env.REDIS_URL?.trim()
  if (!redisUrl) throw new Error('REDIS_URL is missing')

  const port = process.env.API_PORT
  if (!port) throw new Error('API_PORT is missing')

  const application = await NestFactory.create<NestExpressApplication>(
    AppModule,
    { rawBody: true },
  )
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
