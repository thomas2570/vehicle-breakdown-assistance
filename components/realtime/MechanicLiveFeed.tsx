'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Clock, MapPin, Navigation } from 'lucide-react'
import type { BreakdownRequest } from '@/lib/api/types'

export function MechanicLiveFeed({
  initialRequests,
  mechanicLat,
  mechanicLng,
  currentProviderId,
}: {
  initialRequests: BreakdownRequest[]
  mechanicLat?: number
  mechanicLng?: number
  currentProviderId?: number | null
}) {
  const [requests, setRequests] = useState<BreakdownRequest[]>(initialRequests || [])

  const getDistance = (lat1: number, lon1: number, lat2?: number, lon2?: number) => {
    if (lat2 === undefined || lon2 === undefined) return null
    const R = 6371
    const dLat = (lat2 - lat1) * (Math.PI / 180)
    const dLon = (lon2 - lon1) * (Math.PI / 180)
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return R * c
  }

  useEffect(() => {
    if (!currentProviderId) return

    const interval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      try {
        const res = await fetch(
          `/api/backend/api/v1/breakdowns/provider/${currentProviderId}`,
          { cache: 'no-store' }
        )
        if (!res.ok) return
        const all: BreakdownRequest[] = await res.json()
        const openReqs = all.filter(
          (r) =>
            r.status === 'PENDING' ||
            r.status === 'SEARCHING' ||
            (r.status === 'PROVIDER_ASSIGNED' && r.provider_id === currentProviderId)
        )

        setRequests((prev) => {
          const prevIds = new Set(prev.map((p) => p.id))
          const newlyAdded = openReqs.filter((r) => !prevIds.has(r.id))
          if (newlyAdded.length > 0) {
            const hasDirect = newlyAdded.some(
              (r) => r.provider_id === currentProviderId
            )
            if (hasDirect) {
              toast.error('DIRECT REQUEST RECEIVED!', {
                description: 'A customer breakdown has been assigned to you.',
                duration: 8000,
              })
            } else {
              toast.info('New Breakdown Request nearby!', {
                description: 'Check the live feed for details.',
                duration: 6000,
              })
            }
          }
          return openReqs
        })
      } catch {
        // Ignore transient poll error
      }
    }, 5000)

    return () => clearInterval(interval)
  }, [currentProviderId])

  const sortedRequests = [...requests].sort((a, b) => {
    const distA = getDistance(a.latitude, a.longitude, mechanicLat, mechanicLng)
    const distB = getDistance(b.latitude, b.longitude, mechanicLat, mechanicLng)
    if (distA !== null && distB !== null) return distA - distB
    return 0
  })

  return (
    <Card className="lg:col-span-4 border-primary/20 shadow-lg shadow-primary/5 min-w-0">
      <CardHeader>
        <div className="flex items-center gap-2 flex-wrap">
          <CardTitle>Nearby Pending Requests</CardTitle>
          <span className="relative flex h-3 w-3 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
          </span>
        </div>
        <CardDescription>
          Live feed of stranded drivers looking for help right now.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sortedRequests.length > 0 ? (
          <div className="space-y-4 sm:space-y-5">
            {sortedRequests.map((request) => {
              const distance = getDistance(
                request.latitude,
                request.longitude,
                mechanicLat,
                mechanicLng
              )
              const isDirectRequest = request.provider_id === currentProviderId
              return (
                <div
                  key={request.id}
                  className={`flex flex-col sm:flex-row sm:items-center p-3.5 sm:p-4 border rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors gap-3 sm:gap-4 ${
                    isDirectRequest
                      ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 shadow-sm shadow-amber-500/20'
                      : ''
                  }`}
                >
                  <div
                    className={`p-2.5 sm:p-3 rounded-full shrink-0 self-start sm:self-center ${
                      isDirectRequest
                        ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-500'
                        : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-500'
                    }`}
                  >
                    <Clock className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div className="space-y-1 flex-1 min-w-0 break-words">
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <p className="font-semibold text-base sm:text-lg capitalize">
                        {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                      </p>
                      <span
                        className={`text-[10px] sm:text-xs font-medium px-2 py-0.5 sm:py-1 rounded-full animate-pulse whitespace-nowrap shrink-0 ${
                          isDirectRequest
                            ? 'bg-amber-500 text-white'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400'
                        }`}
                      >
                        {isDirectRequest ? 'ASSIGNED TO YOU' : 'URGENT'}
                      </span>
                    </div>
                    <p className="text-sm">
                      <span className="text-muted-foreground">Vehicle: </span>
                      {request.vehicle_make} {request.vehicle_model}
                    </p>
                    <p className="text-xs sm:text-sm flex items-center gap-1 mt-1 font-medium text-blue-600 dark:text-blue-400">
                      <MapPin className="w-4 h-4 shrink-0" />
                      <span>
                        {distance !== null
                          ? `${distance.toFixed(1)} km away`
                          : `Lat: ${request.latitude.toFixed(4)}, Lng: ${request.longitude.toFixed(4)}`}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Reported {new Date(request.created_at).toLocaleTimeString()}
                    </p>
                  </div>
                  <div className="shrink-0 w-full sm:w-auto pt-1 sm:pt-0">
                    <Link href="/mechanic/dashboard/requests" className="block w-full sm:w-auto">
                      <Button className="w-full sm:w-auto">Review &amp; Accept</Button>
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="text-center py-10 sm:py-12 text-muted-foreground border border-dashed rounded-xl px-4">
            <Navigation className="w-10 h-10 sm:w-12 sm:h-12 mx-auto text-zinc-300 mb-3 sm:mb-4 opacity-50" />
            <p className="text-base sm:text-lg font-medium">No pending requests right now.</p>
            <p className="text-sm mt-1">
              Stay online. New requests will appear here instantly.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
