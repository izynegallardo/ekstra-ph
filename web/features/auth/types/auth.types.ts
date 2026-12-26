export type UserRole = 'CUSTOMER' | 'WORKER' | 'ADMIN'
export type SelfAssignableRole = 'CUSTOMER' | 'WORKER'
export type KycStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED'

export interface UserAddress {
  id: string
  house_number: string | null
  street: string | null
  barangay: string
  city: string
  province: string | null
  latitude: number | null
  longitude: number | null
  isDefault: boolean
}

export interface AuthenticatedUser {
  id: string
  firstName: string
  middleName: string | null
  lastName: string
  suffix: string | null
  phone: string
  email: string | null
  roles: UserRole[]
  activeRole: UserRole
  kycStatus: KycStatus
  primaryBarangay?: string
  primaryCity?: string
  isOnline?: boolean
  ratingAvg?: number
  ratingCount?: number
  addresses?: UserAddress[]
}

export interface CreateAccountPayload {
  firstName: string
  middleName?: string
  lastName: string
  suffix?: string
  phone: string
  email?: string
  password: string
  house_number?: string
  street?: string
  barangay: string
  city: string
  province?: string
  latitude?: number
  longitude?: number
  roles?: SelfAssignableRole[]
}

export interface LoginAccountPayload {
  identifier: string
  password: string
}

export interface AuthResponse {
  user: AuthenticatedUser
  accessToken: string
}
