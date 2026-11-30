import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common'
import { Role } from '@prisma/client'
import { CreateAuthDto } from './dto/create-auth.dto.js'
import { LoginAuthDto } from './dto/login-auth.dto.js'
import { UpdateAuthDto } from './dto/update-auth.dto.js'
import { DatabaseService } from '../database/database.service.js'
import { JwtService } from '@nestjs/jwt'
import * as argon2 from 'argon2'

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async create(dto: CreateAuthDto) {
    const existing = await this.db.user.findFirst({
      where: {
        OR: [
          { phone: dto.phone },
          ...(dto.email ? [{ email: dto.email }] : []),
        ],
      },
    })

    if (existing)
      throw new ConflictException('Phone number or email already in use')

    const passwordHash = await argon2.hash(dto.password)

    const roles =
      dto.roles && dto.roles.length > 0 ? dto.roles : [Role.CUSTOMER]
    const activeRole = roles[0]

    const user = await this.db.user.create({
      data: {
        fullName: dto.fullName,
        phone: dto.phone,
        email: dto.email,
        passwordHash,
        primaryBarangay: dto.barangay,
        primaryCity: dto.city,
        roles,
        activeRole,
        addresses: {
          create: {
            house_number: dto.house_number,
            street: dto.street,
            barangay: dto.barangay,
            city: dto.city,
            province: dto.province,
            latitude: dto.latitude,
            longitude: dto.longitude,
            isDefault: true,
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        roles: true,
        activeRole: true,
        kycStatus: true,
        primaryBarangay: true,
        primaryCity: true,
        createdAt: true,
        addresses: {
          select: {
            id: true,
            house_number: true,
            street: true,
            barangay: true,
            city: true,
            province: true,
            latitude: true,
            longitude: true,
            isDefault: true,
          },
        },
      },
    })

    const token = this.generateToken(user.id, user.phone, user.activeRole)
    return { user, accessToken: token }
  }

  findAll() {
    return `This action returns all auth`
  }

  findOne(id: number) {
    return `This action returns a #${id} auth`
  }

  async login(dto: LoginAuthDto) {
    const user = await this.db.user.findFirst({
      where: {
        OR: [{ phone: dto.identifier }, { email: dto.identifier }],
      },
    })

    if (!user) throw new UnauthorizedException('Invalid credentials')

    const isMatch = await argon2.verify(user.passwordHash, dto.password)
    if (!isMatch) throw new UnauthorizedException('Invalid credentials')

    const token = this.generateToken(user.id, user.phone, user.activeRole)

    const { passwordHash: _, ...safeUser } = user
    return { user: safeUser, accessToken: token }
  }

  update(id: number, _dto: UpdateAuthDto) {
    return `This action updates a #${id} auth`
  }

  remove(id: number) {
    return `This action removes a #${id} auth`
  }

  private generateToken(userId: string, phone: string, role: string) {
    return this.jwtService.sign({
      sub: userId,
      phone,
      role,
    })
  }
}
