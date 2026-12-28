'use client'

import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Power } from 'lucide-react'
import { updateUserOnlineStatus } from '@/features/users/api/users.api'
import { ApiError } from '@/lib/api-client'
import { useAuth } from '@/providers/auth-provider'
import { Button } from '@/components/ui/button'

export default function GoOnlineToggle() {
  const { currentUser, accessToken, refreshCurrentUser } = useAuth()

  const isCurrentlyOnline = Boolean(currentUser?.isOnline)

  const onlineStatusMutation = useMutation({
    mutationFn: (nextOnlineState: boolean) => updateUserOnlineStatus(nextOnlineState, accessToken),
    onSuccess: async (_updatedUser, nextOnlineState) => {
      await refreshCurrentUser()
      toast.success(
        nextOnlineState
          ? 'You are now online and visible for nearby tasks'
          : 'You are now offline',
      )
    },
    onError: (error) => {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Unable to update online status.'
      toast.error(message)
    },
  })

  if (!currentUser) return null

  return (
    <Button
      type="button"
      disabled={onlineStatusMutation.isPending}
      onClick={() => onlineStatusMutation.mutate(!isCurrentlyOnline)}
      variant={isCurrentlyOnline ? 'default' : 'outline'}
      className={
        isCurrentlyOnline
          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
          : ''
      }
    >
      <Power className="mr-2 h-4 w-4" />
      {onlineStatusMutation.isPending
        ? 'Updating...'
        : isCurrentlyOnline
          ? 'Online — Go Offline'
          : 'Offline — Go Online'}
    </Button>
  )
}