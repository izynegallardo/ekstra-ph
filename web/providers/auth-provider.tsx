'use client'

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { findCurrentUser } from '@/features/auth/api/auth.api'
import type { AuthenticatedUser } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/api-client'
import { useQueryClient } from '@tanstack/react-query'

const ACCESS_TOKEN_COOKIE_NAME = 'ekstra_access_token'
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7 // 7 days

function getSecureCookieAttribute(): string {
  if (typeof window === 'undefined') return ''
  return window.location.protocol === 'https:' ? '; Secure' : ''
}

function isUnauthorizedError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.statusCode === 401 || error.statusCode === 403)
  )
}

function readAccessTokenCookie(): string | null {
  if (typeof document === 'undefined') return null
  const matchingCookie = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${ACCESS_TOKEN_COOKIE_NAME}=`))

  return matchingCookie
    ? decodeURIComponent(
        matchingCookie.slice(ACCESS_TOKEN_COOKIE_NAME.length + 1),
      )
    : null
}

function writeAccessTokenCookie(accessToken: string): void {
  document.cookie = `${ACCESS_TOKEN_COOKIE_NAME}=${encodeURIComponent(accessToken)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${getSecureCookieAttribute()}`
}

function clearAccessTokenCookie(): void {
  document.cookie = `${ACCESS_TOKEN_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax${getSecureCookieAttribute()}`
}

interface AuthContextValue {
  currentUser: AuthenticatedUser | null
  accessToken: string | null
  isLoading: boolean
  setSession: (nextAccessToken: string, authenticatedUser?: AuthenticatedUser) => Promise<void>
  refreshCurrentUser: () => Promise<void>
  clearSession: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const queryClient = useQueryClient()

  const clearSession = useCallback(() => {
    clearAccessTokenCookie()
    setAccessToken(null)
    setCurrentUser(null)
    queryClient.clear()
  }, [queryClient])

  const setSession = useCallback(
    async (nextAccessToken: string, authenticatedUser?: AuthenticatedUser) => {
      const resolvedUser =
        authenticatedUser ?? (await findCurrentUser(nextAccessToken))

      queryClient.clear()
      writeAccessTokenCookie(nextAccessToken)
      setAccessToken(nextAccessToken)
      setCurrentUser(resolvedUser)
    },
    [queryClient],
  )

  const refreshCurrentUser = useCallback(async () => {
    if (!accessToken) return
    try {
      const fetchedUser = await findCurrentUser(accessToken)
      setCurrentUser(fetchedUser)
    } catch (error) {
      if (isUnauthorizedError(error)) {
        clearSession()
      }
    }
  }, [accessToken, clearSession])

  useEffect(() => {
    let isMounted = true

    async function hydrateSession() {
      const storedToken = readAccessTokenCookie()
      if (!storedToken) {
        if (isMounted) setIsLoading(false)
        return
      }

      try {
        const fetchedUser = await findCurrentUser(storedToken)
        if (isMounted) {
          setAccessToken(storedToken)
          setCurrentUser(fetchedUser)
        }
      } catch (error) {
        if (isUnauthorizedError(error)) {
          clearAccessTokenCookie()
          if (isMounted) {
            setAccessToken(null)
            setCurrentUser(null)
          }
        } else if (isMounted) {
          setAccessToken(storedToken)
        }
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    void hydrateSession()

    return () => {
      isMounted = false
    }
  }, [])

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      currentUser,
      accessToken,
      isLoading,
      setSession,
      refreshCurrentUser,
      clearSession,
    }),
    [
      currentUser,
      accessToken,
      isLoading,
      setSession,
      refreshCurrentUser,
      clearSession,
    ],
  )

  return <AuthContext value={contextValue}>{children}</AuthContext>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}