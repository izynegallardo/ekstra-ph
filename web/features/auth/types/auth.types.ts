export type UserRole = 'CUSTOMER' | 'WORKER' | 'ADMIN'
export type KycStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED'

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
  barangay: string
  city: string
  isOnline: boolean
}