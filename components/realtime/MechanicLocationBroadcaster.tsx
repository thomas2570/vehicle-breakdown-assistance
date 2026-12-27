'use client'

import { useEffect, useRef, useState } from 'react'
import { Navigation } from 'lucide-react'

export function MechanicLocationBroadcaster({
  providerId,
  enabled,
}: {
  providerId: number | null
  enabled: boolean
}) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [liveMsg, setLiveMsg] = useState<string>('Sharing live GPS...')
  const lastSentAtRef = useRef<number>(0)

  const displayMsg = !enabled
    ? 'GPS sharing paused (go Online to broadcast)'
    : liveMsg

  useEffect(() => {
    if (!providerId || !enabled) return
    if (!('geolocation' in navigator)) {
      Promise.resolve().then(() => setLiveMsg('Browser GPS unavailable'))
      return
    }

    const sendLocation = async (lat: number, lng: number) => {
      const now = Date.now()
      if (now - lastSentAtRef.current < 3500) return
      lastSentAtRef.current = now

      setCoords({ lat, lng })
      try {
        await fetch(`/api/backend/api/v1/providers/${providerId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ latitude: lat, longitude: lng }),
        })
        setLiveMsg(`Live GPS synced (${new Date().toLocaleTimeString()})`)
      } catch {
        setLiveMsg('GPS sync retrying...')
      }
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        sendLocation(pos.coords.latitude, pos.coords.longitude)
      },
      () => {
        setLiveMsg('Location permission needed for live tracking')
      },
      {
        enableHighAccuracy: false,
        maximumAge: 5000,
        timeout: 10000,
      }
    )

    return () => {
      navigator.geolocation.clearWatch(watchId)
    }
  }, [providerId, enabled])

  if (!providerId) return null

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs px-3 py-2 rounded-lg border bg-white dark:bg-zinc-950 text-muted-foreground min-w-0">
      <Navigation
        className={`w-3.5 h-3.5 shrink-0 ${enabled ? 'text-green-500 animate-pulse' : 'text-zinc-400'}`}
      />
      <span className="break-words">{displayMsg}</span>
      {coords && (
        <span className="font-mono sm:ml-auto whitespace-nowrap">
          {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
        </span>
      )}
    </div>
  )
}
