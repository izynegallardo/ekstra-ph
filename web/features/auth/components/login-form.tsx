'use client'

import { useState, useTransition } from 'react'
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
  const [isRedirecting, startRedirectTransition] = useTransition()

  const loginMutation = useMutation({
    mutationFn: loginAccount,
    onSuccess: async (response) => {
      await setSession(response.accessToken, response.user)
      toast.success('Welcome back to Ekstra!')
      const destination = getSafeRedirectPath(searchParams.get('redirect'))
      startRedirectTransition(() => {
        router.replace(destination)
      })
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'Unable to sign in right now. Please try again.',
      )
    },
  })

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedIdentifier = identifier.trim()
    if (!trimmedIdentifier || !password) {
      toast.error('Please enter your mobile number or email and password.')
      return
    }

    loginMutation.mutate({
      identifier: trimmedIdentifier,
      password,
    })
  }

  const isSubmitting = loginMutation.isPending || isRedirecting

  return (
    <form onSubmit={handleSubmit} className='flex flex-col gap-7' noValidate>
      <div className='flex flex-col gap-2'>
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

      <div className='flex flex-col gap-2'>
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

      <div className='flex flex-col gap-3'>
        <Button
          type='submit'
          size='lg'
          disabled={isSubmitting}
          className='w-full'
        >
          {isSubmitting ? 'Signing in...' : 'Sign in'}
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
      </div>
    </form>
  )
}
