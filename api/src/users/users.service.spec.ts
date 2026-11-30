import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { KycStatus, Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../database/database.service.js';
import { UsersService } from './users.service.js';
import { EventsGateway } from '../gateway/events.gateway.js';

describe('UsersService', () => {
  let service: UsersService;
  let db: {
    user: {
      findFirst: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    address: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    db = {
      user: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      address: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      $transaction: vi.fn((cb) => cb(db)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: DatabaseService, useValue: db },
        { provide: ConfigService, useValue: { get: vi.fn() } },
        { provide: EventsGateway, useValue: { syncWorkerZone: vi.fn() } },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should throw NotFoundException when profile does not exist', async () => {
    db.user.findFirst.mockResolvedValue(null);
    await expect(service.findProfile('user-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('should update profile fields including qrCodeUrl and payoutPhone', async () => {
    db.user.findFirst.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER],
      activeRole: Role.CUSTOMER,
    });
    db.user.update.mockResolvedValue({
      id: 'user-1',
      qrCodeUrl: 'https://cdn.example.com/qr.png',
      payoutPhone: '09171234567',
    });

    const result = await service.updateProfile('user-1', {
      qrCodeUrl: 'https://cdn.example.com/qr.png',
      payoutPhone: '09171234567',
    });

    expect(result.qrCodeUrl).toBe('https://cdn.example.com/qr.png');
    expect(db.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: {
          qrCodeUrl: 'https://cdn.example.com/qr.png',
          payoutPhone: '09171234567',
        },
      }),
    );
  });

  it('should forbid non-workers from toggling online', async () => {
    db.user.findFirst.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER],
      activeRole: Role.CUSTOMER,
    });

    await expect(service.updateOnlineStatus('user-1', true)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should require activeRole to be WORKER before going online', async () => {
    db.user.findFirst.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER, Role.WORKER],
      activeRole: Role.CUSTOMER,
    });

    await expect(service.updateOnlineStatus('user-1', true)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('should switch role to WORKER and append WORKER to roles if missing', async () => {
    db.user.findFirst.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER],
      activeRole: Role.CUSTOMER,
    });
    db.user.update.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER, Role.WORKER],
      activeRole: Role.WORKER,
    });

    const result = await service.updateRole('user-1', 'WORKER');

    expect(result.activeRole).toBe(Role.WORKER);
    expect(db.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          roles: [Role.CUSTOMER, Role.WORKER],
          activeRole: Role.WORKER,
        },
      }),
    );
  });

  it('should set isOnline false when switching back to CUSTOMER', async () => {
    db.user.findFirst.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER, Role.WORKER],
      activeRole: Role.WORKER,
    });
    db.user.update.mockResolvedValue({
      id: 'user-1',
      activeRole: Role.CUSTOMER,
      isOnline: false,
    });

    await service.updateRole('user-1', 'CUSTOMER');

    expect(db.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          roles: [Role.CUSTOMER, Role.WORKER],
          activeRole: Role.CUSTOMER,
          isOnline: false,
        },
      }),
    );
  });

  it('should unset previous default address when creating a new default address', async () => {
    db.user.findFirst.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER],
      activeRole: Role.CUSTOMER,
    });
    db.address.create.mockResolvedValue({
      id: 'addr-1',
      barangay: 'Poblacion',
      city: 'Makati',
      isDefault: true,
    });

    await service.createAddress('user-1', {
      barangay: 'Poblacion',
      city: 'Makati',
      isDefault: true,
    });

    expect(db.address.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', isDefault: true },
      data: { isDefault: false },
    });
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { primaryBarangay: 'Poblacion', primaryCity: 'Makati' },
    });
  });

  it('should submit KYC and set status to PENDING by default', async () => {
    db.user.findFirst.mockResolvedValue({
      id: 'user-1',
      roles: [Role.CUSTOMER],
      activeRole: Role.CUSTOMER,
    });
    db.user.update.mockResolvedValue({
      id: 'user-1',
      kycStatus: KycStatus.PENDING,
    });

    const result = await service.submitKyc('user-1', {
      govIdUrl: 'https://storage.ekstra.local/kyc/gov.jpg',
      selfieUrl: 'https://storage.ekstra.local/kyc/selfie.jpg',
    });

    expect(result.kycStatus).toBe(KycStatus.PENDING);
  });
});
