'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { toast } from 'sonner'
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
import {
  MapPin,
  Navigation,
  AlertTriangle,
  Phone,
  Wrench,
  CheckCircle2,
  ShieldCheck,
  Clock,
  Zap,
  CloudSun,
  CloudRain,
  CloudFog,
  SlidersHorizontal,
  WifiOff,
  Copy,
  MessageSquare,
} from 'lucide-react'
import DynamicMap, { type MapMarker } from '@/components/realtime/DynamicMap'
import type {
  EnvironmentContextInfo,
  NearbyProvider,
  OfflineOutboxItem,
  RoadEnvironment,
  Vehicle,
  WeatherCondition,
} from '@/lib/api/types'
import {
  OFFLINE_SIM_EVENT,
  buildOfflineSmsCommand,
  cacheRegionalMechanics,
  cacheVehicles,
  enqueueOutboxRequest,
  getCachedMechanicsRanked,
  getCachedVehicles,
  getSimulateOffline,
  setSimulateOffline,
} from '@/lib/offline/deadzone-store'
import { BrowserEkfSmoother } from '@/lib/geo/ekf'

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
  is_available?: boolean
  geohash?: string | null
  bayesian_trust?: number
  completed_jobs?: number
  estimated_eta_minutes?: number | null
  road_distance_km?: number | null
  utility_score?: number | null
  traffic_factor?: number
  weather_factor?: number
  dispatch_latency_ms?: number | null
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

