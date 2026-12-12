export type UserRole = 'CUSTOMER' | 'WORKER' | 'ADMIN'
export type KycStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED'

export interface AuthenticatedUser {
  id: string
  fullName: string
  phone: string
  email: string | null
  roles: UserRole[]
  activeRole: UserRole
  kycStatus: KycStatus
  barangay: string
  city: string
  isOnline: boolean
}