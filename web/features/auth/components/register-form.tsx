'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { createAccount } from '@/features/auth/api/auth.api'
import type {
  CreateAccountPayload,
  SelfAssignableRole,
} from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/api-client'
import { useAuth } from '@/providers/auth-provider'

const PHILIPPINE_MOBILE_REGEX = /^(\+63|0)9\d{9}$/

export default function RegisterForm() {
  const router = useRouter()
  const { setSession } = useAuth()

  const [firstName, setFirstName] = useState('')
  const [middleName, setMiddleName] = useState('')
  const [lastName, setLastName] = useState('')
  const [suffix, setSuffix] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [barangay, setBarangay] = useState('')
  const [city, setCity] = useState('')
  const [province, setProvince] = useState('')
  const [selectedRoles, setSelectedRoles] = useState<SelfAssignableRole[]>([
    'CUSTOMER',
  ])
  const [validationError, setValidationError] = useState<string | null>(null)

  const registerMutation = useMutation({
    mutationFn: createAccount,
    onSuccess: async (response) => {
      await setSession(response.accessToken, response.user)
      router.replace('/dashboard')
    },
  })

  function toggleRole(role: SelfAssignableRole) {
    setSelectedRoles((previousRoles) => {
      if (previousRoles.includes(role)) {
        return previousRoles.length > 1
          ? previousRoles.filter((existingRole) => existingRole !== role)
          : previousRoles
      }
      return [...previousRoles, role]
    })
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidationError(null)

    const trimmedFirstName = firstName.trim()
    const trimmedLastName = lastName.trim()
    const trimmedPhone = phone.trim()
    const trimmedEmail = email.trim()
    const trimmedBarangay = barangay.trim()
    const trimmedCity = city.trim()

    if (!trimmedFirstName || !trimmedLastName) {
      setValidationError('First name and last name are required.')
      return
    }

    if (!PHILIPPINE_MOBILE_REGEX.test(trimmedPhone)) {
      setValidationError(
        'Enter a valid Philippine mobile number (e.g. 09171234567 or +639171234567).',
      )
      return
    }

    if (password.length < 8) {
      setValidationError('Password must be at least 8 characters long.')
      return
    }

    if (password !== confirmPassword) {
      setValidationError('Passwords do not match.')
      return
    }

    if (!trimmedBarangay || !trimmedCity) {
      setValidationError('Barangay and city or municipality are required.')
      return
    }

    const payload: CreateAccountPayload = {
      firstName: trimmedFirstName,
      lastName: trimmedLastName,
      phone: trimmedPhone,
      password,
      barangay: trimmedBarangay,
      city: trimmedCity,
      roles: selectedRoles,
      ...(middleName.trim() ? { middleName: middleName.trim() } : {}),
      ...(suffix.trim() ? { suffix: suffix.trim() } : {}),
      ...(trimmedEmail ? { email: trimmedEmail } : {}),
      ...(province.trim() ? { province: province.trim() } : {}),
    }

    registerMutation.mutate(payload)
  }

  const errorMessage =
    validationError ??
    (registerMutation.error instanceof ApiError
      ? registerMutation.error.message
      : registerMutation.error
        ? 'Unable to create your account right now. Please try again.'
        : null)

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-neutral-800">
          How will you use Ekstra?
        </legend>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => toggleRole('CUSTOMER')}
            aria-pressed={selectedRoles.includes('CUSTOMER')}
            className={`rounded-xl border px-3 py-2.5 text-left text-sm transition ${
              selectedRoles.includes('CUSTOMER')
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400'
            }`}
          >
            <span className="block font-semibold">Nagpapa-Ekstra</span>
            <span className="block text-xs text-neutral-600">
              Post tasks &amp; hire help
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleRole('WORKER')}
            aria-pressed={selectedRoles.includes('WORKER')}
            className={`rounded-xl border px-3 py-2.5 text-left text-sm transition ${
              selectedRoles.includes('WORKER')
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400'
            }`}
          >
            <span className="block font-semibold">Ka-Ekstra</span>
            <span className="block text-xs text-neutral-600">
              Accept nearby jobs
            </span>
          </button>
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="firstName"
            className="block text-sm font-medium text-neutral-800"
          >
            First name *
          </label>
          <input
            id="firstName"
            name="firstName"
            type="text"
            autoComplete="given-name"
            required
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            placeholder="Juan"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="lastName"
            className="block text-sm font-medium text-neutral-800"
          >
            Last name *
          </label>
          <input
            id="lastName"
            name="lastName"
            type="text"
            autoComplete="family-name"
            required
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            placeholder="Dela Cruz"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="middleName"
            className="block text-sm font-medium text-neutral-800"
          >
            Middle name
          </label>
          <input
            id="middleName"
            name="middleName"
            type="text"
            autoComplete="additional-name"
            value={middleName}
            onChange={(event) => setMiddleName(event.target.value)}
            placeholder="Optional"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="suffix"
            className="block text-sm font-medium text-neutral-800"
          >
            Suffix
          </label>
          <input
            id="suffix"
            name="suffix"
            type="text"
            value={suffix}
            onChange={(event) => setSuffix(event.target.value)}
            placeholder="Jr., Sr., III"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="phone"
          className="block text-sm font-medium text-neutral-800"
        >
          Philippine mobile number *
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          required
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="09171234567"
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-sm font-medium text-neutral-800"
        >
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Optional (e.g. juan@example.com)"
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="barangay"
            className="block text-sm font-medium text-neutral-800"
          >
            Barangay *
          </label>
          <input
            id="barangay"
            name="barangay"
            type="text"
            required
            value={barangay}
            onChange={(event) => setBarangay(event.target.value)}
            placeholder="Barangay Poblacion"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="city"
            className="block text-sm font-medium text-neutral-800"
          >
            City / Municipality *
          </label>
          <input
            id="city"
            name="city"
            type="text"
            required
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Malolos"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="province"
          className="block text-sm font-medium text-neutral-800"
        >
          Province
        </label>
        <input
          id="province"
          name="province"
          type="text"
          value={province}
          onChange={(event) => setProvince(event.target.value)}
          placeholder="Optional (e.g. Bulacan)"
          className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-neutral-800"
          >
            Password *
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="confirmPassword"
            className="block text-sm font-medium text-neutral-800"
          >
            Confirm password *
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Re-enter password"
            className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={registerMutation.isPending}
        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {registerMutation.isPending ? 'Creating account...' : 'Create account'}
      </button>

      <p className="text-center text-sm text-neutral-600">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-semibold text-emerald-700 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </form>
  )
}
