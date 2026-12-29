'use client'

import { useEffect, useRef, useState } from 'react'
import { Bookmark, LocateFixed, MapPin, MapPinned } from 'lucide-react'
import { toast } from 'sonner'
import type { UserAddress } from '@/features/auth/types/auth.types'
import LocationMapPicker from '@/features/locations/components/location-map-picker'
import {
  useApproximateIpLocation,
  useBarangaysByCity,
  useCitiesByProvince,
  useGeocodeLocation,
  useProvinces,
} from '@/features/locations/hooks/use-locations'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export const DEFAULT_PH_LATITUDE = 14.8648
export const DEFAULT_PH_LONGITUDE = 120.9578

export type TaskLocationInvalidField =
  | 'city'
  | 'barangay'
  | 'latitude'
  | 'longitude'

export interface TaskLocationFormState {
  useSavedAddress: boolean
  selectedAddressId: string
  label: string
  provinceCode: string
  provinceName: string
  cityCode: string
  cityName: string
  barangayName: string
  street: string
  landmark: string
  latitude: string
  longitude: string
  saveToFavorites: boolean
}

export function createDefaultTaskLocationState(
  defaultAddressId: string,
  useSavedAddress: boolean,
): TaskLocationFormState {
  return {
    useSavedAddress,
    selectedAddressId: defaultAddressId,
    label: '',
    provinceCode: '',
    provinceName: '',
    cityCode: '',
    cityName: '',
    barangayName: '',
    street: '',
    landmark: '',
    latitude: String(DEFAULT_PH_LATITUDE),
    longitude: String(DEFAULT_PH_LONGITUDE),
    saveToFavorites: false,
  }
}

function formatAddressLabel(address: UserAddress): string {
  return [
    address.house_number,
    address.street,
    address.barangay,
    address.city,
    address.province,
  ]
    .filter(Boolean)
    .join(', ')
}

function parseCoordinateOrFallback(rawValue: string, fallback: number): number {
  if (!rawValue.trim()) return fallback
  const parsed = Number(rawValue)
  return Number.isFinite(parsed) ? parsed : fallback
}

interface TaskLocationSectionProps {
  fieldPrefix: 'pickup' | 'dropoff'
  badgeText?: string
  title: string
  description: string
  accentColor: 'indigo' | 'emerald'
  showLocationLabelInput?: boolean
  locationLabelPlaceholder?: string
  savedAddresses: UserAddress[]
  profileLocationQuery?: string
  profileCityFallbackQuery?: string
  value: TaskLocationFormState
  onChange: (nextValue: TaskLocationFormState) => void
  invalidField: TaskLocationInvalidField | null
  onClearInvalidField: (field: TaskLocationInvalidField) => void
}

