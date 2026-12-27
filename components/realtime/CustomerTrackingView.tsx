'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Clock,
  CheckCircle2,
  Navigation,
  AlertTriangle,
  Truck,
  Search,
  Phone,
  Gauge,
  Route,
  ShieldCheck,
  IndianRupee,
  Star,
} from 'lucide-react'
import DynamicMap, { type MapMarker } from '@/components/realtime/DynamicMap'
import { CancelRequestButton } from '@/components/dashboard/CancelRequestButton'
import type { BreakdownRequest, BreakdownStatus } from '@/lib/api/types'

const CANCELLABLE_STATUSES = new Set<BreakdownStatus>([
  'PENDING',
  'SEARCHING',
  'PROVIDER_ASSIGNED',
  'PROVIDER_EN_ROUTE',
  'ARRIVED',
])

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function CustomerTrackingView({
  initialRequest,
}: {
  initialRequest: BreakdownRequest
}) {
  const [request, setRequest] = useState<BreakdownRequest>(initialRequest)
  const [isMoving, setIsMoving] = useState(false)
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([])
  const [etaMinutes, setEtaMinutes] = useState<number | null>(null)
  const [roadDistanceKm, setRoadDistanceKm] = useState<number | null>(null)
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('Waiting for GPS')
  const [paymentBusy, setPaymentBusy] = useState(false)
  const [showDisputeBox, setShowDisputeBox] = useState(false)
  const [disputeReason, setDisputeReason] = useState('')
  const [selectedStars, setSelectedStars] = useState(5)
  const [reviewText, setReviewText] = useState('')
  const [ratingBusy, setRatingBusy] = useState(false)

  const prevStatusRef = useRef<BreakdownStatus>(initialRequest.status)
  const prevMechPosRef = useRef<{ lat: number; lng: number } | null>(
    initialRequest.provider_latitude && initialRequest.provider_longitude
      ? {
          lat: initialRequest.provider_latitude,
          lng: initialRequest.provider_longitude,
        }
      : null
  )
  const lastRouteFetchRef = useRef<string>('')
  const router = useRouter()

  // Real-time SSE stream with seamless 3s polling fallback
  useEffect(() => {
    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') return

    const applyUpdate = (updated: BreakdownRequest) => {
      if (
        updated.provider_latitude != null &&
        updated.provider_longitude != null
      ) {
        const prev = prevMechPosRef.current
        if (prev) {
          const movedMeters = haversineMeters(
            prev.lat,
            prev.lng,
            updated.provider_latitude,
            updated.provider_longitude
          )
          setIsMoving(movedMeters > 3)
        }
        prevMechPosRef.current = {
          lat: updated.provider_latitude,
          lng: updated.provider_longitude,
        }
        setLastUpdatedLabel(new Date().toLocaleTimeString())
      }

      if (updated.status !== prevStatusRef.current) {
        prevStatusRef.current = updated.status
        switch (updated.status) {
          case 'SEARCHING':
            toast.info('Searching for nearby service providers...')
            break
          case 'PROVIDER_ASSIGNED':
            toast.success('A mechanic has been assigned to your request!')
            break
          case 'PROVIDER_EN_ROUTE':
            toast.info('Your mechanic is on the way!')
            break
          case 'ARRIVED':
            toast.info('Your mechanic has arrived at your location!')
            break
          case 'IN_PROGRESS':
            toast.info('Mechanic has started working on your vehicle.')
            break
          case 'COMPLETED':
            toast.success('Request resolved successfully!')
            break
          case 'CANCELLED':
            toast.error('This request has been cancelled.')
            break
        }
        router.refresh()
      }

      setRequest(updated)
    }

    let eventSource: EventSource | null = null
    let fallbackTimer: ReturnType<typeof setInterval> | null = null

    const startPollingFallback = () => {
      if (fallbackTimer) return
      fallbackTimer = setInterval(async () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        try {
          const res = await fetch(`/api/backend/api/v1/breakdowns/${initialRequest.id}`, {
            cache: 'no-store',
          })
          if (!res.ok) return
          const updated: BreakdownRequest = await res.json()
          applyUpdate(updated)
        } catch {
          // Ignore transient polling error
        }
      }, 3000)
    }

    if (typeof window !== 'undefined' && 'EventSource' in window) {
      eventSource = new EventSource(
        `/api/backend/api/v1/breakdowns/${initialRequest.id}/stream`
      )
      eventSource.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as BreakdownRequest
          applyUpdate(parsed)
        } catch {
          // Ignore malformed stream frame
        }
      }
      eventSource.onerror = () => {
        eventSource?.close()
        eventSource = null
        startPollingFallback()
      }
    } else {
      startPollingFallback()
    }

    return () => {
      eventSource?.close()
      if (fallbackTimer) clearInterval(fallbackTimer)
    }
  }, [initialRequest.id, request.status, router])

  // Fetch road route + ETA via OSRM when mechanic coordinates change
  useEffect(() => {
    const mLat = request.provider_latitude
    const mLng = request.provider_longitude
    if (mLat == null || mLng == null) {
      return
    }

    const key = `${mLat.toFixed(4)},${mLng.toFixed(4)}`
    if (lastRouteFetchRef.current === key) return
    lastRouteFetchRef.current = key

    const straightMeters = haversineMeters(mLat, mLng, request.latitude, request.longitude)
    const fallbackDistKm = straightMeters / 1000
    const fallbackEtaMin = Math.max(1, Math.round((fallbackDistKm / 30) * 60))

    let cancelled = false
    const controller = new AbortController()

    fetch(
      `https://router.project-osrm.org/route/v1/driving/${mLng},${mLat};${request.longitude},${request.latitude}?overview=full&geometries=geojson`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        const route = data?.routes?.[0]
        if (route?.geometry?.coordinates) {
          const coords: [number, number][] = route.geometry.coordinates.map(
            ([lng, lat]: [number, number]) => [lat, lng]
          )
          setRouteCoords(coords)
          setRoadDistanceKm(Number((route.distance / 1000).toFixed(2)))
          setEtaMinutes(Math.max(1, Math.round(route.duration / 60)))
        } else {
          setRouteCoords([
            [mLat, mLng],
            [request.latitude, request.longitude],
          ])
          setRoadDistanceKm(Number(fallbackDistKm.toFixed(2)))
          setEtaMinutes(fallbackEtaMin)
        }
      })
      .catch(() => {
        if (cancelled) return
        setRouteCoords([
          [mLat, mLng],
          [request.latitude, request.longitude],
        ])
        setRoadDistanceKm(Number(fallbackDistKm.toFixed(2)))
        setEtaMinutes(fallbackEtaMin)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [request.provider_latitude, request.provider_longitude, request.latitude, request.longitude])

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = [
      {
        id: 'customer',
        position: [request.latitude, request.longitude],
        title: 'Your Breakdown Location',
        popup: `${request.vehicle_make || ''} ${request.vehicle_model || ''}`.trim() || 'You',
        variant: 'customer',
      },
    ]

    if (request.provider_latitude != null && request.provider_longitude != null) {
      list.push({
        id: 'mechanic',
        position: [request.provider_latitude, request.provider_longitude],
        title: request.provider_name || 'Assigned Mechanic',
        popup: isMoving ? 'Moving toward you (Live GPS)' : 'Mechanic current location',
        variant: 'mechanic',
      })
    }

    return list
  }, [
    request.latitude,
    request.longitude,
    request.provider_latitude,
    request.provider_longitude,
    request.provider_name,
    request.vehicle_make,
    request.vehicle_model,
    isMoving,
  ])

  const statusDisplay = (() => {
    switch (request.status) {
      case 'PENDING':
        return {
          icon: <Clock className="w-10 h-10 text-amber-500 animate-pulse" />,
          title: 'Request Submitted',
          desc: 'Preparing to match you with nearby roadside assistance.',
          color: 'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/10',
        }
      case 'SEARCHING':
        return {
          icon: <Search className="w-10 h-10 text-amber-500 animate-pulse" />,
          title: 'Searching for nearby mechanics...',
          desc: 'Connecting you with the closest available service provider.',
          color: 'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/10',
        }
      case 'PROVIDER_ASSIGNED':
        return {
          icon: <CheckCircle2 className="w-10 h-10 text-blue-500" />,
          title: 'Mechanic Assigned!',
          desc: `${request.provider_name || 'A service provider'} is reviewing and preparing to depart.`,
          color: 'border-blue-200 bg-blue-50 dark:border-blue-900/50 dark:bg-blue-900/10',
        }
      case 'PROVIDER_EN_ROUTE':
        return {
          icon: <Truck className="w-10 h-10 text-blue-500 animate-bounce" />,
          title: 'Mechanic is En Route!',
          desc: `${request.provider_name || 'Your mechanic'} is heading to your location.`,
          color: 'border-blue-200 bg-blue-50 dark:border-blue-900/50 dark:bg-blue-900/10',
        }
      case 'ARRIVED':
        return {
          icon: <Navigation className="w-10 h-10 text-indigo-500" />,
          title: 'Mechanic Has Arrived',
          desc: `${request.provider_name || 'Your mechanic'} is at your location.`,
          color: 'border-indigo-200 bg-indigo-50 dark:border-indigo-900/50 dark:bg-indigo-900/10',
        }
      case 'IN_PROGRESS':
        return {
          icon: <Navigation className="w-10 h-10 text-purple-500" />,
          title: 'Service in Progress',
          desc: 'The mechanic is currently working on your vehicle.',
          color: 'border-purple-200 bg-purple-50 dark:border-purple-900/50 dark:bg-purple-900/10',
        }
      case 'COMPLETED':
        return {
          icon: <CheckCircle2 className="w-10 h-10 text-green-500" />,
          title: 'Request Resolved',
          desc: 'Your vehicle has been serviced. Safe travels!',
          color: 'border-green-200 bg-green-50 dark:border-green-900/50 dark:bg-green-900/10',
        }
      case 'CANCELLED':
        return {
          icon: <AlertTriangle className="w-10 h-10 text-red-500" />,
          title: 'Request Cancelled',
          desc: 'This service request was cancelled.',
          color: 'border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-900/10',
        }
    }
  })()

  const handlePaymentAction = async (
    action: 'authorize-payment' | 'capture-payment' | 'dispute-payment'
  ) => {
    setPaymentBusy(true)
    try {
      const bodyPayload =
        action === 'dispute-payment' ? JSON.stringify({ reason: disputeReason.trim() }) : undefined
      const res = await fetch(`/api/backend/api/v1/breakdowns/${request.id}/${action}`, {
        method: 'POST',
        headers: bodyPayload ? { 'Content-Type': 'application/json' } : undefined,
        body: bodyPayload,
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(payload?.detail || 'Payment action could not be completed')
      } else {
        setRequest(payload)
        setShowDisputeBox(false)
        setDisputeReason('')
        if (action === 'authorize-payment') {
          toast.success('Escrow protection authorized! Funds stay held until completion.')
        } else if (action === 'capture-payment') {
          toast.success('Repair confirmed and payment released!')
        } else {
          toast.warning('Dispute recorded. Escrow payout is paused for review.')
        }
        router.refresh()
      }
    } catch {
      toast.error('Network error while updating payment')
    } finally {
      setPaymentBusy(false)
    }
  }

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault()
    setRatingBusy(true)
    try {
      const res = await fetch(`/api/backend/api/v1/breakdowns/${request.id}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stars: selectedStars,
          review: reviewText.trim() || null,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(payload?.detail || 'Failed to save rating')
      } else {
        setRequest(payload)
        toast.success('Thank you! Your verified review has been saved.')
        router.refresh()
      }
    } catch {
      toast.error('Network error while submitting review')
    } finally {
      setRatingBusy(false)
    }
  }

  return (
    <div className="grid lg:grid-cols-3 gap-5 sm:gap-6">
      <div className="lg:col-span-1 space-y-5 sm:space-y-6 min-w-0">
        <Card className={`overflow-hidden transition-colors duration-500 ${statusDisplay.color}`}>
          <CardContent className="p-6 flex flex-col items-center text-center">
            <div className="mb-4 p-3 bg-white/60 dark:bg-black/20 rounded-full shadow-sm">
              {statusDisplay.icon}
            </div>
            <h2 className="text-xl font-bold tracking-tight mb-1">{statusDisplay.title}</h2>
            <p className="text-sm text-muted-foreground">{statusDisplay.desc}</p>

            <div className="mt-5 flex items-center justify-center gap-2 text-xs font-medium">
              <span className="relative flex h-2.5 w-2.5">
                {request.status !== 'COMPLETED' && request.status !== 'CANCELLED' && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                )}
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    request.status === 'COMPLETED' || request.status === 'CANCELLED'
                      ? 'bg-zinc-400'
                      : 'bg-primary'
                  }`}
                ></span>
              </span>
              {request.status === 'COMPLETED' || request.status === 'CANCELLED'
                ? 'Session Closed'
                : 'Live Tracking Active (3s)'}
            </div>
          </CardContent>
        </Card>

        {request.provider_id && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Live Telemetry</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    isMoving
                      ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400'
                      : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  {isMoving ? 'Moving' : 'Stationary'}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5" /> ETA
                </span>
                <p className="font-bold text-lg mt-0.5">
                  {etaMinutes !== null ? `${etaMinutes} min` : '--'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Route className="w-3.5 h-3.5" /> Distance
                </span>
                <p className="font-bold text-lg mt-0.5">
                  {roadDistanceKm !== null
                    ? roadDistanceKm < 1
                      ? `${Math.round(roadDistanceKm * 1000)} m`
                      : `${roadDistanceKm} km`
                    : '--'}
                </p>
              </div>
              <div className="col-span-2 text-xs text-muted-foreground">
                Last GPS sync: {lastUpdatedLabel}
              </div>
            </CardContent>
          </Card>
        )}

        {request.dispatch_score != null && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Dispatch Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border">
                <span className="text-muted-foreground">Match Score</span>
                <p className="font-semibold text-sm mt-0.5">
                  {Math.round(request.dispatch_score * 100)}%
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border">
                <span className="text-muted-foreground">Partner Reliability</span>
                <p className="font-semibold text-sm mt-0.5">
                  {Math.round((request.dispatch_trust_score ?? 0.5) * 100)}%
                </p>
              </div>
              {request.dispatch_eta_minutes != null && (
                <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border">
                  <span className="text-muted-foreground">Estimated Arrival</span>
                  <p className="font-semibold text-sm mt-0.5">
                    ~{request.dispatch_eta_minutes} min
                  </p>
                </div>
              )}
              {(request.dispatch_road_env || request.dispatch_weather) && (
                <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border">
                  <span className="text-muted-foreground">Road &amp; Weather</span>
                  <p className="font-semibold text-sm mt-0.5 capitalize">
                    {request.dispatch_road_env || 'urban'} •{' '}
                    {request.dispatch_weather || 'clear'}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {request.provider_id && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <IndianRupee className="w-4 h-4 text-emerald-600 shrink-0" />
                  Protected Escrow Payment
                </span>
                {request.arrival_verified && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 whitespace-nowrap">
                    Arrival Verified (≤ 50 m)
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {(!request.payment_status || request.payment_status === 'NONE') && (
                <p className="text-muted-foreground">
                  Waiting for your mechanic to send an upfront service quote. Funds are only held after you approve.
                </p>
              )}

              {request.payment_status === 'QUOTED' && request.quoted_amount != null && (
                <div className="space-y-2.5">
                  <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Upfront Fair-Price Quote</span>
                      <span className="text-base font-bold text-foreground">
                        ₹{Math.round(request.quoted_amount)}
                      </span>
                    </div>
                    {request.quote_notes && (
                      <p className="text-muted-foreground mt-1">{request.quote_notes}</p>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white h-9 sm:h-8"
                      disabled={paymentBusy}
                      onClick={() => handlePaymentAction('authorize-payment')}
                    >
                      Authorize ₹{Math.round(request.quoted_amount)} Escrow
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 sm:h-8"
                      onClick={() => setShowDisputeBox((v) => !v)}
                    >
                      Dispute
                    </Button>
                  </div>
                </div>
              )}

              {(request.payment_status === 'AUTHORIZED' || request.payment_status === 'ARRIVED') &&
                request.quoted_amount != null && (
                  <div className="space-y-2.5">
                    <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                      <div className="flex items-center justify-between font-medium">
                        <span>Escrow Protected</span>
                        <span className="text-sm font-bold">
                          ₹{Math.round(request.quoted_amount)}
                        </span>
                      </div>
                      <p className="text-muted-foreground mt-1">
                        {request.arrival_verified
                          ? 'Mechanic arrival verified within 50 m. Confirm release after repairs finish.'
                          : 'Payment safely held. Funds remain locked until arrival and completion.'}
                      </p>
                    </div>

                    {request.status === 'COMPLETED' && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white h-9 sm:h-8"
                          disabled={paymentBusy}
                          onClick={() => handlePaymentAction('capture-payment')}
                        >
                          Confirm Repair &amp; Release ₹{Math.round(request.quoted_amount)}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-red-600 h-9 sm:h-8"
                          onClick={() => setShowDisputeBox((v) => !v)}
                        >
                          Report Issue
                        </Button>
                      </div>
                    )}
                  </div>
                )}

              {request.payment_status === 'CAPTURED' && request.quoted_amount != null && (
                <div className="p-2.5 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-green-700 dark:text-green-400">
                      Paid &amp; Confirmed
                    </p>
                    {request.escrow_token && (
                      <p className="text-[10px] font-mono text-muted-foreground mt-0.5 break-all">
                        Ref: {request.escrow_token}
                      </p>
                    )}
                  </div>
                  <span className="font-bold text-sm shrink-0">₹{Math.round(request.quoted_amount)}</span>
                </div>
              )}

              {request.payment_status === 'DISPUTED' && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
                  <p className="font-semibold text-red-700 dark:text-red-400">
                    Dispute Under Review
                  </p>
                  {request.dispute_reason && (
                    <p className="text-muted-foreground mt-1">{request.dispute_reason}</p>
                  )}
                </div>
              )}

              {showDisputeBox && request.payment_status !== 'DISPUTED' && (
                <div className="space-y-2 pt-2 border-t">
                  <Input
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Briefly describe the pricing or repair issue..."
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="w-full"
                    disabled={paymentBusy || disputeReason.trim().length < 4}
                    onClick={() => handlePaymentAction('dispute-payment')}
                  >
                    Submit Protected Dispute
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {request.status === 'COMPLETED' && request.provider_id && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                Rate Your Mechanic
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              {request.customer_rating != null ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-amber-500 font-semibold">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${
                          i < (request.customer_rating ?? 0)
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300'
                        }`}
                      />
                    ))}
                    <span className="ml-1 text-foreground">
                      {request.customer_rating}/5 Verified Review
                    </span>
                  </div>
                  {request.customer_review && (
                    <p className="text-muted-foreground italic">
                      &ldquo;{request.customer_review}&rdquo;
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitRating} className="space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setSelectedStars(star)}
                        className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= selectedStars
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-zinc-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <Input
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="Optional feedback on repair speed & pricing..."
                    className="h-8 text-xs"
                  />
                  <Button type="submit" size="sm" className="w-full" disabled={ratingBusy}>
                    {ratingBusy ? 'Submitting...' : 'Submit Verified Rating'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <span className="text-sm text-muted-foreground">Vehicle</span>
              <p className="font-medium">
                {request.vehicle_make} {request.vehicle_model} (
                {request.vehicle_registration})
              </p>
            </div>
            <div>
              <span className="text-sm text-muted-foreground">Issue</span>
              <p className="font-medium capitalize">
                {request.problem_type.toLowerCase().replace(/_/g, ' ')}
              </p>
            </div>

            {request.provider_name && (
              <div>
                <span className="text-sm text-muted-foreground">Assigned Provider</span>
                <p className="font-medium">{request.provider_name}</p>
                {request.provider_phone && (
                  <a
                    href={`tel:${request.provider_phone}`}
                    className="text-sm text-primary inline-flex items-center gap-1 mt-1 hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" /> {request.provider_phone}
                  </a>
                )}
              </div>
            )}

            {CANCELLABLE_STATUSES.has(request.status) && (
              <CancelRequestButton requestId={request.id} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-2 min-w-0">
        <Card className="h-full">
          <CardHeader>
            <CardTitle>Live Map &amp; Route</CardTitle>
            <CardDescription>
              Real-time position of you and your assigned mechanic
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="w-full h-[300px] sm:h-[380px] lg:h-[460px] rounded-xl relative overflow-hidden border">
              <DynamicMap
                center={[request.latitude, request.longitude]}
                zoom={14}
                interactive={true}
                markers={markers}
                routeCoordinates={
                  request.provider_latitude != null && request.provider_longitude != null
                    ? routeCoords
                    : []
                }
                fitBoundsToMarkers={markers.length > 1}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
