import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import { WsException } from '@nestjs/websockets'
import { Observable } from 'rxjs'
import { Socket } from 'socket.io'

/**
 * Extracts the JWT from the Socket.IO handshake.
 * Prefers `handshake.auth.token` (standard for browser/Socket.IO clients)
 * and falls back to the `Authorization: Bearer <token>` header.
 */
export function extractTokenFromSocket(client: Socket): string | null {
  const authToken = client.handshake.auth?.token
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.startsWith('Bearer ')
      ? authToken.slice(7).trim()
      : authToken.trim()
  }

  const authHeader = client.handshake.headers.authorization
  if (typeof authHeader === 'string') {
    const [type, token] = authHeader.split(' ')
    if (type === 'Bearer' && token?.trim()) {
      return token.trim()
    }
  }

  return null
}

/**
 * Guards `@SubscribeMessage()` handlers by verifying that `socket.data.user`
 * was populated during the `afterInit()` handshake middleware.
 */
@Injectable()
export class WsJwtGuard implements CanActivate {
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const client = context.switchToWs().getClient<Socket>()

    if (!client.data?.user) {
      throw new WsException('Unauthorized')
    }

    const tokenExp = client.data.tokenExp as number | undefined
    if (typeof tokenExp === 'number' && Date.now() >= tokenExp * 1000) {
      client.disconnect(true)
      throw new WsException('Token expired')
    }

    return true
  }
}
