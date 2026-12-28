import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const PROTECTED_PATH_PREFIXES = [
  '/dashboard',
  '/tasks',
  '/notifications',
  '/profile',
  '/settings'
]

const AUTH_PATHS = ['/login', '/register']

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const sessionToken = request.cookies.get('ekstra_access_token')?.value

  const isProtectedRoute = PROTECTED_PATH_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  )
  const isAuthRoute = AUTH_PATHS.some((path) => pathname.startsWith(path))

  if (isProtectedRoute && !sessionToken) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', pathname)
    return NextResponse.redirect(loginUrl)
  }

  if (isAuthRoute && sessionToken) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/tasks/:path*',
    '/notifications/:path*',
    '/profile/:path*',
    '/settings/:path*',
    '/login',
    '/register',
  ],
}
