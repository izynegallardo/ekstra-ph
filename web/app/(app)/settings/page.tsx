import type { Metadata } from 'next'
import SettingsView from '@/features/users/components/settings-view'

export const metadata: Metadata = {
  title: 'Settings | Ekstra',
  description: 'Manage your Ekstra account settings and session.',
}

export default function SettingsPage() {
  return <SettingsView />
}
