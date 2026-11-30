import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  ApplicationStatus,
  FailureReason,
  Prisma,
  Role,
  TaskStatus,
} from '@prisma/client'
import { DatabaseService } from '../database/database.service.js'
import { CreateTaskDto, TaskAddressInputDto } from './dto/create-task.dto.js'
import { TaskFeedQueryDto } from './dto/task-feed-query.dto.js'
import {
  AcceptTaskDto,
  ApplyTaskDto,
  TransitionTaskDto,
} from './dto/transition-task.dto.js'
import { EventsGateway } from '../gateway/events.gateway.js'

const ALLOWED_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  OPEN: [TaskStatus.CANCELLED],
  ASSIGNED: [
    TaskStatus.PURCHASING,
    TaskStatus.IN_PROGRESS,
    TaskStatus.CANCELLED,
    TaskStatus.DISPUTED,
  ],
  PURCHASING: [
    TaskStatus.IN_TRANSIT,
    TaskStatus.CANCELLED,
    TaskStatus.DISPUTED,
  ],
  IN_TRANSIT: [TaskStatus.ARRIVED, TaskStatus.DISPUTED],
  IN_PROGRESS: [TaskStatus.ARRIVED, TaskStatus.COMPLETED, TaskStatus.DISPUTED],
  ARRIVED: [TaskStatus.COMPLETED, TaskStatus.NO_SHOW, TaskStatus.DISPUTED],
  COMPLETED: [],
  NO_SHOW: [TaskStatus.DISPUTED],
  CANCELLED: [],
  DISPUTED: [TaskStatus.COMPLETED, TaskStatus.CANCELLED],
}

const TASK_INCLUDE = {
  category: { select: { id: true, slug: true, label: true, icon: true } },
  address: true,
  pickupAddress: true,
  customer: {
    select: {
      id: true,
      fullName: true,
      ratingAvg: true,
      ratingCount: true,
      kycStatus: true,
    },
  },
  worker: {
    select: {
      id: true,
      fullName: true,
      ratingAvg: true,
      ratingCount: true,
      kycStatus: true,
      qrCodeUrl: true,
      payoutPhone: true,
    },
  },
} satisfies Prisma.TaskInclude

