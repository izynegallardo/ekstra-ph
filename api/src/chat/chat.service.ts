import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { CreateChatDto } from './dto/create-chat.dto.js';
import { DatabaseService } from '../database/database.service.js';
import type { EventsGateway } from '../gateway/events.gateway.js';

@Injectable()
export class ChatService {
  private eventsGateway?: EventsGateway;

  constructor(
    private readonly db: DatabaseService,
    private readonly moduleRef: ModuleRef,
  ) { }

  private async getEventsGateway(): Promise<EventsGateway | undefined> {
    if (!this.eventsGateway) {
      const { EventsGateway } = await import('../gateway/events.gateway.js');
      this.eventsGateway = this.moduleRef.get(EventsGateway, { strict: false });
    }
    return this.eventsGateway;
  }

  async create(taskId: string, userId: string, dto: CreateChatDto) {
    await this.resolveParticipant(taskId, userId)

    const message = await this.db.message.create({
      data: {
        type: dto.type ?? 'TEXT',
        content: dto.content,
        taskId,
        senderId: userId,
      },
      include: { sender: { select: { id: true, fullName: true } } }
    })

    const eventsGateway = await this.getEventsGateway();
    eventsGateway?.emitChatMessage(taskId, message)

    return message
  }

  async findAll(taskId: string, userId: string, cursor?: string, limit = 30) {
    await this.resolveParticipant(taskId, userId)

    const messages = await this.db.message.findMany({
      where: { taskId },
      orderBy: {
        createdAt: 'desc'
      },
      take: limit,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      include: { sender: { select: { id: true, fullName: true } } }
    })

    return messages
  }

  findOne(id: number) {
    return `This action returns a #${id} chat`;
  }

  async updateAsRead(taskId: string, userId: string) {
    await this.resolveParticipant(taskId, userId)

    const readAt = new Date()
    const result = await this.db.message.updateMany({
      where: { taskId, senderId: { not: userId }, readAt: null },
      data: { readAt }
    })

    if (result.count > 0) {
      const eventsGateway = await this.getEventsGateway();
      eventsGateway?.emitChatRead(taskId, { taskId, readBy: userId, readAt })
    }

    return { updatedCount: result.count, readAt }
  }

  remove(id: number) {
    return `This action removes a #${id} chat`;
  }

  private async resolveParticipant(taskId: string, userId: string) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      select: { customerId: true, workerId: true }
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.customerId !== userId && task.workerId !== userId) {
      throw new ForbiddenException('You are not a participant of this task')
    }
  }
}
