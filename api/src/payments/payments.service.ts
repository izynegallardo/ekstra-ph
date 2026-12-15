import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import { CreatePaymentDto } from './dto/create-payment.dto.js'
import { DatabaseService } from '../database/database.service.js'
import { USER_NAME_SELECT } from '../database/selects/user.select.js'
import { PaymongoClient } from './paymongo.client.js'
import { ChatService } from '../chat/chat.service.js'
import { EventsGateway } from '../gateway/events.gateway.js'
import { EscrowStatus, Prisma, Role, TaskStatus } from '@prisma/client'
import { SubmitReceiptDto } from './dto/submit-receipt.dto.js'
import { RefundPaymentDto, SettlePaymentDto } from './dto/settle-payment.dto.js'
import { QueuesService } from '../queues/queues.service.js'

const ESCROW_METHODS = new Set(['IN_APP_WALLET', 'GCASH', 'MAYA', 'QRPH'])
const NON_PAYABLE_TASK_STATUSES = new Set<TaskStatus>([
  TaskStatus.COMPLETED,
  TaskStatus.CANCELLED,
  TaskStatus.NO_SHOW,
  TaskStatus.DISPUTED,
])
const RECEIPT_ALLOWED_TASK_STATUSES = new Set<TaskStatus>([
  TaskStatus.ASSIGNED,
  TaskStatus.PURCHASING,
])
const FINALIZED_ESCROW_STATUSES = new Set<EscrowStatus>([
  EscrowStatus.RELEASED,
  EscrowStatus.PARTIALLY_REFUNDED,
  EscrowStatus.REFUNDED,
  EscrowStatus.FROZEN,
])

