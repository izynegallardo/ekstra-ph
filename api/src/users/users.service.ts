import { randomUUID } from 'node:crypto'
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { KycStatus, Role } from '@prisma/client'
import { DatabaseService } from '../database/database.service.js'
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto.js'
import { SubmitKycDto } from './dto/submit-kyc.dto.js'
import { UpdateProfileDto } from './dto/update-profile.dto.js'
import { ADDRESS_SELECT } from '../database/selects/address.select.js'
import { USER_PROFILE_SELECT } from '../database/selects/user.select.js'
import { ConfigService } from '@nestjs/config'
import { EventsGateway } from '../gateway/events.gateway.js'

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async generateKycUploadUrls(userId: string) {
    await this.ensureActiveUser(userId)

    const baseUrl = this.config.getOrThrow<string>('MOCK_STORAGE_BASE_URL')
    const govIdKey = `kyc/${userId}/gov-id-${randomUUID()}.jpg`
    const selfieKey = `kyc/${userId}/selfie-${randomUUID()}.jpg`

    return {
      govId: {
        uploadUrl: `${baseUrl}/upload/${govIdKey}?signature=mock-presigned`,
        fileUrl: `${baseUrl}/${govIdKey}`,
      },
      selfie: {
        uploadUrl: `${baseUrl}/upload/${selfieKey}?signature=mock-presigned`,
        fileUrl: `${baseUrl}/${selfieKey}`,
      },
      expiresInSeconds: 300,
    }
  }

  async submitKyc(userId: string, dto: SubmitKycDto) {
    await this.ensureActiveUser(userId)

    const canAutoVerify =
      Boolean(dto.autoVerify) &&
      this.config.getOrThrow('NODE_ENV') !== 'production'

    return this.db.user.update({
      where: { id: userId },
      data: {
        govIdUrl: dto.govIdUrl,
        selfieUrl: dto.selfieUrl,
        kycStatus: canAutoVerify ? KycStatus.VERIFIED : KycStatus.PENDING,
      },
      select: USER_PROFILE_SELECT,
    })
  }

  async createAddress(userId: string, dto: CreateAddressDto) {
    await this.ensureActiveUser(userId)

    return this.db.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        })
      }

      const created = await tx.address.create({
        data: {
          userId,
          label: dto.label,
          type: dto.type,
          isDefault: dto.isDefault ?? false,
          house_number: dto.house_number,
          street: dto.street,
          barangay: dto.barangay,
          city: dto.city,
          province: dto.province,
          region: dto.region,
          postalCode: dto.postalCode,
          landmark: dto.landmark,
          latitude: dto.latitude,
          longitude: dto.longitude,
        },
        select: ADDRESS_SELECT,
      })

      if (created.isDefault) {
        await tx.user.update({
          where: { id: userId },
          data: {
            primaryBarangay: created.barangay,
            primaryCity: created.city,
          },
        })
      }

      return created
    })
  }

  async findAddresses(userId: string) {
    await this.ensureActiveUser(userId)

    return this.db.address.findMany({
      where: { userId },
      select: ADDRESS_SELECT,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    })
  }

  async findProfile(userId: string) {
    const user = await this.db.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: USER_PROFILE_SELECT,
    })

    if (!user) {
      throw new NotFoundException('User not found')
    }

    return user
  }

  async updateOnlineStatus(userId: string, isOnline: boolean) {
    const user = await this.ensureActiveUser(userId)

    if (!user.roles.includes(Role.WORKER)) {
      throw new ForbiddenException('Only Ekstra workers can go online')
    }

    if (isOnline && user.activeRole !== Role.WORKER) {
      throw new BadRequestException(
        'Switch activeRole to WORKER before going online',
      )
    }

    const updated = await this.db.user.update({
      where: { id: userId },
      data: { isOnline },
      select: USER_PROFILE_SELECT,
    })

    await this.eventsGateway.syncWorkerZone(
      userId,
      updated.isOnline,
      updated.primaryCity,
      updated.primaryBarangay,
    )
    return updated
  }

  async updateRole(userId: string, role: 'CUSTOMER' | 'WORKER') {
    const user = await this.ensureActiveUser(userId)
    const nextRole = role === 'WORKER' ? Role.WORKER : Role.CUSTOMER
    const updatedRoles = user.roles.includes(nextRole)
      ? user.roles
      : [...user.roles, nextRole]

    const updated = await this.db.user.update({
      where: { id: userId },
      data: {
        roles: updatedRoles,
        activeRole: nextRole,
        // Workers cannot remain online when switching to customer mode
        ...(nextRole === Role.CUSTOMER && { isOnline: false }),
      },
      select: USER_PROFILE_SELECT,
    })

    await this.eventsGateway.syncWorkerZone(
      userId,
      updated.isOnline,
      updated.primaryCity,
      updated.primaryBarangay,
    )
    return updated
  }

  async updateAddress(
    userId: string,
    addressId: string,
    dto: UpdateAddressDto,
  ) {
    await this.ensureOwnedAddress(userId, addressId)

    return this.db.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        })
      }

      const updated = await tx.address.update({
        where: { id: addressId },
        data: {
          ...(dto.label !== undefined && { label: dto.label }),
          ...(dto.type !== undefined && { type: dto.type }),
          ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
          ...(dto.house_number !== undefined && {
            house_number: dto.house_number,
          }),
          ...(dto.street !== undefined && { street: dto.street }),
          ...(dto.barangay !== undefined && { barangay: dto.barangay }),
          ...(dto.city !== undefined && { city: dto.city }),
          ...(dto.province !== undefined && { province: dto.province }),
          ...(dto.region !== undefined && { region: dto.region }),
          ...(dto.postalCode !== undefined && { postalCode: dto.postalCode }),
          ...(dto.landmark !== undefined && { landmark: dto.landmark }),
          ...(dto.latitude !== undefined && { latitude: dto.latitude }),
          ...(dto.longitude !== undefined && { longitude: dto.longitude }),
        },
        select: ADDRESS_SELECT,
      })

      if (updated.isDefault) {
        await tx.user.update({
          where: { id: userId },
          data: {
            primaryBarangay: updated.barangay,
            primaryCity: updated.city,
          },
        })
      }

      return updated
    })
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.ensureActiveUser(userId)

    return this.db.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined && { fullName: dto.fullName }),
        ...(dto.primaryBarangay !== undefined && {
          primaryBarangay: dto.primaryBarangay,
        }),
        ...(dto.primaryCity !== undefined && { primaryCity: dto.primaryCity }),
        ...(dto.qrCodeUrl !== undefined && { qrCodeUrl: dto.qrCodeUrl }),
        ...(dto.payoutPhone !== undefined && { payoutPhone: dto.payoutPhone }),
      },
      select: USER_PROFILE_SELECT,
    })
  }

  async deleteAddress(userId: string, addressId: string) {
    await this.ensureOwnedAddress(userId, addressId)

    await this.db.address.delete({
      where: { id: addressId },
    })

    return { deleted: true, id: addressId }
  }

  private async ensureActiveUser(userId: string) {
    const user = await this.db.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, roles: true, activeRole: true },
    })

    if (!user) {
      throw new NotFoundException('User not found')
    }

    return user
  }

  private async ensureOwnedAddress(userId: string, addressId: string) {
    const address = await this.db.address.findFirst({
      where: { id: addressId, userId },
      select: { id: true },
    })

    if (!address) {
      throw new NotFoundException('Address not found')
    }

    return address
  }
}
