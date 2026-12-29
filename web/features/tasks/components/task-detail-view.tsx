'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Star,
  UserCheck,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api-client'
import { formatCentavosToPeso } from '@/lib/currency'
import { useAuth } from '@/providers/auth-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useAcceptTask,
  useApplyTask,
  useTaskById,
  useUpdateTaskStatus,
} from '../hooks/use-tasks'
import type { TaskStatus, TransitionTaskPayload } from '../types/task.types'
import TaskStatusBadge from './task-status-badge'

function formatPaymentMethod(method: string | null): string {
  if (method === 'DIRECT_QR') return 'Direct Worker QR'
  if (method === 'IN_APP_WALLET') return 'In-App Escrow'
  if (method === 'COD') return 'Cash on Hand (Kaliwaan)'
  return 'Flexible'
}

interface TaskDetailViewProps {
  taskId: string
}

export default function TaskDetailView({ taskId }: TaskDetailViewProps) {
  const { currentUser } = useAuth()
  const taskQuery = useTaskById(taskId)
  const applyMutation = useApplyTask(taskId)
  const acceptMutation = useAcceptTask(taskId)
  const statusMutation = useUpdateTaskStatus(taskId)

  const [applicationNote, setApplicationNote] = useState('')
  const [handoffPin, setHandoffPin] = useState('')
  const [receiptUrl, setReceiptUrl] = useState('')

  if (taskQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    )
  }

  if (taskQuery.error || !taskQuery.data) {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardContent className="space-y-3 py-6 text-sm text-red-700">
          <p>
            {taskQuery.error instanceof ApiError
              ? taskQuery.error.message
              : 'Task not found or you do not have access to view it.'}
          </p>
          <Link
            href="/tasks"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Back to Tasks
          </Link>
        </CardContent>
      </Card>
    )
  }

  const task = taskQuery.data
  const isCustomerOwner = currentUser?.id === task.customerId
  const isAssignedWorker = Boolean(
    currentUser?.id && task.workerId === currentUser.id,
  )
  const isPabili = Boolean(
    task.category.slug.toUpperCase().includes('PABILI') ||
      task.category.label.toUpperCase().includes('PABILI'),
  )
  const hasAlreadyApplied = Boolean(
    task.applications?.some(
      (application) => application.workerId === currentUser?.id,
    ),
  )

  function handleError(error: unknown, fallbackMessage: string) {
    toast.error(error instanceof ApiError ? error.message : fallbackMessage)
  }

  function handleApply() {
    applyMutation.mutate(
      { ...(applicationNote.trim() ? { note: applicationNote.trim() } : {}) },
      {
        onSuccess: () => {
          setApplicationNote('')
          toast.success('Application sent to the customer.')
        },
        onError: (error) =>
          handleError(error, 'Unable to submit your application.'),
      },
    )
  }

  function handleAccept(applicationId?: string) {
    acceptMutation.mutate(
      applicationId ? { applicationId } : {},
      {
        onSuccess: () => {
          toast.success(
            applicationId
              ? 'Worker selected! Task is now assigned.'
              : 'Task accepted! You can now start heading out.',
          )
        },
        onError: (error) => handleError(error, 'Unable to accept this task.'),
      },
    )
  }

  function handleStatusTransition(
    nextStatus: TaskStatus,
    extraPayload: Omit<TransitionTaskPayload, 'status'> = {},
  ) {
    statusMutation.mutate(
      { status: nextStatus, ...extraPayload },
      {
        onSuccess: () => {
          toast.success(`Task status updated to ${nextStatus}.`)
        },
        onError: (error) =>
          handleError(error, 'Unable to update task status.'),
      },
    )
  }

  function handleMarkArrived() {
    if (!navigator.geolocation) {
      handleStatusTransition('ARRIVED')
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        handleStatusTransition('ARRIVED', {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        })
      },
      () => {
        handleStatusTransition('ARRIVED')
      },
    )
  }

  const formattedAddress = task.address
    ? [
        task.address.house_number,
        task.address.street,
        task.address.barangay,
        task.address.city,
        task.address.province,
      ]
        .filter(Boolean)
        .join(', ')
    : 'No address provided'

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-600 hover:text-neutral-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Tasks
        </Link>

        {isCustomerOwner || isAssignedWorker ? (
          <Link
            href={`/tasks/${task.id}/chat`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <MessageSquare className="mr-1.5 h-4 w-4" />
            Task Chat
          </Link>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-emerald-700">
                  {task.category.label}
                </span>
                <TaskStatusBadge status={task.status} />
              </div>
              <CardTitle className="text-xl">{task.title}</CardTitle>
            </div>

            <div className="text-right">
              <p className="text-2xl font-bold text-neutral-900">
                {formatCentavosToPeso(task.budgetCentavos)}
              </p>
              <p className="text-xs text-neutral-500">Service fee</p>
              {task.itemBudgetCentavos ? (
                <p className="mt-1 text-xs font-medium text-neutral-700">
                  +{formatCentavosToPeso(task.itemBudgetCentavos)} est. items
                </p>
              ) : null}
            </div>
          </div>
          <CardDescription className="whitespace-pre-line pt-2 text-sm text-neutral-700">
            {task.description}
          </CardDescription>
        </CardHeader>

        <CardContent className="grid grid-cols-1 gap-3 border-t border-neutral-100 pt-4 text-sm text-neutral-700 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
            <span>{formattedAddress}</span>
          </div>

          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 shrink-0 text-neutral-400" />
            <span>{formatPaymentMethod(task.paymentMethod)}</span>
          </div>

          <div className="flex items-center gap-2">
            <Star className="h-4 w-4 shrink-0 text-amber-500" />
            <span>
              Customer: <strong>{task.customer.firstName}</strong> (
              {task.customer.ratingAvg.toFixed(1)})
            </span>
          </div>

          {task.worker ? (
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Ka-Ekstra: <strong>{task.worker.firstName}</strong> (
                {task.worker.ratingAvg.toFixed(1)})
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {isCustomerOwner && task.handoffPin && task.status !== 'COMPLETED' ? (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                Handoff PIN
              </p>
              <p className="text-xs text-emerald-800">
                Share this 4-digit PIN with your Ka-Ekstra only when the task is
                done.
              </p>
            </div>
            <span className="rounded-lg bg-white px-3 py-1.5 font-mono text-xl font-bold tracking-widest text-emerald-800 shadow-xs">
              {task.handoffPin}
            </span>
          </CardContent>
        </Card>
      ) : null}

      {task.status === 'OPEN' && !isCustomerOwner ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Take this task</CardTitle>
            <CardDescription>
              Accept immediately or send a short note so the customer can review
              your application.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              type="button"
              onClick={() => handleAccept()}
              disabled={acceptMutation.isPending}
              className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="mr-2 h-4 w-4" />
              {acceptMutation.isPending ? 'Accepting...' : 'Accept Task Now'}
            </Button>

            {hasAlreadyApplied ? (
              <p className="text-center text-sm text-emerald-700">
                You already applied for this task.
              </p>
            ) : (
              <div className="space-y-2 border-t border-neutral-100 pt-4">
                <Label htmlFor="application-note">
                  Or apply with a note (optional)
                </Label>
                <Input
                  id="application-note"
                  value={applicationNote}
                  onChange={(event) => setApplicationNote(event.target.value)}
                  placeholder="e.g. I am nearby and can start right away."
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleApply}
                  disabled={applyMutation.isPending}
                  className="w-full"
                >
                  {applyMutation.isPending ? 'Sending...' : 'Apply for Task'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {isCustomerOwner &&
      task.status === 'OPEN' &&
      task.applications &&
      task.applications.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Applicants ({task.applications.length})
            </CardTitle>
            <CardDescription>
              Choose a Ka-Ekstra neighbor to assign this task.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {task.applications.map((application) => (
              <div
                key={application.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-200 p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-semibold text-neutral-900">
                    {application.worker?.firstName ?? 'Ka-Ekstra'}{' '}
                    {application.worker?.lastName ?? ''}
                  </p>
                  {application.note ? (
                    <p className="text-xs text-neutral-600">
                      {application.note}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleAccept(application.id)}
                  disabled={acceptMutation.isPending}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Select Worker
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {(isAssignedWorker || isCustomerOwner) &&
      !['COMPLETED', 'CANCELLED', 'NO_SHOW', 'DISPUTED'].includes(
        task.status,
      ) ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Task Actions</CardTitle>
            <CardDescription>
              Update progress as the task moves toward completion.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isAssignedWorker && task.status === 'ASSIGNED' ? (
              <Button
                type="button"
                disabled={statusMutation.isPending}
                onClick={() =>
                  handleStatusTransition(
                    isPabili ? 'PURCHASING' : 'IN_PROGRESS',
                  )
                }
                className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {isPabili ? 'Start Purchasing' : 'Start Task'}
              </Button>
            ) : null}

            {isAssignedWorker && task.status === 'PURCHASING' ? (
              <div className="space-y-2">
                <Label htmlFor="receipt-url">Receipt Image URL</Label>
                <Input
                  id="receipt-url"
                  type="url"
                  value={receiptUrl}
                  onChange={(event) => setReceiptUrl(event.target.value)}
                  placeholder="https://..."
                />
                <Button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() =>
                    handleStatusTransition('IN_TRANSIT', {
                      ...(receiptUrl.trim()
                        ? { receiptUrl: receiptUrl.trim() }
                        : {}),
                    })
                  }
                  className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Mark In Transit
                </Button>
              </div>
            ) : null}

            {isAssignedWorker &&
            (task.status === 'IN_TRANSIT' || task.status === 'IN_PROGRESS') ? (
              <Button
                type="button"
                disabled={statusMutation.isPending}
                onClick={handleMarkArrived}
                className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
              >
                I Have Arrived
              </Button>
            ) : null}

            {isAssignedWorker && task.status === 'ARRIVED' ? (
              <div className="space-y-2">
                <Label htmlFor="handoff-pin">Customer Handoff PIN</Label>
                <Input
                  id="handoff-pin"
                  maxLength={4}
                  value={handoffPin}
                  onChange={(event) => setHandoffPin(event.target.value)}
                  placeholder="4-digit PIN"
                />
                <Button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() =>
                    handleStatusTransition('COMPLETED', {
                      ...(handoffPin.trim()
                        ? { handoffPin: handoffPin.trim() }
                        : {}),
                    })
                  }
                  className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Complete Task
                </Button>
              </div>
            ) : null}

            {isCustomerOwner &&
            (task.status === 'OPEN' || task.status === 'ASSIGNED') ? (
              <Button
                type="button"
                variant="destructive"
                disabled={statusMutation.isPending}
                onClick={() =>
                  handleStatusTransition('CANCELLED', {
                    failureReason: 'CUSTOMER_CANCELLED',
                  })
                }
                className="w-full"
              >
                Cancel Task
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
