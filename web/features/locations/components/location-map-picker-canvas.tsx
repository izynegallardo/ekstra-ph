'use client'

import { useEffect, useRef } from 'react'
import Leaflet from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface LocationMapPickerProps {
  latitude: number
  longitude: number
  onCoordinatesChange?: (latitude: number, longitude: number) => void
  accentColor?: 'emerald' | 'indigo'
  pinLabel?: string
  readOnly?: boolean
}

const ACCENT_HEX: Record<'emerald' | 'indigo', string> = {
  emerald: '#059669',
  indigo: '#4f46e5',
}

function createMapPinIcon(
  accentColor: 'emerald' | 'indigo',
  pinLabel?: string,
): Leaflet.DivIcon {
  const fillColor = ACCENT_HEX[accentColor]
  const labelMarkup = pinLabel
    ? `<span style="position:absolute;top:-22px;left:50%;transform:translateX(-50%);background:${fillColor};color:#ffffff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:9999px;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,0.25);">${pinLabel}</span>`
    : ''

  return Leaflet.divIcon({
    className: '',
    iconSize: [28, 36],
    iconAnchor: [14, 34],
    html: `
      <div style="position:relative;width:28px;height:36px;">
        ${labelMarkup}
        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36" fill="none">
          <path d="M14 1C6.82 1 1 6.82 1 14C1 23.75 14 35 14 35C14 35 27 23.75 27 14C27 6.82 21.18 1 14 1Z" fill="${fillColor}" stroke="#ffffff" stroke-width="2"/>
          <circle cx="14" cy="14" r="5" fill="#ffffff"/>
        </svg>
      </div>
    `,
  })
}

export default function LocationMapPickerCanvas({
  latitude,
  longitude,
  onCoordinatesChange,
  accentColor = 'emerald',
  pinLabel,
  readOnly = false,
}: LocationMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<Leaflet.Map | null>(null)
  const markerRef = useRef<Leaflet.Marker | null>(null)
  const onCoordinatesChangeRef = useRef(onCoordinatesChange)
  const initialCoordinatesRef = useRef({ latitude, longitude })

  useEffect(() => {
    onCoordinatesChangeRef.current = onCoordinatesChange
  }, [onCoordinatesChange])

  useEffect(() => {
    const containerElement = mapContainerRef.current
    if (!containerElement) return

    const initialLatitude = initialCoordinatesRef.current.latitude
    const initialLongitude = initialCoordinatesRef.current.longitude

    const mapInstance = Leaflet.map(containerElement, {
      center: [initialLatitude, initialLongitude],
      zoom: 15,
      scrollWheelZoom: false,
    })

    const tileUrl = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
    const tileAttribution = process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ?? '&copy; OpenStreetMap contributors'

    Leaflet.tileLayer(tileUrl, {
      attribution: tileAttribution,
      maxZoom: 19,
    }).addTo(mapInstance)

    const marker = Leaflet.marker([initialLatitude, initialLongitude], {
      icon: createMapPinIcon(accentColor, pinLabel),
      draggable: !readOnly,
    }).addTo(mapInstance)

    if (!readOnly) {
      mapInstance.on('click', (event: Leaflet.LeafletMouseEvent) => {
        const nextLatitude = Number(event.latlng.lat.toFixed(6))
        const nextLongitude = Number(event.latlng.lng.toFixed(6))
        marker.setLatLng([nextLatitude, nextLongitude])
        onCoordinatesChangeRef.current?.(nextLatitude, nextLongitude)
      })

      marker.on('dragend', () => {
        const position = marker.getLatLng()
        const nextLatitude = Number(position.lat.toFixed(6))
        const nextLongitude = Number(position.lng.toFixed(6))
        onCoordinatesChangeRef.current?.(nextLatitude, nextLongitude)
      })
    }

    mapInstanceRef.current = mapInstance
    markerRef.current = marker

    const resizeObserver = new ResizeObserver(() => {
      mapInstance.invalidateSize()
    })
    resizeObserver.observe(containerElement)

    return () => {
      resizeObserver.disconnect()
      mapInstance.remove()
      mapInstanceRef.current = null
      markerRef.current = null
    }
  }, [accentColor, pinLabel, readOnly])

  useEffect(() => {
    const mapInstance = mapInstanceRef.current
    const marker = markerRef.current
    if (!mapInstance || !marker) return
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return

    const currentPosition = marker.getLatLng()
    const latitudeDelta = Math.abs(currentPosition.lat - latitude)
    const longitudeDelta = Math.abs(currentPosition.lng - longitude)

    if (latitudeDelta > 0.000001 || longitudeDelta > 0.000001) {
      marker.setLatLng([latitude, longitude])
      mapInstance.panTo([latitude, longitude])
    }
  }, [latitude, longitude])

  return (
    <div
      ref={mapContainerRef}
      className="relative isolate z-0 h-56 min-h-56 max-h-150 w-full resize-y overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100"
      aria-label={pinLabel ? `${pinLabel} map picker` : 'Location map picker'}
    />
  )
}
