import { apiRequest } from '@/lib/api-client'
import type {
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
