import { randomUUID } from 'node:crypto'
import {
  BadRequestException,
  ConflictException,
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

  async submitKyc(userId: string, submitKycInput: SubmitKycDto) {
    const user = await this.ensureActiveUser(userId)

    if (
      user.kycStatus === KycStatus.VERIFIED ||
      user.kycStatus === KycStatus.PENDING
    ) {
      throw new ConflictException(
        `KYC submission is not allowed while status is ${user.kycStatus}`,
      )
    }

    const storageBaseUrl = this.config.get<string>('MOCK_STORAGE_BASE_URL')
    if (storageBaseUrl) {
      const expectedPrefix = `${storageBaseUrl.replace(/\/+$/, '')}/kyc/${userId}/`
      if (
        !submitKycInput.govIdUrl.startsWith(expectedPrefix) ||
        !submitKycInput.selfieUrl.startsWith(expectedPrefix)
      ) {
        throw new BadRequestException(
          'KYC document URLs must belong to your presigned upload folder',
        )
      }
    }

    const nodeEnvironment = (
      this.config.get<string>('NODE_ENV') ?? ''
    ).toLowerCase()
    const allowDemoAutoVerify =
      this.config.get<string>('ALLOW_DEMO_KYC_AUTOVERIFY') === 'true'
    const canAutoVerify =
      Boolean(submitKycInput.autoVerify) &&
      allowDemoAutoVerify &&
      nodeEnvironment !== 'production'

    return this.db.user.update({
      where: { id: userId },
      data: {
        govIdUrl: submitKycInput.govIdUrl,
        selfieUrl: submitKycInput.selfieUrl,
        kycStatus: canAutoVerify ? KycStatus.VERIFIED : KycStatus.PENDING,
      },
      select: USER_PROFILE_SELECT,
    })
  }

  async createAddress(userId: string, createAddressInput: CreateAddressDto) {
    const previousUser = await this.ensureActiveUser(userId)

    const createdAddress = await this.db.$transaction(async (transaction) => {
      if (createAddressInput.isDefault) {
        await transaction.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        })
      }

      const created = await transaction.address.create({
        data: {
          userId,
          label: createAddressInput.label,
          type: createAddressInput.type,
          isDefault: createAddressInput.isDefault ?? false,
          house_number: createAddressInput.house_number,
          street: createAddressInput.street,
          barangay: createAddressInput.barangay,
          city: createAddressInput.city,
          province: createAddressInput.province,
          region: createAddressInput.region,
          postalCode: createAddressInput.postalCode,
          landmark: createAddressInput.landmark,
          latitude: createAddressInput.latitude,
          longitude: createAddressInput.longitude,
        },
        select: ADDRESS_SELECT,
      })

      if (created.isDefault) {
        await transaction.user.update({
          where: { id: userId },
          data: {
            primaryBarangay: created.barangay,
            primaryCity: created.city,
          },
        })
      }

      return created
    })

    if (createdAddress.isDefault) {
      await this.resyncWorkerZoneIfChanged(
        userId,
        previousUser.isOnline,
        previousUser.primaryCity,
        previousUser.primaryBarangay,
        createdAddress.city,
        createdAddress.barangay,
      )
    }

    return createdAddress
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

    if (isOnline && user.kycStatus !== KycStatus.VERIFIED) {
      throw new ForbiddenException(
        'Complete KYC verification before going online',
      )
    }

    if (isOnline && (!user.primaryCity || !user.primaryBarangay)) {
      throw new BadRequestException(
        'Set a primary city and barangay before going online',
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
    updateAddressInput: UpdateAddressDto,
  ) {
    const previousUser = await this.ensureActiveUser(userId)
    await this.ensureOwnedAddress(userId, addressId)

    const updatedAddress = await this.db.$transaction(async (transaction) => {
      if (updateAddressInput.isDefault) {
        await transaction.address.updateMany({
          where: { userId, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        })
      }

      const updated = await transaction.address.update({
        where: { id: addressId },
        data: {
          ...(updateAddressInput.label !== undefined && {
            label: updateAddressInput.label,
          }),
          ...(updateAddressInput.type !== undefined && {
            type: updateAddressInput.type,
          }),
          ...(updateAddressInput.isDefault !== undefined && {
            isDefault: updateAddressInput.isDefault,
          }),
          ...(updateAddressInput.house_number !== undefined && {
            house_number: updateAddressInput.house_number,
          }),
          ...(updateAddressInput.street !== undefined && {
            street: updateAddressInput.street,
          }),
          ...(updateAddressInput.barangay !== undefined && {
            barangay: updateAddressInput.barangay,
          }),
          ...(updateAddressInput.city !== undefined && {
            city: updateAddressInput.city,
          }),
          ...(updateAddressInput.province !== undefined && {
            province: updateAddressInput.province,
          }),
          ...(updateAddressInput.region !== undefined && {
            region: updateAddressInput.region,
          }),
          ...(updateAddressInput.postalCode !== undefined && {
            postalCode: updateAddressInput.postalCode,
          }),
          ...(updateAddressInput.landmark !== undefined && {
            landmark: updateAddressInput.landmark,
          }),
          ...(updateAddressInput.latitude !== undefined && {
            latitude: updateAddressInput.latitude,
          }),
          ...(updateAddressInput.longitude !== undefined && {
            longitude: updateAddressInput.longitude,
          }),
        },
        select: ADDRESS_SELECT,
      })

      if (updated.isDefault) {
        await transaction.user.update({
          where: { id: userId },
          data: {
            primaryBarangay: updated.barangay,
            primaryCity: updated.city,
          },
        })
      }

      return updated
    })

    if (updatedAddress.isDefault) {
      await this.resyncWorkerZoneIfChanged(
        userId,
        previousUser.isOnline,
        previousUser.primaryCity,
        previousUser.primaryBarangay,
        updatedAddress.city,
        updatedAddress.barangay,
      )
    }

    return updatedAddress
  }

  async updateProfile(userId: string, updateProfileInput: UpdateProfileDto) {
    const previousUser = await this.ensureActiveUser(userId)

    const updatedProfile = await this.db.user.update({
      where: { id: userId },
      data: {
        ...(updateProfileInput.firstName !== undefined && {
          firstName: updateProfileInput.firstName.trim(),
        }),
        ...(updateProfileInput.middleName !== undefined && {
          middleName: updateProfileInput.middleName.trim() || null,
        }),
        ...(updateProfileInput.lastName !== undefined && {
          lastName: updateProfileInput.lastName.trim(),
        }),
        ...(updateProfileInput.suffix !== undefined && {
          suffix: updateProfileInput.suffix.trim() || null,
        }),
        ...(updateProfileInput.primaryBarangay !== undefined && {
          primaryBarangay: updateProfileInput.primaryBarangay.trim(),
        }),
        ...(updateProfileInput.primaryCity !== undefined && {
          primaryCity: updateProfileInput.primaryCity.trim(),
        }),
        ...(updateProfileInput.qrCodeUrl !== undefined && {
          qrCodeUrl: updateProfileInput.qrCodeUrl,
        }),
        ...(updateProfileInput.payoutPhone !== undefined && {
          payoutPhone: updateProfileInput.payoutPhone,
        }),
      },
      select: USER_PROFILE_SELECT,
    })

    await this.resyncWorkerZoneIfChanged(
      userId,
      previousUser.isOnline,
      previousUser.primaryCity,
      previousUser.primaryBarangay,
      updatedProfile.primaryCity,
      updatedProfile.primaryBarangay,
    )

    return updatedProfile
  }

  async deleteAddress(userId: string, addressId: string) {
    const previousUser = await this.ensureActiveUser(userId)
    const ownedAddress = await this.ensureOwnedAddress(userId, addressId)

    const linkedTaskCount = await this.db.task.count({
      where: {
        OR: [{ addressId }, { pickupAddressId: addressId }],
      },
    })

    if (linkedTaskCount > 0) {
      throw new ConflictException(
        'Cannot delete an address linked to existing tasks',
      )
    }

    const nextPrimary = await this.db.$transaction(async (transaction) => {
      await transaction.address.delete({
        where: { id: addressId },
      })

      if (!ownedAddress.isDefault) {
        return null
      }

      const fallbackAddress = await transaction.address.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, city: true, barangay: true },
      })

      if (fallbackAddress) {
        await transaction.address.update({
          where: { id: fallbackAddress.id },
          data: { isDefault: true },
        })
        await transaction.user.update({
          where: { id: userId },
          data: {
            primaryCity: fallbackAddress.city,
            primaryBarangay: fallbackAddress.barangay,
          },
        })
        return {
          city: fallbackAddress.city,
          barangay: fallbackAddress.barangay,
        }
      }

      await transaction.user.update({
        where: { id: userId },
        data: { primaryCity: null, primaryBarangay: null, isOnline: false },
      })
      return { city: null, barangay: null }
    })

    if (nextPrimary) {
      await this.resyncWorkerZoneIfChanged(
        userId,
        previousUser.isOnline,
        previousUser.primaryCity,
        previousUser.primaryBarangay,
        nextPrimary.city,
        nextPrimary.barangay,
      )
    }

    return { deleted: true, id: addressId }
  }

  private async resyncWorkerZoneIfChanged(
    userId: string,
    isOnline: boolean,
    previousCity?: string | null,
    previousBarangay?: string | null,
    nextCity?: string | null,
    nextBarangay?: string | null,
  ) {
    if (!isOnline) {
      return
    }

    const zoneChanged =
      previousCity !== nextCity || previousBarangay !== nextBarangay
    if (!zoneChanged) {
      return
    }

    if (previousCity && previousBarangay) {
      await this.eventsGateway.syncWorkerZone(
        userId,
        false,
        previousCity,
        previousBarangay,
      )
    }

    if (nextCity && nextBarangay) {
      await this.eventsGateway.syncWorkerZone(
        userId,
        true,
        nextCity,
        nextBarangay,
      )
    }
  }

  private async ensureActiveUser(userId: string) {
    const user = await this.db.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        roles: true,
        activeRole: true,
        kycStatus: true,
        isOnline: true,
        primaryCity: true,
        primaryBarangay: true,
      },
    })

    if (!user) {
      throw new NotFoundException('User not found')
    }

    return user
  }

  private async ensureOwnedAddress(userId: string, addressId: string) {
    const address = await this.db.address.findFirst({
      where: { id: addressId, userId },
      select: { id: true, isDefault: true },
    })

    if (!address) {
      throw new NotFoundException('Address not found')
    }

    return address
  }
}
