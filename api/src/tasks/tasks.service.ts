import { randomInt, timingSafeEqual } from 'node:crypto'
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
  EscrowStatus,
  FailureReason,
  KycStatus,
  Prisma,
  Role,
  TaskStatus,
} from '@prisma/client'
import { DatabaseService } from '../database/database.service.js'
import { USER_NAME_SELECT } from '../database/selects/user.select.js'
import { CreateTaskDto, TaskAddressInputDto } from './dto/create-task.dto.js'
import { TaskFeedQueryDto } from './dto/task-feed-query.dto.js'
import {
  AcceptTaskDto,
  ApplyTaskDto,
  TransitionTaskDto,
} from './dto/transition-task.dto.js'
import { EventsGateway } from '../gateway/events.gateway.js'
import { QueuesService } from '../queues/queues.service.js'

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

const WORKER_ONLY_STATUSES = new Set<TaskStatus>([
  TaskStatus.PURCHASING,
  TaskStatus.IN_PROGRESS,
  TaskStatus.IN_TRANSIT,
  TaskStatus.ARRIVED,
  TaskStatus.NO_SHOW,
])

const ESCROW_PAYMENT_METHODS = [
  'IN_APP_WALLET',
  'GCASH',
  'MAYA',
  'QRPH',
] as const

const ESCROW_METHOD_SET = new Set<string>(ESCROW_PAYMENT_METHODS)

const MAX_WORKER_ABONO_CENTAVOS = 150_000 // ₱1,500.00 platform cap for worker abono
const ARRIVAL_GEOFENCE_METERS = 250
const MAX_HANDOFF_PIN_ATTEMPTS = 5

