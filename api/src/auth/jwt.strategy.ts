import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { DatabaseService } from '../database/database.service.js';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(
        private readonly db: DatabaseService,
        private readonly config: ConfigService
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: config.getOrThrow<string>('JWT_SECRET')
        });
    }

    async validate(payload: { sub: string; phone: string; role: string }) {
        const user = await this.db.user.findUnique({
            where: { id: payload.sub },
            select: {
                id: true,
                fullName: true,
                phone: true,
                email: true,
                roles: true,
                activeRole: true,
                addresses: true,
                kycStatus: true,
            },
        });

        if (!user) {
            throw new UnauthorizedException();
        }

        return user;
    }
}