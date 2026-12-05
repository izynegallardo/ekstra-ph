import { NotFoundException } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { vi } from 'vitest'
import { DatabaseService } from '../database/database.service.js'
import { EventsGateway } from '../gateway/events.gateway.js'
import { NotificationsService } from './notifications.service.js'

describe('NotificationsService', () => {
  let service: NotificationsService
  let databaseService: {
    notification: {
      create: ReturnType<typeof vi.fn>
      findMany: ReturnType<typeof vi.fn>
      count: ReturnType<typeof vi.fn>
      findFirst: ReturnType<typeof vi.fn>
      update: ReturnType<typeof vi.fn>
      updateMany: ReturnType<typeof vi.fn>
      delete: ReturnType<typeof vi.fn>
    }
  }
  let eventsGateway: {
    emitNotification: ReturnType<typeof vi.fn>
  }

  beforeEach(async () => {
    databaseService = {
      notification: {
        create: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
    }
    eventsGateway = {
      emitNotification: vi.fn(),
    }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: DatabaseService, useValue: databaseService },
        { provide: EventsGateway, useValue: eventsGateway },
      ],
    }).compile()

    service = module.get<NotificationsService>(NotificationsService)
  })

  it('should be defined', () => {
    expect(service).toBeDefined()
  })

  describe('create', () => {
    it('creates a notification and emits it to the user room', async () => {
      const createdNotification = {
        id: 'notif-1',
        userId: 'user-1',
        type: 'TASK_ASSIGNED',
        payload: { taskId: 'task-1' },
        read: false,
      }
      databaseService.notification.create.mockResolvedValue(createdNotification)

      const result = await service.create('user-1', {
        type: 'TASK_ASSIGNED',
        payload: { taskId: 'task-1' },
      })

      expect(databaseService.notification.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          type: 'TASK_ASSIGNED',
          payload: { taskId: 'task-1' },
        },
      })
      expect(eventsGateway.emitNotification).toHaveBeenCalledWith(
        'user-1',
        createdNotification,
      )
      expect(result).toEqual(createdNotification)
    })
  })

  describe('findAll', () => {
    it('returns paginated notifications and unreadCount', async () => {
      const items = [{ id: 'notif-1', read: false }]
      databaseService.notification.findMany.mockResolvedValue(items)
      databaseService.notification.count.mockResolvedValue(3)

      const result = await service.findAll('user-1', {
        limit: 10,
        offset: 5,
        unreadOnly: true,
      })

      expect(databaseService.notification.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', read: false },
        orderBy: { createdAt: 'desc' },
        take: 10,
        skip: 5,
      })
      expect(databaseService.notification.count).toHaveBeenCalledWith({
        where: { userId: 'user-1', read: false },
      })
      expect(result).toEqual({ items, unreadCount: 3 })
    })

    it('uses default limit/offset and includes read items when unreadOnly is omitted', async () => {
      databaseService.notification.findMany.mockResolvedValue([])
      databaseService.notification.count.mockResolvedValue(0)

      await service.findAll('user-1', {})

      expect(databaseService.notification.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
        take: 20,
        skip: 0,
      })
    })
  })

  describe('updateReadStatus', () => {
    it('marks an owned notification as read', async () => {
      const existing = { id: 'notif-1', userId: 'user-1', read: false }
      const updated = { ...existing, read: true }
      databaseService.notification.findFirst.mockResolvedValue(existing)
      databaseService.notification.update.mockResolvedValue(updated)

      const result = await service.updateReadStatus('user-1', 'notif-1')

      expect(databaseService.notification.findFirst).toHaveBeenCalledWith({
        where: { id: 'notif-1', userId: 'user-1' },
      })
      expect(databaseService.notification.update).toHaveBeenCalledWith({
        where: { id: 'notif-1' },
        data: { read: true },
      })
      expect(result).toEqual(updated)
    })

    it('throws NotFoundException when notification does not exist or belongs to another user', async () => {
      databaseService.notification.findFirst.mockResolvedValue(null)

      await expect(
        service.updateReadStatus('user-1', 'notif-missing'),
      ).rejects.toThrow(NotFoundException)
      expect(databaseService.notification.update).not.toHaveBeenCalled()
    })
  })

  describe('updateAllReadStatus', () => {
    it('marks all unread notifications for the user as read', async () => {
      databaseService.notification.updateMany.mockResolvedValue({ count: 4 })

      const result = await service.updateAllReadStatus('user-1')

      expect(databaseService.notification.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', read: false },
        data: { read: true },
      })
      expect(result).toEqual({ updatedCount: 4 })
    })
  })

  describe('delete', () => {
    it('deletes an owned notification', async () => {
      const existing = { id: 'notif-1', userId: 'user-1' }
      databaseService.notification.findFirst.mockResolvedValue(existing)
      databaseService.notification.delete.mockResolvedValue(existing)

      const result = await service.delete('user-1', 'notif-1')

      expect(databaseService.notification.delete).toHaveBeenCalledWith({
        where: { id: 'notif-1' },
      })
      expect(result).toEqual(existing)
    })

    it('throws NotFoundException when notification is not found', async () => {
      databaseService.notification.findFirst.mockResolvedValue(null)

      await expect(service.delete('user-1', 'notif-missing')).rejects.toThrow(
        NotFoundException,
      )
      expect(databaseService.notification.delete).not.toHaveBeenCalled()
    })
  })
})
