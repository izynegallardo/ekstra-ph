import { apiRequest } from '@/lib/api-client'
import type { AuthenticatedUser, SelfAssignableRole } from '@/features/auth/types/auth.types'

export function findUserProfile(accessToken?: string | null) {
  return apiRequest<AuthenticatedUser>('/users/me', {
    method: 'GET',
    accessToken,
  })
}

export function updateUserRole(role: SelfAssignableRole, accessToken?: string | null) {
  return apiRequest<AuthenticatedUser>('/users/me/role', {
    method: 'PATCH',
    body: JSON.stringify({ role }),
    accessToken,
  })
}

export function updateUserOnlineStatus(isOnline: boolean, accessToken?: string | null) {
  return apiRequest<AuthenticatedUser>('/users/me/online', {
    method: 'PATCH',
    body: JSON.stringify({ isOnline }),
    accessToken,
  })
}