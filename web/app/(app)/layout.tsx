import React from 'react'
import AppHeader from '@/components/layout/app-header'
import MobileBottomNavigation from '@/components/layout/mobile-bottom-navigation'

export default function AuthenticatedAppLayout({ children }: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 md:pb-8">
        {children}
      </main>
      <MobileBottomNavigation />
    </div>
  )
}