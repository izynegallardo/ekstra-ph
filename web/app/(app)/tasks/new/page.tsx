import type { Metadata } from 'next'
import CreateTaskForm from '@/features/tasks/components/create-task-form'

export const metadata: Metadata = {
  title: 'Post a Task | Ekstra',
  description: 'Post an errand or chore and hire a nearby neighbor.',
}

export default function NewTaskPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          Post a Task
        </h1>
        <p className="text-sm text-neutral-600">
          Share your errand details and get matched with a Ka-Ekstra nearby.
        </p>
      </div>

      <CreateTaskForm />
    </div>
  )
}
