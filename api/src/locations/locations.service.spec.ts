import { NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { describe, expect, it, vi } from 'vitest'
import type { DatabaseService } from '../database/database.service.js'
import { LocationsService } from './locations.service.js'

describe('LocationsService', () => {
  const createService = () => {
    const mockDatabase = {
      psgcProvince: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
      },
      psgcCity: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
      },
      psgcBarangay: {
        findMany: vi.fn(),
      },
    }

    const mockConfigService = {
      get: vi.fn().mockReturnValue(undefined),
    }

    const service = new LocationsService(
      mockDatabase as unknown as DatabaseService,
      mockConfigService as unknown as ConfigService,
    )

    return { service, mockDatabase }
  }

  it('finds provinces ordered with NCR first', async () => {
    const { service, mockDatabase } = createService()
    const provinces = [
      {
        code: '130000000',
        name: 'Metro Manila (NCR)',
        regionCode: '130000000',
        isNcr: true,
      },
      {
        code: '031400000',
        name: 'Bulacan',
        regionCode: '030000000',
        isNcr: false,
      },
    ]
    mockDatabase.psgcProvince.findMany.mockResolvedValue(provinces)

    const result = await service.findProvinces()

    expect(result).toEqual(provinces)
    expect(mockDatabase.psgcProvince.findMany).toHaveBeenCalledWith({
      select: {
        code: true,
        name: true,
        regionCode: true,
        isNcr: true,
      },
      orderBy: [{ isNcr: 'desc' }, { name: 'asc' }],
    })
  })

  it('throws NotFoundException when province code does not exist', async () => {
    const { service, mockDatabase } = createService()
    mockDatabase.psgcProvince.findUnique.mockResolvedValue(null)

    await expect(service.findCitiesByProvince('999999999')).rejects.toThrow(
      NotFoundException,
    )
    expect(mockDatabase.psgcCity.findMany).not.toHaveBeenCalled()
  })

  it('finds barangays for an existing city', async () => {
    const { service, mockDatabase } = createService()
    const barangays = [
      { code: '031415001', name: 'Bagbaguin', cityCode: '031415000' },
    ]
    mockDatabase.psgcCity.findUnique.mockResolvedValue({ code: '031415000' })
    mockDatabase.psgcBarangay.findMany.mockResolvedValue(barangays)

    const result = await service.findBarangaysByCity('031415000')

    expect(result).toEqual(barangays)
    expect(mockDatabase.psgcBarangay.findMany).toHaveBeenCalledWith({
      where: { cityCode: '031415000' },
      select: {
        code: true,
        name: true,
        cityCode: true,
      },
      orderBy: { name: 'asc' },
    })
  })

  it('throws NotFoundException when city code does not exist', async () => {
    const { service, mockDatabase } = createService()
    mockDatabase.psgcCity.findUnique.mockResolvedValue(null)

    await expect(service.findBarangaysByCity('999999999')).rejects.toThrow(
      NotFoundException,
    )
    expect(mockDatabase.psgcBarangay.findMany).not.toHaveBeenCalled()
  })
})