@Injectable()
export class TasksService {
  constructor(
    private readonly db: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async create(customerId: string, dto: CreateTaskDto) {
    const category = await this.db.taskCategory.findFirst({
      where: { id: dto.categoryId, isActive: true },
    })

    if (!category) throw new NotFoundException('Task category not found')

    if (!dto.addressId && !dto.address) {
      throw new BadRequestException(
        'Either addressId or address must be provided',
      )
    }

    const expiresAt = new Date(
      Date.now() + (dto.expiresInMinutes ?? 60) * 60_000,
    )
    const handoffPin = Math.floor(1000 + Math.random() * 9000).toString()

    const created = await this.db.$transaction(async (tx) => {
      const addressId = await this.resolveAddressId(
        tx,
        customerId,
        dto.addressId,
        dto.address,
      )
      const pickupAddressId =
        dto.pickupAddressId || dto.pickupAddress
          ? await this.resolveAddressId(
              tx,
              customerId,
              dto.pickupAddressId,
              dto.pickupAddress,
            )
          : undefined

      return tx.task.create({
        data: {
          title: dto.title,
          description: dto.description,
          categoryId: dto.categoryId,
          budgetCentavos: dto.budgetCentavos,
          itemBudgetCentavos: dto.itemBudgetCentavos,
          pabiliFundingMethod: dto.pabiliFundingMethod,
          paymentMethod: dto.paymentMethod ?? 'COD',
          addressId,
          pickupAddressId,
          photoUrls: dto.photoUrls ?? [],
          handoffPin,
          expiresAt,
          customerId,
        },
        include: TASK_INCLUDE,
      })
    })

    this.eventsGateway.emitNewTaskZone(
      created.address.city,
      created.address.barangay,
      this.sanitizeForViewer(created),
    )
    return created
  }

  async findCategories() {
    return this.db.taskCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    })
  }

  async findWorkerFeed(query: TaskFeedQueryDto) {
    const limit = query.limit ?? 20

    // PostGIS geospatial query when worker coordinates are provided
    if (query.latitude !== undefined && query.longitute !== undefined) {
      const radiusMeters = query.radiusMeters ?? 5000
      const rows = await this.db.$queryRaw<
        Array<{ id: string; distanceMeters: number }>
      >`
        SELECT
          t.id,
          ST_Distance(
            ST_SetSRID(ST_MakePoint(a.longitude, a.latitude), 4326)::geography,
            ST_SetSRID(ST_MakePoint(${query.longitute}, ${query.latitude}), 4326)::geography
          ) AS "distanceMeters"
        FROM tasks t
        INNER JOIN addresses a ON a.id = t."addressId"
        WHERE t.status = 'OPEN'
          AND (t."expiresAt" IS NULL OR t."expiresAt" > NOW())
          AND a.latitude IS NOT NULL
          AND a.longitude IS NOT NULL
          AND (${query.categoryId ?? null}::text IS NULL OR t."categoryId" = ${query.categoryId ?? null})
          AND ST_DWithin(
            ST_SetSRID(ST_MakePoint(a.longitude, a.latitude), 4326)::geography,
            ST_SetSRID(ST_MakePoint(${query.longitute}, ${query.latitude}), 4326)::geography,
            ${radiusMeters}
          )
        ORDER BY "distanceMeters" ASC, t."createdAt" DESC
        LIMIT ${limit}
      `

      if (rows.length === 0) return []

      const distanceById = new Map(
        rows.map((row) => [row.id, Math.round(row.distanceMeters)]),
      )
      const tasks = await this.db.task.findMany({
        where: { id: { in: rows.map((row) => row.id) } },
        include: TASK_INCLUDE,
      })

      return tasks
        .map((task) => ({
          ...this.sanitizeForViewer(task),
          distanceMeters: distanceById.get(task.id) ?? null,
        }))
        .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0))
    }

    // Fallback barangay/city filter when GPS coordinates are omitted
    const tasks = await this.db.task.findMany({
      where: {
        status: TaskStatus.OPEN,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        ...(query.categoryId && { categoryId: query.categoryId }),
        ...(query.city || query.barangay
          ? {
              address: {
                ...(query.city && { city: query.city }),
                ...(query.barangay && { barangay: query.barangay }),
              },
            }
          : {}),
      },
      include: TASK_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: limit,
    })

    return tasks.map((task) => this.sanitizeForViewer(task))
  }

  async findOne(taskId: string, viewerId: string) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        ...TASK_INCLUDE,
        applications: {
          include: {
            worker: {
              select: {
                id: true,
                fullName: true,
                ratingAvg: true,
                ratingCount: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    })

    if (!task) throw new NotFoundException('Task not found')

    return task.customerId === viewerId ? task : this.sanitizeForViewer(task)
  }

  async apply(taskId: string, workerId: string, dto: ApplyTaskDto) {
    const task = await this.db.task.findUnique({ where: { id: taskId } })
    if (!task) throw new NotFoundException('Task not found')
    if (task.status !== TaskStatus.OPEN)
      throw new BadRequestException('Task is no longer open')
    if (task.customerId === workerId)
      throw new ForbiddenException('Cannot apply to your own task')

    return this.db.taskApplication.upsert({
      where: { taskId_workerId: { taskId, workerId } },
      create: {
        taskId,
        workerId,
        note: dto.note,
        status: ApplicationStatus.PENDING,
      },
      update: { note: dto.note, status: ApplicationStatus.PENDING },
    })
  }

  async accept(taskId: string, actorId: string, dto: AcceptTaskDto) {
    const updated = await this.db.$transaction(async (tx) => {
      const task = await tx.task.findUnique({ where: { id: taskId } })
      if (!task) throw new NotFoundException('Task not found')

      if (task.expiresAt && task.expiresAt <= new Date())
        throw new GoneException('This task has expired')

      let assignedWorkerId = actorId
      if (dto.applicationId) {
        if (task.customerId !== actorId) {
          throw new ForbiddenException(
            'Only the task customer can accept an application',
          )
        }
        const application = await tx.taskApplication.findFirst({
          where: {
            id: dto.applicationId,
            taskId,
            status: ApplicationStatus.PENDING,
          },
        })
        if (!application)
          throw new NotFoundException('Pending application not found')
        assignedWorkerId = application.workerId
      } else if (task.customerId === actorId) {
        throw new ForbiddenException('Customer cannot self-assign as worker')
      }

      const worker = await tx.user.findUnique({
        where: { id: assignedWorkerId },
        select: { roles: true, codBlocked: true, abonoLimitCentavos: true },
      })
      if (!worker?.roles.includes(Role.WORKER)) {
        throw new ForbiddenException('Assigned user is not a Ekstra worker')
      }
      if (task.paymentMethod === 'COD' && worker.codBlocked) {
        throw new ForbiddenException(
          'Worker is currently blocked from COD tasks',
        )
      }
      if (
        task.pabiliFundingMethod === 'WORKER_ABONO' &&
        (task.itemBudgetCentavos ?? 0) > worker.abonoLimitCentavos
      ) {
        throw new BadRequestException('Item budget exceeds worker abono limit')
      }

      // Atomic compare-and-set to prevent double-booking race conditions
      const claimed = await tx.task.updateMany({
        where: {
          id: taskId,
          status: TaskStatus.OPEN,
          workerId: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        data: {
          status: TaskStatus.ASSIGNED,
          workerId: assignedWorkerId,
          assignedAt: new Date(),
        },
      })
      if (claimed.count === 0) {
        throw new ConflictException('Task is no longer open or has expired')
      }

      await tx.taskApplication.updateMany({
        where: { taskId, workerId: assignedWorkerId },
        data: { status: ApplicationStatus.ACCEPTED },
      })
      await tx.taskApplication.updateMany({
        where: {
          taskId,
          workerId: { not: assignedWorkerId },
          status: ApplicationStatus.PENDING,
        },
        data: { status: ApplicationStatus.REJECTED },
      })

      return tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: TASK_INCLUDE,
      })
    })

    const sanitized = this.sanitizeForViewer(updated)
    this.eventsGateway.emitTaskStatusChanged(taskId, {
      taskId,
      status: updated.status,
      task: sanitized,
    })
    return updated.customerId === actorId ? updated : sanitized
  }

  async updatTransitionStatus(
    taskId: string,
    actorId: string,
    dto: TransitionTaskDto,
  ) {
    const task = await this.db.task.findUnique({ where: { id: taskId } })
    if (!task) throw new NotFoundException('Task not found')

    const isCustomer = task.customerId === actorId
    const isWorker = task.workerId === actorId
    if (!isCustomer && !isWorker) {
      throw new ForbiddenException('You are not a participant of this task')
    }

    const allowed = ALLOWED_TRANSITIONS[task.status]
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot transition from ${task.status} to ${dto.status}`,
      )
    }

    const data: Prisma.TaskUpdateManyMutationInput = { status: dto.status }

    if (dto.status === TaskStatus.IN_TRANSIT) {
      if (!isWorker)
        throw new ForbiddenException('Only worker can mark IN_TRANSIT')
      if (!dto.receiptUrl)
        throw new BadRequestException('receiptUrl is required for IN_TRANSIT')
      data.receiptUrl = dto.receiptUrl
      data.purchasedAt = new Date()
    }

    if (dto.status === TaskStatus.ARRIVED) {
      if (!isWorker)
        throw new ForbiddenException('Only worker can check in as ARRIVED')
      data.arrivedAt = new Date()
    }

    if (dto.status === TaskStatus.COMPLETED) {
      if (isWorker && dto.handoffPin !== task.handoffPin) {
        throw new BadRequestException('Invalid 4-digit handoff PIN')
      }
      data.completedAt = new Date()
      if (dto.deliveryProofUrl) data.deliveryProofUrl = dto.deliveryProofUrl
    }

    if (dto.status === TaskStatus.NO_SHOW) {
      if (!isWorker)
        throw new ForbiddenException('Only worker can report NO_SHOW')
      if (
        !task.arrivedAt ||
        Date.now() - task.arrivedAt.getTime() < 10 * 60_000
      ) {
        throw new BadRequestException(
          'Must wait at least 10 minutes after ARRIVED',
        )
      }
      if (!dto.failureProofUrl) {
        throw new BadRequestException('failureProofUrl is required for NO_SHOW')
      }
      data.failureReason = FailureReason.CUSTOMER_NO_SHOW
      data.failureProofUrl = dto.failureProofUrl
      data.failureNote = dto.failureNote
      data.cancelledAt = new Date()
      data.cancelledByRole = Role.WORKER
    }

    if (
      dto.status === TaskStatus.CANCELLED ||
      dto.status === TaskStatus.DISPUTED
    ) {
      data.failureReason = dto.failureReason ?? FailureReason.OTHER
      data.failureNote = dto.failureNote
      data.failureProofUrl = dto.failureProofUrl
      if (dto.status === TaskStatus.CANCELLED) {
        data.cancelledAt = new Date()
        data.cancelledByRole = isCustomer ? Role.CUSTOMER : Role.WORKER
      }
    }

    const updated = await this.db.$transaction(async (tx) => {
      const result = await tx.task.updateMany({
        where: { id: taskId, status: task.status },
        data,
      })

      if (result.count === 0)
        throw new ConflictException(
          'Task status changed concurrently; please refresh and retry',
        )

      return tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: TASK_INCLUDE,
      })
    })

    const sanitized = this.sanitizeForViewer(updated)
    this.eventsGateway.emitTaskStatusChanged(taskId, {
      taskId,
      status: updated.status,
      task: sanitized,
    })

    return isCustomer ? updated : this.sanitizeForViewer(updated)
  }

  private async resolveAddressId(
    tx: Prisma.TransactionClient,
    userId: string,
    addressId?: string,
    inline?: TaskAddressInputDto,
  ): Promise<string> {
    if (addressId) {
      const existing = await tx.address.findFirst({
        where: { id: addressId, userId },
      })
      if (!existing)
        throw new NotFoundException(`Address ${addressId} not found`)
      return existing.id
    }
    const created = await tx.address.create({
      data: {
        userId: null, // ad-hoc task/store location
        label: inline!.label,
        house_number: inline!.house_number,
        street: inline!.street,
        barangay: inline!.barangay,
        city: inline!.city,
        province: inline!.province,
        landmark: inline!.landmark,
        latitude: inline!.latitude,
        longitude: inline!.longitude,
      },
    })
    return created.id
  }

  private sanitizeForViewer<T extends { handoffPin?: string | null }>(
    task: T,
  ): Omit<T, 'handoffPin'> {
    const { handoffPin: _, ...rest } = task
    return rest
  }
}
