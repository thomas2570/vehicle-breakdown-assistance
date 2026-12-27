'use client'

import { useEffect, useMemo } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'

const defaultIcon = L.icon({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

L.Marker.prototype.options.icon = defaultIcon

function createBadgeIcon(variant: 'customer' | 'mechanic' | 'breakdown') {
  const styles = {
    customer: {
      bg: '#2563eb',
      ring: 'rgba(37,99,235,0.35)',
      label: 'YOU',
    },
    mechanic: {
      bg: '#16a34a',
      ring: 'rgba(22,163,74,0.35)',
      label: 'MECH',
    },
    breakdown: {
      bg: '#dc2626',
      ring: 'rgba(220,38,38,0.35)',
      label: 'SOS',
    },
  }[variant]

  return L.divIcon({
    className: 'custom-leaflet-badge',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:${styles.ring};">
      <div style="padding:3px 7px;border-radius:9999px;background:${styles.bg};color:#fff;font-size:10px;font-weight:700;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);white-space:nowrap;">${styles.label}</div>
    </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  })
}

export interface MapMarker {
  id: string
  position: [number, number]
  title: string
  popup?: string
  variant?: 'customer' | 'mechanic' | 'breakdown'
  icon?: L.Icon | L.DivIcon
}

interface MapProps {
  center: [number, number]
  zoom?: number
  interactive?: boolean
  onLocationSelect?: (lat: number, lng: number) => void
  markers?: MapMarker[]
  routeCoordinates?: [number, number][]
  fitBoundsToMarkers?: boolean
  heightClassName?: string
}

function MapEvents({ onLocationSelect }: { onLocationSelect?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      if (onLocationSelect) {
        onLocationSelect(e.latlng.lat, e.latlng.lng)
      }
    },
  })
  return null
}

function FitBoundsHelper({
  positions,
  enabled,
}: {
  positions: [number, number][]
  enabled: boolean
}) {
  const map = useMap()
  const key = positions.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join('|')

  useEffect(() => {
    if (!enabled || positions.length < 2) return
    const bounds = L.latLngBounds(positions)
    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 })
  }, [enabled, key, map, positions])

  return null
}

function RecenterHelper({
  center,
  disabled,
}: {
  center: [number, number]
  disabled: boolean
}) {
  const map = useMap()
  const key = `${center[0].toFixed(5)},${center[1].toFixed(5)}`

  useEffect(() => {
    if (disabled) return
    map.setView(center, map.getZoom(), { animate: true })
  }, [disabled, key, map, center])

  return null
}

function ResizeInvalidator() {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    if (!container) return
    const invalidate = () => {
      map.invalidateSize({ animate: false })
    }
    const timer = window.setTimeout(invalidate, 120)
    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(invalidate)
      observer.observe(container)
    }
    window.addEventListener('orientationchange', invalidate)
    return () => {
      window.clearTimeout(timer)
      observer?.disconnect()
      window.removeEventListener('orientationchange', invalidate)
    }
  }, [map])

  return null
}

export default function Map({
  center,
  zoom = 13,
  interactive = true,
  onLocationSelect,
  markers = [],
  routeCoordinates,
  fitBoundsToMarkers = false,
  heightClassName = 'h-full min-h-0',
}: MapProps) {
  const safeCenter: [number, number] =
    Number.isFinite(center[0]) && Number.isFinite(center[1])
      ? center
      : [28.6139, 77.209]

  const icons = useMemo(
    () => ({
      customer: createBadgeIcon('customer'),
      mechanic: createBadgeIcon('mechanic'),
      breakdown: createBadgeIcon('breakdown'),
    }),
    []
  )

  const validMarkers = markers.filter(
    (m) => Number.isFinite(m.position[0]) && Number.isFinite(m.position[1])
  )

  return (
    <div
      className={`w-full h-full rounded-xl overflow-hidden border border-border/50 shadow-sm relative z-0 ${
        interactive ? '' : 'touch-pan-y'
      }`}
    >
      <MapContainer
        center={safeCenter}
        zoom={zoom}
        scrollWheelZoom={interactive}
        dragging={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        zoomControl={interactive}
        attributionControl={interactive}
        className={`w-full h-full ${heightClassName}`}
      >
        <ResizeInvalidator />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {onLocationSelect && <MapEvents onLocationSelect={onLocationSelect} />}

        <FitBoundsHelper
          positions={validMarkers.map((m) => m.position)}
          enabled={fitBoundsToMarkers}
        />

        <RecenterHelper
          center={safeCenter}
          disabled={fitBoundsToMarkers && validMarkers.length > 1}
        />

        {routeCoordinates && routeCoordinates.length >= 2 && (
          <Polyline
            positions={routeCoordinates}
            pathOptions={{
              color: '#2563eb',
              weight: 4,
              opacity: 0.8,
              dashArray: '8 8',
            }}
          />
        )}

        {validMarkers.map((marker) => {
          const resolvedIcon =
            marker.icon ??
            (marker.variant ? icons[marker.variant] : defaultIcon)
          return (
            <Marker
              key={marker.id}
              position={marker.position}
              icon={resolvedIcon}
            >
              {(marker.popup || marker.title) && (
                <Popup>
                  <div className="font-semibold">{marker.title}</div>
                  {marker.popup && (
                    <div className="text-sm text-muted-foreground">
                      {marker.popup}
                    </div>
                  )}
                </Popup>
              )}
            </Marker>
          )
        })}
      </MapContainer>
    </div>
  )
}
