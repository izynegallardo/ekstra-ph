import React from 'react'
import type { Metadata } from 'next'
import RegisterForm from '@/features/auth/components/register-form'

export const metadata: Metadata = {
  title: 'Create account | Ekstra',
  description:
    'Join Ekstra as a Nagpapa-Ekstra or Ka-Ekstra in your barangay.',
}

export default function RegisterPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-neutral-900">
          Create your account
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Connect with neighbors in your barangay in minutes.
        </p>
      </div>

      <RegisterForm />
    </div>
  )
}
