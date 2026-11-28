import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // if (!process.env.REDIS_URL) throw new Error('Redis URL is missing or invalid')
  // const redisUrl = process.env.REDIS_URL
  // const redisIoAdapter = new RedisIoAdapter(app)
  // await redisIoAdapter.connectToRedis(redisUrl)

  if (!process.env.API_PORT) throw new Error('API PORT is missing or invalid')
  const port = process.env.API_PORT;
  await app.listen(port);
}
await bootstrap();

