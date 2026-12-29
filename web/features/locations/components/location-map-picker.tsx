'use client'

import dynamic from 'next/dynamic'
import { Skeleton } from '@/components/ui/skeleton'
import type { LocationMapPickerProps } from './location-map-picker-canvas'

const LocationMapPickerCanvas = dynamic(
  () => import('./location-map-picker-canvas'),
  {
    ssr: false,
    loading: () => <Skeleton className="h-56 w-full rounded-xl" />,
  },
)

export type { LocationMapPickerProps }

export default function LocationMapPicker(props: LocationMapPickerProps) {
  return <LocationMapPickerCanvas {...props} />
}
