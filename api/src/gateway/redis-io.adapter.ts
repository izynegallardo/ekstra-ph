import { Logger } from '@nestjs/common'
import { IoAdapter } from '@nestjs/platform-socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { createClient } from 'redis'
import { ServerOptions, Server } from 'socket.io'

export class RedisIoAdapter extends IoAdapter {
  private readonly redisLogger = new Logger(RedisIoAdapter.name)
  private adapterConstructor?: ReturnType<typeof createAdapter>

  async connectToRedis(redisUrl: string): Promise<void> {
    const pubClient = createClient({ url: redisUrl })
    const subClient = pubClient.duplicate()

    pubClient.on('error', (error) => {
      this.redisLogger.error('Redis pubClient error', error)
    })

    subClient.on('error', (error) => {
      this.redisLogger.error('Redis subClient error', error)
    })

    await Promise.all([pubClient.connect(), subClient.connect()])

    this.adapterConstructor = createAdapter(pubClient, subClient)
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server

    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor)
    }

    return server
  }
}
