import React, { Suspense } from 'react'
import type { Metadata } from 'next'
import LoginForm from '@/features/auth/components/login-form'

export const metadata: Metadata = {
  title: 'Sign in | Ekstra',
  description: 'Sign in to your Ekstra account to post tasks or earn nearby.',
}

export default function LoginPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900">Welcome back</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Sign in with your mobile number or email.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="py-6 text-center text-sm text-neutral-500">
            Loading sign-in form...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  )
}
