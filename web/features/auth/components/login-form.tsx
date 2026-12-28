'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { loginAccount } from '@/features/auth/api/auth.api'
import { ApiError } from '@/lib/api-client'
import { useAuth } from '@/providers/auth-provider'

function getSafeRedirectPath(redirectParam: string | null): string {
  if (
    redirectParam &&
    redirectParam.startsWith('/') &&
    !redirectParam.startsWith('//')
  ) {
    return redirectParam
  }
  return '/dashboard'
}

export default function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { setSession } = useAuth()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)

  const loginMutation = useMutation({
    mutationFn: loginAccount,
    onSuccess: async (response) => {
      await setSession(response.accessToken, response.user)
      toast.success('Welcome back to Ekstra!')
      const destination = getSafeRedirectPath(searchParams.get('redirect'))
      router.replace(destination)
    },
  })

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidationError(null)

    const trimmedIdentifier = identifier.trim()
    if (!trimmedIdentifier || !password) {
      setValidationError(
        'Please enter your mobile number or email and password.',
      )
      return
    }

    loginMutation.mutate({
      identifier: trimmedIdentifier,
      password,
    })
  }

  const errorMessage =
    validationError ??
    (loginMutation.error instanceof ApiError
      ? loginMutation.error.message
      : loginMutation.error
        ? 'Unable to sign in right now. Please try again.'
        : null)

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

      <div className='space-y-1.5'>
        <Label htmlFor='identifier'>Mobile number or email</Label>
        <Input
          id='identifier'
          name='identifier'
          type='text'
          autoComplete='username'
          required
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          placeholder='09171234567 or juan@example.com'
        />
      </div>

      <div className='space-y-1.5'>
        <Label htmlFor='password'>Password</Label>
        <Input
          id='password'
          name='password'
          type='password'
          autoComplete='current-password'
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder='Enter your password'
        />
      </div>

      <Button
        type='submit'
        size='lg'
        disabled={loginMutation.isPending}
        className='w-full'
      >
        {loginMutation.isPending ? 'Signing in...' : 'Sign in'}
      </Button>

      <p className='text-center text-sm text-muted-foreground'>
        New to Ekstra?{' '}
        <Link
          href='/register'
          className='font-semibold text-primary hover:underline'
        >
          Create an account
        </Link>
      </p>
    </form>
  )
}