const TASK_INCLUDE = {
  category: { select: { id: true, slug: true, label: true, icon: true } },
  address: true,
  pickupAddress: true,
  customer: {
    select: {
      id: true,
      ...USER_NAME_SELECT,
      ratingAvg: true,
      ratingCount: true,
      kycStatus: true,
    },
  },
  worker: {
    select: {
      id: true,
      ...USER_NAME_SELECT,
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
  private readonly failedPinAttempts = new Map<string, number>()

  constructor(
    private readonly db: DatabaseService,
    private readonly eventsGateway: EventsGateway,
    private readonly queueService: QueuesService,
  ) { }

  async create(customerId: string, createTaskInput: CreateTaskDto) {
    const customer = await this.db.user.findFirst({
      where: { id: customerId, deletedAt: null },
      select: {
        id: true,
        roles: true,
        activeRole: true,
        codBlocked: true,
        outstandingDebtCentavos: true,
      },
    })
    if (!customer) throw new NotFoundException('User not found')
    if (
      !customer.roles.includes(Role.CUSTOMER) ||
      customer.activeRole !== Role.CUSTOMER
    ) {
      throw new ForbiddenException(
        'Switch activeRole to CUSTOMER to post a task',
      )
    }

    const effectivePaymentMethod = createTaskInput.paymentMethod ?? 'COD'
    if (
      effectivePaymentMethod === 'COD' &&
      (customer.codBlocked || customer.outstandingDebtCentavos > 0)
    ) {
      throw new ForbiddenException(
        'COD is currently disabled for your account due to unpaid balances or strikes',
      )
    }

    const category = await this.db.taskCategory.findFirst({
      where: { id: createTaskInput.categoryId, isActive: true },
    })

    if (!category) throw new NotFoundException('Task category not found')

    const isPabili =
      category.slug.toUpperCase() === 'PABILI' ||
      (createTaskInput.itemBudgetCentavos ?? 0) > 0
    if (isPabili) {
      if (
        !createTaskInput.itemBudgetCentavos ||
        createTaskInput.itemBudgetCentavos <= 0
      ) {
        throw new BadRequestException(
          'itemBudgetCentavos must be greater than 0 for Pabili tasks',
        )
      }
      if (!createTaskInput.pabiliFundingMethod) {
        throw new BadRequestException(
          'pabiliFundingMethod is required for Pabili tasks',
        )
      }
      if (
        createTaskInput.pabiliFundingMethod === 'WORKER_ABONO' &&
        createTaskInput.itemBudgetCentavos > MAX_WORKER_ABONO_CENTAVOS
      ) {
        throw new BadRequestException(
          `WORKER_ABONO item budget cannot exceed ${MAX_WORKER_ABONO_CENTAVOS} centavos`,
        )
      }
    }

    if (!createTaskInput.addressId && !createTaskInput.address) {
      throw new BadRequestException(
        'Either addressId or address must be provided',
      )
    }

    const expiresAt = new Date(
      Date.now() + (createTaskInput.expiresInMinutes ?? 60) * 60_000,
    )
    const handoffPin = randomInt(1000, 10000).toString()

    const created = await this.db.$transaction(async (transaction) => {
      const addressId = await this.resolveAddressId(
        transaction,
        customerId,
        createTaskInput.addressId,
        createTaskInput.address,
      )
      const pickupAddressId =
        createTaskInput.pickupAddressId || createTaskInput.pickupAddress
          ? await this.resolveAddressId(
            transaction,
            customerId,
            createTaskInput.pickupAddressId,
            createTaskInput.pickupAddress,
          )
          : undefined

      if (pickupAddressId) {
        if (pickupAddressId === addressId) throw new BadRequestException('Pickup and dropoff cannot be the same address')

        const [dropoffAddress, pickupAddress] = await Promise.all([
          transaction.address.findUnique({
            where: { id: addressId },
            select: { latitude: true, longitude: true },
          }),
          transaction.address.findUnique({
            where: { id: pickupAddressId },
            select: { latitude: true, longitude: true },
          }),
        ])

        if (
          dropoffAddress?.latitude != null &&
          dropoffAddress?.longitude != null &&
          pickupAddress?.latitude != null &&
          pickupAddress?.longitude != null &&
          Math.abs(dropoffAddress.latitude - pickupAddress.latitude) < 0.00001 &&
          Math.abs(dropoffAddress.longitude - pickupAddress.longitude) < 0.00001
        ) {
          throw new BadRequestException('Pickup and dropoff cannot be at the exact same coordinates')
        }
      }

      return transaction.task.create({
        data: {
          title: createTaskInput.title,
          description: createTaskInput.description,
          categoryId: createTaskInput.categoryId,
          budgetCentavos: createTaskInput.budgetCentavos,
          itemBudgetCentavos: createTaskInput.itemBudgetCentavos,
          pabiliFundingMethod: createTaskInput.pabiliFundingMethod,
          paymentMethod: effectivePaymentMethod,
          addressId,
          pickupAddressId,
          photoUrls: createTaskInput.photoUrls ?? [],
          handoffPin,
          expiresAt,
          customerId,
        },
        include: TASK_INCLUDE,
      })
    })

    // Only broadcast immediately for non-escrow tasks; escrow tasks broadcast once HELD
    if (!ESCROW_METHOD_SET.has(effectivePaymentMethod)) {
      this.eventsGateway.emitNewTaskZone(
        created.address.city,
        created.address.barangay,
        this.sanitizeForPublicFeed(created),
      )
    }

    if (created.expiresAt) await this.queueService.createTaskExpirationJob(created.id, created.expiresAt)
    return created
  }

  async findCategories() {
    return this.db.taskCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    })
  }

  async findWorkerFeed(
    query: TaskFeedQueryDto,
    viewerId?: string,
    viewerRoles?: Role[],
  ) {
    if (
      viewerRoles &&
      !viewerRoles.includes(Role.WORKER) &&
      !viewerRoles.includes(Role.ADMIN)
    ) {
      throw new ForbiddenException(
        'Only Ekstra workers can browse the worker feed',
      )
    }

    const limit = query.limit ?? 20

    // PostGIS geospatial query when worker coordinates are provided
    if (query.latitude !== undefined && query.longitude !== undefined) {
      const radiusMeters = query.radiusMeters ?? 5000
      const rows = await this.db.$queryRaw<
        Array<{ id: string; distanceMeters: number }>
      >`
        SELECT
          t.id,
          ST_Distance(
            ST_SetSRID(ST_MakePoint(a.longitude, a.latitude), 4326)::geography,
            ST_SetSRID(ST_MakePoint(${query.longitude}, ${query.latitude}), 4326)::geography
          ) AS "distanceMeters"
        FROM tasks t
        INNER JOIN addresses a ON a.id = t."addressId"
        LEFT JOIN payments p ON p."taskId" = t.id
        WHERE t.status = 'OPEN'
          AND (${viewerId ?? null}::text IS NULL OR t."customerId" <> ${viewerId ?? null})
          AND (t."expiresAt" IS NULL OR t."expiresAt" > NOW())
          AND (
            t."paymentMethod" IS NULL
            OR t."paymentMethod" NOT IN ('IN_APP_WALLET', 'GCASH', 'MAYA', 'QRPH')
            OR p."escrowStatus" = 'HELD'
          )
          AND a.latitude IS NOT NULL
          AND a.longitude IS NOT NULL
          AND (${query.categoryId ?? null}::text IS NULL OR t."categoryId" = ${query.categoryId ?? null})
          AND ST_DWithin(
            ST_SetSRID(ST_MakePoint(a.longitude, a.latitude), 4326)::geography,
            ST_SetSRID(ST_MakePoint(${query.longitude}, ${query.latitude}), 4326)::geography,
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
          ...this.sanitizeForPublicFeed(task),
          distanceMeters: distanceById.get(task.id) ?? null,
        }))
        .sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0))
    }

    // Fallback barangay/city filter when GPS coordinates are omitted
    const tasks = await this.db.task.findMany({
      where: {
        status: TaskStatus.OPEN,
        ...(viewerId && { customerId: { not: viewerId } }),
        AND: [
          { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
          {
            OR: [
              { paymentMethod: null },
              { paymentMethod: { notIn: [...ESCROW_PAYMENT_METHODS] } },
              { payment: { is: { escrowStatus: EscrowStatus.HELD } } },
            ],
          },
        ],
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

    return tasks.map((task) => this.sanitizeForPublicFeed(task))
  }

  async findOne(taskId: string, viewerId: string, viewerRoles: Role[] = []) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        ...TASK_INCLUDE,
        applications: {
          include: {
            worker: {
              select: {
                id: true,
                ...USER_NAME_SELECT,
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

    const isCustomer = task.customerId === viewerId
    const isWorker = task.workerId === viewerId
    const isAdmin = viewerRoles.includes(Role.ADMIN)
    const isParticipant = isCustomer || isWorker || isAdmin

    if (task.status !== TaskStatus.OPEN && !isParticipant) {
      throw new ForbiddenException('You are not authorized to view this task')
    }

    const filteredTask =
      isCustomer || isAdmin
        ? task
        : {
          ...task,
          applications: task.applications.filter(
            (application) => application.workerId === viewerId,
          ),
        }

    if (isCustomer || isAdmin) {
      return filteredTask
    }

    if (isWorker) {
      return this.sanitizeForViewer(filteredTask)
    }

    return this.sanitizeForPublicFeed(filteredTask)
  }

  async apply(taskId: string, workerId: string, applyTaskInput: ApplyTaskDto) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        payment: { select: { escrowStatus: true, method: true } },
      },
    })
    if (!task) throw new NotFoundException('Task not found')
    if (task.status !== TaskStatus.OPEN)
      throw new BadRequestException('Task is no longer open')
    if (task.expiresAt && task.expiresAt <= new Date())
      throw new GoneException('This task has expired')
    if (task.customerId === workerId)
      throw new ForbiddenException('Cannot apply to your own task')

    const effectivePaymentMethod = task.payment?.method ?? task.paymentMethod
    if (
      effectivePaymentMethod &&
      ESCROW_METHOD_SET.has(effectivePaymentMethod) &&
      task.payment?.escrowStatus !== EscrowStatus.HELD
    ) {
      throw new BadRequestException('Escrow payment must be HELD before workers can apply to this task')
    }

    const worker = await this.db.user.findFirst({
      where: { id: workerId, deletedAt: null },
      select: {
        roles: true,
        kycStatus: true,
        codBlocked: true,
        abonoLimitCentavos: true,
      },
    })
    if (!worker?.roles.includes(Role.WORKER)) {
      throw new ForbiddenException('Only Ekstra workers can apply to tasks')
    }
    if (worker.kycStatus !== KycStatus.VERIFIED) {
      throw new ForbiddenException(
        'Complete KYC verification before applying to tasks',
      )
    }
    if (effectivePaymentMethod === 'COD' && worker.codBlocked) {
      throw new ForbiddenException('Worker is currently blocked from COD tasks')
    }
    if (
      task.pabiliFundingMethod === 'WORKER_ABONO' &&
      (task.itemBudgetCentavos ?? 0) > worker.abonoLimitCentavos
    ) {
      throw new BadRequestException('Item budget exceeds worker abono limit')
    }

    const existingApplication = await this.db.taskApplication.findUnique({
      where: { taskId_workerId: { taskId, workerId } },
      select: { status: true },
    })
    if (existingApplication?.status === ApplicationStatus.REJECTED) {
      throw new ForbiddenException(
        'Your application for this task was rejected',
      )
    }
    if (existingApplication?.status === ApplicationStatus.ACCEPTED) {
      throw new ConflictException(
        'Your application for this task was already accepted',
      )
    }

    return this.db.taskApplication.upsert({
      where: { taskId_workerId: { taskId, workerId } },
      create: {
        taskId,
        workerId,
        note: applyTaskInput.note,
        status: ApplicationStatus.PENDING,
      },
      update: { note: applyTaskInput.note, status: ApplicationStatus.PENDING },
    })
  }

  async accept(
    taskId: string,
    actorId: string,
    acceptTaskInput: AcceptTaskDto,
  ) {
    const updated = await this.db.$transaction(async (transaction) => {
      const task = await transaction.task.findUnique({
        where: { id: taskId },
        include: {
          payment: { select: { escrowStatus: true, method: true } },
        },
      })
      if (!task) throw new NotFoundException('Task not found')

      if (task.expiresAt && task.expiresAt <= new Date())
        throw new GoneException('This task has expired')

      const effectivePaymentMethod = task.payment?.method ?? task.paymentMethod
      if (
        effectivePaymentMethod &&
        ESCROW_METHOD_SET.has(effectivePaymentMethod) &&
        task.payment?.escrowStatus !== EscrowStatus.HELD
      ) {
        throw new BadRequestException('Escrow payment must be HELD before a worker can accept this task')
      }

      let assignedWorkerId = actorId
      if (acceptTaskInput.applicationId) {
        if (task.customerId !== actorId) {
          throw new ForbiddenException(
            'Only the task customer can accept an application',
          )
        }
        const application = await transaction.taskApplication.findFirst({
          where: {
            id: acceptTaskInput.applicationId,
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

      const worker = await transaction.user.findFirst({
        where: { id: assignedWorkerId, deletedAt: null },
        select: {
          roles: true,
          kycStatus: true,
          codBlocked: true,
          abonoLimitCentavos: true,
        },
      })
      if (!worker?.roles.includes(Role.WORKER)) {
        throw new ForbiddenException('Assigned user is not an Ekstra worker')
      }
      if (worker.kycStatus !== KycStatus.VERIFIED) {
        throw new ForbiddenException(
          'Assigned worker must complete KYC verification first',
        )
      }
      if (effectivePaymentMethod === 'COD' && worker.codBlocked) {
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
      const claimed = await transaction.task.updateMany({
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

      await transaction.taskApplication.updateMany({
        where: { taskId, workerId: assignedWorkerId },
        data: { status: ApplicationStatus.ACCEPTED },
      })
      await transaction.taskApplication.updateMany({
        where: {
          taskId,
          workerId: { not: assignedWorkerId },
          status: ApplicationStatus.PENDING,
        },
        data: { status: ApplicationStatus.REJECTED },
      })

      return transaction.task.findUniqueOrThrow({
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

    await this.queueService.deleteTaskExpirationJob(taskId)
    await this.queueService.createNotificationJob({
      userId: updated.customerId,
      type: 'TASK_ASSIGNED',
      payload: {
        taskId: updated.id,
        title: updated.title,
        workerId: updated.workerId,
      },
    })

    if (updated.workerId && acceptTaskInput.applicationId) {
      await this.queueService.createNotificationJob({
        userId: updated.customerId,
        type: 'TASK_ASSIGNED',
        payload: {
          taskId: updated.id,
          title: updated.title,
        },
      })
    }

    return updated.customerId === actorId ? updated : sanitized
  }

  async updateTransitionStatus(
    taskId: string,
    actorId: string,
    transitionInput: TransitionTaskDto,
    actorRoles: Role[] = [],
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        category: { select: { slug: true } },
        address: { select: { latitude: true, longitude: true } },
        payment: {
          select: { id: true, escrowStatus: true, amountCentavos: true },
        },
      },
    })
    if (!task) throw new NotFoundException('Task not found')

    const isCustomer = task.customerId === actorId
    const isWorker = task.workerId === actorId
    const isAdmin = actorRoles.includes(Role.ADMIN)
    if (!isCustomer && !isWorker && !isAdmin) {
      throw new ForbiddenException('You are not a participant of this task')
    }

    if (task.status === TaskStatus.DISPUTED && !isAdmin) {
      throw new ForbiddenException(
        'Only an administrator can resolve a disputed task',
      )
    }

    const allowed = ALLOWED_TRANSITIONS[task.status]
    if (!allowed.includes(transitionInput.status)) {
      throw new BadRequestException(`Cannot transition from ${task.status} to ${transitionInput.status}`)
    }

    if (WORKER_ONLY_STATUSES.has(transitionInput.status) && !isWorker) {
      throw new ForbiddenException(`Only worker can mark ${transitionInput.status}`)
    }

    const isPabiliTask = task.category.slug.toUpperCase() === 'PABILI'
    if (isPabiliTask && transitionInput.status === TaskStatus.IN_PROGRESS) {
      throw new BadRequestException('Pabili tasks must follow PURCHASING -> IN_TRANSIT -> ARRIVED')
    }
    if (!isPabiliTask && transitionInput.status === TaskStatus.PURCHASING) {
      throw new BadRequestException('PURCHASING status is only valid for Pabili tasks')
    }

    if (
      task.status === TaskStatus.PURCHASING &&
      transitionInput.status === TaskStatus.CANCELLED &&
      (task.purchasedAt || task.receiptUrl)
    ) {
      throw new BadRequestException('Cannot cancel after items have been purchased; open a dispute instead')
    }

    const data: Prisma.TaskUpdateManyMutationInput = {
      status: transitionInput.status,
    }

    if (transitionInput.status === TaskStatus.IN_TRANSIT) {
      if (!transitionInput.receiptUrl)
        throw new BadRequestException('receiptUrl is required for IN_TRANSIT')
      data.receiptUrl = transitionInput.receiptUrl
      data.purchasedAt = new Date()
    }

    if (transitionInput.status === TaskStatus.ARRIVED) {
      if (task.address.latitude !== null && task.address.longitude !== null) {
        if (
          transitionInput.latitude === undefined ||
          transitionInput.longitude === undefined
        ) {
          throw new BadRequestException('Worker latitude and longitude are required to mark ARRIVED')
        }
        const distanceMeters = this.calculateDistanceMeters(
          transitionInput.latitude,
          transitionInput.longitude,
          task.address.latitude,
          task.address.longitude,
        )
        if (distanceMeters > ARRIVAL_GEOFENCE_METERS) {
          throw new BadRequestException(`You must be within ${ARRIVAL_GEOFENCE_METERS}m of the dropoff address to mark ARRIVED`)
        }
      }
      data.arrivedAt = new Date()
    }

    if (transitionInput.status === TaskStatus.COMPLETED) {
      if (isWorker && !isAdmin) {
        const attempts = this.failedPinAttempts.get(taskId) ?? 0
        if (attempts >= MAX_HANDOFF_PIN_ATTEMPTS) {
          throw new ForbiddenException('Too many invalid handoff PIN attempts; customer must confirm completion')
        }
        if (
          !transitionInput.handoffPin ||
          !task.handoffPin ||
          !this.comparePinsConstantTime(
            transitionInput.handoffPin,
            task.handoffPin,
          )
        ) {
          this.failedPinAttempts.set(taskId, attempts + 1)
          throw new BadRequestException('Invalid 4-digit handoff PIN')
        }
        this.failedPinAttempts.delete(taskId)
      }
      data.completedAt = new Date()
      if (transitionInput.deliveryProofUrl)
        data.deliveryProofUrl = transitionInput.deliveryProofUrl
    }

    if (transitionInput.status === TaskStatus.NO_SHOW) {
      if (
        !task.arrivedAt ||
        Date.now() - task.arrivedAt.getTime() < 10 * 60_000
      ) {
        throw new BadRequestException('Must wait at least 10 minutes after ARRIVED')
      }
      if (!transitionInput.failureProofUrl) {
        throw new BadRequestException('failureProofUrl is required for NO_SHOW')
      }
      data.failureReason = FailureReason.CUSTOMER_NO_SHOW
      data.failureProofUrl = transitionInput.failureProofUrl
      data.failureNote = transitionInput.failureNote
      data.cancelledAt = new Date()
      data.cancelledByRole = Role.WORKER
    }

    if (
      transitionInput.status === TaskStatus.CANCELLED ||
      transitionInput.status === TaskStatus.DISPUTED
    ) {
      data.failureReason = transitionInput.failureReason ?? FailureReason.OTHER
      data.failureNote = transitionInput.failureNote
      data.failureProofUrl = transitionInput.failureProofUrl
      if (transitionInput.status === TaskStatus.CANCELLED) {
        data.cancelledAt = new Date()
        data.cancelledByRole = isAdmin
          ? Role.ADMIN
          : isCustomer
            ? Role.CUSTOMER
            : Role.WORKER
      }
    }

    const updated = await this.db.$transaction(async (transaction) => {
      const result = await transaction.task.updateMany({
        where: { id: taskId, status: task.status },
        data,
      })

      if (result.count === 0) throw new ConflictException('Task status changed concurrently; please refresh and retry')

      // Keep escrow ledger synchronized on cancellation / dispute
      if (task.payment && task.payment.escrowStatus === EscrowStatus.HELD) {
        if (transitionInput.status === TaskStatus.CANCELLED) {
          await transaction.payment.updateMany({
            where: { id: task.payment.id, escrowStatus: EscrowStatus.HELD },
            data: {
              escrowStatus: EscrowStatus.REFUNDED,
              refundedCentavos: task.payment.amountCentavos,
              refundedAt: new Date(),
            },
          })
        } else if (transitionInput.status === TaskStatus.DISPUTED) {
          await transaction.payment.updateMany({
            where: { id: task.payment.id, escrowStatus: EscrowStatus.HELD },
            data: {
              escrowStatus: EscrowStatus.FROZEN,
            },
          })
        }
      }

      return transaction.task.findUniqueOrThrow({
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

    return isCustomer || isAdmin ? updated : sanitized
  }

  private async resolveAddressId(
    transaction: Prisma.TransactionClient,
    userId: string,
    addressId?: string,
    inline?: TaskAddressInputDto,
  ): Promise<string> {
    if (addressId) {
      const existing = await transaction.address.findFirst({
        where: { id: addressId, userId },
      })
      if (!existing) throw new NotFoundException(`Address ${addressId} not found`)
      return existing.id
    }
    const created = await transaction.address.create({
      data: {
        userId: inline!.saveToFavorites ? userId : null,
        label: inline!.label,
        ...(inline!.type ? { type: inline!.type } : {}),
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

  private comparePinsConstantTime(providedPin: string, actualPin: string) {
    const providedBuffer = Buffer.from(providedPin, 'utf8')
    const actualBuffer = Buffer.from(actualPin, 'utf8')
    if (providedBuffer.length !== actualBuffer.length) return false
    return timingSafeEqual(providedBuffer, actualBuffer)
  }

  private calculateDistanceMeters(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const earthRadiusMeters = 6_371_000
    const toRadians = (degrees: number) => (degrees * Math.PI) / 180
    const deltaLat = toRadians(lat2 - lat1)
    const deltaLon = toRadians(lon2 - lon1)
    const haversine =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(deltaLon / 2) ** 2
    return (
      2 *
      earthRadiusMeters *
      Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
    )
  }

  private sanitizeForViewer<T extends { handoffPin?: string | null }>(
    task: T,
  ): Omit<T, 'handoffPin'> {
    const { handoffPin: _, ...rest } = task
    return rest
  }

  private sanitizeForPublicFeed<
    T extends {
      handoffPin?: string | null
      address?: {
        barangay: string
        city: string
        province?: string | null
        region?: string | null
        latitude?: number | null
        longitude?: number | null
      } | null
      pickupAddress?: {
        barangay: string
        city: string
        province?: string | null
        region?: string | null
        latitude?: number | null
        longitude?: number | null
      } | null
      worker?: {
        id: string
        firstName: string
        middleName: string | null
        lastName: string
        suffix: string | null
        ratingAvg: number
        ratingCount: number
        kycStatus: KycStatus
        qrCodeUrl?: string | null
        payoutPhone?: string | null
      } | null
    },
  >(task: T) {
    const withoutPin = this.sanitizeForViewer(task)

    const redactAddress = (
      address:
        | {
          barangay: string
          city: string
          province?: string | null
          region?: string | null
          latitude?: number | null
          longitude?: number | null
        }
        | null
        | undefined,
    ) =>
      address
        ? {
          barangay: address.barangay,
          city: address.city,
          province: address.province ?? null,
          region: address.region ?? null,
          latitude:
            address.latitude !== null && address.latitude !== undefined
              ? Number(address.latitude.toFixed(3))
              : null,
          longitude:
            address.longitude !== null && address.longitude !== undefined
              ? Number(address.longitude.toFixed(3))
              : null,
        }
        : null

    const redactedWorker = withoutPin.worker
      ? {
        id: withoutPin.worker.id,
        firstName: withoutPin.worker.firstName,
        middleName: withoutPin.worker.middleName,
        lastName: withoutPin.worker.lastName,
        suffix: withoutPin.worker.suffix,
        ratingAvg: withoutPin.worker.ratingAvg,
        ratingCount: withoutPin.worker.ratingCount,
        kycStatus: withoutPin.worker.kycStatus,
      }
      : null

    return {
      ...withoutPin,
      address: redactAddress(withoutPin.address),
      pickupAddress: redactAddress(withoutPin.pickupAddress),
      worker: redactedWorker,
    }
  }
}
