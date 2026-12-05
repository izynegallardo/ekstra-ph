import { Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { DatabaseService } from '../database/database.service.js'
import { EventsGateway } from '../gateway/events.gateway.js'
import { CreateNotificationDto } from './dto/create-notification.dto.js'
import { NotificationQueryDto } from './dto/notification-query.dto.js'

@Injectable()
export class NotificationsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async create(userId: string, createNotificationInput: CreateNotificationDto) {
    const createdNotification = await this.db.notification.create({
      data: {
        userId,
        type: createNotificationInput.type,
        payload: createNotificationInput.payload as Prisma.InputJsonValue,
      },
    })

    this.eventsGateway.emitNotification(userId, createdNotification)
    return createdNotification
  }

  async findAll(userId: string, query: NotificationQueryDto) {
    const whereClause: Prisma.NotificationWhereInput = {
      userId,
      ...(query.unreadOnly ? { read: false } : {}),
    }

    const [items, unreadCount] = await Promise.all([
      this.db.notification.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        take: query.limit ?? 20,
        skip: query.offset ?? 0,
      }),
      this.db.notification.count({
        where: { userId, read: false },
      }),
    ])

    return { items, unreadCount }
  }

  async updateReadStatus(userId: string, notificationId: string) {
    const existingNotification = await this.db.notification.findFirst({
      where: { id: notificationId, userId },
    })

    if (!existingNotification) {
      throw new NotFoundException('Notification not found')
    }

    return this.db.notification.update({
      where: { id: notificationId },
      data: { read: true },
    })
  }

  async updateAllReadStatus(userId: string) {
    const updateResult = await this.db.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    })

    return { updatedCount: updateResult.count }
  }

  async delete(userId: string, notificationId: string) {
    const existingNotification = await this.db.notification.findFirst({
      where: { id: notificationId, userId },
    })

    if (!existingNotification) {
      throw new NotFoundException('Notification not found')
    }

    return this.db.notification.delete({
      where: { id: notificationId },
    })
  }
}
