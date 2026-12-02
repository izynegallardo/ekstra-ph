import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import { CreatePaymentDto } from './dto/create-payment.dto.js'
import { DatabaseService } from '../database/database.service.js'
import { PaymongoClient } from './paymongo.client.js'
import { ChatService } from '../chat/chat.service.js'
import { EventsGateway } from '../gateway/events.gateway.js'
import { EscrowStatus, Prisma, TaskStatus } from '@prisma/client'
import { SubmitReceiptDto } from './dto/submit-receipt.dto.js'
import { RefundPaymentDto, SettlePaymentDto } from './dto/settle-payment.dto.js'

const ESCROW_METHODS = new Set(['IN_APP_WALLET', 'GCASH', 'MAYA', 'QRPH'])

@Injectable()
export class PaymentsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly paymongoClient: PaymongoClient,
    private readonly chatService: ChatService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async create(taskId: string, customerId: string, dto: CreatePaymentDto) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        payment: true,
        worker: {
          select: {
            id: true,
            fullName: true,
            qrCodeUrl: true,
            payoutPhone: true,
          },
        },
      },
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.customerId !== customerId)
      throw new ForbiddenException('Only task customer can initiate payment')
    if (task.status === TaskStatus.CANCELLED)
      throw new BadRequestException('Cannot pay for cancelled task')

    const method = dto.method ?? task.paymentMethod ?? 'COD'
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
              fullName: task.worker.fullName,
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
      return { received: true, ignore: true, eventType }

    const checkoutData = payload?.data?.attributes?.data
    const providerRefId: string | undefined = checkoutData?.id
    const taskIdFromMetadata: string | undefined =
      checkoutData?.attributes?.metadata?.taskId ??
      checkoutData?.attributes?.reference_number

    const existingPayment = await this.db.payment.findFirst({
      where: {
        OR: [
          ...(providerRefId ? [{ providerRefId }] : []),
          ...(taskIdFromMetadata ? [{ taskId: taskIdFromMetadata }] : []),
        ],
      },
    })

    if (!existingPayment)
      throw new NotFoundException('Matching payment record not found')

    // Idempotent guard: PayMongo retries webhooks up to 12 times
    if (existingPayment.escrowStatus !== EscrowStatus.UNPAID) {
      return { received: true, idempotent: true, payment: existingPayment }
    }

    const updatedPayment = await this.db.payment.update({
      where: { id: existingPayment.id },
      data: {
        escrowStatus: EscrowStatus.HELD,
        heldAt: new Date(),
        providerRefId: providerRefId ?? existingPayment.providerRefId,
        providerPayload: payload as Prisma.InputJsonValue,
      },
    })

    this.eventsGateway.emitPaymentUpdated(existingPayment.taskId, {
      taskId: existingPayment.taskId,
      payment: updatedPayment,
    })
  }

  async findByTaskId(taskId: string, viewerId: string) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: {
        payment: true,
        worker: {
          select: {
            id: true,
            fullName: true,
            qrCodeUrl: true,
            payoutPhone: true,
          },
        },
      },
    })

    if (!task) throw new NotFoundException('Task was not found')
    if (task.customerId !== viewerId && task.workerId !== viewerId) {
      throw new ForbiddenException('You are not participant of this task')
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
              fullName: task.worker.fullName,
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
      include: { payment: true },
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.workerId !== workerId)
      throw new ForbiddenException('Only assigned worker can submit receipt')
    if (
      task.itemBudgetCentavos !== null &&
      receiptInput.itemReceiptCentavos > task.itemBudgetCentavos
    ) {
      throw new BadRequestException(
        'Receipt total exceeds the agreed Pabili item budget',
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
          amountCentavos: task.budgetCentavos + (task.itemBudgetCentavos ?? 0),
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
      receiptUrl: receiptInput,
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
      task.status !== TaskStatus.COMPLETED &&
      task.status !== TaskStatus.ARRIVED
    ) {
      throw new BadRequestException(
        'Payment can only be settled once the worker has arrived or completed the task',
      )
    }

    const method = task.payment?.method ?? task.paymentMethod ?? 'COD'
    const isEscrow = ESCROW_METHODS.has(method)

    if (isEscrow && !isCustomer) {
      throw new ForbiddenException(
        'Only the customer can release escrowed funds',
      )
    }
    if (isEscrow && task.payment?.escrowStatus !== EscrowStatus.HELD) {
      throw new BadRequestException(
        'Escrow funds must be HELD before they can be released',
      )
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

    const settledPayment = await this.db.payment.upsert({
      where: { taskId },
      create: {
        taskId,
        amountCentavos: escrowedTotal,
        itemReceiptCentavos: verifiedItemCentavos || null,
        releasedCentavos,
        refundedCentavos: refundedCentavos || null,
        method,
        escrowStatus: EscrowStatus.RELEASED,
        releasedAt: new Date(),
        ...(settlementInput.referenceNote && {
          providerPayload: { referenceNote: settlementInput.referenceNote },
        }),
      },
      update: {
        releasedCentavos,
        refundedCentavos: refundedCentavos || null,
        escrowStatus: EscrowStatus.RELEASED,
        releasedAt: new Date(),
        ...(refundedCentavos > 0 && { refundedAt: new Date() }),
      },
    })

    this.eventsGateway.emitPaymentUpdated(taskId, {
      taskId,
      payment: settledPayment,
    })

    return {
      payment: settledPayment,
      breakdown: this.buildSettlementBreakdown(task, settledPayment),
    }
  }

  async updateRefund(
    taskId: string,
    actorId: string,
    refundInput: RefundPaymentDto,
  ) {
    const task = await this.db.task.findUnique({
      where: { id: taskId },
      include: { payment: true },
    })

    if (!task) throw new NotFoundException('Task not found')
    if (task.customerId !== actorId && task.workerId !== actorId) {
      throw new ForbiddenException('You are not a participant of this task')
    }
    if (!task.payment) {
      throw new NotFoundException('No payment record exists for this task')
    }
    if (task.payment.escrowStatus === EscrowStatus.RELEASED) {
      throw new BadRequestException('Released payments cannot be refunded')
    }

    const nextStatus = refundInput.freezeOnly
      ? EscrowStatus.FROZEN
      : EscrowStatus.REFUNDED

    const updatedPayment = await this.db.payment.update({
      where: { id: task.payment.id },
      data: {
        escrowStatus: nextStatus,
        ...(nextStatus === EscrowStatus.REFUNDED && {
          refundedCentavos: task.payment.amountCentavos,
          refundedAt: new Date(),
        }),
      },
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
      refundCentavos: payment?.refundedCentavos ?? null,
    }
  }
}
