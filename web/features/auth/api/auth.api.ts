import { apiRequest } from '@/lib/api-client'
import type {
  AuthenticatedUser,
  AuthResponse,
  CreateAccountPayload,
  LoginAccountPayload,
} from '../types/auth.types'

export function createAccount(payload: CreateAccountPayload) {
  return apiRequest<AuthResponse>('/auth', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function findCurrentUser(accessToken?: string | null) {
  return apiRequest<AuthenticatedUser>('/auth/me', {
    method: 'GET',
    accessToken,
  })
}

export function loginAccount(payload: LoginAccountPayload) {
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function logoutAccount() {
  return apiRequest<void>('/auth/logout', {
    method: 'POST',
  })
}
