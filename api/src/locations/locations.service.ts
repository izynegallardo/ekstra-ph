import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Redis } from 'ioredis'
import { DatabaseService } from '../database/database.service.js'

const CACHE_TTL_SECONDS = 60 * 60 * 24 // 24 hours
const PROVINCES_CACHE_KEY = 'locations:provinces'

@Injectable()
export class LocationsService implements OnModuleDestroy {
  private readonly logger = new Logger(LocationsService.name)
  private readonly redisClient: Redis | null

  constructor(
    private readonly database: DatabaseService,
    private readonly configService: ConfigService,
  ) {
    const redisUrl = this.configService.get<string>('REDIS_URL')
    if (redisUrl) {
      this.redisClient = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      })
      this.redisClient.on('error', (error) => {
        this.logger.warn(`Redis cache error: ${error.message}`)
      })
    } else {
      this.redisClient = null
    }
  }

  async onModuleDestroy() {
    if (this.redisClient) {
      await this.redisClient.quit().catch(() => undefined)
    }
  }

  async findProvinces() {
    return this.findWithCache(PROVINCES_CACHE_KEY, () =>
      this.database.psgcProvince.findMany({
        select: {
          code: true,
          name: true,
          regionCode: true,
          isNcr: true,
        },
        orderBy: [{ isNcr: 'desc' }, { name: 'asc' }],
      }),
    )
  }

  async findCitiesByProvince(provinceCode: string) {
    const normalizedProvinceCode = provinceCode.trim()
    const cacheKey = `locations:provinces:${normalizedProvinceCode}:cities`

    return this.findWithCache(cacheKey, async () => {
      const province = await this.database.psgcProvince.findUnique({
        where: { code: normalizedProvinceCode },
        select: { code: true },
      })

      if (!province) {
        throw new NotFoundException(
          `Province with code "${normalizedProvinceCode}" was not found`,
        )
      }

      return this.database.psgcCity.findMany({
        where: { provinceCode: normalizedProvinceCode },
        select: {
          code: true,
          name: true,
          provinceCode: true,
          isCity: true,
          isMunicipality: true,
        },
        orderBy: { name: 'asc' },
      })
    })
  }

  async findBarangaysByCity(cityCode: string) {
    const normalizedCityCode = cityCode.trim()
    const cacheKey = `locations:cities:${normalizedCityCode}:barangays`

    return this.findWithCache(cacheKey, async () => {
      const city = await this.database.psgcCity.findUnique({
        where: { code: normalizedCityCode },
        select: { code: true },
      })

      if (!city) {
        throw new NotFoundException(
          `City or municipality with code "${normalizedCityCode}" was not found`,
        )
      }

      return this.database.psgcBarangay.findMany({
        where: { cityCode: normalizedCityCode },
        select: {
          code: true,
          name: true,
          cityCode: true,
        },
        orderBy: { name: 'asc' },
      })
    })
  }

  private async findWithCache<TResult>(
    cacheKey: string,
    loader: () => Promise<TResult>,
  ): Promise<TResult> {
    if (this.redisClient) {
      try {
        const cachedPayload = await this.redisClient.get(cacheKey)
        if (cachedPayload) {
          return JSON.parse(cachedPayload) as TResult
        }
      } catch (error) {
        this.logger.warn(
          `Cache read failed for key "${cacheKey}": ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }

    const result = await loader()

    if (this.redisClient) {
      try {
        await this.redisClient.set(
          cacheKey,
          JSON.stringify(result),
          'EX',
          CACHE_TTL_SECONDS,
        )
      } catch (error) {
        this.logger.warn(
          `Cache write failed for key "${cacheKey}": ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }

    return result
  }
}
