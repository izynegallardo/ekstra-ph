import 'dotenv/config'
import { createHmac } from 'node:crypto'
import { ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestExpressApplication } from '@nestjs/platform-express'
import { Test, TestingModule } from '@nestjs/testing'
import { KycStatus } from '@prisma/client'
import request from 'supertest'
import { AppModule } from '../src/app.module.js'
import { DatabaseService } from '../src/database/database.service.js'

interface TestUser {
  id: string
  token: string
}

interface TaskCategorySummary {
  id: string
  slug: string
  label: string
}

describe('Tasks, Payments & Chat (e2e)', () => {
  let application: NestExpressApplication
  let databaseService: DatabaseService
  let configService: ConfigService

  const createdUserIds: string[] = []
  const createdTaskIds: string[] = []
  const createdAddressIds: string[] = []
  let phoneCounter = 0

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile()

    application = moduleFixture.createNestApplication<NestExpressApplication>({
      rawBody: true,
    })
    application.setGlobalPrefix('api')
    application.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    )
    await application.init()

    databaseService = application.get(DatabaseService)
    configService = application.get(ConfigService)
  })

  afterAll(async () => {
    if (createdTaskIds.length > 0) {
      await databaseService.message.deleteMany({
        where: { taskId: { in: createdTaskIds } },
      })
      await databaseService.payment.deleteMany({
        where: { taskId: { in: createdTaskIds } },
      })
      await databaseService.taskApplication.deleteMany({
        where: { taskId: { in: createdTaskIds } },
      })
      await databaseService.task.deleteMany({
        where: { id: { in: createdTaskIds } },
      })
    }
    if (createdAddressIds.length > 0) {
      await databaseService.address.deleteMany({
        where: { id: { in: createdAddressIds } },
      })
    }
    if (createdUserIds.length > 0) {
      await databaseService.address.deleteMany({
        where: { userId: { in: createdUserIds } },
      })
      await databaseService.user.deleteMany({
        where: { id: { in: createdUserIds } },
      })
    }
    await application.close()
  })

  function generatePhoneNumber(): string {
    phoneCounter += 1
    const timestampSuffix = String(Date.now()).slice(-5)
    const sequenceSuffix = String(phoneCounter).padStart(2, '0')
    return `0917${timestampSuffix}${sequenceSuffix}`
  }

  async function createUser(
    displayName: string,
    roles: ('CUSTOMER' | 'WORKER')[],
    options?: { activeRole?: 'CUSTOMER' | 'WORKER'; verifiedKyc?: boolean },
  ): Promise<TestUser> {
    const [firstName, ...remainingNameParts] = displayName.trim().split(/\s+/)
    const lastName = remainingNameParts.join(' ') || 'User'

    const registerResponse = await request(application.getHttpServer())
      .post('/api/auth')
      .send({
        firstName,
        lastName,
        phone: generatePhoneNumber(),
        password: 'password123',
        barangay: 'Mojon',
        city: 'Malolos',
        province: 'Bulacan',
        roles,
      })
      .expect(201)

    const token: string =
      registerResponse.body.accessToken ?? registerResponse.body.access_token

    const profileResponse = await request(application.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    const userId: string = profileResponse.body.id
    createdUserIds.push(userId)

    if (options?.verifiedKyc) {
      await databaseService.user.update({
        where: { id: userId },
        data: { kycStatus: KycStatus.VERIFIED },
      })
    }

    if (options?.activeRole) {
      await request(application.getHttpServer())
        .patch('/api/users/me/role')
        .set('Authorization', `Bearer ${token}`)
        .send({ role: options.activeRole })
        .expect(200)
    }

    return { id: userId, token }
  }

  async function findCategories(token: string): Promise<TaskCategorySummary[]> {
    const categoriesResponse = await request(application.getHttpServer())
      .get('/api/tasks/categories')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    expect(categoriesResponse.body.length).toBeGreaterThan(0)
    return categoriesResponse.body as TaskCategorySummary[]
  }

  function buildPaymongoWebhookSignature(rawBody: string): string | undefined {
    const webhookSecret = configService
      .get<string>('PAYMONGO_WEBHOOK_SECRET')
      ?.trim()
    if (!webhookSecret) return undefined

    const timestamp = Math.floor(Date.now() / 1000)
    const signature = createHmac('sha256', webhookSecret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex')

    return `t=${timestamp},te=${signature},li=${signature}`
  }

  it('completes a COD task with participant chat messaging, pagination, read receipts, and worker settlement', async () => {
    const customer = await createUser('COD Customer', ['CUSTOMER'])
    const worker = await createUser('COD Worker', ['CUSTOMER', 'WORKER'], {
      activeRole: 'WORKER',
      verifiedKyc: true,
    })
    const outsider = await createUser('Outsider User', ['CUSTOMER'])

    const categories = await findCategories(customer.token)
    const standardCategory =
      categories.find((category) => category.slug.toUpperCase() !== 'PABILI') ??
      categories[0]

    const taskResponse = await request(application.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        title: 'Clean front yard (COD)',
        description: 'Sweep leaves and bag garden waste',
        categoryId: standardCategory.id,
        budgetCentavos: 15000,
        paymentMethod: 'COD',
        address: {
          barangay: 'Mojon',
          city: 'Malolos',
          province: 'Bulacan',
          latitude: 14.8527,
          longitude: 120.816,
        },
      })
      .expect(201)

    const taskId: string = taskResponse.body.id
    const handoffPin: string = taskResponse.body.handoffPin
    createdTaskIds.push(taskId)
    if (taskResponse.body.addressId) {
      createdAddressIds.push(taskResponse.body.addressId)
    }

    expect(taskResponse.body.paymentMethod).toBe('COD')
    expect(handoffPin).toMatch(/^\d{4}$/)

    // Messaging is blocked while task is still OPEN
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ content: 'Hello before assignment' })
      .expect(400)

    // Worker accepts the COD task
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/accept`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({})
      .expect(201)

    // Non-participant cannot send or read messages
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ content: 'Unauthorized message' })
      .expect(403)

    await request(application.getHttpServer())
      .get(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(403)

    // Customer sends a TEXT message and worker replies with TEXT and IMAGE messages
    const firstMessageResponse = await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ type: 'TEXT', content: 'Gate is open, see you soon!' })
      .expect(201)

    expect(firstMessageResponse.body.type).toBe('TEXT')
    expect(firstMessageResponse.body.senderId).toBe(customer.id)

    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ type: 'TEXT', content: 'On my way now.' })
      .expect(201)

    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({
        type: 'IMAGE',
        content: 'https://example.com/uploads/yard-before.jpg',
      })
      .expect(201)

    // Paginated message history (limit=2, then cursor)
    const firstPageResponse = await request(application.getHttpServer())
      .get(`/api/tasks/${taskId}/messages?limit=2`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)

    expect(firstPageResponse.body).toHaveLength(2)
    const cursorId: string = firstPageResponse.body[1].id

    const secondPageResponse = await request(application.getHttpServer())
      .get(`/api/tasks/${taskId}/messages?limit=2&cursor=${cursorId}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)

    expect(secondPageResponse.body).toHaveLength(1)
    expect(secondPageResponse.body[0].id).toBe(firstMessageResponse.body.id)

    // Customer marks worker's 2 messages as read
    const readResponse = await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/messages/read`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)

    expect(readResponse.body.updatedCount).toBe(2)

    // Worker transitions task: ASSIGNED -> IN_PROGRESS -> COMPLETED (with handoffPin)
    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ status: 'IN_PROGRESS' })
      .expect(200)

    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ status: 'COMPLETED', handoffPin })
      .expect(200)

    // Messaging is locked once the task is COMPLETED
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ content: 'Thank you!' })
      .expect(400)

    // Customer cannot settle COD; only the assigned worker confirms COD cash receipt
    await request(application.getHttpServer())
      .patch(`/api/payments/tasks/${taskId}/settle`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({})
      .expect(403)

    const settleResponse = await request(application.getHttpServer())
      .patch(`/api/payments/tasks/${taskId}/settle`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ referenceNote: 'Paid in cash on handoff' })
      .expect(200)

    expect(settleResponse.body.payment.method).toBe('COD')
    expect(settleResponse.body.payment.escrowStatus).toBe('RELEASED')
    expect(settleResponse.body.payment.releasedCentavos).toBe(15000)
    expect(settleResponse.body.breakdown.totalPayableCentavos).toBe(15000)
  })

  it('completes a DIRECT_QR task with worker payout QR details, chat messaging, and QR settlement', async () => {
    const customer = await createUser('Direct QR Customer', ['CUSTOMER'])
    const worker = await createUser(
      'Direct QR Worker',
      ['CUSTOMER', 'WORKER'],
      {
        activeRole: 'WORKER',
        verifiedKyc: true,
      },
    )

    // Worker configures personal QR code and payout phone
    await request(application.getHttpServer())
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${worker.token}`)
      .send({
        qrCodeUrl: 'https://example.com/qr/worker-gcash-qr.png',
        payoutPhone: '09171234567',
      })
      .expect(200)

    const categories = await findCategories(customer.token)
    const standardCategory =
      categories.find((category) => category.slug.toUpperCase() !== 'PABILI') ??
      categories[0]

    const taskResponse = await request(application.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        title: 'Help move dining table (DIRECT_QR)',
        description: 'Carry table from garage to second floor',
        categoryId: standardCategory.id,
        budgetCentavos: 25000,
        paymentMethod: 'DIRECT_QR',
        address: {
          barangay: 'Mojon',
          city: 'Malolos',
          province: 'Bulacan',
          latitude: 14.8527,
          longitude: 120.816,
        },
      })
      .expect(201)

    const taskId: string = taskResponse.body.id
    createdTaskIds.push(taskId)
    if (taskResponse.body.addressId) {
      createdAddressIds.push(taskResponse.body.addressId)
    }

    // DIRECT_QR payment cannot be initiated before a worker is assigned
    await request(application.getHttpServer())
      .post(`/api/payments/tasks/${taskId}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ method: 'DIRECT_QR' })
      .expect(400)

    // Worker accepts the task
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/accept`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({})
      .expect(201)

    // Customer initiates DIRECT_QR payment and receives worker QR details
    const paymentResponse = await request(application.getHttpServer())
      .post(`/api/payments/tasks/${taskId}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ method: 'DIRECT_QR' })
      .expect(201)

    expect(paymentResponse.body.payment.method).toBe('DIRECT_QR')
    expect(paymentResponse.body.payment.escrowStatus).toBe('UNPAID')
    expect(paymentResponse.body.checkoutUrl).toBeNull()
    expect(paymentResponse.body.workerPayout).toEqual({
      workerId: worker.id,
      firstName: 'Direct',
      middleName: null,
      lastName: 'QR Worker',
      suffix: null,
      qrCodeUrl: 'https://example.com/qr/worker-gcash-qr.png',
      payoutPhone: '09171234567',
    })

    // Exchange chat messages during the task
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ content: 'I have arrived outside the house.' })
      .expect(201)

    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ content: 'Coming out now, I will scan your QR after!' })
      .expect(201)

    // Worker starts task, customer confirms completion
    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ status: 'IN_PROGRESS' })
      .expect(200)

    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ status: 'COMPLETED' })
      .expect(200)

    // Worker confirms receipt of Direct QR transfer
    const settleResponse = await request(application.getHttpServer())
      .patch(`/api/payments/tasks/${taskId}/settle`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ referenceNote: 'GCash Ref #987654321' })
      .expect(200)

    expect(settleResponse.body.payment.escrowStatus).toBe('RELEASED')
    expect(settleResponse.body.payment.releasedCentavos).toBe(25000)

    // Verify payment lookup endpoint returns workerPayout and breakdown
    const findPaymentResponse = await request(application.getHttpServer())
      .get(`/api/payments/tasks/${taskId}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)

    expect(findPaymentResponse.body.payment.escrowStatus).toBe('RELEASED')
    expect(findPaymentResponse.body.workerPayout.payoutPhone).toBe(
      '09171234567',
    )
  })

  it('completes an escrow Pabili task across GCASH/MAYA/QRPH/IN_APP_WALLET with PayMongo webhook, receipt chat messages, and partial refund', async () => {
    const customer = await createUser('Escrow Customer', ['CUSTOMER'])
    const worker = await createUser('Escrow Worker', ['CUSTOMER', 'WORKER'], {
      activeRole: 'WORKER',
      verifiedKyc: true,
    })

    const categories = await findCategories(customer.token)
    const pabiliCategory = categories.find(
      (category) => category.slug.toUpperCase() === 'PABILI',
    )
    expect(pabiliCategory).toBeDefined()

    const dropoffLatitude = 14.8527
    const dropoffLongitude = 120.816

    const taskResponse = await request(application.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        title: 'Buy pharmacy medicine (Escrow Pabili)',
        description: 'Pick up paracetamol and vitamin C from Mercury Drug',
        categoryId: pabiliCategory!.id,
        budgetCentavos: 10000, // ₱100.00 service fee
        itemBudgetCentavos: 50000, // ₱500.00 estimated items
        pabiliFundingMethod: 'WORKER_ABONO',
        paymentMethod: 'IN_APP_WALLET',
        address: {
          barangay: 'Mojon',
          city: 'Malolos',
          province: 'Bulacan',
          latitude: dropoffLatitude,
          longitude: dropoffLongitude,
        },
      })
      .expect(201)

    const taskId: string = taskResponse.body.id
    const handoffPin: string = taskResponse.body.handoffPin
    createdTaskIds.push(taskId)
    if (taskResponse.body.addressId) {
      createdAddressIds.push(taskResponse.body.addressId)
    }

    // Worker cannot accept an escrow task before payment is HELD
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/accept`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({})
      .expect(400)

    // Customer can switch between escrow payment methods while still UNPAID
    for (const escrowMethod of ['MAYA', 'QRPH', 'IN_APP_WALLET', 'GCASH']) {
      const checkoutResponse = await request(application.getHttpServer())
        .post(`/api/payments/tasks/${taskId}`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ method: escrowMethod })
        .expect(201)

      expect(checkoutResponse.body.payment.method).toBe(escrowMethod)
      expect(checkoutResponse.body.payment.escrowStatus).toBe('UNPAID')
      expect(checkoutResponse.body.payment.amountCentavos).toBe(60000)
      expect(checkoutResponse.body.checkoutUrl).toBeTruthy()
      expect(checkoutResponse.body.payment.providerRefId).toBeTruthy()
    }

    const latestPaymentResponse = await request(application.getHttpServer())
      .get(`/api/payments/tasks/${taskId}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)

    const providerRefId: string =
      latestPaymentResponse.body.payment.providerRefId

    // Simulate PayMongo webhook marking escrow as HELD
    const webhookPayload = {
      data: {
        attributes: {
          type: 'checkout_session.payment.paid',
          data: {
            id: providerRefId,
            attributes: {
              reference_number: taskId,
              metadata: { taskId },
              payments: [
                {
                  attributes: {
                    amount: 60000,
                    currency: 'PHP',
                  },
                },
              ],
            },
          },
        },
      },
    }
    const serializedWebhookPayload = JSON.stringify(webhookPayload)
    const signatureHeader = buildPaymongoWebhookSignature(
      serializedWebhookPayload,
    )

    const firstWebhookRequest = request(application.getHttpServer())
      .post('/api/payments/webhooks/paymongo')
      .set('Content-Type', 'application/json')
    if (signatureHeader) {
      firstWebhookRequest.set('Paymongo-Signature', signatureHeader)
    }
    const firstWebhookResponse = await firstWebhookRequest
      .send(serializedWebhookPayload)
      .expect(201)

    expect(firstWebhookResponse.body.received).toBe(true)
    expect(firstWebhookResponse.body.payment.escrowStatus).toBe('HELD')

    // Replaying the same webhook must be idempotent
    const replayWebhookRequest = request(application.getHttpServer())
      .post('/api/payments/webhooks/paymongo')
      .set('Content-Type', 'application/json')
    if (signatureHeader) {
      replayWebhookRequest.set('Paymongo-Signature', signatureHeader)
    }
    const replayWebhookResponse = await replayWebhookRequest
      .send(serializedWebhookPayload)
      .expect(201)

    expect(replayWebhookResponse.body.idempotent).toBe(true)

    // Now worker can accept the funded escrow task
    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/accept`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({})
      .expect(201)

    // Worker transitions to PURCHASING and chats with customer
    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ status: 'PURCHASING' })
      .expect(200)

    await request(application.getHttpServer())
      .post(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ content: 'At the pharmacy counter now.' })
      .expect(201)

    // Worker submits Pabili receipt (₱380.00 actual < ₱500.00 estimated -> ₱120.00 refund)
    const receiptUrl = 'https://example.com/receipts/mercury-drug-001.jpg'
    const receiptResponse = await request(application.getHttpServer())
      .patch(`/api/payments/tasks/${taskId}/receipt`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({
        receiptUrl,
        itemReceiptCentavos: 38000,
        note: 'Generic brand was cheaper',
      })
      .expect(200)

    expect(receiptResponse.body.payment.itemReceiptCentavos).toBe(38000)
    expect(receiptResponse.body.breakdown.totalPayableCentavos).toBe(48000)

    // Submitting a receipt automatically posts receipt IMAGE + summary TEXT in chat
    const messagesResponse = await request(application.getHttpServer())
      .get(`/api/tasks/${taskId}/messages`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)

    expect(messagesResponse.body).toHaveLength(3)
    expect(
      messagesResponse.body.some(
        (message: { type: string; content: string }) =>
          message.type === 'IMAGE' && message.content === receiptUrl,
      ),
    ).toBe(true)
    expect(
      messagesResponse.body.some(
        (message: { type: string; content: string }) =>
          message.type === 'TEXT' &&
          message.content.includes('Receipt uploaded: ₱380.00 items'),
      ),
    ).toBe(true)

    // Worker completes Pabili lifecycle: PURCHASING -> IN_TRANSIT -> ARRIVED -> COMPLETED
    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ status: 'IN_TRANSIT', receiptUrl })
      .expect(200)

    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({
        status: 'ARRIVED',
        latitude: dropoffLatitude,
        longitude: dropoffLongitude,
      })
      .expect(200)

    await request(application.getHttpServer())
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({ status: 'COMPLETED', handoffPin })
      .expect(200)

    // Worker cannot release escrow; only customer can release escrowed funds
    await request(application.getHttpServer())
      .patch(`/api/payments/tasks/${taskId}/settle`)
      .set('Authorization', `Bearer ${worker.token}`)
      .send({})
      .expect(403)

    // Customer releases escrow -> worker gets ₱480.00, customer refunded ₱120.00
    const settleResponse = await request(application.getHttpServer())
      .patch(`/api/payments/tasks/${taskId}/settle`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({})
      .expect(200)

    expect(settleResponse.body.payment.escrowStatus).toBe('PARTIALLY_REFUNDED')
    expect(settleResponse.body.payment.releasedCentavos).toBe(48000)
    expect(settleResponse.body.payment.refundedCentavos).toBe(12000)
    expect(settleResponse.body.breakdown.totalPayableCentavos).toBe(48000)
  })
})
