'use client'

import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { updateUserRole } from '@/features/users/api/users.api'
import type { SelfAssignableRole } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/api-client'
import { useAuth } from '@/providers/auth-provider'

export default function RoleSwitcher() {
  const { currentUser, accessToken, refreshCurrentUser } = useAuth()

  const roleMutation = useMutation({
    mutationFn: (nextRole: SelfAssignableRole) => updateUserRole(nextRole, accessToken),
    onSuccess: async (_updatedUser, nextRole) => {
      await refreshCurrentUser()
      toast.success(
        nextRole === 'WORKER'
          ? 'Switched to (Worker) account'
          : 'Switched to (Customer) account',
      )
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Unable to switch role right now.'
      toast.error(message)
    },
  })

  if (!currentUser) return null

  const activeRole = currentUser.activeRole

  function handleSelectRole(targetRole: SelfAssignableRole) {
    if (activeRole === targetRole || roleMutation.isPending) return
    roleMutation.mutate(targetRole)
  }

  return (
    <div
      role="group"
      aria-label="Switch active role"
      className="inline-flex rounded-xl border border-neutral-200 bg-neutral-100 p-1 text-xs font-medium"
    >
      <button
        type="button"
        disabled={roleMutation.isPending}
        onClick={() => handleSelectRole('CUSTOMER')}
        className={`rounded-lg px-2.5 py-1.5 transition ${activeRole === 'CUSTOMER'
          ? 'bg-white text-emerald-700 shadow-xs'
          : 'text-neutral-600 hover:text-neutral-900'
          }`}
      >
        Customer
      </button>
      <button
        type="button"
        disabled={roleMutation.isPending}
        onClick={() => handleSelectRole('WORKER')}
        className={`rounded-lg px-2.5 py-1.5 transition ${activeRole === 'WORKER'
          ? 'bg-white text-emerald-700 shadow-xs'
          : 'text-neutral-600 hover:text-neutral-900'
          }`}
      >
        Worker
      </button>
    </div>
  )
}