@Injectable()
export class PaymentsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly paymongoClient: PaymongoClient,
    private readonly chatService: ChatService,
    private readonly eventsGateway: EventsGateway,
    private readonly queueService: QueuesService,
  ) {}

  async create(
    taskId: string,
    customerId: string,
    createPaymentInput: CreatePaymentDto,
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        payment: true,
        worker: {
          select: {
            id: true,
            ...USER_NAME_SELECT,
            qrCodeUrl: true,
            payoutPhone: true,
          },
        },
      },
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.customerId !== customerId)
      throw new ForbiddenException('Only task customer can initiate payment')
    if (NON_PAYABLE_TASK_STATUSES.has(task.status))
      throw new BadRequestException(
        `Cannot initiate payment for a task in ${task.status} status`,
      )
    if (task.payment && task.payment.escrowStatus !== EscrowStatus.UNPAID) {
      throw new ConflictException(
        `Payment is already in ${task.payment.escrowStatus} status and cannot be overwritten`,
      )
    }

    const method = createPaymentInput.method ?? task.paymentMethod ?? 'COD'
    const totalEscrowCentavos =
      task.budgetCentavos + (task.itemBudgetCentavos ?? 0)

    if (method === 'DIRECT_QR' && !task.worker) {
      throw new BadRequestException(
        'Worker must be assigned before generating Direct Worker QR details',
      )
    }

    let checkoutUrl: string | null = null
    let providerRefId = task.payment?.providerRefId ?? null
    let providerPayload: Prisma.InputJsonValue | undefined

    if (ESCROW_METHODS.has(method)) {
      const checkoutSession = await this.paymongoClient.createCheckoutSession({
        taskId: task.id,
        title: task.title,
        amountCentavos: totalEscrowCentavos,
        method,
      })

      checkoutUrl = checkoutSession.checkoutUrl
      providerRefId = checkoutSession.providerRefId
      providerPayload = checkoutSession.rawResponse as Prisma.InputJsonValue
    }

    const payment = await this.db.payment.upsert({
      where: { taskId },
      create: {
        taskId,
        amountCentavos: totalEscrowCentavos,
        method,
        escrowStatus: EscrowStatus.UNPAID,
        providerRefId,
        providerPayload,
      },
      update: {
        amountCentavos: totalEscrowCentavos,
        method,
        ...(providerRefId && { providerRefId }),
        ...(providerPayload && { providerPayload }),
      },
    })

    this.eventsGateway.emitPaymentUpdated(taskId, {
      taskId,
      payment,
    })

    return {
      payment,
      checkoutUrl,
      breakdown: this.buildSettlementBreakdown(task, payment),
      workerPayout:
        method === 'DIRECT_QR' && task.worker
          ? {
              workerId: task.worker.id,
              firstName: task.worker.firstName,
              middleName: task.worker.middleName,
              lastName: task.worker.lastName,
              suffix: task.worker.suffix,
              qrCodeUrl: task.worker.qrCodeUrl,
              payoutPhone: task.worker.payoutPhone,
            }
          : null,
    }
  }

  async createPaymongoWebhook(
    rawBody: string,
    signatureHeader: string | undefined,
    payload: Record<string, any>,
  ) {
    const isValidSignature = this.paymongoClient.verifyWebhookSignature(
      rawBody,
      signatureHeader,
    )
    if (!isValidSignature)
      throw new UnauthorizedException('Invalid Paymongo-Signature header')

    const eventType: string | undefined = payload?.data?.attributes?.type
    if (eventType !== 'checkout_session.payment.paid')
      return { received: true, ignored: true, eventType }

    const checkoutData = payload?.data?.attributes?.data
    const providerRefId: string | undefined = checkoutData?.id
    const taskIdFromMetadata: string | undefined =
      checkoutData?.attributes?.metadata?.taskId ??
      checkoutData?.attributes?.reference_number

    if (!providerRefId && !taskIdFromMetadata) {
      throw new BadRequestException(
        'Webhook payload missing providerRefId and taskId metadata',
      )
    }

    const existingPayment = await this.db.payment.findFirst({
      where:
        providerRefId && taskIdFromMetadata
          ? {
              OR: [
                { providerRefId, taskId: taskIdFromMetadata },
                { providerRefId },
              ],
            }
          : providerRefId
            ? { providerRefId }
            : { taskId: taskIdFromMetadata },
      include: {
        task: {
          include: {
            category: {
              select: { id: true, slug: true, label: true, icon: true },
            },
            address: {
              select: {
                barangay: true,
                city: true,
                province: true,
                region: true,
                latitude: true,
                longitude: true,
              },
            },
          },
        },
      },
    })

    if (!existingPayment)
      throw new NotFoundException('Matching payment record not found')

    if (!ESCROW_METHODS.has(existingPayment.method)) {
      throw new BadRequestException(
        'Webhook payment does not correspond to an escrow payment method',
      )
    }

    // Verify paid amount and currency when present in PayMongo webhook payload
    const firstPaymentAttributes =
      checkoutData?.attributes?.payments?.[0]?.attributes
    const paidAmountCentavos: number | undefined =
      firstPaymentAttributes?.amount ??
      checkoutData?.attributes?.line_items?.[0]?.amount
    const paidCurrency: string | undefined =
      firstPaymentAttributes?.currency ??
      checkoutData?.attributes?.line_items?.[0]?.currency

    if (
      paidAmountCentavos !== undefined &&
      paidAmountCentavos !== existingPayment.amountCentavos
    ) {
      throw new BadRequestException(
        'Webhook paid amount does not match expected escrow amount',
      )
    }
    if (paidCurrency !== undefined && paidCurrency.toUpperCase() !== 'PHP') {
      throw new BadRequestException('Unsupported payment currency')
    }

    // Atomic idempotency guard: PayMongo retries webhooks up to 12 times
    const transitionResult = await this.db.payment.updateMany({
      where: { id: existingPayment.id, escrowStatus: EscrowStatus.UNPAID },
      data: {
        escrowStatus: EscrowStatus.HELD,
        heldAt: new Date(),
        providerRefId: providerRefId ?? existingPayment.providerRefId,
        providerPayload: payload as Prisma.InputJsonValue,
      },
    })

    if (transitionResult.count === 0) {
      return { received: true, idempotent: true, payment: existingPayment }
    }

    const updatedPayment = await this.db.payment.findUniqueOrThrow({
      where: { id: existingPayment.id },
    })

    this.eventsGateway.emitPaymentUpdated(existingPayment.taskId, {
      taskId: existingPayment.taskId,
      payment: updatedPayment,
    })

    await this.queueService.createNotificationJob({
      userId: existingPayment.task.customerId,
      type: 'PAYMENT_HELD',
      payload: {
        taskId: existingPayment.taskId,
        paymentId: updatedPayment.id,
        amountCentavos: updatedPayment.amountCentavos,
      },
    })

    // Broadcast OPEN escrow task to barangay workers now that funds are HELD
    if (
      existingPayment.task.status === TaskStatus.OPEN &&
      existingPayment.task.address
    ) {
      this.eventsGateway.emitNewTaskZone(
        existingPayment.task.address.city,
        existingPayment.task.address.barangay,
        {
          id: existingPayment.task.id,
          title: existingPayment.task.title,
          description: existingPayment.task.description,
          budgetCentavos: existingPayment.task.budgetCentavos,
          itemBudgetCentavos: existingPayment.task.itemBudgetCentavos,
          paymentMethod: existingPayment.task.paymentMethod,
          category: existingPayment.task.category,
          address: existingPayment.task.address,
        },
      )
    }

    return { received: true, payment: updatedPayment }
  }

  async findByTaskId(
    taskId: string,
    viewerId: string,
    viewerRoles: Role[] = [],
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        payment: true,
        worker: {
          select: {
            id: true,
            ...USER_NAME_SELECT,
            qrCodeUrl: true,
            payoutPhone: true,
          },
        },
      },
    })

    if (!task) throw new NotFoundException('Task was not found')
    const isAdmin = viewerRoles.includes(Role.ADMIN)
    if (
      task.customerId !== viewerId &&
      task.workerId !== viewerId &&
      !isAdmin
    ) {
      throw new ForbiddenException('You are not a participant of this task')
    }

    return {
      payment: task.payment,
      breakdown: this.buildSettlementBreakdown(task, task.payment),
      workerPayout:
        task.worker &&
        (task.payment?.method === 'DIRECT_QR' ||
          task.paymentMethod === 'DIRECT_QR')
          ? {
              workerId: task.worker.id,
              firstName: task.worker.firstName,
              middleName: task.worker.middleName,
              lastName: task.worker.lastName,
              suffix: task.worker.suffix,
              qrCodeUrl: task.worker.qrCodeUrl,
              payoutPhone: task.worker.payoutPhone,
            }
          : null,
    }
  }

  async updateReceipt(
    taskId: string,
    workerId: string,
    receiptInput: SubmitReceiptDto,
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        payment: true,
        worker: { select: { abonoLimitCentavos: true } },
      },
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.workerId !== workerId)
      throw new ForbiddenException('Only assigned worker can submit receipt')
    if (!RECEIPT_ALLOWED_TASK_STATUSES.has(task.status)) {
      throw new BadRequestException(
        `Cannot submit receipt while task is in ${task.status} status`,
      )
    }
    if (
      task.payment &&
      FINALIZED_ESCROW_STATUSES.has(task.payment.escrowStatus)
    ) {
      throw new BadRequestException(
        `Cannot submit receipt when payment is ${task.payment.escrowStatus}`,
      )
    }
    if (task.itemBudgetCentavos === null) {
      throw new BadRequestException(
        'Receipts can only be submitted for tasks with a Pabili item budget',
      )
    }
    const itemBudgetCentavos = task.itemBudgetCentavos
    if (receiptInput.itemReceiptCentavos > itemBudgetCentavos) {
      throw new BadRequestException(
        'Receipt total exceeds the agreed Pabili item budget',
      )
    }
    if (
      task.pabiliFundingMethod === 'WORKER_ABONO' &&
      task.worker &&
      receiptInput.itemReceiptCentavos > task.worker.abonoLimitCentavos
    ) {
      throw new BadRequestException(
        'Receipt total exceeds the worker abono limit',
      )
    }

    const updatedPayment = await this.db.$transaction(async (transaction) => {
      await transaction.task.update({
        where: { id: taskId },
        data: {
          receiptUrl: receiptInput.receiptUrl,
          purchasedAt: task.purchasedAt ?? new Date(),
        },
      })

      return transaction.payment.upsert({
        where: { taskId },
        create: {
          taskId,
          amountCentavos: task.budgetCentavos + itemBudgetCentavos,
          itemReceiptCentavos: receiptInput.itemReceiptCentavos,
          method: task.paymentMethod ?? 'COD',
          escrowStatus: EscrowStatus.UNPAID,
        },
        update: {
          itemReceiptCentavos: receiptInput.itemReceiptCentavos,
        },
      })
    })

    const receiptPesos = (receiptInput.itemReceiptCentavos / 100).toFixed(2)
    const servicePesos = (task.budgetCentavos / 100).toFixed(2)
    const totalPesos = (
      (task.budgetCentavos + receiptInput.itemReceiptCentavos) /
      100
    ).toFixed(2)

    // Post receipt photo and summary into task chat for transparent verification
    await this.chatService.create(taskId, workerId, {
      type: 'IMAGE',
      content: receiptInput.receiptUrl,
    })

    await this.chatService.create(taskId, workerId, {
      type: 'TEXT',
      content: `
        Receipt uploaded: ₱${receiptPesos} items + ₱${servicePesos} service fee = ₱${totalPesos} total.
        ${receiptInput.note ? `Note: ${receiptInput.note}` : ''}
      `,
    })

    this.eventsGateway.emitPaymentUpdated(taskId, {
      taskId,
      payment: updatedPayment,
    })

    return {
      payment: updatedPayment,
      receiptUrl: receiptInput.receiptUrl,
      breakdown: this.buildSettlementBreakdown(task, updatedPayment),
    }
  }

  async updateSettlement(
    taskId: string,
    actorId: string,
    settlementInput: SettlePaymentDto,
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: { payment: true },
    })

    if (!task) throw new NotFoundException('Task not found')
    const isCustomer = task.customerId === actorId
    const isWorker = task.workerId === actorId
    if (!isCustomer && !isWorker) {
      throw new ForbiddenException('You are not a participant of this task')
    }

    if (
      task.payment &&
      FINALIZED_ESCROW_STATUSES.has(task.payment.escrowStatus)
    ) {
      throw new ConflictException(
        `Payment is already finalized (${task.payment.escrowStatus})`,
      )
    }

    const method = task.payment?.method ?? task.paymentMethod ?? 'COD'
    const isEscrow = ESCROW_METHODS.has(method)

    if (isEscrow) {
      if (
        task.status !== TaskStatus.COMPLETED &&
        task.status !== TaskStatus.ARRIVED
      ) {
        throw new BadRequestException(
          'Escrow payment can only be settled once the worker has arrived or completed the task',
        )
      }
      if (!isCustomer) {
        throw new ForbiddenException(
          'Only the customer can release escrowed funds',
        )
      }
      if (task.payment?.escrowStatus !== EscrowStatus.HELD) {
        throw new BadRequestException(
          'Escrow funds must be HELD before they can be released',
        )
      }
    } else {
      if (task.status !== TaskStatus.COMPLETED) {
        throw new BadRequestException(
          'Cash or Direct QR payment can only be settled after the task is COMPLETED',
        )
      }
      if (!isWorker) {
        throw new ForbiddenException(
          'Only the assigned worker can confirm receipt of COD or Direct QR payment',
        )
      }
    }

    const verifiedItemCentavos =
      task.payment?.itemReceiptCentavos ?? task.itemBudgetCentavos ?? 0
    const releasedCentavos = task.budgetCentavos + verifiedItemCentavos
    const escrowedTotal =
      task.payment?.amountCentavos ??
      task.budgetCentavos + (task.itemBudgetCentavos ?? 0)
    const refundedCentavos = isEscrow
      ? Math.max(0, escrowedTotal - releasedCentavos)
      : 0
    const nextEscrowStatus =
      isEscrow && refundedCentavos > 0
        ? EscrowStatus.PARTIALLY_REFUNDED
        : EscrowStatus.RELEASED

    const existingPayload =
      task.payment?.providerPayload &&
      typeof task.payment.providerPayload === 'object' &&
      !Array.isArray(task.payment.providerPayload)
        ? (task.payment.providerPayload as Record<string, unknown>)
        : {}

    const nextPayload: Prisma.InputJsonValue | undefined =
      settlementInput.referenceNote
        ? {
            ...existingPayload,
            referenceNote: settlementInput.referenceNote,
          }
        : undefined

    const settledPayment = await this.db.$transaction(async (transaction) => {
      if (task.payment) {
        const expectedStatus = isEscrow
          ? EscrowStatus.HELD
          : EscrowStatus.UNPAID
        const updatedCount = await transaction.payment.updateMany({
          where: { id: task.payment.id, escrowStatus: expectedStatus },
          data: {
            releasedCentavos,
            refundedCentavos: refundedCentavos || null,
            escrowStatus: nextEscrowStatus,
            releasedAt: new Date(),
            ...(refundedCentavos > 0 && { refundedAt: new Date() }),
            ...(nextPayload && { providerPayload: nextPayload }),
          },
        })
        if (updatedCount.count === 0) {
          throw new ConflictException(
            'Payment was already settled or modified concurrently',
          )
        }
        return transaction.payment.findUniqueOrThrow({
          where: { id: task.payment.id },
        })
      }

      return transaction.payment.create({
        data: {
          taskId,
          amountCentavos: escrowedTotal,
          itemReceiptCentavos: verifiedItemCentavos || null,
          releasedCentavos,
          refundedCentavos: refundedCentavos || null,
          method,
          escrowStatus: nextEscrowStatus,
          releasedAt: new Date(),
          ...(nextPayload && { providerPayload: nextPayload }),
        },
      })
    })

    this.eventsGateway.emitPaymentUpdated(taskId, {
      taskId,
      payment: settledPayment,
    })

    if (task.workerId) {
      await this.queueService.createNotificationJob({
        userId: task.workerId,
        type: 'PAYMENT_RELEASED',
        payload: {
          taskId,
          paymentId: settledPayment.id,
          releasedCentavos: settledPayment.releasedCentavos,
        },
      })
    }

    return {
      payment: settledPayment,
      breakdown: this.buildSettlementBreakdown(task, settledPayment),
    }
  }

  async updateRefund(
    taskId: string,
    actorId: string,
    refundInput: RefundPaymentDto,
    actorRoles: Role[] = [],
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: { payment: true },
    })

    if (!task) throw new NotFoundException('Task not found')
    const isCustomer = task.customerId === actorId
    const isWorker = task.workerId === actorId
    const isAdmin = actorRoles.includes(Role.ADMIN)

    if (!isCustomer && !isWorker && !isAdmin) {
      throw new ForbiddenException('You are not a participant of this task')
    }
    if (!task.payment) {
      throw new NotFoundException('No payment record exists for this task')
    }

    const currentStatus = task.payment.escrowStatus

    if (refundInput.freezeOnly) {
      if (task.status !== TaskStatus.DISPUTED && !isAdmin) {
        throw new BadRequestException(
          'Escrow can only be frozen when the task is DISPUTED',
        )
      }
      if (currentStatus !== EscrowStatus.HELD) {
        throw new BadRequestException(
          `Only HELD escrow payments can be frozen (current status: ${currentStatus})`,
        )
      }
    } else {
      if (currentStatus === EscrowStatus.FROZEN) {
        if (!isAdmin) {
          throw new ForbiddenException(
            'Only an administrator can refund a frozen disputed payment',
          )
        }
      } else if (currentStatus === EscrowStatus.HELD) {
        const isCleanPrePurchaseCancel =
          task.status === TaskStatus.CANCELLED &&
          !task.purchasedAt &&
          !task.receiptUrl
        if (!isCleanPrePurchaseCancel && !isAdmin) {
          throw new BadRequestException(
            'Held escrow can only be refunded on a pre-purchase cancelled task or by an administrator',
          )
        }
      } else {
        throw new BadRequestException(
          `Payments in ${currentStatus} status cannot be refunded`,
        )
      }
    }

    const nextStatus = refundInput.freezeOnly
      ? EscrowStatus.FROZEN
      : EscrowStatus.REFUNDED

    const existingPayload =
      task.payment.providerPayload &&
      typeof task.payment.providerPayload === 'object' &&
      !Array.isArray(task.payment.providerPayload)
        ? (task.payment.providerPayload as Record<string, unknown>)
        : {}

    const updatedPayment = await this.db.$transaction(async (transaction) => {
      const updatedCount = await transaction.payment.updateMany({
        where: { id: task.payment!.id, escrowStatus: currentStatus },
        data: {
          escrowStatus: nextStatus,
          ...(nextStatus === EscrowStatus.REFUNDED && {
            refundedCentavos: task.payment!.amountCentavos,
            refundedAt: new Date(),
          }),
          ...(refundInput.reason && {
            providerPayload: {
              ...existingPayload,
              refundReason: refundInput.reason,
            } as Prisma.InputJsonValue,
          }),
        },
      })

      if (updatedCount.count === 0) {
        throw new ConflictException(
          'Payment status changed concurrently; please refresh and retry',
        )
      }

      return transaction.payment.findUniqueOrThrow({
        where: { id: task.payment!.id },
      })
    })

    this.eventsGateway.emitPaymentUpdated(taskId, {
      taskId,
      payment: updatedPayment,
    })

    return updatedPayment
  }

  private buildSettlementBreakdown(
    task: { budgetCentavos: number; itemBudgetCentavos: number | null },
    payment: {
      itemReceiptCentavos?: number | null
      releasedCentavos?: number | null
      refundedCentavos?: number | null
    } | null,
  ) {
    const serviceFeeCentavos = task.budgetCentavos
    const estimatedItemCentavos = task.itemBudgetCentavos ?? 0
    const verifiedItemCentavos =
      payment?.itemReceiptCentavos ?? estimatedItemCentavos
    const totalPayableCentavos = serviceFeeCentavos + verifiedItemCentavos

    return {
      serviceFeeCentavos,
      estimatedItemCentavos,
      verifiedItemCentavos,
      totalPayableCentavos,
      releasedCentavos: payment?.releasedCentavos ?? null,
      refundedCentavos: payment?.refundedCentavos ?? null,
    }
  }
}
