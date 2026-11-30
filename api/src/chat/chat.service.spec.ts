import { Test, TestingModule } from '@nestjs/testing';
import { ChatService } from './chat.service.js';
import { DatabaseService } from '../database/database.service.js';
import { EventsGateway } from '../gateway/events.gateway.js';

describe('ChatService', () => {
  let service: ChatService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: DatabaseService, useValue: {} },
        { provide: EventsGateway, useValue: {} }
      ],
    }).compile();

    service = module.get<ChatService>(ChatService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
