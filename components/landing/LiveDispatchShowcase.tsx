'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  PhoneCall,
  ShieldCheck,
  Star,
  Navigation,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import DynamicMap, { type MapMarker } from '@/components/realtime/DynamicMap'

const CUSTOMER_POS: [number, number] = [28.6139, 77.209]

// Realistic road-following route waypoints in New Delhi
const ROUTE_POINTS: [number, number][] = [
  [28.6289, 77.1935],
  [28.6254, 77.1978],
  [28.6212, 77.2024],
  [28.6176, 77.2061],
  [28.6143, 77.2087],
  CUSTOMER_POS,
]

const STAGES = [
  {
    id: 'matched',
    label: 'Matched',
    badge: 'BEST MATCH',
    eta: '9 min',
    distance: '2.9 km',
    statusText: 'Nearest verified specialist assigned',
    mechPos: ROUTE_POINTS[0],
    remainingRoute: ROUTE_POINTS,
    progressIndex: 0,
  },
  {
    id: 'en_route',
    label: 'En Route',
    badge: 'LIVE TRACKING',
    eta: '5 min',
    distance: '1.6 km',
    statusText: 'Mechanic is on the way to your pin',
    mechPos: ROUTE_POINTS[2],
    remainingRoute: ROUTE_POINTS.slice(2),
    progressIndex: 1,
  },
  {
    id: 'arrived',
    label: 'Arrived',
    badge: 'ON SITE',
    eta: '0 min',
    distance: '20 m',
    statusText: 'Mechanic has arrived at your vehicle',
    mechPos: ROUTE_POINTS[4],
    remainingRoute: ROUTE_POINTS.slice(4),
    progressIndex: 2,
  },
] as const

const STEPS = ['Assigned', 'En Route', 'Arrived', 'Resolved']

export function LiveDispatchShowcase() {
  const [stageIdx, setStageIdx] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const stage = STAGES[stageIdx]

  useEffect(() => {
    if (isPaused) return
    const timer = setInterval(() => {
      setStageIdx((prev) => (prev + 1) % STAGES.length)
    }, 2800)
    return () => clearInterval(timer)
  }, [isPaused])

  const markers = useMemo<MapMarker[]>(
    () => [
      {
        id: 'showcase-mech',
        position: stage.mechPos,
        title: 'Sharma Auto Rescue',
        popup: stage.statusText,
        variant: 'mechanic',
      },
      {
        id: 'showcase-cust',
        position: CUSTOMER_POS,
        title: 'Your Breakdown Pin',
        popup: 'Honda City • Flat Tyre',
        variant: 'customer',
      },
    ],
    [stage.mechPos, stage.statusText]
  )

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-zinc-100 via-zinc-50 to-blue-50/70 dark:from-zinc-900 dark:via-zinc-950 dark:to-blue-950/30 p-3.5 sm:p-6 md:p-7 border border-zinc-200 dark:border-zinc-800 shadow-2xl"
    >
      <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl" />

      {/* Auto-cycling stage selector pills */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          <span>Live Auto-Dispatch Preview</span>
        </div>
        <div className="grid grid-cols-3 sm:inline-flex rounded-full bg-white/90 dark:bg-zinc-900/90 p-1 border border-zinc-200 dark:border-zinc-800 shadow-sm w-full sm:w-auto">
          {STAGES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStageIdx(idx)}
              className={`px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all whitespace-nowrap ${
                stageIdx === idx
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Realistic RescueRoad Mobile Card */}
      <div className="relative z-10 mx-auto max-w-md bg-white dark:bg-zinc-950 rounded-2xl sm:rounded-[1.75rem] shadow-xl border border-zinc-200/90 dark:border-zinc-800 overflow-hidden">
        {/* Header Bar */}
        <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 bg-zinc-50/70 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs sm:text-sm shrink-0">
              RS
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  Sharma Auto Rescue
                </p>
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500 shrink-0" />
              </div>
              <p className="text-[11px] sm:text-xs text-muted-foreground flex items-center gap-1 truncate">
                <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                <span className="truncate">4.9 • Tyre &amp; Engine Specialist</span>
              </p>
            </div>
          </div>
          <span className="text-[9px] sm:text-[10px] font-bold tracking-wider px-2 sm:px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 whitespace-nowrap shrink-0">
            {stage.badge}
          </span>
        </div>

        {/* Real OpenStreetMap / Leaflet Live Map */}
        <div className="relative isolate z-0 h-[210px] sm:h-60 w-full overflow-hidden border-b border-zinc-100 dark:border-zinc-800">
          <DynamicMap
            center={[28.621, 77.201]}
            zoom={14}
            interactive={false}
            markers={markers}
            routeCoordinates={stage.remainingRoute}
            fitBoundsToMarkers={false}
            heightClassName="h-full min-h-0"
          />

          {/* Top Floating ETA Pill */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-[400] max-w-[calc(100%-1.25rem)] bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 sm:px-3 py-1.5 shadow-md flex items-center gap-2 text-[11px] sm:text-xs">
            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="font-bold text-zinc-900 dark:text-white whitespace-nowrap">ETA {stage.eta}</span>
            <span className="text-zinc-300 dark:text-zinc-700">|</span>
            <span className="text-muted-foreground font-medium whitespace-nowrap">{stage.distance}</span>
          </div>

          {/* Bottom Highway Tag */}
          <div className="pointer-events-none absolute bottom-2 right-2.5 sm:bottom-2.5 sm:right-3 z-[400] px-2 sm:px-2.5 py-1 rounded-md bg-zinc-900/80 text-white text-[9px] sm:text-[10px] font-medium shadow">
            Live OpenStreetMap Route
          </div>
        </div>

        {/* Status Timeline & Action Buttons */}
        <div className="p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs text-muted-foreground">Live Status</p>
              <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                {stage.statusText}
              </p>
            </div>
            <Navigation className="w-4 h-4 text-blue-600 shrink-0" />
          </div>

          {/* 4-Step Progress Bar */}
          <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
            {STEPS.map((step, i) => {
              const active = i <= stage.progressIndex
              return (
                <div key={step} className="space-y-1">
                  <div
                    className={`h-1.5 rounded-full transition-colors duration-300 ${
                      active ? 'bg-blue-600' : 'bg-zinc-200 dark:bg-zinc-800'
                    }`}
                  />
                  <p
                    className={`text-[9px] sm:text-[10px] leading-tight font-medium text-center truncate ${
                      active ? 'text-zinc-900 dark:text-zinc-100' : 'text-muted-foreground'
                    }`}
                  >
                    {step}
                  </p>
                </div>
              )
            })}
          </div>

          {/* Ticket Summary & Action Pills */}
          <div className="pt-1 flex items-center gap-2">
            <div className="flex-1 min-w-0 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-[11px] sm:text-xs flex items-center justify-between gap-2">
              <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
                Honda City • Flat Tyre
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
              <PhoneCall className="w-3.5 h-3.5" />
              Call
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
