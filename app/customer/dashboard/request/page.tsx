'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getNearbyMechanics, submitBreakdownRequest } from './actions'
import { MapPin, Navigation, AlertTriangle, Star, Phone, Wrench, CheckCircle2 } from 'lucide-react'
import DynamicMap, { type MapMarker } from '@/components/realtime/DynamicMap'
import type { Vehicle } from '@/lib/api/types'

interface NearbyMechanicItem {
  id: string
  shop_name: string
  contact_name: string
  service_type: string
  rating: number
  distance: number
  distanceLabel: string
  current_lat: number
  current_lng: number
  phone?: string
}

const problems = [
  { id: 'ENGINE_FAILURE', label: 'Engine Failure' },
  { id: 'PUNCTURE', label: 'Flat Tyre / Puncture' },
  { id: 'DEAD_BATTERY', label: 'Battery Dead' },
  { id: 'OUT_OF_FUEL', label: 'Out of Fuel' },
  { id: 'TOWING', label: 'Towing Required' },
  { id: 'EV_BATTERY', label: 'EV Battery Charging' },
  { id: 'OVERHEATING', label: 'Overheating' },
  { id: 'BRAKE_FAILURE', label: 'Brake Failure' },
  { id: 'ELECTRICAL_ISSUE', label: 'Electrical Issue' },
  { id: 'ACCIDENT', label: 'Accident / Roadside Emergency' },
]

const DEFAULT_COORDS = { lat: 28.6139, lng: 77.209 }

