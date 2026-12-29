import { apiRequest } from '@/lib/api-client'
import type {
  AcceptTaskPayload,
  ApplyTaskPayload,
  CreateTaskPayload,
  Task,
  TaskApplication,
  TaskCategory,
  TaskFeedQuery,
  TransitionTaskPayload,
} from '../types/task.types'

function buildTaskFeedQueryString(query: TaskFeedQuery): string {
  const searchParameters = new URLSearchParams()

  if (query.city) searchParameters.set('city', query.city)
  if (query.barangay) searchParameters.set('barangay', query.barangay)
  if (query.categoryId) searchParameters.set('categoryId', query.categoryId)
  if (query.latitude !== undefined) {
    searchParameters.set('latitude', String(query.latitude))
  }
  if (query.longitude !== undefined) {
    searchParameters.set('longitude', String(query.longitude))
  }
  if (query.radiusMeters !== undefined) {
    searchParameters.set('radiusMeters', String(query.radiusMeters))
  }
  if (query.limit !== undefined) {
    searchParameters.set('limit', String(query.limit))
  }

  const queryString = searchParameters.toString()
  return queryString ? `?${queryString}` : ''
}

export function createTask(
  payload: CreateTaskPayload,
  accessToken?: string | null,
) {
  return apiRequest<Task>('/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
    accessToken,
  })
}

export function createTaskApplication(
  taskId: string,
  payload: ApplyTaskPayload,
  accessToken?: string | null,
) {
  return apiRequest<TaskApplication>(`/tasks/${taskId}/apply`, {
    method: 'POST',
    body: JSON.stringify(payload),
    accessToken,
  })
}

export function findTaskCategories(accessToken?: string | null) {
  return apiRequest<TaskCategory[]>('/tasks/categories', {
    method: 'GET',
    accessToken,
  })
}

export function findTaskFeed(
  query: TaskFeedQuery = {},
  accessToken?: string | null,
) {
  return apiRequest<Task[]>(`/tasks/feed${buildTaskFeedQueryString(query)}`, {
    method: 'GET',
    accessToken,
  })
}

export function findTaskById(taskId: string, accessToken?: string | null) {
  return apiRequest<Task>(`/tasks/${taskId}`, {
    method: 'GET',
    accessToken,
  })
}

export function updateTaskAccept(
  taskId: string,
  payload: AcceptTaskPayload = {},
  accessToken?: string | null,
) {
  return apiRequest<Task>(`/tasks/${taskId}/accept`, {
    method: 'POST',
    body: JSON.stringify(payload),
    accessToken,
  })
}

export function updateTaskStatus(
  taskId: string,
  payload: TransitionTaskPayload,
  accessToken?: string | null,
) {
  return apiRequest<Task>(`/tasks/${taskId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    accessToken,
  })
}
