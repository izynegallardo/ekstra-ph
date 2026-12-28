import React from 'react'
import Link from 'next/link'

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className='flex min-h-screen flex-col bg-neutral-50'>
      <header className='sticky top-0 z-30 border-b border-neutral-200 bg-white/95 px-4 py-4 backdrop-blur'>
        <div className='mx-auto max-w-md text-center'>
          <Link
            href='/'
            className='inline-block text-2xl font-bold tracking-tight text-emerald-700'
          >
            Ekstra
          </Link>
          <p className='mt-1 text-sm text-neutral-600'>
            Extra hands when you need them. Extra income when you want it.
          </p>
        </div>
      </header>

      <main className='flex flex-1 items-center justify-center px-4 py-10'>
        <div className='w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm'>
          {children}
        </div>
      </main>
    </div>
  )
}
