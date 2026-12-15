import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { Prisma, Role, TaskStatus } from '@prisma/client'
import { DatabaseService } from '../database/database.service.js'
import { USER_NAME_SELECT } from '../database/selects/user.select.js'
import { CreateReviewDto } from './dto/create-review.dto.js'
import { QueuesService } from '../queues/queues.service.js'

@Injectable()
export class ReviewsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly queueService: QueuesService,
  ) {}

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

    let createdReview
    try {
      createdReview = await this.db.$transaction(async (transaction) => {
        // Row-level lock on reviewee prevents lost-update races on ratingAvg/ratingCount
        await transaction.$executeRaw`SELECT id FROM users WHERE id = ${revieweeId} FOR UPDATE`

        const review = await transaction.review.create({
          data: {
            taskId,
            reviewerId,
            revieweeId,
            rating: reviewInput.rating,
            comment: reviewInput.comment,
          },
          include: {
            reviewer: { select: { id: true, ...USER_NAME_SELECT } },
            reviewee: { select: { id: true, ...USER_NAME_SELECT } },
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

        return review
      })
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You have already reviewed this task')
      }
      throw error
    }

    await this.queueService.createNotificationJob({
      userId: revieweeId,
      type: 'REVIEW_RECEIVED',
      payload: {
        taskId,
        reviewId: createdReview.id,
        rating: createdReview.rating,
      },
    })

    return createdReview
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
        reviewer: { select: { id: true, ...USER_NAME_SELECT } },
        reviewee: { select: { id: true, ...USER_NAME_SELECT } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findUserTrustProfile(
    userId: string,
    viewerId?: string,
    viewerRoles: Role[] = [],
  ) {
    const user = await this.db.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        ...USER_NAME_SELECT,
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

    const canViewInternalFields =
      viewerId === userId || viewerRoles.includes(Role.ADMIN)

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
            reviewer: { select: { id: true, ...USER_NAME_SELECT } },
            task: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ])

    const { strikeCount: _strikeCount, roles, ...publicUserFields } = user
    const projectedUser = canViewInternalFields
      ? user
      : {
          ...publicUserFields,
          roles: roles.filter((role) => role !== Role.ADMIN),
        }

    return {
      user: projectedUser,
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
