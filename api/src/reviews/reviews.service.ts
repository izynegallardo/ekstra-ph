import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { TaskStatus } from '@prisma/client'
import { DatabaseService } from '../database/database.service.js'
import { CreateReviewDto } from './dto/create-review.dto.js'

@Injectable()
export class ReviewsService {
  constructor(private readonly db: DatabaseService) {}

  async create(
    taskId: string,
    reviewerId: string,
    reviewInput: CreateReviewDto,
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      select: {
        id: true,
        status: true,
        customerId: true,
        workerId: true,
      },
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.status !== TaskStatus.COMPLETED) {
      throw new BadRequestException('You can only review completed tasks')
    }
    if (!task.workerId) {
      throw new BadRequestException('Task has no assigned worker to review')
    }

    const isCustomer = task.customerId === reviewerId
    const isWorker = task.workerId === reviewerId
    if (!isCustomer && !isWorker) {
      throw new ForbiddenException('You are not a participant of this task')
    }

    const revieweeId = isCustomer ? task.workerId : task.customerId

    const existingReview = await this.db.review.findUnique({
      where: {
        taskId_reviewerId: {
          taskId,
          reviewerId,
        },
      },
    })
    if (existingReview) {
      throw new ConflictException('You have already reviewed this task')
    }

    return this.db.$transaction(async (transaction) => {
      const createdReview = await transaction.review.create({
        data: {
          taskId,
          reviewerId,
          revieweeId,
          rating: reviewInput.rating,
          comment: reviewInput.comment,
        },
        include: {
          reviewer: { select: { id: true, fullName: true } },
          reviewee: { select: { id: true, fullName: true } },
        },
      })

      const aggregateResult = await transaction.review.aggregate({
        where: { revieweeId },
        _avg: { rating: true },
        _count: { rating: true },
      })

      const roundedAverage = Number(
        (aggregateResult._avg.rating ?? 0).toFixed(2),
      )

      await transaction.user.update({
        where: { id: revieweeId },
        data: {
          ratingAvg: roundedAverage,
          ratingCount: aggregateResult._count.rating,
        },
      })

      return createdReview
    })
  }

  async findByTaskId(taskId: string) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      select: { id: true },
    })
    if (!task) throw new NotFoundException('Task not found')

    return this.db.review.findMany({
      where: { taskId },
      include: {
        reviewer: { select: { id: true, fullName: true } },
        reviewee: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findUserTrustProfile(userId: string) {
    const user = await this.db.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        roles: true,
        kycStatus: true,
        primaryBarangay: true,
        primaryCity: true,
        ratingAvg: true,
        ratingCount: true,
        strikeCount: true,
        createdAt: true,
      },
    })

    if (!user) throw new NotFoundException('User not found')

    const [completedAsWorkerCount, completedAsCustomerCount, reviews] =
      await Promise.all([
        this.db.task.count({
          where: { workerId: userId, status: TaskStatus.COMPLETED },
        }),
        this.db.task.count({
          where: { customerId: userId, status: TaskStatus.COMPLETED },
        }),
        this.db.review.findMany({
          where: { revieweeId: userId },
          include: {
            reviewer: { select: { id: true, fullName: true } },
            task: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ])

    return {
      user,
      trustStats: {
        ratingAvg: user.ratingAvg,
        ratingCount: user.ratingCount,
        completedAsWorkerCount,
        completedAsCustomerCount,
        totalCompletedTasksCount:
          completedAsWorkerCount + completedAsCustomerCount,
      },
      reviews,
    }
  }
}
