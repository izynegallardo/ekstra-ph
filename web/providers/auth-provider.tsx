'use client'

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { findCurrentUser } from '@/features/auth/api/auth.api'
import type { AuthenticatedUser } from '@/features/auth/types/auth.types'
import { useQueryClient } from '@tanstack/react-query'

const ACCESS_TOKEN_COOKIE_NAME = 'ekstra_access_token'
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7 // 7 days

function readAccessTokenCookie(): string | null {
  if (typeof document === 'undefined') return null
  const matchingCookie = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${ACCESS_TOKEN_COOKIE_NAME}=`))

  return matchingCookie ? decodeURIComponent(matchingCookie.split('=')[1]) : null
}

function writeAccessTokenCookie(accessToken: string): void {
  document.cookie = `${ACCESS_TOKEN_COOKIE_NAME}=${encodeURIComponent(accessToken)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`
}

function clearAccessTokenCookie(): void {
  document.cookie = `${ACCESS_TOKEN_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`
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
  }, [])

  const setSession = useCallback(
    async (nextAccessToken: string, authenticatedUser?: AuthenticatedUser) => {
      writeAccessTokenCookie(nextAccessToken)
      setAccessToken(nextAccessToken)

      if (authenticatedUser) {
        setCurrentUser(authenticatedUser)
        return
      }

      const fetchedUser = await findCurrentUser(nextAccessToken)
      setCurrentUser(fetchedUser)
    }, []
  )

  const refreshCurrentUser = useCallback(async () => {
    if (!accessToken) return
    try {
      const fetchedUser = await findCurrentUser(accessToken)
      setCurrentUser(fetchedUser)
    } catch {
      clearSession()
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
      } catch {
        clearAccessTokenCookie()
        if (isMounted) {
          setAccessToken(null)
          setCurrentUser(null)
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

  return (
    <AuthContext
      value={{
        currentUser,
        accessToken,
        isLoading,
        setSession,
        refreshCurrentUser,
        clearSession,
      }}
    >
      {children}
    </AuthContext>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}