function mapProviderToUi(p: NearbyProvider): NearbyMechanicItem {
  return {
    id: String(p.id),
    shop_name: p.business_name,
    contact_name: p.contact_name,
    service_type: p.service_type,
    rating: p.rating,
    distance: Number.parseFloat(p.distance) || 0,
    distanceLabel: p.distance,
    current_lat: p.latitude,
    current_lng: p.longitude,
    phone: p.phone,
    is_available: p.is_available,
    geohash: p.geohash ?? null,
    bayesian_trust: p.bayesian_trust,
    completed_jobs: p.completed_jobs,
    estimated_eta_minutes: p.estimated_eta_minutes,
    road_distance_km: p.road_distance_km,
    utility_score: p.utility_score,
    traffic_factor: p.traffic_factor,
    weather_factor: p.weather_factor,
    dispatch_latency_ms: p.dispatch_latency_ms,
  }
}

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
  const [envInfo, setEnvInfo] = useState<EnvironmentContextInfo | null>(null)
  const [mapLoading, setMapLoading] = useState(false)
  const [selectedMechanic, setSelectedMechanic] = useState<NearbyMechanicItem | null>(null)
  const [roadEnv, setRoadEnv] = useState<RoadEnvironment>('auto')
  const [weather, setWeather] = useState<WeatherCondition>('auto')
  const [showDemoOverrides, setShowDemoOverrides] = useState(false)
  const [browserOnline, setBrowserOnline] = useState(true)
  const [simOffline, setSimOffline] = useState(false)
  const [offlineCacheInfo, setOfflineCacheInfo] = useState<{
    ageHours: number
    isStaleOver24h: boolean
    count: number
  } | null>(null)
  const [queuedOfflineItem, setQueuedOfflineItem] = useState<OfflineOutboxItem | null>(null)
  const lastRegionalCacheRef = useRef<{ lat: number; lng: number; ts: number } | null>(null)
  const locationRef = useRef<{ lat: number; lng: number } | null>(null)
  const ekfRef = useRef<BrowserEkfSmoother | null>(null)

  const effectiveOnline = browserOnline && !simOffline

  const maybeWarmRegionalCache = useCallback(
    async (
      lat: number,
      lng: number,
      rEnv: RoadEnvironment,
      wCond: WeatherCondition,
      envSnapshot: EnvironmentContextInfo | null,
    ) => {
      const prev = lastRegionalCacheRef.current
      const now = Date.now()
      if (
        prev &&
        now - prev.ts < 60_000 &&
        Math.abs(lat - prev.lat) < 0.02 &&
        Math.abs(lng - prev.lng) < 0.02
      ) {
        return
      }
      lastRegionalCacheRef.current = { lat, lng, ts: now }
      try {
        const params = new URLSearchParams({
          latitude: String(lat),
          longitude: String(lng),
          radius_km: '100',
          limit: '100',
        })
        const res = await fetch(
          `/api/backend/api/v1/location/offline-directory?${params.toString()}`,
          { cache: 'no-store' },
        )
        if (res.ok) {
          const regionalList = (await res.json()) as NearbyProvider[]
          await cacheRegionalMechanics(regionalList, lat, lng, envSnapshot)
        }
      } catch {
        // Silent background pre-warm
      }
    },
    [],
  )

  const loadOfflineFallback = useCallback(async (lat: number, lng: number) => {
    const ranked = await getCachedMechanicsRanked(lat, lng)
    if (ranked) {
      setNearbyMechanics(ranked.mechanics.map(mapProviderToUi))
      setOfflineCacheInfo({
        ageHours: ranked.ageHours,
        isStaleOver24h: ranked.isStaleOver24h,
        count: ranked.mechanics.length,
      })
      if (ranked.environment) {
        setEnvInfo(ranked.environment)
      }
    } else {
      setNearbyMechanics([])
      setOfflineCacheInfo({ ageHours: 0, isStaleOver24h: false, count: 0 })
    }
    setMapLoading(false)
  }, [])

  const loadNearby = useCallback(
    async (
      lat: number,
      lng: number,
      envOverride?: RoadEnvironment,
      weatherOverride?: WeatherCondition
    ) => {
      setMapLoading(true)
      const activeEnv = envOverride ?? roadEnv
      const activeWeather = weatherOverride ?? weather
      const isOnlineNow =
        (typeof navigator === 'undefined' || navigator.onLine) &&
        !getSimulateOffline()

      if (!isOnlineNow) {
        await loadOfflineFallback(lat, lng)
        return
      }

      try {
        const { mechanics, environment, error: fetchErr } = await getNearbyMechanics(
          lat,
          lng,
          {
            roadEnv: activeEnv,
            weather: activeWeather,
          },
        )
        if (
          fetchErr &&
          typeof navigator !== 'undefined' &&
          !navigator.onLine
        ) {
          await loadOfflineFallback(lat, lng)
          return
        }
        setNearbyMechanics((mechanics || []) as NearbyMechanicItem[])
        if (environment) setEnvInfo(environment)
        setOfflineCacheInfo(null)
        setMapLoading(false)
        maybeWarmRegionalCache(
          lat,
          lng,
          activeEnv,
          activeWeather,
          environment ?? null,
        )
      } catch {
        await loadOfflineFallback(lat, lng)
      }
    },
    [roadEnv, weather, loadOfflineFallback, maybeWarmRegionalCache]
  )

  const acquireGps = useCallback(
    (fallbackToDefault = false) => {
      setError(null)
      setLocationLoading(true)

      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            if (!ekfRef.current) {
              ekfRef.current = new BrowserEkfSmoother()
            }
            const smoothed = ekfRef.current.update(
              position.coords.latitude,
              position.coords.longitude,
              position.coords.accuracy || 15
            )
            const coords = {
              lat: smoothed.latitude,
              lng: smoothed.longitude,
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
    locationRef.current = location
  }, [location])

  useEffect(() => {
    const syncConnectivity = () => {
      setBrowserOnline(typeof navigator !== 'undefined' ? navigator.onLine : true)
      setSimOffline(getSimulateOffline())
    }
    const handleConnectivityChanged = () => {
      syncConnectivity()
      if (locationRef.current) {
        loadNearby(locationRef.current.lat, locationRef.current.lng)
      }
    }
    Promise.resolve().then(syncConnectivity)
    window.addEventListener('online', handleConnectivityChanged)
    window.addEventListener('offline', handleConnectivityChanged)
    window.addEventListener(OFFLINE_SIM_EVENT, handleConnectivityChanged)
    return () => {
      window.removeEventListener('online', handleConnectivityChanged)
      window.removeEventListener('offline', handleConnectivityChanged)
      window.removeEventListener(OFFLINE_SIM_EVENT, handleConnectivityChanged)
    }
  }, [loadNearby])

  useEffect(() => {
    const fetchVehicles = async () => {
      const onlineNow =
        (typeof navigator === 'undefined' || navigator.onLine) &&
        !getSimulateOffline()
      if (onlineNow) {
        try {
          const res = await fetch('/api/backend/api/v1/vehicles', {
            cache: 'no-store',
          })
          if (res.ok) {
            const data: Vehicle[] = await res.json()
            setVehicles(data)
            if (data.length === 1) {
              setSelectedVehicleId(String(data[0].id))
            }
            await cacheVehicles(data)
            return
          }
        } catch {
          // Fall back to cached vehicles
        }
      }
      const cached = await getCachedVehicles()
      if (cached?.vehicles?.length) {
        setVehicles(cached.vehicles)
        if (cached.vehicles.length === 1) {
          setSelectedVehicleId(String(cached.vehicles[0].id))
        }
      }
    }
    fetchVehicles()
  }, [])

  // Auto-detect GPS and populate the map + live conditions immediately without blocking UI
  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setLocation(DEFAULT_COORDS)
      setLocationSource('fallback')
      loadNearby(DEFAULT_COORDS.lat, DEFAULT_COORDS.lng)
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            if (!active) return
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
    return () => {
      active = false
    }
  }, [loadNearby])

  // Refresh nearby mechanics' live GPS positions every 15s via BFF when tab is visible
  useEffect(() => {
    if (!location || !effectiveOnline) return
    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      try {
        const params = new URLSearchParams({
          latitude: String(location.lat),
          longitude: String(location.lng),
          radius_km: '50',
          road_env: roadEnv,
          weather,
        })
        const res = await fetch(
          `/api/backend/api/v1/location/nearby-providers?${params.toString()}`,
          { cache: 'no-store' },
        )
        if (res.ok) {
          const list = (await res.json()) as NearbyProvider[]
          setNearbyMechanics(list.map(mapProviderToUi))
        }
      } catch {
        // Ignore silent poll errors
      }
    }, 15000)
    return () => clearInterval(timer)
  }, [location, roadEnv, weather, effectiveOnline])

  const handleMapClick = async (lat: number, lng: number) => {
    setError(null)
    setLocation({ lat, lng })
    setLocationSource('manual')
    await loadNearby(lat, lng)
  }

  const handleSubmit = async (formData: FormData) => {
    setError(null)
    setQueuedOfflineItem(null)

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

    const effectiveRoad = roadEnv === 'auto' ? (envInfo?.road_env ?? 'auto') : roadEnv
    const effectiveWeather = weather === 'auto' ? (envInfo?.weather ?? 'auto') : weather
    const descriptionText = String(formData.get('description') || '')
    const pickedVehicle = vehicles.find((v) => String(v.id) === selectedVehicleId)

    setSubmitting(true)
    formData.set('vehicle_id', selectedVehicleId)
    formData.set('problem_type', problemType)
    formData.set('lat', activeLocation.lat.toString())
    formData.set('lng', activeLocation.lng.toString())
    formData.set('road_env', effectiveRoad)
    formData.set('weather', effectiveWeather)
    if (selectedMechanic) {
      formData.set('target_mechanic_id', selectedMechanic.id)
    }

    const saveToOutbox = async () => {
      const item = await enqueueOutboxRequest({
        vehicleId: Number(selectedVehicleId),
        vehicleLabel: pickedVehicle
          ? `${pickedVehicle.make} ${pickedVehicle.model} (${pickedVehicle.registration_number})`
          : `Vehicle #${selectedVehicleId}`,
        registrationNumber: pickedVehicle?.registration_number,
        problemType,
        description: descriptionText,
        latitude: activeLocation.lat,
        longitude: activeLocation.lng,
        targetProviderId: selectedMechanic ? Number(selectedMechanic.id) : null,
        targetProviderName: selectedMechanic?.shop_name ?? null,
        roadEnv: effectiveRoad,
        weather: effectiveWeather,
      })
      setQueuedOfflineItem(item)
      setSubmitting(false)
      if (item.wasUpdated) {
        toast.info(
          'Already queued offline for this vehicle & issue — updated existing request instead of creating a duplicate.'
        )
      } else {
        toast.success('Saved offline — will auto-dispatch when signal returns.')
      }
    }

    const isOfflineNow =
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      getSimulateOffline()
    if (isOfflineNow) {
      await saveToOutbox()
      return
    }

    try {
      const res = await submitBreakdownRequest(formData)
      if (res?.error) {
        if (
          res.error.toLowerCase().includes('fetch failed') &&
          typeof navigator !== 'undefined' &&
          !navigator.onLine
        ) {
          await saveToOutbox()
          return
        }
        setError(res.error)
        setSubmitting(false)
      }
    } catch (err) {
      const digest = (err as { digest?: string })?.digest
      if (typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT')) {
        throw err
      }
      await saveToOutbox()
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
    <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-red-600 dark:text-red-500 flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 sm:w-8 sm:h-8 shrink-0" />
            <span>Request Emergency Help</span>
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">
            See nearby mechanics live on the map, adjust your pin, and dispatch help immediately.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => acquireGps(false)}
          disabled={locationLoading}
          variant="outline"
          className="w-full sm:w-auto sm:self-auto shrink-0"
        >
          <Navigation className={`w-4 h-4 mr-2 ${locationLoading ? 'animate-spin' : ''}`} />
          {locationLoading ? 'Detecting GPS...' : 'Use My Live GPS'}
        </Button>
      </div>

      {/* Live Map Section at the Top/Left like Uber & Rapido */}
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 overflow-hidden min-w-0">
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="flex flex-wrap items-center gap-2">
                <span>Live Mechanic Map</span>
                {effectiveOnline ? (
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                    <WifiOff className="h-3 w-3" />
                    Offline
                  </span>
                )}
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                {effectiveOnline
                  ? `${nearbyMechanics.length} online mechanic${nearbyMechanics.length === 1 ? '' : 's'} within 50 km • Click map to change your location`
                  : `${nearbyMechanics.length} saved mechanic${nearbyMechanics.length === 1 ? '' : 's'} within 100 km • Offline cache`}
              </CardDescription>
            </div>
            {location && (
              <span className="text-xs font-mono text-muted-foreground hidden sm:inline shrink-0">
                {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
              </span>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="w-full h-[260px] sm:h-[320px] lg:h-[380px] rounded-xl relative overflow-hidden border">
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

            {/* Auto-Detected Live Road & Weather Banner (Zero API Keys) */}
            <div className="rounded-xl border bg-zinc-50 dark:bg-zinc-900/60 p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {envInfo?.weather === 'fog' ? (
                    <CloudFog className="w-4 h-4 text-amber-600 shrink-0" />
                  ) : envInfo?.weather === 'rain' ? (
                    <CloudRain className="w-4 h-4 text-blue-600 shrink-0" />
                  ) : (
                    <CloudSun className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span className="font-medium text-foreground">
                    {envInfo
                      ? `${roadEnv === 'auto' && weather === 'auto' ? 'Auto-Detected:' : 'Simulated:'} ${envInfo.road_label} • ${envInfo.weather_label}`
                      : 'Detecting road & weather conditions automatically...'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <Zap className="w-3 h-3" />
                    Instant Matching
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDemoOverrides((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground underline"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    {showDemoOverrides ? 'Hide' : 'Simulate'}
                  </button>
                </div>
              </div>

              {showDemoOverrides && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <span className="font-medium text-muted-foreground">Road:</span>
                  {(['auto', 'urban', 'motorway', 'remote'] as RoadEnvironment[]).map((env) => (
                    <button
                      key={env}
                      type="button"
                      onClick={() => {
                        setRoadEnv(env)
                        if (location) loadNearby(location.lat, location.lng, env, weather)
                      }}
                      className={`px-2 py-0.5 rounded-md capitalize transition-colors ${
                        roadEnv === env
                          ? 'bg-primary text-primary-foreground font-medium'
                          : 'bg-background border hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {env}
                    </button>
                  ))}
                  <span className="font-medium text-muted-foreground ml-1">Weather:</span>
                  {(['auto', 'clear', 'rain', 'fog'] as WeatherCondition[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setWeather(w)
                        if (location) loadNearby(location.lat, location.lng, roadEnv, w)
                      }}
                      className={`px-2 py-0.5 rounded-md capitalize transition-colors ${
                        weather === w
                          ? 'bg-amber-600 text-white font-medium'
                          : 'bg-background border hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                  <span className="font-medium text-muted-foreground ml-1">Signal:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulateOffline(false)
                      setSimOffline(false)
                      if (location) loadNearby(location.lat, location.lng, roadEnv, weather)
                    }}
                    className={`px-2 py-0.5 rounded-md transition-colors ${
                      !simOffline
                        ? 'bg-emerald-600 text-white font-medium'
                        : 'bg-background border hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Online
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulateOffline(true)
                      setSimOffline(true)
                      if (location) loadOfflineFallback(location.lat, location.lng)
                    }}
                    className={`px-2 py-0.5 rounded-md transition-colors ${
                      simOffline
                        ? 'bg-amber-600 text-white font-medium'
                        : 'bg-background border hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Offline Dead-Zone
                  </button>
                </div>
              )}
            </div>

            {!effectiveOnline && offlineCacheInfo && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                  offlineCacheInfo.isStaleOver24h
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {offlineCacheInfo.isStaleOver24h
                    ? `Saved mechanic locations are ${offlineCacheInfo.ageHours} hours old (over 24 hours) — availability is unconfirmed until signal returns. You can call a mechanic directly or save your request for auto-dispatch.`
                    : `Using locally saved mechanics from ${offlineCacheInfo.ageHours < 0.1 ? 'just now' : `${offlineCacheInfo.ageHours}h ago`}. You can still save an emergency request below or call any mechanic directly.`}
                </span>
              </div>
            )}

            {/* Nearby Mechanics List below the Map */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-medium">
                <span>Recommended Mechanics Nearby</span>
                {mapLoading && (
                  <span className="text-xs text-muted-foreground">Scanning...</span>
                )}
              </div>

              {nearbyMechanics.length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2 max-h-[420px] overflow-y-auto pr-1">
                  {nearbyMechanics.map((m, idx) => {
                    const isSelected = selectedMechanic?.id === m.id
                    const reliabilityPct = Math.round((m.bayesian_trust ?? 0.5) * 100)
                    const matchPct =
                      m.utility_score != null ? Math.round(m.utility_score * 100) : null
                    return (
                      <div
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setSelectedMechanic((prev) => (prev?.id === m.id ? null : m))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setSelectedMechanic((prev) => (prev?.id === m.id ? null : m))
                          }
                        }}
                        className={`text-left p-3 rounded-xl border transition-all min-w-0 w-full cursor-pointer ${
                          isSelected
                            ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-sm flex items-start gap-1.5 min-w-0">
                            <Wrench
                              className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                m.is_available === false ? 'text-zinc-400' : 'text-green-600'
                              }`}
                            />
                            <span className="break-words leading-snug">{m.shop_name}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {!effectiveOnline && (
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
                                  m.is_available === false
                                    ? 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                }`}
                              >
                                {m.is_available === false ? 'Registered' : 'Online'}
                              </span>
                            )}
                            {effectiveOnline && idx === 0 && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                Best Match
                              </span>
                            )}
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-primary" />}
                          </div>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {m.distanceLabel} away
                          </span>
                          {m.estimated_eta_minutes != null && (
                            <span className="flex items-center gap-0.5 text-blue-600 dark:text-blue-400 font-medium">
                              <Clock className="w-3 h-3" /> ~{m.estimated_eta_minutes} min ETA
                            </span>
                          )}
                          <span className="flex items-center gap-0.5">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            {m.completed_jobs && m.completed_jobs > 0
                              ? `${reliabilityPct}% Reliable (${m.completed_jobs} jobs)`
                              : 'Verified Partner'}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          {matchPct != null && (
                            <span className="text-foreground font-medium">
                              {matchPct}% Match
                            </span>
                          )}
                          <span className="capitalize">
                            {m.service_type.toLowerCase().replace(/_/g, ' ')}
                          </span>
                        </div>

                        {m.phone && (
                          <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-muted-foreground truncate">
                              {m.phone}
                            </span>
                            <a
                              href={`tel:${m.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 transition-colors"
                            >
                              <Phone className="w-3 h-3" />
                              Call
                            </a>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="p-4 text-center text-sm text-muted-foreground border border-dashed rounded-xl">
                  {effectiveOnline
                    ? 'No online mechanics found within 50 km yet. Submit a request and we will keep searching!'
                    : 'No locally saved mechanics cached for this region yet. Your emergency request will still be saved and auto-dispatched when signal returns.'}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Breakdown Form Card */}
        <Card className="lg:col-span-5 h-fit min-w-0">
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

            {queuedOfflineItem && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <MessageSquare className="w-4 h-4 text-amber-700 shrink-0" />
                  Saved Offline for Auto-Dispatch
                </div>
                <p className="opacity-90">
                  Your breakdown request for {queuedOfflineItem.vehicleLabel} has been saved securely on this device and will dispatch automatically as soon as mobile internet returns.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 bg-white border-amber-300 text-amber-900 hover:bg-amber-100"
                    onClick={async () => {
                      const sms = buildOfflineSmsCommand(queuedOfflineItem)
                      try {
                        await navigator.clipboard.writeText(sms)
                        toast.success('Offline SMS command copied!')
                      } catch {
                        toast.info(sms)
                      }
                    }}
                  >
                    <Copy className="w-3.5 h-3.5 mr-1.5" />
                    Copy Offline SMS Command
                  </Button>
                  {selectedMechanic?.phone && (
                    <a
                      href={`tel:${selectedMechanic.phone}`}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-emerald-600 text-white font-medium hover:bg-emerald-700"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call {selectedMechanic.shop_name}
                    </a>
                  )}
                </div>
              </div>
            )}

            <form
              id="breakdown-request-form"
              onSubmit={(e) => {
                e.preventDefault()
                void handleSubmit(new FormData(e.currentTarget))
              }}
              className="space-y-5"
            >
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

              <div className="p-3 border rounded-xl bg-zinc-50 dark:bg-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-green-600 dark:text-green-500 font-medium min-w-0 break-words">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>
                    {location
                      ? `${
                          locationSource === 'gps'
                            ? 'Live GPS'
                            : locationSource === 'manual'
                              ? 'Map Pin'
                              : 'Default City Center'
                        }: ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`
                      : 'Detecting GPS location...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => location && loadNearby(location.lat, location.lng)}
                  className="underline text-muted-foreground hover:text-foreground self-start sm:self-auto shrink-0"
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
                    ? effectiveOnline
                      ? 'Dispatching Mechanic...'
                      : 'Saving Offline Request...'
                    : effectiveOnline
                      ? selectedMechanic
                        ? `Request ${selectedMechanic.shop_name}`
                        : 'Find Nearest Mechanic & Dispatch'
                      : selectedMechanic
                        ? `Save Offline Request for ${selectedMechanic.shop_name}`
                        : 'Save Emergency Request Offline'}
                </span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
