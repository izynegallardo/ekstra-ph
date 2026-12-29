import Link from 'next/link'
import { MapPin, Star, Wallet } from 'lucide-react'
import { formatCentavosToPeso } from '@/lib/currency'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { Task } from '../types/task.types'
import TaskStatusBadge from './task-status-badge'

function formatDistanceMeters(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m away`
  }
  return `${(distanceMeters / 1000).toFixed(1)} km away`
}

function formatPaymentMethodLabel(method: string | null): string {
  if (method === 'DIRECT_QR') return 'Direct QR'
  if (method === 'IN_APP_WALLET') return 'In-App Escrow'
  if (method === 'COD') return 'Cash on Hand'
  return 'Flexible'
}

interface TaskCardProps {
  task: Task
}

export default function TaskCard({ task }: TaskCardProps) {
  const locationText = task.address
    ? `${task.address.barangay}, ${task.address.city}`
    : 'Location pending'

  return (
    <Link href={`/tasks/${task.id}`} className="block group">
      <Card className="transition hover:border-emerald-300 hover:shadow-sm">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-emerald-700">
                  {task.category.label}
                </span>
                <TaskStatusBadge status={task.status} />
              </div>
              <CardTitle className="truncate text-base group-hover:text-emerald-700">
                {task.title}
              </CardTitle>
            </div>

            <div className="shrink-0 text-right">
              <p className="text-base font-bold text-neutral-900">
                {formatCentavosToPeso(task.budgetCentavos)}
              </p>
              {task.itemBudgetCentavos ? (
                <p className="text-xs text-neutral-500">
                  +{formatCentavosToPeso(task.itemBudgetCentavos)} items
                </p>
              ) : null}
            </div>
          </div>

          <CardDescription className="line-clamp-2 pt-1">
            {task.description}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-neutral-600">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-neutral-400" />
            {locationText}
            {typeof task.distanceMeters === 'number'
              ? ` · ${formatDistanceMeters(task.distanceMeters)}`
              : ''}
          </span>

          <span className="inline-flex items-center gap-1">
            <Wallet className="h-3.5 w-3.5 text-neutral-400" />
            {formatPaymentMethodLabel(task.paymentMethod)}
          </span>

          <span className="inline-flex items-center gap-1">
            <Star className="h-3.5 w-3.5 text-amber-500" />
            {task.customer.firstName} ({task.customer.ratingAvg.toFixed(1)})
          </span>
        </CardContent>
      </Card>
    </Link>
  )
}
