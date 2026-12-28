'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, Briefcase, Home, User } from 'lucide-react'

const NAVIGATION_ITEMS = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/tasks', label: 'Tasks', icon: Briefcase },
  { href: '/notifications', label: 'Alerts', icon: Bell },
  { href: '/profile', label: 'Profile', icon: User },
] as const

export default function MobileBottomNavigation() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white md:hidden"
    >
      <ul className="grid grid-cols-4">
        {NAVIGATION_ITEMS.map((item) => {
          const IconComponent = item.icon
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition ${isActive
                  ? 'text-emerald-700'
                  : 'text-neutral-500 hover:text-neutral-900'
                  }`}
              >
                <IconComponent className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}