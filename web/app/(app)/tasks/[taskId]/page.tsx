import type { Metadata } from 'next'
import TaskDetailView from '@/features/tasks/components/task-detail-view'

export const metadata: Metadata = {
  title: 'Task Details | Ekstra',
  description: 'View task details, applications, and live status updates.',
}

interface TaskDetailPageProps {
  params: Promise<{ taskId: string }>
}

export default async function TaskDetailPage({ params }: TaskDetailPageProps) {
  const { taskId } = await params
  return <TaskDetailView taskId={taskId} />
}
