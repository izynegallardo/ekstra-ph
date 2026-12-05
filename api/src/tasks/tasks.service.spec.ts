import { Test, TestingModule } from '@nestjs/testing'
import { DatabaseService } from '../database/database.service.js'
import { TasksService } from './tasks.service.js'
import { EventsGateway } from '../gateway/events.gateway.js'
import { QueuesService } from '../queues/queues.service.js'

describe('TasksService', () => {
  let service: TasksService

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: DatabaseService, useValue: {} },
        {
          provide: EventsGateway,
          useValue: {
            emitNewTaskZone: vi.fn(),
            emitTaskStatusChanged: vi.fn(),
          },
        },
        { provide: QueuesService, useValue: {} },
      ],
    }).compile()

    service = module.get<TasksService>(TasksService)
  })

  it('should be defined', () => {
    expect(service).toBeDefined()
  })
})
