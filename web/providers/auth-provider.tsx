'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { usePathname } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { findCurrentUser, logoutAccount } from '@/features/auth/api/auth.api'
import type { AuthenticatedUser } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/api-client'

const AUTH_ROUTES = ['/login', '/register']
const CURRENT_USER_QUERY_KEY = ['auth', 'me'] as const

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
  const pathname = usePathname()
  const isAuthRoute = AUTH_ROUTES.some((authRoute) =>
    pathname.startsWith(authRoute),
  )

  const [accessToken, setAccessToken] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const currentUserQuery = useQuery<AuthenticatedUser | null>({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: () => findCurrentUser(accessToken),
    enabled: !isAuthRoute,
    retry: false,
  })

  const clearSession = useCallback(async () => {
    try {
      await logoutAccount()
    } catch {
      // Ignore network errors on logout and always clear local session state
    } finally {
      setAccessToken(null)
      queryClient.clear()
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null)
    }
  }, [queryClient])

  const setSession = useCallback(
    async (nextAccessToken: string, authenticatedUser?: AuthenticatedUser) => {
      const resolvedUser =
        authenticatedUser ?? (await findCurrentUser(nextAccessToken))

      queryClient.clear()
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, resolvedUser)
      setAccessToken(nextAccessToken)
    },
    [queryClient],
  )

  const refreshCurrentUser = useCallback(async () => {
    try {
      const fetchedUser = await findCurrentUser(accessToken)
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, fetchedUser)
    } catch (error) {
      if (isUnauthorizedError(error)) {
        setAccessToken(null)
        queryClient.clear()
        queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null)
      }
    }
  }, [accessToken, queryClient])

  const currentUser = currentUserQuery.data ?? null
  const resolvedAccessToken = isUnauthorizedError(currentUserQuery.error)
    ? null
    : accessToken
  const isLoading = !isAuthRoute && currentUserQuery.isPending

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      currentUser,
      accessToken: resolvedAccessToken,
      isLoading,
      setSession,
      refreshCurrentUser,
      clearSession,
    }),
    [
      currentUser,
      resolvedAccessToken,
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
