import type { Metadata } from 'next'
import TaskFeedView from '@/features/tasks/components/task-feed-view'

export const metadata: Metadata = {
  title: 'Tasks | Ekstra',
  description: 'Browse nearby open tasks in your barangay.',
}

export default function TasksPage() {
  return <TaskFeedView />
}
