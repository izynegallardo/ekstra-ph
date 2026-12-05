import { Test, TestingModule } from '@nestjs/testing'
import { ChatService } from '../chat/chat.service.js'
import { DatabaseService } from '../database/database.service.js'
import { EventsGateway } from '../gateway/events.gateway.js'
import { QueuesService } from '../queues/queues.service.js'
import { PaymentsService } from './payments.service.js'
import { PaymongoClient } from './paymongo.client.js'

describe('PaymentsService', () => {
  let service: PaymentsService

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: DatabaseService, useValue: {} },
        { provide: PaymongoClient, useValue: {} },
        { provide: ChatService, useValue: {} },
        { provide: EventsGateway, useValue: {} },
        { provide: QueuesService, useValue: {} },
      ],
    }).compile()

    service = module.get<PaymentsService>(PaymentsService)
  })

  it('should be defined', () => {
    expect(service).toBeDefined()
  })
})
