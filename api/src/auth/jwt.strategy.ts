import { Injectable, UnauthorizedException } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { DatabaseService } from '../database/database.service.js'
import { ConfigService } from '@nestjs/config'
import { ExtractJwt, Strategy } from 'passport-jwt'
import type { Request } from 'express'
import { ACCESS_TOKEN_COOKIE_NAME } from './auth.controller.js'
import { USER_NAME_SELECT } from '../database/selects/user.select.js'

function extractJwtFromCookie(request: Request): string | null {
  const token = request?.cookies?.[ACCESS_TOKEN_COOKIE_NAME]
  return typeof token === 'string' && token.length > 0 ? token : null
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly db: DatabaseService,
    config: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        extractJwtFromCookie,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    })
  }

  async validate(payload: { sub: string; phone: string; role: string }) {
    const user = await this.db.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: {
        id: true,
        ...USER_NAME_SELECT,
        phone: true,
        email: true,
        roles: true,
        activeRole: true,
        addresses: true,
        kycStatus: true,
      },
    })

    if (!user) {
      throw new UnauthorizedException()
    }

    return user
  }
}
