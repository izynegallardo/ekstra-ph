import { apiRequest } from '@/lib/api-client'
import type { AuthenticatedUser } from '../types/auth.types'

export function findCurrentUser(accessToken: string) {
  return apiRequest<AuthenticatedUser>('/auth/me', {
    method: 'GET',
    accessToken,
  })
}