export default function TaskLocationSection({
  fieldPrefix,
  badgeText,
  title,
  description,
  accentColor,
  showLocationLabelInput = false,
  locationLabelPlaceholder = 'e.g. Mercury Drug Crossing',
  savedAddresses,
  profileLocationQuery = '',
  profileCityFallbackQuery = '',
  value,
  onChange,
  invalidField,
  onClearInvalidField,
}: TaskLocationSectionProps) {
  const [isLocating, setIsLocating] = useState(false)
  const hasAppliedInitialCoordinatesRef = useRef(false)
  const hasUserEditedCoordinatesRef = useRef(false)
  const lastAppliedGeocodeQueryRef = useRef('')
  const valueRef = useRef(value)
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    valueRef.current = value
    onChangeRef.current = onChange
  }, [value, onChange])

  const savedAddressWithCoordinates =
    savedAddresses.find(
      (address) =>
        address.isDefault &&
        address.latitude !== null &&
        address.longitude !== null,
    ) ??
    savedAddresses.find(
      (address) => address.latitude !== null && address.longitude !== null,
    )

  const trimmedProfileLocationQuery = profileLocationQuery.trim()
  const trimmedProfileCityFallbackQuery = profileCityFallbackQuery.trim()
  const geocodeQuery = value.useSavedAddress
    ? ''
    : [value.barangayName, value.cityName, value.provinceName]
      .filter(Boolean)
      .join(', ')

  const provincesQuery = useProvinces()
  const citiesQuery = useCitiesByProvince(value.provinceCode)
  const barangaysQuery = useBarangaysByCity(value.cityCode)
  const profileGeocodeQuery = useGeocodeLocation(
    savedAddressWithCoordinates ? '' : trimmedProfileLocationQuery,
  )
  const shouldFetchProfileCityFallback =
    !savedAddressWithCoordinates &&
    Boolean(trimmedProfileCityFallbackQuery) &&
    trimmedProfileCityFallbackQuery !== trimmedProfileLocationQuery &&
    (!trimmedProfileLocationQuery ||
      (profileGeocodeQuery.isFetched && !profileGeocodeQuery.data))
  const profileCityGeocodeQuery = useGeocodeLocation(
    shouldFetchProfileCityFallback ? trimmedProfileCityFallbackQuery : '',
  )
  const hasProfileGeocodePending =
    (!savedAddressWithCoordinates &&
      Boolean(trimmedProfileLocationQuery) &&
      !profileGeocodeQuery.isFetched) ||
    (shouldFetchProfileCityFallback && !profileCityGeocodeQuery.isFetched)
  const hasProfileGeocodeMatch = Boolean(
    profileGeocodeQuery.data ?? profileCityGeocodeQuery.data,
  )
  const shouldFetchIpLocation =
    !savedAddressWithCoordinates &&
    !hasProfileGeocodePending &&
    !hasProfileGeocodeMatch
  const approximateIpLocationQuery = useApproximateIpLocation(
    shouldFetchIpLocation,
  )
  const geocodeLocationQuery = useGeocodeLocation(geocodeQuery)

  useEffect(() => {
    if (!geocodeQuery || !geocodeLocationQuery.data) return
    if (lastAppliedGeocodeQueryRef.current === geocodeQuery) return

    lastAppliedGeocodeQueryRef.current = geocodeQuery
    hasAppliedInitialCoordinatesRef.current = true
    hasUserEditedCoordinatesRef.current = true

    const currentValue = valueRef.current
    onChangeRef.current({
      ...currentValue,
      latitude: geocodeLocationQuery.data.latitude.toFixed(6),
      longitude: geocodeLocationQuery.data.longitude.toFixed(6),
    })
    onClearInvalidField('latitude')
    onClearInvalidField('longitude')
  }, [geocodeQuery, geocodeLocationQuery.data, onClearInvalidField])

  useEffect(() => {
    if (
      hasAppliedInitialCoordinatesRef.current ||
      hasUserEditedCoordinatesRef.current
    ) {
      return
    }

    const currentValue = valueRef.current
    const isStillDefaultCoordinates =
      currentValue.latitude === String(DEFAULT_PH_LATITUDE) &&
      currentValue.longitude === String(DEFAULT_PH_LONGITUDE)
    if (!isStillDefaultCoordinates) {
      hasAppliedInitialCoordinatesRef.current = true
      return
    }

    const preferredCoordinates =
      savedAddressWithCoordinates &&
        savedAddressWithCoordinates.latitude !== null &&
        savedAddressWithCoordinates.longitude !== null
        ? {
          latitude: savedAddressWithCoordinates.latitude,
          longitude: savedAddressWithCoordinates.longitude,
        }
        : (profileGeocodeQuery.data ??
          profileCityGeocodeQuery.data ??
          approximateIpLocationQuery.data)

    if (!preferredCoordinates) return

    hasAppliedInitialCoordinatesRef.current = true
    onChangeRef.current({
      ...currentValue,
      latitude: preferredCoordinates.latitude.toFixed(6),
      longitude: preferredCoordinates.longitude.toFixed(6),
    })
  }, [
    savedAddressWithCoordinates,
    profileGeocodeQuery.data,
    profileCityGeocodeQuery.data,
    approximateIpLocationQuery.data,
  ])

  const selectedAddress = savedAddresses.find(address => address.id === value.selectedAddressId)
  const selectedProvinceOption = provincesQuery.data?.find(province => province.code === value.provinceCode)
  const selectedCityOption = citiesQuery.data?.find(city => city.code === value.cityCode)

  const activeButtonClassName =
    accentColor === 'indigo'
      ? 'bg-indigo-600 hover:bg-indigo-700'
      : 'bg-emerald-600 hover:bg-emerald-700'
  const badgeClassName =
    accentColor === 'indigo'
      ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
      : 'bg-emerald-100 text-emerald-800 border-emerald-200'
  const cardClassName =
    accentColor === 'indigo' ? 'border-indigo-200/80' : undefined

  const mapLatitude = parseCoordinateOrFallback(value.latitude, DEFAULT_PH_LATITUDE)
  const mapLongitude = parseCoordinateOrFallback(value.longitude, DEFAULT_PH_LONGITUDE)

  function updateFields(partial: Partial<TaskLocationFormState>) {
    onChange({ ...value, ...partial })
  }

  function handleMapCoordinatesChange(nextLatitude: number, nextLongitude: number) {
    hasUserEditedCoordinatesRef.current = true
    updateFields({
      latitude: nextLatitude.toFixed(6),
      longitude: nextLongitude.toFixed(6),
    })
    onClearInvalidField('latitude')
    onClearInvalidField('longitude')
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported in this browser.')
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        handleMapCoordinatesChange(
          position.coords.latitude,
          position.coords.longitude,
        )
        setIsLocating(false)
        toast.success('Updated pin and coordinates from your device GPS.')
      },
      () => {
        setIsLocating(false)
        toast.error(
          'Unable to access your location. Click the map or enter coordinates manually.',
        )
      },
    )
  }

  return (
    <Card className={cardClassName}>
      <CardHeader>
        <div className="flex items-center gap-2">
          {badgeText ? (
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold tracking-wide ${badgeClassName}`}
            >
              {badgeText}
            </span>
          ) : null}
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {savedAddresses.length > 0 ? (
          <div className="flex gap-2">
            <Button
              type="button"
              variant={value.useSavedAddress ? 'default' : 'outline'}
              size="sm"
              onClick={() => updateFields({ useSavedAddress: true })}
              className={value.useSavedAddress ? activeButtonClassName : ''}
            >
              <Bookmark className="mr-1.5 h-3.5 w-3.5" />
              Saved address
            </Button>
            <Button
              type="button"
              variant={!value.useSavedAddress ? 'default' : 'outline'}
              size="sm"
              onClick={() => updateFields({ useSavedAddress: false })}
              className={!value.useSavedAddress ? activeButtonClassName : ''}
            >
              <MapPinned className="mr-1.5 h-3.5 w-3.5" />
              Pin new location
            </Button>
          </div>
        ) : null}

        {value.useSavedAddress && savedAddresses.length > 0 ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldPrefix}-saved-address`}>
                Select address
              </Label>
              <Select
                value={value.selectedAddressId || null}
                onValueChange={(nextAddressId) =>
                  updateFields({ selectedAddressId: nextAddressId ?? '' })
                }
              >
                <SelectTrigger
                  id={`${fieldPrefix}-saved-address`}
                  className="w-full"
                >
                  <SelectValue placeholder="Select a saved address">
                    {selectedAddress
                      ? formatAddressLabel(selectedAddress)
                      : 'Select a saved address'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {savedAddresses.map((address) => (
                    <SelectItem key={address.id} value={address.id}>
                      {formatAddressLabel(address)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedAddress &&
              selectedAddress.latitude !== null &&
              selectedAddress.longitude !== null ? (
              <div className="space-y-1.5">
                <LocationMapPicker
                  latitude={selectedAddress.latitude}
                  longitude={selectedAddress.longitude}
                  accentColor={accentColor}
                  pinLabel={badgeText}
                  readOnly
                />
                <p className="flex items-center gap-1.5 text-xs text-neutral-500">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Pinned at {selectedAddress.latitude.toFixed(6)},{' '}
                    {selectedAddress.longitude.toFixed(6)}
                  </span>
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {showLocationLabelInput ? (
              <div className="space-y-1.5">
                <Label htmlFor={`${fieldPrefix}-label-input`}>
                  Store / Place Name
                </Label>
                <Input
                  id={`${fieldPrefix}-label-input`}
                  value={value.label}
                  onChange={(event) =>
                    updateFields({ label: event.target.value })
                  }
                  placeholder={locationLabelPlaceholder}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor={`${fieldPrefix}-province-select`}>
                  Province
                </Label>
                <Select
                  value={value.provinceCode || null}
                  onValueChange={(nextProvinceCode) => {
                    const matchedProvince = provincesQuery.data?.find(
                      (province) => province.code === nextProvinceCode,
                    )
                    updateFields({
                      provinceCode: nextProvinceCode ?? '',
                      provinceName: matchedProvince?.name ?? '',
                      cityCode: '',
                      cityName: '',
                      barangayName: '',
                    })
                  }}
                >
                  <SelectTrigger
                    id={`${fieldPrefix}-province-select`}
                    className="w-full"
                  >
                    <SelectValue placeholder="Select province">
                      {selectedProvinceOption?.name ?? 'Select province'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {provincesQuery.data?.map((province) => (
                      <SelectItem key={province.code} value={province.code}>
                        {province.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`${fieldPrefix}-city-select`}>
                  City / Municipality *
                </Label>
                <Select
                  value={value.cityCode || null}
                  disabled={!value.provinceCode}
                  onValueChange={(nextCityCode) => {
                    const matchedCity = citiesQuery.data?.find(
                      (city) => city.code === nextCityCode,
                    )
                    updateFields({
                      cityCode: nextCityCode ?? '',
                      cityName: matchedCity?.name ?? '',
                      barangayName: '',
                    })
                    onClearInvalidField('city')
                    onClearInvalidField('barangay')
                  }}
                >
                  <SelectTrigger
                    id={`${fieldPrefix}-city-select`}
                    className="w-full"
                    aria-invalid={invalidField === 'city'}
                  >
                    <SelectValue placeholder="Select city">
                      {selectedCityOption?.name ?? 'Select city'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {citiesQuery.data?.map((city) => (
                      <SelectItem key={city.code} value={city.code}>
                        {city.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`${fieldPrefix}-barangay-select`}>
                  Barangay *
                </Label>
                <Select
                  value={value.barangayName || null}
                  disabled={!value.cityCode}
                  onValueChange={(nextBarangayName) => {
                    updateFields({ barangayName: nextBarangayName ?? '' })
                    onClearInvalidField('barangay')
                  }}
                >
                  <SelectTrigger
                    id={`${fieldPrefix}-barangay-select`}
                    className="w-full"
                    aria-invalid={invalidField === 'barangay'}
                  >
                    <SelectValue placeholder="Select barangay">
                      {value.barangayName || 'Select barangay'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {barangaysQuery.data?.map((barangay) => (
                      <SelectItem key={barangay.code} value={barangay.name}>
                        {barangay.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${fieldPrefix}-street-input`}>
                  Street / Bldg
                </Label>
                <Input
                  id={`${fieldPrefix}-street-input`}
                  value={value.street}
                  onChange={(event) =>
                    updateFields({ street: event.target.value })
                  }
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${fieldPrefix}-landmark-input`}>
                  Landmark
                </Label>
                <Input
                  id={`${fieldPrefix}-landmark-input`}
                  value={value.landmark}
                  onChange={(event) =>
                    updateFields({ landmark: event.target.value })
                  }
                  placeholder="e.g. Near Barangay Hall"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Pin Exact Location on Map *</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                >
                  <LocateFixed className="mr-1.5 h-3.5 w-3.5" />
                  {isLocating ? 'Locating...' : 'Use my location'}
                </Button>
              </div>

              <LocationMapPicker
                latitude={mapLatitude}
                longitude={mapLongitude}
                onCoordinatesChange={handleMapCoordinatesChange}
                accentColor={accentColor}
                pinLabel={badgeText}
              />

              <p className="text-xs text-neutral-500">
                Click anywhere on the map or drag the pin to set exact
                coordinates.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor={`${fieldPrefix}-latitude-input`}
                    className="text-xs text-neutral-600"
                  >
                    Latitude
                  </Label>
                  <Input
                    id={`${fieldPrefix}-latitude-input`}
                    aria-label="Latitude"
                    aria-invalid={invalidField === 'latitude'}
                    type="number"
                    step="any"
                    value={value.latitude}
                    onChange={(event) => {
                      hasUserEditedCoordinatesRef.current = true
                      updateFields({ latitude: event.target.value })
                      onClearInvalidField('latitude')
                    }}
                    placeholder="Latitude"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor={`${fieldPrefix}-longitude-input`}
                    className="text-xs text-neutral-600"
                  >
                    Longitude
                  </Label>
                  <Input
                    id={`${fieldPrefix}-longitude-input`}
                    aria-label="Longitude"
                    aria-invalid={invalidField === 'longitude'}
                    type="number"
                    step="any"
                    value={value.longitude}
                    onChange={(event) => {
                      hasUserEditedCoordinatesRef.current = true
                      updateFields({ longitude: event.target.value })
                      onClearInvalidField('longitude')
                    }}
                    placeholder="Longitude"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-neutral-200/80 pt-3">
              <button
                type="button"
                aria-pressed={value.saveToFavorites}
                onClick={() =>
                  updateFields({ saveToFavorites: !value.saveToFavorites })
                }
                className={`flex w-full items-center justify-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition ${value.saveToFavorites
                  ? accentColor === 'indigo'
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                  }`}
              >
                <Bookmark
                  className={`h-4 w-4 shrink-0 ${value.saveToFavorites
                    ? accentColor === 'indigo'
                      ? 'fill-indigo-600 text-indigo-600'
                      : 'fill-emerald-600 text-emerald-600'
                    : 'text-neutral-400'
                    }`}
                />
                <span className="font-medium">
                  Save this location to my favorites
                </span>
              </button>

              {value.saveToFavorites && !showLocationLabelInput ? (
                <div className="space-y-1.5">
                  <Label htmlFor={`${fieldPrefix}-favorite-label-input`}>
                    Save as
                  </Label>
                  <Input
                    id={`${fieldPrefix}-favorite-label-input`}
                    value={value.label}
                    onChange={(event) =>
                      updateFields({ label: event.target.value })
                    }
                    placeholder="e.g. Home, Office, Lola's House"
                  />
                </div>
              ) : null}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
