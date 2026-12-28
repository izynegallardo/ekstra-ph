'use client'

import Link from 'next/link'
import { Briefcase, PlusCircle, ShieldAlert } from 'lucide-react'
import GoOnlineToggle from '@/features/users/components/go-online-toggle'
import { useAuth } from '@/providers/auth-provider'
import { buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export default function DashboardView() {
  const { currentUser, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-neutral-200" />
        <div className="h-32 animate-pulse rounded-2xl bg-neutral-200" />
      </div>
    )
  }

  if (!currentUser) {
    return null
  }

  const isWorkerMode = currentUser.activeRole === 'WORKER'
  const needsVerification = currentUser.kycStatus !== 'VERIFIED'

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
            Kamusta, {currentUser.firstName}!
          </h1>
          {/* <p className="text-sm text-neutral-600">
            {isWorkerMode
              ? 'Ka-Ekstra mode — go online to receive nearby tasks.'
              : 'Nagpapa-Ekstra mode — post an errand and get help fast.'}
          </p> */}
        </div>

        {isWorkerMode ? (
          <GoOnlineToggle />
        ) : (
          <Link
            href="/tasks/new"
            className={buttonVariants({
              className: 'bg-emerald-600 hover:bg-emerald-700',
            })}
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            Post a Task
          </Link>
        )}
      </section>

      {isWorkerMode && needsVerification ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base text-amber-900">
              <ShieldAlert className="h-5 w-5" />
              Complete your verification
            </CardTitle>
            <CardDescription className="text-amber-800">
              Upload a valid government ID and selfie to build trust and accept
              tasks faster.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/profile/verification"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Verify now
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {isWorkerMode ? 'Nearby Open Tasks' : 'Your Active Tasks'}
            </CardTitle>
            <CardDescription>
              {isWorkerMode
                ? 'Browse ready-to-do jobs in your barangay.'
                : 'Track posted tasks, applicants, and live status.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/tasks"
              className={buttonVariants({
                variant: 'outline',
                className: 'w-full',
              })}
            >
              <Briefcase className="mr-2 h-4 w-4" />
              {isWorkerMode ? 'Browse Task Feed' : 'View My Tasks'}
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Account Overview</CardTitle>
            <CardDescription>
              Active role: <strong>{currentUser.activeRole}</strong> · KYC:{' '}
              <strong>{currentUser.kycStatus}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/profile"
              className={buttonVariants({
                variant: 'outline',
                className: 'w-full',
              })}
            >
              Manage Profile &amp; Payout QR
            </Link>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
