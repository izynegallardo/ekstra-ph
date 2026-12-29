'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/providers/auth-provider'
import {
  createTask,
  createTaskApplication,
  findTaskById,
  findTaskCategories,
  findTaskFeed,
  updateTaskAccept,
  updateTaskStatus,
} from '../api/tasks.api'
import type {
  AcceptTaskPayload,
  ApplyTaskPayload,
  CreateTaskPayload,
  TaskFeedQuery,
  TransitionTaskPayload,
} from '../types/task.types'

const ONE_HOUR_IN_MILLISECONDS = 60 * 60 * 1000

export function useTaskCategories() {
  const { accessToken } = useAuth()

  return useQuery({
    queryKey: ['tasks', 'categories'],
    queryFn: () => findTaskCategories(accessToken),
    staleTime: ONE_HOUR_IN_MILLISECONDS,
  })
}

export function useTaskFeed(query: TaskFeedQuery = {}) {
  const { accessToken } = useAuth()

  return useQuery({
    queryKey: ['tasks', 'feed', query],
    queryFn: () => findTaskFeed(query, accessToken),
  })
}

export function useTaskById(taskId: string) {
  const { accessToken } = useAuth()

  return useQuery({
    queryKey: ['tasks', 'detail', taskId],
    queryFn: () => findTaskById(taskId, accessToken),
    enabled: taskId.length > 0,
  })
}

export function useCreateTask() {
  const { accessToken } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateTaskPayload) =>
      createTask(payload, accessToken),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks', 'feed'] })
    },
  })
}

export function useApplyTask(taskId: string) {
  const { accessToken } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: ApplyTaskPayload) =>
      createTaskApplication(taskId, payload, accessToken),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['tasks', 'detail', taskId],
      })
      void queryClient.invalidateQueries({ queryKey: ['tasks', 'feed'] })
    },
  })
}

export function useAcceptTask(taskId: string) {
  const { accessToken } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: AcceptTaskPayload = {}) =>
      updateTaskAccept(taskId, payload, accessToken),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['tasks', 'detail', taskId],
      })
      void queryClient.invalidateQueries({ queryKey: ['tasks', 'feed'] })
    },
  })
}

export function useUpdateTaskStatus(taskId: string) {
  const { accessToken } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: TransitionTaskPayload) =>
      updateTaskStatus(taskId, payload, accessToken),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['tasks', 'detail', taskId],
      })
      void queryClient.invalidateQueries({ queryKey: ['tasks', 'feed'] })
    },
  })
}
