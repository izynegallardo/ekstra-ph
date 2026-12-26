'use client'

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { findCurrentUser, logoutAccount } from '@/features/auth/api/auth.api'
import type { AuthenticatedUser } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/api-client'
import { useQueryClient } from '@tanstack/react-query'

function isUnauthorizedError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.statusCode === 401 || error.statusCode === 403)
  )
}

interface AuthContextValue {
  currentUser: AuthenticatedUser | null
  accessToken: string | null
  isLoading: boolean
  setSession: (
    nextAccessToken: string,
    authenticatedUser?: AuthenticatedUser,
  ) => Promise<void>
  refreshCurrentUser: () => Promise<void>
  clearSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export default function AuthProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const queryClient = useQueryClient()

  const clearSession = useCallback(async () => {
    try {
      await logoutAccount()
    } catch {
      // Ignore network errors on logout and always clear local session state
    } finally {
      setAccessToken(null)
      setCurrentUser(null)
      queryClient.clear()
    }
  }, [queryClient])

  const setSession = useCallback(
    async (nextAccessToken: string, authenticatedUser?: AuthenticatedUser) => {
      const resolvedUser =
        authenticatedUser ?? (await findCurrentUser(nextAccessToken))

      queryClient.clear()
      setAccessToken(nextAccessToken)
      setCurrentUser(resolvedUser)
    },
    [queryClient],
  )

  const refreshCurrentUser = useCallback(async () => {
    try {
      const fetchedUser = await findCurrentUser(accessToken)
      setCurrentUser(fetchedUser)
    } catch (error) {
      if (isUnauthorizedError(error)) {
        setAccessToken(null)
        setCurrentUser(null)
        queryClient.clear()
      }
    }
  }, [accessToken, queryClient])

  useEffect(() => {
    let isMounted = true

    async function hydrateSession() {
      try {
        const fetchedUser = await findCurrentUser()
        if (isMounted) {
          setCurrentUser(fetchedUser)
        }
      } catch (error) {
        if (isUnauthorizedError(error) && isMounted) {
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
