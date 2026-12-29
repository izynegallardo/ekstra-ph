import type { KycStatus, UserAddress } from '@/features/auth/types/auth.types'

export type TaskStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'PURCHASING'
  | 'IN_TRANSIT'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'NO_SHOW'
  | 'CANCELLED'
  | 'DISPUTED'

export type ApplicationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN'

export type PabiliFundingMethod = 'WORKER_ABONO' | 'MERCHANT_DIRECT_QR'

export type TaskPaymentMethod = 'COD' | 'DIRECT_QR' | 'IN_APP_WALLET'

export type FailureReason =
  | 'EXPIRED'
  | 'CUSTOMER_CANCELLED'
  | 'WORKER_CANCELLED'
  | 'WORKER_TIMEOUT'
  | 'WORKER_LATE_GHOSTED'
  | 'ITEM_UNAVAILABLE'
  | 'WRONG_OR_DAMAGED_ITEM'
  | 'CUSTOMER_NO_SHOW'
  | 'CUSTOMER_REFUSED_PAY'
  | 'OTHER'

export interface TaskCategory {
  id: string
  slug: string
  label: string
  description?: string | null
  icon?: string | null
  isActive?: boolean
  sortOrder?: number
}

export interface TaskParticipant {
  id: string
  firstName: string
  middleName: string | null
  lastName: string
  suffix: string | null
  ratingAvg: number
  ratingCount: number
  kycStatus: KycStatus
  qrCodeUrl?: string | null
  payoutPhone?: string | null
}

export interface TaskApplication {
  id: string
  taskId: string
  workerId: string
  status: ApplicationStatus
  note: string | null
  createdAt: string
  worker?: TaskParticipant
}

export interface TaskAddressInput {
  label?: string
  type?: 'HOME' | 'WORK' | 'STORE' | 'OTHER'
  saveToFavorites?: boolean
  house_number?: string
  street?: string
  barangay: string
  city: string
  province?: string
  landmark?: string
  latitude: number
  longitude: number
}

export interface Task {
  id: string
  title: string
  description: string
  categoryId: string
  category: TaskCategory
  status: TaskStatus
  budgetCentavos: number
  itemBudgetCentavos: number | null
  pabiliFundingMethod: PabiliFundingMethod | null
  paymentMethod: string | null
  photoUrls: string[]
  expiresAt: string | null
  assignedAt: string | null
  completedAt: string | null
  handoffPin?: string | null
  receiptUrl?: string | null
  deliveryProofUrl?: string | null
  failureReason?: FailureReason | null
  failureNote?: string | null
  distanceMeters?: number | null
  createdAt: string
  updatedAt: string
  customerId: string
  customer: TaskParticipant
  workerId: string | null
  worker: TaskParticipant | null
  address: UserAddress | null
  pickupAddress: UserAddress | null
  applications?: TaskApplication[]
}

export interface CreateTaskPayload {
  title: string
  description: string
  categoryId: string
  budgetCentavos: number
  itemBudgetCentavos?: number
  pabiliFundingMethod?: PabiliFundingMethod
  paymentMethod?: TaskPaymentMethod
  addressId?: string
  address?: TaskAddressInput
  pickupAddressId?: string
  pickupAddress?: TaskAddressInput
  photoUrls?: string[]
  expiresInMinutes?: number
}

export interface TaskFeedQuery {
  city?: string
  barangay?: string
  categoryId?: string
  latitude?: number
  longitude?: number
  radiusMeters?: number
  limit?: number
}

export interface ApplyTaskPayload {
  note?: string
}

export interface AcceptTaskPayload {
  applicationId?: string
}

export interface TransitionTaskPayload {
  status: TaskStatus
  receiptUrl?: string
  latitude?: number
  longitude?: number
  handoffPin?: string
  deliveryProofUrl?: string
  failureReason?: FailureReason
  failureNote?: string
  failureProofUrl?: string
}
