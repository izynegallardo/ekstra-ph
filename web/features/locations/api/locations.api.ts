import { apiRequest } from '@/lib/api-client'
import type {
  ApproximateLocationCoordinates,
  BarangayOption,
  CityOption,
  ProvinceOption,
} from '../types/location.types'

export function findProvinces() {
  return apiRequest<ProvinceOption[]>('/locations/provinces', {
    method: 'GET',
  })
}

export function findCitiesByProvince(provinceCode: string) {
  return apiRequest<CityOption[]>(
    `/locations/provinces/${encodeURIComponent(provinceCode)}/cities`,
    { method: 'GET' },
  )
}

export function findBarangaysByCity(cityCode: string) {
  return apiRequest<BarangayOption[]>(
    `/locations/cities/${encodeURIComponent(cityCode)}/barangays`,
    { method: 'GET' },
  )
}

interface IpWhoIsResponse {
  success?: boolean
  latitude?: number
  longitude?: number
  city?: string
}

export async function findApproximateIpLocation(): Promise<ApproximateLocationCoordinates | null> {
  try {
    const response = await fetch('https://ipwho.is/', {
      method: 'GET',
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) return null

    const data = (await response.json()) as IpWhoIsResponse
    if (
      !data.success ||
      typeof data.latitude !== 'number' ||
      typeof data.longitude !== 'number' ||
      !Number.isFinite(data.latitude) ||
      !Number.isFinite(data.longitude)
    ) {
      return null
    }

    return {
      latitude: Number(data.latitude.toFixed(6)),
      longitude: Number(data.longitude.toFixed(6)),
      city: data.city,
    }
  } catch {
    return null
  }
}

interface NominatimSearchResult {
  lat?: string
  lon?: string
  display_name?: string
}

export async function findGeocodeCoordinates(
  query: string,
): Promise<ApproximateLocationCoordinates | null> {
  const trimmedQuery = query.trim()
  if (!trimmedQuery) return null

  try {
    const searchParams = new URLSearchParams({
      format: 'jsonv2',
      limit: '1',
      countrycodes: 'ph',
      q: trimmedQuery,
    })
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${searchParams.toString()}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      },
    )
    if (!response.ok) return null

    const results = (await response.json()) as NominatimSearchResult[]
    const firstResult = results[0]
    if (!firstResult?.lat || !firstResult?.lon) return null

    const latitude = Number(firstResult.lat)
    const longitude = Number(firstResult.lon)
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null

    return {
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
    }
  } catch {
    return null
  }
}
