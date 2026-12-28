'use client'

import Link from 'next/link'
import { Settings } from 'lucide-react'
import RoleSwitcher from '@/features/users/components/role-switcher'
import { useAuth } from '@/providers/auth-provider'
import { buttonVariants } from '@/components/ui/button'

export default function AppHeader() {
  const { currentUser } = useAuth()

  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link
          href="/dashboard"
          className="text-lg font-bold tracking-tight text-emerald-700"
        >
          Ekstra
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <RoleSwitcher />

          {currentUser ? (
            <span className="hidden text-sm font-medium text-neutral-700 sm:inline">
              {currentUser.firstName}
            </span>
          ) : null}

          <Link
            href="/settings"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            aria-label="Settings"
          >
            <Settings className="h-4 w-4" />
            <span className="ml-1.5 hidden sm:inline">Settings</span>
          </Link>
        </div>
      </div>
    </header>
  )
}
