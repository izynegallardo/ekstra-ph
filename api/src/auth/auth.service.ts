import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common'
import { Prisma, Role } from '@prisma/client'
import { CreateAuthDto } from './dto/create-auth.dto.js'
import { LoginAuthDto } from './dto/login-auth.dto.js'
import { UpdateAuthDto } from './dto/update-auth.dto.js'
import { DatabaseService } from '../database/database.service.js'
import {
  USER_NAME_SELECT,
  USER_PROFILE_SELECT,
} from '../database/selects/user.select.js'
import { JwtService } from '@nestjs/jwt'
import * as argon2 from 'argon2'

const SELF_ASSIGNABLE_ROLES: ReadonlySet<Role> = new Set([
  Role.CUSTOMER,
  Role.WORKER,
])

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwtService: JwtService,
  ) {}

  async create(createAuthInput: CreateAuthDto) {
    const normalizedPhone = this.normalizePhilippinePhone(createAuthInput.phone)
    const phoneVariants = this.getPhoneVariants(normalizedPhone)
    const normalizedEmail = createAuthInput.email?.trim().toLowerCase()

    const existingUser = await this.db.user.findFirst({
      where: {
        OR: [
          { phone: { in: phoneVariants } },
          ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
        ],
      },
    })

    if (existingUser)
      throw new ConflictException('Phone number or email already in use')

    const passwordHash = await argon2.hash(createAuthInput.password)

    const sanitizedRoles = Array.from(
      new Set(
        (createAuthInput.roles ?? []).filter((role) =>
          SELF_ASSIGNABLE_ROLES.has(role),
        ),
      ),
    )
    const roles = sanitizedRoles.length > 0 ? [sanitizedRoles[0]] : [Role.CUSTOMER]
    const activeRole = roles[0]

    let user
    try {
      user = await this.db.user.create({
        data: {
          firstName: createAuthInput.firstName.trim(),
          middleName: createAuthInput.middleName?.trim() || null,
          lastName: createAuthInput.lastName.trim(),
          suffix: createAuthInput.suffix?.trim() || null,
          phone: normalizedPhone,
          email: normalizedEmail,
          passwordHash,
          primaryBarangay: createAuthInput.barangay.trim(),
          primaryCity: createAuthInput.city.trim(),
          roles,
          activeRole,
          addresses: {
            create: {
              house_number: createAuthInput.house_number,
              street: createAuthInput.street,
              barangay: createAuthInput.barangay.trim(),
              city: createAuthInput.city.trim(),
              province: createAuthInput.province,
              latitude: createAuthInput.latitude,
              longitude: createAuthInput.longitude,
              isDefault: true,
            },
          },
        },
        select: {
          id: true,
          ...USER_NAME_SELECT,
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
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Phone number or email already in use')
      }
      throw error
    }

    const token = this.generateToken(user.id, user.phone, user.activeRole)
    return { user, accessToken: token }
  }

  findAll() {
    return `This action returns all auth`
  }

  findOne(id: number) {
    return `This action returns a #${id} auth`
  }

  async login(loginInput: LoginAuthDto) {
    const trimmedIdentifier = loginInput.identifier.trim()
    const normalizedEmail = trimmedIdentifier.toLowerCase()
    const phoneVariants = this.getPhoneVariants(
      this.normalizePhilippinePhone(trimmedIdentifier),
    )

    const user = await this.db.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ phone: { in: phoneVariants } }, { email: normalizedEmail }],
      },
      select: {
        ...USER_PROFILE_SELECT,
        passwordHash: true,
      },
    })

    if (!user) throw new UnauthorizedException('Invalid credentials')

    const isMatch = await argon2.verify(user.passwordHash, loginInput.password)
    if (!isMatch) throw new UnauthorizedException('Invalid credentials')

    const token = this.generateToken(user.id, user.phone, user.activeRole)

    const { passwordHash: _, ...safeUser } = user
    return { user: safeUser, accessToken: token }
  }

  update(id: number, _updateAuthInput: UpdateAuthDto) {
    return `This action updates a #${id} auth`
  }

  remove(id: number) {
    return `This action removes a #${id} auth`
  }

  private normalizePhilippinePhone(phone: string): string {
    const trimmed = phone.trim()
    if (trimmed.startsWith('+639') && trimmed.length === 13) {
      return `0${trimmed.slice(3)}`
    }
    return trimmed
  }

  private getPhoneVariants(normalizedPhone: string): string[] {
    if (normalizedPhone.startsWith('09') && normalizedPhone.length === 11) {
      return [normalizedPhone, `+63${normalizedPhone.slice(1)}`]
    }
    return [normalizedPhone]
  }

  private generateToken(userId: string, phone: string, role: string) {
    return this.jwtService.sign({
      sub: userId,
      phone,
      role,
    })
  }
}
