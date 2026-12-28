'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createAccount } from '@/features/auth/api/auth.api'
import type {
  CreateAccountPayload,
  SelfAssignableRole,
} from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/api-client'
import {
  useBarangaysByCity,
  useCitiesByProvince,
  useProvinces,
} from '@/features/locations/hooks/use-locations'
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
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('')
  const [selectedCityCode, setSelectedCityCode] = useState('')
  const [selectedBarangayCode, setSelectedBarangayCode] = useState('')
  const [selectedRoles, setSelectedRoles] = useState<SelfAssignableRole[]>([
    'CUSTOMER',
  ])
  const [validationError, setValidationError] = useState<string | null>(null)

  const provincesQuery = useProvinces()
  const citiesQuery = useCitiesByProvince(selectedProvinceCode)
  const barangaysQuery = useBarangaysByCity(selectedCityCode)

  const selectedProvince = provincesQuery.data?.find(
    (province) => province.code === selectedProvinceCode,
  )
  const selectedCity = citiesQuery.data?.find(
    (city) => city.code === selectedCityCode,
  )
  const selectedBarangay = barangaysQuery.data?.find(
    (barangay) => barangay.code === selectedBarangayCode,
  )

  function handleProvinceChange(nextProvinceCode: string | null) {
    setSelectedProvinceCode(nextProvinceCode ?? '')
    setSelectedCityCode('')
    setSelectedBarangayCode('')
  }

  function handleCityChange(nextCityCode: string | null) {
    setSelectedCityCode(nextCityCode ?? '')
    setSelectedBarangayCode('')
  }

  const registerMutation = useMutation({
    mutationFn: createAccount,
    onSuccess: async (response) => {
      await setSession(response.accessToken, response.user)
      toast.success('Account created! Welcome to Ekstra.')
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

    if (!selectedProvince || !selectedCity || !selectedBarangay) {
      setValidationError(
        'Province, city or municipality, and barangay are required.',
      )
      return
    }

    const payload: CreateAccountPayload = {
      firstName: trimmedFirstName,
      lastName: trimmedLastName,
      phone: trimmedPhone,
      password,
      barangay: selectedBarangay.name,
      city: selectedCity.name,
      roles: selectedRoles,
      ...(middleName.trim() ? { middleName: middleName.trim() } : {}),
      ...(suffix.trim() ? { suffix: suffix.trim() } : {}),
      ...(trimmedEmail ? { email: trimmedEmail } : {}),
      ...(!selectedProvince.isNcr ? { province: selectedProvince.name } : {}),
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

  const provincePlaceholder = provincesQuery.isLoading
    ? 'Loading provinces...'
    : provincesQuery.isError
      ? 'Unable to load provinces'
      : 'Select province'

  const cityPlaceholder = !selectedProvinceCode
    ? 'Select province first'
    : citiesQuery.isLoading
      ? 'Loading cities...'
      : citiesQuery.isError
        ? 'Unable to load cities'
        : 'Select city / municipality'

  const barangayPlaceholder = !selectedCityCode
    ? 'Select city first'
    : barangaysQuery.isLoading
      ? 'Loading barangays...'
      : barangaysQuery.isError
        ? 'Unable to load barangays'
        : 'Select barangay'

  return (
    <form onSubmit={handleSubmit} className='space-y-4' noValidate>
      {errorMessage ? (
        <div
          role='alert'
          className='rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive'
        >
          {errorMessage}
        </div>
      ) : null}

      <fieldset className='space-y-2'>
        <legend className='text-sm font-medium text-foreground'>
          How will you use Ekstra?
        </legend>
        <div className='grid grid-cols-2 gap-2.5'>
          <Button
            type='button'
            variant='outline'
            onClick={() => toggleRole('CUSTOMER')}
            aria-pressed={selectedRoles.includes('CUSTOMER')}
            className={`h-auto flex-col items-start gap-0.5 rounded-lg px-3 py-2.5 text-left ${
              selectedRoles.includes('CUSTOMER')
                ? 'border-primary bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                : 'text-foreground'
            }`}
          >
            <span className='block text-sm font-semibold'>Customer</span>
            <span className='block text-xs font-normal text-muted-foreground'>
              Post tasks &amp; hire workers
            </span>
          </Button>

          <Button
            type='button'
            variant='outline'
            onClick={() => toggleRole('WORKER')}
            aria-pressed={selectedRoles.includes('WORKER')}
            className={`h-auto flex-col items-start gap-0.5 rounded-lg px-3 py-2.5 text-left ${
              selectedRoles.includes('WORKER')
                ? 'border-primary bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                : 'text-foreground'
            }`}
          >
            <span className='block text-sm font-semibold'>Worker</span>
            <span className='block text-xs font-normal text-muted-foreground'>
              Accept nearby jobs
            </span>
          </Button>
        </div>
      </fieldset>

      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor='firstName'>First name *</Label>
          <Input
            id='firstName'
            name='firstName'
            type='text'
            autoComplete='given-name'
            required
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            placeholder='Juan'
          />
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='lastName'>Last name *</Label>
          <Input
            id='lastName'
            name='lastName'
            type='text'
            autoComplete='family-name'
            required
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            placeholder='Dela Cruz'
          />
        </div>
      </div>

      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor='middleName'>Middle name</Label>
          <Input
            id='middleName'
            name='middleName'
            type='text'
            autoComplete='additional-name'
            value={middleName}
            onChange={(event) => setMiddleName(event.target.value)}
            placeholder='Optional'
          />
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='suffix'>Suffix</Label>
          <Input
            id='suffix'
            name='suffix'
            type='text'
            value={suffix}
            onChange={(event) => setSuffix(event.target.value)}
            placeholder='Jr., Sr., III'
          />
        </div>
      </div>

      <div className='space-y-1.5'>
        <Label htmlFor='phone'>Philippine mobile number *</Label>
        <Input
          id='phone'
          name='phone'
          type='tel'
          autoComplete='tel'
          required
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder='09171234567'
        />
      </div>

      <div className='space-y-1.5'>
        <Label htmlFor='email'>Email address</Label>
        <Input
          id='email'
          name='email'
          type='email'
          autoComplete='email'
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder='Optional (e.g. juan@example.com)'
        />
      </div>

      <div className='space-y-1.5'>
        <Label htmlFor='province'>Province *</Label>
        <Select
          value={selectedProvinceCode}
          onValueChange={handleProvinceChange}
          disabled={provincesQuery.isLoading || provincesQuery.isError}
          required
        >
          <SelectTrigger id='province' className='w-full'>
            <SelectValue placeholder={provincePlaceholder}>
              {selectedProvince?.name ?? provincePlaceholder}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {provincesQuery.data?.map((provinceOption) => (
              <SelectItem key={provinceOption.code} value={provinceOption.code}>
                {provinceOption.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {provincesQuery.isError ? (
          <Button
            type='button'
            variant='link'
            size='xs'
            onClick={() => provincesQuery.refetch()}
            className='h-auto p-0'
          >
            Retry loading provinces
          </Button>
        ) : null}
      </div>

      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor='city'>City / Municipality *</Label>
          <Select
            value={selectedCityCode}
            onValueChange={handleCityChange}
            disabled={
              !selectedProvinceCode ||
              citiesQuery.isLoading ||
              citiesQuery.isError
            }
            required
          >
            <SelectTrigger id='city' className='w-full'>
              <SelectValue placeholder={cityPlaceholder}>
                {selectedCity?.name ?? cityPlaceholder}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {citiesQuery.data?.map((cityOption) => (
                <SelectItem key={cityOption.code} value={cityOption.code}>
                  {cityOption.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {citiesQuery.isError ? (
            <Button
              type='button'
              variant='link'
              size='xs'
              onClick={() => citiesQuery.refetch()}
              className='h-auto p-0'
            >
              Retry loading cities
            </Button>
          ) : null}
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='barangay'>Barangay *</Label>
          <Select
            value={selectedBarangayCode}
            onValueChange={(nextBarangayCode) =>
              setSelectedBarangayCode(nextBarangayCode ?? '')
            }
            disabled={
              !selectedCityCode ||
              barangaysQuery.isLoading ||
              barangaysQuery.isError
            }
            required
          >
            <SelectTrigger id='barangay' className='w-full'>
              <SelectValue placeholder={barangayPlaceholder}>
                {selectedBarangay?.name ?? barangayPlaceholder}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {barangaysQuery.data?.map((barangayOption) => (
                <SelectItem
                  key={barangayOption.code}
                  value={barangayOption.code}
                >
                  {barangayOption.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {barangaysQuery.isError ? (
            <Button
              type='button'
              variant='link'
              size='xs'
              onClick={() => barangaysQuery.refetch()}
              className='h-auto p-0'
            >
              Retry loading barangays
            </Button>
          ) : null}
        </div>
      </div>

      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor='password'>Password *</Label>
          <Input
            id='password'
            name='password'
            type='password'
            autoComplete='new-password'
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder='At least 8 characters'
          />
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='confirmPassword'>Confirm password *</Label>
          <Input
            id='confirmPassword'
            name='confirmPassword'
            type='password'
            autoComplete='new-password'
            required
            minLength={8}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder='Re-enter password'
          />
        </div>
      </div>

      <Button
        type='submit'
        size='lg'
        disabled={registerMutation.isPending}
        className='w-full'
      >
        {registerMutation.isPending ? 'Creating account...' : 'Create account'}
      </Button>

      <p className='text-center text-sm text-muted-foreground'>
        Already have an account?{' '}
        <Link
          href='/login'
          className='font-semibold text-primary hover:underline'
        >
          Sign in
        </Link>
      </p>
    </form>
  )
}
