import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('UsersController', () => {
  let controller: UsersController;
  let service: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    service = {
      findProfile: vi.fn(),
      updateProfile: vi.fn(),
      toggleOnline: vi.fn(),
      switchRole: vi.fn(),
      listAddresses: vi.fn(),
      createAddress: vi.fn(),
      updateAddress: vi.fn(),
      deleteAddress: vi.fn(),
      generateKycUploadUrls: vi.fn(),
      submitKyc: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: service }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate findProfile to UsersService', async () => {
    service.findProfile.mockResolvedValue({ id: 'user-1' });
    const result = await controller.findProfile({ user: { id: 'user-1' } });
    expect(result).toEqual({ id: 'user-1' });
    expect(service.findProfile).toHaveBeenCalledWith('user-1');
  });
});
