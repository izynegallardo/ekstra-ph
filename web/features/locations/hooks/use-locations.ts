'use client'

import { useQuery } from '@tanstack/react-query'
import {
  findApproximateIpLocation,
  findBarangaysByCity,
  findCitiesByProvince,
  findGeocodeCoordinates,
  findProvinces,
} from '../api/locations.api'

const ONE_DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

export function useProvinces() {
  return useQuery({
    queryKey: ['locations', 'provinces'],
    queryFn: findProvinces,
    staleTime: ONE_DAY_IN_MILLISECONDS,
  })
}

export function useCitiesByProvince(provinceCode: string) {
  return useQuery({
    queryKey: ['locations', 'cities', provinceCode],
    queryFn: () => findCitiesByProvince(provinceCode),
    enabled: provinceCode.length > 0,
    staleTime: ONE_DAY_IN_MILLISECONDS,
  })
}

export function useBarangaysByCity(cityCode: string) {
  return useQuery({
    queryKey: ['locations', 'barangays', cityCode],
    queryFn: () => findBarangaysByCity(cityCode),
    enabled: cityCode.length > 0,
    staleTime: ONE_DAY_IN_MILLISECONDS,
  })
}

export function useApproximateIpLocation(enabled = true) {
  return useQuery({
    queryKey: ['locations', 'approximate-ip'],
    queryFn: findApproximateIpLocation,
    enabled,
    staleTime: Infinity,
    gcTime: ONE_DAY_IN_MILLISECONDS,
    retry: false,
  })
}

export function useGeocodeLocation(query: string) {
  const normalizedQuery = query.trim()
  return useQuery({
    queryKey: ['locations', 'geocode', normalizedQuery],
    queryFn: () => findGeocodeCoordinates(normalizedQuery),
    enabled: normalizedQuery.length > 0,
    staleTime: ONE_DAY_IN_MILLISECONDS,
    retry: false,
  })
}
