export const TASK_EXPIRATION_QUEUE = 'task-expiration'
export const NOTIFICATIONS_QUEUE = 'notifications'

export const TASK_EXPIRATION_JOB = 'expire-task'
export const SEND_NOTIFICATION_JOB = 'send-notification'

export interface TaskExpirationJobData {
  taskId: string
}

export interface NotificationJobData {
  userId: string
  type: string
  payload: Record<string, unknown>
}
