'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import RoleSwitcher from '@/features/users/components/role-switcher'
import { useAuth } from '@/providers/auth-provider'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export default function SettingsView() {
  const router = useRouter()
  const { currentUser, isLoading, clearSession } = useAuth()
  const [isSigningOut, setIsSigningOut] = useState(false)

  async function handleLogout() {
    setIsSigningOut(true)
    try {
      await clearSession()
      router.replace('/login')
    } finally {
      setIsSigningOut(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-neutral-200" />
        <div className="h-32 animate-pulse rounded-2xl bg-neutral-200" />
      </div>
    )
  }

  if (!currentUser) {
    return null
  }

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Manage your account preferences and session.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Active Role</CardTitle>
          <CardDescription>
            Switch between <strong>Customer</strong> (Nagpapa-Ekstra) and{' '}
            <strong>Worker</strong> (Ka-Ekstra) mode.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RoleSwitcher />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account Session</CardTitle>
          <CardDescription>
            Signed in as <strong>{currentUser.firstName}</strong>. Sign out of
            your Ekstra account on this device.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            onClick={handleLogout}
            disabled={isSigningOut}
          >
            <LogOut className="mr-2 h-4 w-4" />
            {isSigningOut ? 'Signing out...' : 'Sign out'}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
