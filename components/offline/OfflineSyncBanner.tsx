'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  AlertTriangle,
  Copy,
  RefreshCw,
  Trash2,
  UploadCloud,
  WifiOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type {
  BreakdownRequest,
  NearbyProvider,
  OfflineOutboxItem,
  Vehicle,
} from '@/lib/api/types'
import {
  OFFLINE_SIM_EVENT,
  OUTBOX_EVENT,
  buildOfflineSmsCommand,
  cacheRegionalMechanics,
  cacheVehicles,
  getOfflineCacheAgeMs,
  getSimulateOffline,
  listOutboxRequests,
  removeOutboxRequest,
  setSimulateOffline,
  updateOutboxError,
} from '@/lib/offline/deadzone-store'

const PRECACHE_TTL_MS = 10 * 60 * 1000
const DEFAULT_PRECACHE_COORDS = { lat: 28.6139, lng: 77.209 }

export const OUTBOX_SYNCED_EVENT = 'rr-outbox-synced'

export function OfflineSyncBanner() {
  const router = useRouter()
  const [browserOnline, setBrowserOnline] = useState(true)
  const [simOffline, setSimOffline] = useState(false)
  const [outbox, setOutbox] = useState<OfflineOutboxItem[]>([])
  const [syncing, setSyncing] = useState(false)
  const syncingRef = useRef(false)

  const refreshLocalState = useCallback(async () => {
    setBrowserOnline(typeof navigator !== 'undefined' ? navigator.onLine : true)
    setSimOffline(getSimulateOffline())
    const items = await listOutboxRequests()
    setOutbox(items)
  }, [])

  const flushOutbox = useCallback(
    async (silentIfEmpty = true) => {
      if (syncingRef.current) return
      const onlineNow =
        (typeof navigator === 'undefined' || navigator.onLine) &&
        !getSimulateOffline()
      if (!onlineNow) return

      const rawPending = await listOutboxRequests()
      if (!rawPending.length) {
        if (!silentIfEmpty) toast.info('All saved requests are already synced.')
        return
      }

      // Collapse any legacy duplicate local entries for the same vehicle + issue
      const latestByKey = new Map<string, OfflineOutboxItem>()
      const redundantIds: string[] = []
      for (const item of rawPending) {
        const key = `${item.vehicleId}|${item.problemType.trim().toUpperCase()}`
        const prev = latestByKey.get(key)
        if (prev) {
          redundantIds.push(prev.clientOutboxId)
        }
        latestByKey.set(key, item)
      }
      for (const dupId of redundantIds) {
        await removeOutboxRequest(dupId)
      }
      const pending = Array.from(latestByKey.values())

      syncingRef.current = true
      setSyncing(true)
      const syncedIds: number[] = []

      try {
        for (const item of pending) {
          const signal =
            typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
              ? AbortSignal.timeout(10000)
              : undefined
          const res = await fetch('/api/backend/api/v1/breakdowns/offline-sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal,
            body: JSON.stringify({
              client_outbox_id: item.clientOutboxId,
              vehicle_id: item.vehicleId,
              problem_type: item.problemType,
              description: item.description ?? null,
              latitude: item.latitude,
              longitude: item.longitude,
              target_provider_id: item.targetProviderId ?? null,
              road_env: item.roadEnv,
              weather: item.weather,
              client_created_at: item.clientCreatedAt,
              checksum_sha256: item.checksumSha256,
            }),
          })

          if (res.ok) {
            const data = (await res.json()) as BreakdownRequest
            await removeOutboxRequest(item.clientOutboxId)
            if (typeof data?.id === 'number' && !syncedIds.includes(data.id)) {
              syncedIds.push(data.id)
            }
          } else {
            let detail = `Sync error (${res.status})`
            try {
              const errJson = (await res.json()) as { detail?: string }
              if (errJson?.detail) detail = errJson.detail
            } catch {
              // ignore non-json error
            }
            await updateOutboxError(item.clientOutboxId, detail)
            if (res.status >= 500 || res.status === 401) {
              break
            }
          }
        }

        if (syncedIds.length > 0) {
          toast.success(
            syncedIds.length === 1
              ? `Signal restored — Request #${syncedIds[0]} dispatched automatically!`
              : `Signal restored — ${syncedIds.length} queued requests dispatched!`,
          )
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent(OUTBOX_SYNCED_EVENT, { detail: { ids: syncedIds } }),
            )
          }
          const latestId = syncedIds[syncedIds.length - 1]
          router.push(`/customer/dashboard/request/${latestId}`)
        }
      } catch {
        // Network still unreachable — leave items intact
      } finally {
        syncingRef.current = false
        setSyncing(false)
        await refreshLocalState()
      }
    },
    [refreshLocalState, router],
  )

  // Silently pre-cache vehicles & full 100 km mechanic directory on any online dashboard visit
  useEffect(() => {
    const onlineNow =
      (typeof navigator === 'undefined' || navigator.onLine) &&
      !getSimulateOffline()
    if (!onlineNow) return

    let cancelled = false
    const warmDirectory = async (lat: number, lng: number) => {
      try {
        const [vehRes, dirRes] = await Promise.all([
          fetch('/api/backend/api/v1/vehicles', { cache: 'no-store' }),
          fetch(
            `/api/backend/api/v1/location/offline-directory?latitude=${lat}&longitude=${lng}&radius_km=100&limit=100`,
            { cache: 'no-store' },
          ),
        ])
        if (cancelled) return
        if (vehRes.ok) {
          const vehList = (await vehRes.json()) as Vehicle[]
          await cacheVehicles(vehList)
        }
        if (dirRes.ok) {
          const dirList = (await dirRes.json()) as NearbyProvider[]
          await cacheRegionalMechanics(dirList, lat, lng, null)
        }
      } catch {
        // Ignore silent background warm failure
      }
    }

    getOfflineCacheAgeMs()
      .then((ageMs) => {
        if (cancelled) return
        if (ageMs !== null && ageMs < PRECACHE_TTL_MS) return
        if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (!cancelled) {
                void warmDirectory(pos.coords.latitude, pos.coords.longitude)
              }
            },
            () => {
              if (!cancelled) {
                void warmDirectory(DEFAULT_PRECACHE_COORDS.lat, DEFAULT_PRECACHE_COORDS.lng)
              }
            },
            { enableHighAccuracy: false, maximumAge: 120_000, timeout: 5000 },
          )
        } else {
          void warmDirectory(DEFAULT_PRECACHE_COORDS.lat, DEFAULT_PRECACHE_COORDS.lng)
        }
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [])

  // Retry flushing outbox on flaky/intermittent cellular networks every 15s
  useEffect(() => {
    if (outbox.length === 0 || simOffline) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void flushOutbox(true)
      }
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [outbox.length, simOffline, flushOutbox])

  useEffect(() => {
    if (
      process.env.NODE_ENV === 'production' &&
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    }

    Promise.resolve().then(() =>
      refreshLocalState().then(() => {
        flushOutbox(true)
      }),
    )

    const handleOnline = () => {
      refreshLocalState().then(() => flushOutbox(true))
    }
    const handleOffline = () => {
      refreshLocalState()
    }
    const handleOutboxChange = () => {
      refreshLocalState().then(() => flushOutbox(true))
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshLocalState().then(() => flushOutbox(true))
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('focus', handleOnline)
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener(OUTBOX_EVENT, handleOutboxChange)
    window.addEventListener(OFFLINE_SIM_EVENT, handleOnline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('focus', handleOnline)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener(OUTBOX_EVENT, handleOutboxChange)
      window.removeEventListener(OFFLINE_SIM_EVENT, handleOnline)
    }
  }, [flushOutbox, refreshLocalState])

  const effectiveOnline = browserOnline && !simOffline

  if (effectiveOnline && outbox.length === 0) {
    return null
  }

  return (
    <div
      className={`mb-4 sm:mb-5 rounded-xl border px-3 sm:px-4 py-3 text-xs sm:text-sm shadow-sm ${
        !effectiveOnline
          ? 'bg-amber-50 border-amber-200 text-amber-950'
          : 'bg-blue-50 border-blue-200 text-blue-950'
      }`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 min-w-0">
          {!effectiveOnline ? (
            <WifiOff className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <UploadCloud className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 break-words">
            <p className="font-semibold">
              {!effectiveOnline
                ? 'Offline Dead-Zone Mode Active'
                : `Signal Restored • ${outbox.length} Saved Emergency Request(s)`}
            </p>
            <p className="text-xs opacity-90 mt-0.5">
              {!effectiveOnline
                ? outbox.length > 0
                  ? `${outbox.length} emergency request(s) saved locally — they will auto-dispatch as soon as mobile data returns.`
                  : 'Showing locally cached mechanics within 100 km. Submissions will be saved offline and auto-dispatched.'
                : 'Click Dispatch Now to send your queued request(s) in order.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {simOffline && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSimulateOffline(false)}
              className="h-8 text-xs bg-white border-amber-300 text-amber-900 hover:bg-amber-100"
            >
              Restore Signal
            </Button>
          )}
          {effectiveOnline && outbox.length > 0 && (
            <Button
              type="button"
              size="sm"
              disabled={syncing}
              onClick={() => flushOutbox(false)}
              className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 mr-1.5 ${syncing ? 'animate-spin' : ''}`}
              />
              {syncing ? 'Dispatching...' : 'Dispatch Now'}
            </Button>
          )}
        </div>
      </div>

      {outbox.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-black/10 pt-2.5">
          {outbox.map((item) => (
            <div
              key={item.clientOutboxId}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 text-xs border border-black/10"
            >
              <div className="min-w-0">
                <p className="font-medium text-zinc-900 break-words">
                  {item.vehicleLabel} • {item.problemType.replace(/_/g, ' ')}
                  {item.targetProviderName
                    ? ` → ${item.targetProviderName}`
                    : ''}
                </p>
                <p className="text-[11px] text-zinc-500">
                  Saved at {new Date(item.clientCreatedAt).toLocaleTimeString()} •
                  GPS {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                </p>
                {item.lastError && (
                  <p className="text-[11px] text-red-600 flex items-center gap-1 mt-0.5">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    {item.lastError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const sms = buildOfflineSmsCommand(item)
                    try {
                      await navigator.clipboard.writeText(sms)
                      toast.success('Offline SMS command copied!')
                    } catch {
                      toast.info(sms)
                    }
                  }}
                  className="h-7 px-2 text-[11px]"
                >
                  <Copy className="h-3 w-3 mr-1" />
                  Copy SMS
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => removeOutboxRequest(item.clientOutboxId)}
                  className="h-7 px-2 text-[11px] text-red-600 hover:text-red-700 hover:bg-red-50"
                  title="Discard saved request"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
