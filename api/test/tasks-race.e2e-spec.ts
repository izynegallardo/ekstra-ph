import 'dotenv/config'
import { INestApplication, ValidationPipe } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { KycStatus } from '@prisma/client'
import request from 'supertest'
import { App } from 'supertest/types.js'
import { AppModule } from '../src/app.module.js'
import { DatabaseService } from '../src/database/database.service.js'

describe('Tasks Race Conditions (e2e)', () => {
  let app: INestApplication<App>
  let db: DatabaseService

  const createdUserIds: string[] = []
  const createdTaskIds: string[] = []
  const createdAddressIds: string[] = []

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile()

    app = moduleFixture.createNestApplication()
    app.setGlobalPrefix('api')
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    )
    await app.init()

    db = app.get(DatabaseService)
  })

  afterAll(async () => {
    if (createdTaskIds.length > 0) {
      await db.taskApplication.deleteMany({
        where: { taskId: { in: createdTaskIds } },
      })
      await db.task.deleteMany({ where: { id: { in: createdTaskIds } } })
    }
    if (createdAddressIds.length > 0) {
      await db.address.deleteMany({ where: { id: { in: createdAddressIds } } })
    }
    if (createdUserIds.length > 0) {
      await db.address.deleteMany({ where: { userId: { in: createdUserIds } } })
      await db.user.deleteMany({ where: { id: { in: createdUserIds } } })
    }
    await app.close()
  })

  async function registerUser(
    displayName: string,
    phone: string,
    roles: ('CUSTOMER' | 'WORKER')[],
  ): Promise<{ id: string; token: string }> {
    const [firstName, ...remainingNameParts] = displayName.trim().split(/\s+/)
    const lastName = remainingNameParts.join(' ') || 'User'

    const response = await request(app.getHttpServer())
      .post('/api/auth')
      .send({
        firstName,
        lastName,
        phone,
        password: 'password123',
        barangay: 'Mojon',
        city: 'Malolos',
        province: 'Bulacan',
        roles,
      })
      .expect(201)

    const token = response.body.accessToken ?? response.body.access_token
    const profile = await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)

    createdUserIds.push(profile.body.id)
    return { id: profile.body.id, token }
  }

  it('prevents double-booking when 5 workers concurrently accept the same OPEN task, and handles concurrent status transitions', async () => {
    const suffix = String(Date.now()).slice(-6)
    const customer = await registerUser('Race Customer', `0918${suffix}0`, [
      'CUSTOMER',
    ])

    const workers: Array<{ id: string; token: string }> = []
    for (let index = 1; index <= 5; index++) {
      const worker = await registerUser(
        `Race Worker ${index}`,
        `0919${suffix}${index}`,
        ['CUSTOMER', 'WORKER'],
      )
      await db.user.update({
        where: { id: worker.id },
        data: { kycStatus: KycStatus.VERIFIED },
      })
      await request(app.getHttpServer())
        .patch('/api/users/me/role')
        .set('Authorization', `Bearer ${worker.token}`)
        .send({ role: 'WORKER' })
        .expect(200)
      workers.push(worker)
    }

    const categoriesResponse = await request(app.getHttpServer())
      .get('/api/tasks/categories')
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)
    expect(categoriesResponse.body.length).toBeGreaterThan(0)

    const standardCategory =
      categoriesResponse.body.find(
        (category: { slug: string }) =>
          category.slug.toUpperCase() !== 'PABILI',
      ) ?? categoriesResponse.body[0]

    const taskResponse = await request(app.getHttpServer())
      .post('/api/tasks')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        title: 'E2E Race Condition Task',
        description: 'Concurrent accept and transition test',
        categoryId: standardCategory.id,
        budgetCentavos: 5000,
        address: {
          barangay: 'Mojon',
          city: 'Malolos',
          province: 'Bulacan',
          latitude: 14.8527,
          longitude: 120.816,
        },
      })
      .expect(201)

    const taskId = taskResponse.body.id
    createdTaskIds.push(taskId)
    if (taskResponse.body.addressId) {
      createdAddressIds.push(taskResponse.body.addressId)
    }

    // 1. Race: 5 workers simultaneously try to accept the same OPEN task
    const acceptResponses = await Promise.all(
      workers.map((worker) =>
        request(app.getHttpServer())
          .post(`/api/tasks/${taskId}/accept`)
          .set('Authorization', `Bearer ${worker.token}`)
          .send({})
          .then((response) => ({ worker, response })),
      ),
    )

    const winners = acceptResponses.filter(
      ({ response }) => response.status === 201,
    )
    const conflicts = acceptResponses.filter(
      ({ response }) => response.status === 409,
    )

    expect(winners).toHaveLength(1)
    expect(conflicts).toHaveLength(4)

    const winner = winners[0]
    expect(winner.response.body.status).toBe('ASSIGNED')
    expect(winner.response.body.workerId).toBe(winner.worker.id)

    const persisted = await request(app.getHttpServer())
      .get(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)

    expect(persisted.body.status).toBe('ASSIGNED')
    expect(persisted.body.workerId).toBe(winner.worker.id)

    // 2. Race: winning worker starts task while customer simultaneously cancels
    const [workerTransition, customerTransition] = await Promise.all([
      request(app.getHttpServer())
        .patch(`/api/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${winner.worker.token}`)
        .send({ status: 'IN_PROGRESS' }),
      request(app.getHttpServer())
        .patch(`/api/tasks/${taskId}/status`)
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ status: 'CANCELLED', failureReason: 'CUSTOMER_CANCELLED' }),
    ])

    const outcomes = [workerTransition, customerTransition]
    const transitionWinners = outcomes.filter((res) => res.status === 200)
    const transitionLosers = outcomes.filter(
      (res) => res.status === 409 || res.status === 400,
    )

    expect(transitionWinners).toHaveLength(1)
    expect(transitionLosers).toHaveLength(1)
  })
})
