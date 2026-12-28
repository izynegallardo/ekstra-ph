import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'

const PSGC_API_BASE_URL = 'https://psgc.gitlab.io/api'
const NCR_REGION_CODE = '130000000'
const BATCH_SIZE = 1000

interface RawPsgcRegion {
  code: string
  name: string
  regionName: string
}

interface RawPsgcProvince {
  code: string
  name: string
  regionCode: string
}

interface RawPsgcCity {
  code: string
  name: string
  isCity: boolean
  isMunicipality: boolean
  provinceCode: string | false
  regionCode: string
}

interface RawPsgcBarangay {
  code: string
  name: string
  cityCode: string | false
  municipalityCode: string | false
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter })

async function fetchJson<TData>(endpoint: string): Promise<TData> {
  const response = await fetch(`${PSGC_API_BASE_URL}${endpoint}`)
  if (!response.ok) {
    throw new Error(`Failed to fetch ${endpoint}: HTTP ${response.status}`)
  }
  return (await response.json()) as TData
}


async function seedPsgc() {
  console.log('Fetching PSGC dataset from psgc.gitlab.io...')

  const [regions, rawProvinces, rawCities, rawBarangays] = await Promise.all([
    fetchJson<RawPsgcRegion[]>('/regions/'),
    fetchJson<RawPsgcProvince[]>('/provinces/'),
    fetchJson<RawPsgcCity[]>('/cities-municipalities/'),
    fetchJson<RawPsgcBarangay[]>('/barangays/'),
  ])

  const regionNameByCode = new Map(
    regions.map((region) => [region.code, region.regionName || region.name]),
  )

  const provinces = [
    {
      code: NCR_REGION_CODE,
      name: 'Metro Manila (NCR)',
      regionCode: NCR_REGION_CODE,
      isNcr: true,
    },
    ...rawProvinces.map((province) => ({
      code: province.code,
      name: province.name,
      regionCode: province.regionCode,
      isNcr: false,
    })),
  ]

  const provinceMap = new Map(
    provinces.map((province) => [province.code, province]),
  )

  // Handle independent cities (e.g. Cotabato City, Isabela City) whose provinceCode is false
  const cities = rawCities.map((city) => {
    let resolvedProvinceCode =
      typeof city.provinceCode === 'string' && city.provinceCode.length > 0
        ? city.provinceCode
        : city.regionCode

    if (city.regionCode === NCR_REGION_CODE) {
      resolvedProvinceCode = NCR_REGION_CODE
    }

    if (!provinceMap.has(resolvedProvinceCode)) {
      const regionLabel =
        regionNameByCode.get(city.regionCode) ?? `Region ${city.regionCode}`
      const fallbackProvince = {
        code: city.regionCode,
        name: regionLabel,
        regionCode: city.regionCode,
        isNcr: false,
      }
      provinceMap.set(city.regionCode, fallbackProvince)
      provinces.push(fallbackProvince)
      resolvedProvinceCode = city.regionCode
    }

    return {
      code: city.code,
      name: city.name,
      provinceCode: resolvedProvinceCode,
      isCity: Boolean(city.isCity),
      isMunicipality: Boolean(city.isMunicipality),
    }
  })

  const validCityCodes = new Set(cities.map((city) => city.code))

  const barangays = rawBarangays
    .map((barangay) => {
      const parentCityCode =
        typeof barangay.cityCode === 'string' && barangay.cityCode.length > 0
          ? barangay.cityCode
          : typeof barangay.municipalityCode === 'string' &&
            barangay.municipalityCode.length > 0
            ? barangay.municipalityCode
            : null

      if (!parentCityCode || !validCityCodes.has(parentCityCode)) {
        return null
      }

      return {
        code: barangay.code,
        name: barangay.name,
        cityCode: parentCityCode,
      }
    })
    .filter(
      (barangay): barangay is { code: string; name: string; cityCode: string } =>
        barangay !== null,
    )

  console.log(
    `Inserting ${provinces.length} provinces, ${cities.length} cities/municipalities, and ${barangays.length} barangays...`,
  )

  await prisma.psgcProvince.createMany({
    data: provinces,
    skipDuplicates: true,
  })

  for (let index = 0; index < cities.length; index += BATCH_SIZE) {
    const batch = cities.slice(index, index + BATCH_SIZE)
    await prisma.psgcCity.createMany({
      data: batch,
      skipDuplicates: true,
    })
  }

  for (let index = 0; index < barangays.length; index += BATCH_SIZE) {
    const batch = barangays.slice(index, index + BATCH_SIZE)
    await prisma.psgcBarangay.createMany({
      data: batch,
      skipDuplicates: true,
    })
  }

  console.log('PSGC dataset seeded successfully.')
}

seedPsgc()
  .catch((error) => {
    console.error('Failed to seed PSGC dataset:', error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
