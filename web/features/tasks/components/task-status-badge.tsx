import { Badge } from '@/components/ui/badge'
import type { TaskStatus } from '../types/task.types'

const STATUS_DISPLAY: Record<
  TaskStatus,
  { label: string; className: string }
> = {
  OPEN: {
    label: 'Open',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  ASSIGNED: {
    label: 'Assigned',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  PURCHASING: {
    label: 'Purchasing',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  IN_TRANSIT: {
    label: 'In Transit',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  ARRIVED: {
    label: 'Arrived',
    className: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  },
  NO_SHOW: {
    label: 'No Show',
    className: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-neutral-100 text-neutral-500 border-neutral-200',
  },
  DISPUTED: {
    label: 'Disputed',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
}

interface TaskStatusBadgeProps {
  status: TaskStatus
}

export default function TaskStatusBadge({ status }: TaskStatusBadgeProps) {
  const display = STATUS_DISPLAY[status]

  return (
    <Badge variant="outline" className={display.className}>
      {display.label}
    </Badge>
  )
}
