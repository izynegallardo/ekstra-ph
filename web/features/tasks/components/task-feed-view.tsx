'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Briefcase, PlusCircle, RefreshCw, Search } from 'lucide-react'
import { ApiError } from '@/lib/api-client'
import { useAuth } from '@/providers/auth-provider'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useTaskCategories, useTaskFeed } from '../hooks/use-tasks'
import TaskCard from './task-card'

export default function TaskFeedView() {
  const { currentUser } = useAuth()
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [barangayFilter, setBarangayFilter] = useState('')
  const [cityFilter, setCityFilter] = useState(currentUser?.primaryCity ?? '')

  const hasWorkerRole =
    currentUser?.roles.includes('WORKER') ||
    currentUser?.roles.includes('ADMIN')

  const categoriesQuery = useTaskCategories()
  const selectedCategory = categoriesQuery.data?.find(
    (category) => category.id === selectedCategoryId,
  )
  const taskFeedQuery = useTaskFeed({
    ...(selectedCategoryId ? { categoryId: selectedCategoryId } : {}),
    ...(barangayFilter.trim() ? { barangay: barangayFilter.trim() } : {}),
    ...(cityFilter.trim() ? { city: cityFilter.trim() } : {}),
  })

  if (!currentUser) {
    return null
  }

  const isForbiddenError =
    taskFeedQuery.error instanceof ApiError &&
    taskFeedQuery.error.statusCode === 403

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
            Nearby Tasks
          </h1>
          <p className="text-sm text-neutral-600">
            Browse open tasks in your barangay or post a new errand.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void taskFeedQuery.refetch()}
            disabled={taskFeedQuery.isFetching}
          >
            <RefreshCw
              className={`mr-1.5 h-4 w-4 ${taskFeedQuery.isFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
          <Link
            href="/tasks/new"
            className={buttonVariants({
              size: 'sm',
              className: 'bg-emerald-600 hover:bg-emerald-700',
            })}
          >
            <PlusCircle className="mr-1.5 h-4 w-4" />
            Post a Task
          </Link>
        </div>
      </section>

      {!hasWorkerRole || isForbiddenError ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader>
            <CardTitle className="text-base text-amber-900">
              Worker mode required to browse open tasks
            </CardTitle>
            <CardDescription className="text-amber-800">
              Switch to or enable the <strong>Ka-Ekstra</strong> role to accept
              nearby jobs. As a <strong>Nagpapa-Ekstra</strong>, you can post a
              new task right away.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link
              href="/tasks/new"
              className={buttonVariants({
                className: 'bg-emerald-600 hover:bg-emerald-700',
              })}
            >
              <PlusCircle className="mr-2 h-4 w-4" />
              Post a Task
            </Link>
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: 'outline' })}
            >
              Back to Dashboard
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="filter-category">Category</Label>
                <Select
                  value={selectedCategoryId || 'ALL'}
                  onValueChange={(value) =>
                    setSelectedCategoryId(!value || value === 'ALL' ? '' : value)
                  }
                >
                  <SelectTrigger id="filter-category" className="w-full">
                    <SelectValue placeholder="All categories">
                      {selectedCategory?.label ?? 'All categories'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All categories</SelectItem>
                    {categoriesQuery.data?.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="filter-barangay">Barangay</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-neutral-400" />
                  <Input
                    id="filter-barangay"
                    value={barangayFilter}
                    onChange={(event) => setBarangayFilter(event.target.value)}
                    placeholder="e.g. Poblacion"
                    className="pl-8"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="filter-city">City / Municipality</Label>
                <Input
                  id="filter-city"
                  value={cityFilter}
                  onChange={(event) => setCityFilter(event.target.value)}
                  placeholder="e.g. Malolos"
                />
              </div>
            </CardContent>
          </Card>

          {taskFeedQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((placeholderKey) => (
                <Skeleton
                  key={placeholderKey}
                  className="h-32 w-full rounded-xl"
                />
              ))}
            </div>
          ) : taskFeedQuery.error ? (
            <Card className="border-red-200 bg-red-50">
              <CardContent className="py-6 text-sm text-red-700">
                {taskFeedQuery.error instanceof ApiError
                  ? taskFeedQuery.error.message
                  : 'Unable to load open tasks right now.'}
              </CardContent>
            </Card>
          ) : !taskFeedQuery.data || taskFeedQuery.data.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <Briefcase className="h-8 w-8 text-neutral-400" />
                <p className="font-medium text-neutral-900">
                  No open tasks found
                </p>
                <p className="max-w-sm text-sm text-neutral-600">
                  Try clearing your filters or check back in a moment for new
                  nearby errands.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {taskFeedQuery.data.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