export default function RequestHelpPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('')
  const [problemType, setProblemType] = useState<string>('')
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [locationSource, setLocationSource] = useState<'gps' | 'manual' | 'fallback' | null>(null)
  const [locationLoading, setLocationLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nearbyMechanics, setNearbyMechanics] = useState<NearbyMechanicItem[]>([])
  const [mapLoading, setMapLoading] = useState(false)
  const [selectedMechanic, setSelectedMechanic] = useState<NearbyMechanicItem | null>(null)

  const loadNearby = useCallback(async (lat: number, lng: number) => {
    setMapLoading(true)
    const { mechanics } = await getNearbyMechanics(lat, lng)
    setNearbyMechanics((mechanics || []) as NearbyMechanicItem[])
    setMapLoading(false)
  }, [])

  const acquireGps = useCallback(
    (fallbackToDefault = false) => {
      setError(null)
      setLocationLoading(true)

      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const coords = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            }
            setLocation(coords)
            setLocationSource('gps')
            setLocationLoading(false)
            await loadNearby(coords.lat, coords.lng)
          },
          async () => {
            setLocationLoading(false)
            if (fallbackToDefault) {
              setLocation(DEFAULT_COORDS)
              setLocationSource('fallback')
              await loadNearby(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng)
            } else {
              setError(
                'GPS permission denied or unavailable. Click anywhere on the map to pin your exact spot.'
              )
            }
          },
          { enableHighAccuracy: false, maximumAge: 30000, timeout: 10000 }
        )
      } else {
        setLocationLoading(false)
        if (fallbackToDefault) {
          setLocation(DEFAULT_COORDS)
          setLocationSource('fallback')
          loadNearby(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng)
        }
      }
    },
    [loadNearby]
  )

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        const res = await fetch('/api/backend/api/v1/vehicles', { cache: 'no-store' })
        if (res.ok) {
          const data: Vehicle[] = await res.json()
          setVehicles(data)
          if (data.length === 1) {
            setSelectedVehicleId(String(data[0].id))
          }
        }
      } catch {
        // Ignore silent fetch error
      }
    }
    fetchVehicles()
  }, [])

  // Auto-detect GPS and populate the map immediately without blocking UI
  useEffect(() => {
    Promise.resolve().then(() => {
      setLocation(DEFAULT_COORDS)
      setLocationSource('fallback')
      loadNearby(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng)
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const coords = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
            }
            setLocation(coords)
            setLocationSource('gps')
            await loadNearby(coords.lat, coords.lng)
          },
          () => {},
          { enableHighAccuracy: false, maximumAge: 60000, timeout: 6000 }
        )
      }
    })
  }, [loadNearby])

  // Refresh nearby mechanics' live GPS positions every 5s
  useEffect(() => {
    if (!location) return
    const timer = setInterval(() => {
      getNearbyMechanics(location.lat, location.lng).then(({ mechanics }) => {
        if (mechanics) {
          setNearbyMechanics(mechanics as NearbyMechanicItem[])
        }
      })
    }, 5000)
    return () => clearInterval(timer)
  }, [location])

  const handleMapClick = async (lat: number, lng: number) => {
    setError(null)
    setLocation({ lat, lng })
    setLocationSource('manual')
    await loadNearby(lat, lng)
  }

  const handleSubmit = async (formData: FormData) => {
    setError(null)

    if (!selectedVehicleId) {
      setError('Please select a vehicle first.')
      return
    }
    if (!problemType) {
      setError('Please select what the problem is.')
      return
    }

    const activeLocation = location ?? DEFAULT_COORDS
    if (!location) {
      setLocation(activeLocation)
    }

    setSubmitting(true)
    formData.set('vehicle_id', selectedVehicleId)
    formData.set('problem_type', problemType)
    formData.set('lat', activeLocation.lat.toString())
    formData.set('lng', activeLocation.lng.toString())
    if (selectedMechanic) {
      formData.set('target_mechanic_id', selectedMechanic.id)
    }

    const res = await submitBreakdownRequest(formData)
    if (res?.error) {
      setError(res.error)
      setSubmitting(false)
    }
  }

  const selectedVehicle = vehicles.find((v) => String(v.id) === selectedVehicleId)
  const selectedProblem = problems.find((p) => p.id === problemType)
  const mapCenter: [number, number] = location
    ? [location.lat, location.lng]
    : [DEFAULT_COORDS.lat, DEFAULT_COORDS.lng]

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = []
    if (location) {
      list.push({
        id: 'customer',
        position: [location.lat, location.lng],
        title: 'Your Location',
        popup: 'Click anywhere on the map to adjust your pickup spot',
        variant: 'customer',
      })
    }
    for (const m of nearbyMechanics) {
      list.push({
        id: `mech-${m.id}`,
        position: [m.current_lat, m.current_lng],
        title: m.shop_name,
        popup: `${m.distanceLabel} away • ${m.service_type.replace(/_/g, ' ')}`,
        variant: 'mechanic',
      })
    }
    return list
  }, [location, nearbyMechanics])

  const previewRoute = useMemo<[number, number][] | undefined>(() => {
    if (!location || !selectedMechanic) return undefined
    return [
      [selectedMechanic.current_lat, selectedMechanic.current_lng],
      [location.lat, location.lng],
    ]
  }, [location, selectedMechanic])

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-red-600 dark:text-red-500 flex items-center gap-2">
            <AlertTriangle className="w-8 h-8" />
            Request Emergency Help
          </h1>
          <p className="text-muted-foreground mt-1">
            See nearby mechanics live on the map, adjust your pin, and dispatch help immediately.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => acquireGps(false)}
          disabled={locationLoading}
          variant="outline"
          className="self-start sm:self-auto"
        >
          <Navigation className={`w-4 h-4 mr-2 ${locationLoading ? 'animate-spin' : ''}`} />
          {locationLoading ? 'Detecting GPS...' : 'Use My Live GPS'}
        </Button>
      </div>

      {/* Live Map Section at the Top/Left like Uber & Rapido */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                Live Mechanic Map
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                </span>
              </CardTitle>
              <CardDescription>
                {nearbyMechanics.length} online mechanic{nearbyMechanics.length === 1 ? '' : 's'} within 50 km • Click map to change your location
              </CardDescription>
            </div>
            {location && (
              <span className="text-xs font-mono text-muted-foreground hidden sm:inline">
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </span>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="w-full h-[380px] rounded-xl relative overflow-hidden border">
              <DynamicMap
                center={mapCenter}
                zoom={13}
                interactive={true}
                onLocationSelect={handleMapClick}
                markers={markers}
                routeCoordinates={previewRoute}
                fitBoundsToMarkers={markers.length > 1}
              />
            </div>

            {/* Nearby Mechanics List below the Map */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-medium">
                <span>Available Mechanics Nearby</span>
                {mapLoading && (
                  <span className="text-xs text-muted-foreground">Scanning...</span>
                )}
              </div>

              {nearbyMechanics.length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {nearbyMechanics.map((m) => {
                    const isSelected = selectedMechanic?.id === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setSelectedMechanic((prev) => (prev?.id === m.id ? null : m))
                        }
                        className={`text-left p-3 rounded-xl border transition-all ${
                          isSelected
                            ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-sm flex items-center gap-1.5">
                            <Wrench className="w-3.5 h-3.5 text-green-600 shrink-0" />
                            <span>{m.shop_name}</span>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {m.distanceLabel} away
                          </span>
                          <span className="flex items-center gap-0.5">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            {m.rating.toFixed(1)}
                          </span>
                          <span className="capitalize">
                            {m.service_type.toLowerCase().replace(/_/g, ' ')}
                          </span>
                        </div>
                        {m.phone && (
                          <div className="mt-1 text-xs text-muted-foreground flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {m.phone}
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="p-4 text-center text-sm text-muted-foreground border border-dashed rounded-xl">
                  No online mechanics found within 50 km yet. Submit a request and we will keep searching!
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Breakdown Form Card */}
        <Card className="lg:col-span-5 h-fit">
          <CardHeader>
            <CardTitle>Breakdown Details</CardTitle>
            <CardDescription>Select your vehicle and problem to dispatch help.</CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 p-3 text-sm text-red-500 bg-red-50 dark:bg-red-950/50 rounded-lg">
                {error}
              </div>
            )}

            <form action={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="vehicle_id">Select Vehicle</Label>
                <Select
                  value={selectedVehicleId}
                  onValueChange={(val) => setSelectedVehicleId(val ?? '')}
                  required
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select the vehicle that broke down">
                      {selectedVehicle
                        ? `${selectedVehicle.make} ${selectedVehicle.model} (${selectedVehicle.registration_number})`
                        : null}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={String(v.id)}>
                        {v.make} {v.model} ({v.registration_number})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {vehicles.length === 0 && (
                  <p className="text-sm text-amber-600">
                    You don&apos;t have any vehicles registered. Please add one in My Vehicles first.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="problem_type">What is the problem?</Label>
                <Select
                  value={problemType}
                  onValueChange={(val) => setProblemType(val ?? '')}
                  required
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select issue type">
                      {selectedProblem ? selectedProblem.label : null}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {problems.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Additional Details (Optional)</Label>
                <Textarea
                  id="description"
                  name="description"
                  placeholder="Describe the situation or any specific noises/issues..."
                  className="resize-none"
                  rows={3}
                />
              </div>

              <div className="p-3 border rounded-xl bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-green-600 dark:text-green-500 font-medium">
                  <MapPin className="w-4 h-4 shrink-0" />
                  {location
                    ? `${
                        locationSource === 'gps'
                          ? 'Live GPS'
                          : locationSource === 'manual'
                            ? 'Map Pin'
                            : 'Default City Center'
                      }: ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`
                    : 'Detecting GPS location...'}
                </div>
                <button
                  type="button"
                  onClick={() => location && loadNearby(location.lat, location.lng)}
                  className="underline text-muted-foreground hover:text-foreground"
                >
                  Refresh Map
                </button>
              </div>

              {selectedMechanic && (
                <input type="hidden" name="target_mechanic_id" value={selectedMechanic.id} />
              )}

              <Button
                type="submit"
                className="w-full text-base sm:text-lg h-auto min-h-[3.25rem] py-3"
                disabled={vehicles.length === 0 || submitting}
              >
                <span className="line-clamp-2 whitespace-normal break-words px-2">
                  {submitting
                    ? 'Dispatching Mechanic...'
                    : selectedMechanic
                      ? `Request ${selectedMechanic.shop_name}`
                      : 'Find Nearest Mechanic & Dispatch'}
                </span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
