import { Test, TestingModule } from '@nestjs/testing'
import { DatabaseService } from '../database/database.service.js'
import { QueuesService } from '../queues/queues.service.js'
import { ReviewsService } from './reviews.service.js'

describe('ReviewsService', () => {
  let service: ReviewsService

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: DatabaseService, useValue: {} },
        { provide: QueuesService, useValue: {} },
      ],
    }).compile()

    service = module.get<ReviewsService>(ReviewsService)
  })

  it('should be defined', () => {
    expect(service).toBeDefined()
  })
})
