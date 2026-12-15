import { Prisma } from '@prisma/client'
import { ADDRESS_SELECT } from './address.select.js'

export const USER_NAME_SELECT = {
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
} satisfies Prisma.UserSelect

export const USER_PROFILE_SELECT = {
  id: true,
  ...USER_NAME_SELECT,
  phone: true,
  email: true,
  roles: true,
  activeRole: true,
  kycStatus: true,
  govIdUrl: true,
  selfieUrl: true,
  qrCodeUrl: true,
  payoutPhone: true,
  primaryBarangay: true,
  primaryCity: true,
  isOnline: true,
  ratingAvg: true,
  ratingCount: true,
  strikeCount: true,
  codBlocked: true,
  abonoLimitCentavos: true,
  createdAt: true,
  updatedAt: true,
  addresses: {
    select: ADDRESS_SELECT,
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  },
} satisfies Prisma.UserSelect
