import type { Metadata } from 'next'
import DashboardView from '@/features/users/components/dashboard-view'

export const metadata: Metadata = {
  title: 'Dashboard | Ekstra',
  description: 'Manage your tasks, availability, and account overview on Ekstra.',
}

export default function DashboardPage() {
  return <DashboardView />
}
