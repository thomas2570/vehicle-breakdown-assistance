'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  MapPin,
  PhoneCall,
  ShieldCheck,
  Star,
  Wrench,
  Navigation,
  CheckCircle2,
  Clock,
} from 'lucide-react'

const STAGES = [
  {
    id: 'en_route',
    label: 'En Route',
    badge: 'LIVE TRACKING',
    eta: '6 min',
    distance: '1.8 km',
    statusText: 'Mechanic is on the way to your pin',
    mechLeft: '36%',
    mechTop: '44%',
    progressIndex: 1,
  },
  {
    id: 'matched',
    label: 'Matched',
    badge: 'POSTGIS MATCH',
    eta: '9 min',
    distance: '2.9 km',
    statusText: 'Nearest verified specialist assigned',
    mechLeft: '22%',
    mechTop: '28%',
    progressIndex: 0,
  },
  {
    id: 'arrived',
    label: 'Arrived',
    badge: 'ON SITE',
    eta: '0 min',
    distance: '20 m',
    statusText: 'Mechanic has arrived at your vehicle',
    mechLeft: '64%',
    mechTop: '62%',
    progressIndex: 2,
  },
] as const

const STEPS = ['Assigned', 'En Route', 'Arrived', 'Resolved']

export function LiveDispatchShowcase() {
  const [stageIdx, setStageIdx] = useState(0)
  const stage = STAGES[stageIdx]

  return (
    <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-zinc-100 via-zinc-50 to-blue-50/70 dark:from-zinc-900 dark:via-zinc-950 dark:to-blue-950/30 p-5 sm:p-8 border border-zinc-200 dark:border-zinc-800 shadow-2xl">
      {/* Subtle decorative glow */}
      <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-blue-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl" />

      {/* Interactive stage selector pills */}
      <div className="relative z-10 flex items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          Interactive Dispatch Preview
        </div>
        <div className="inline-flex rounded-full bg-white/90 dark:bg-zinc-900/90 p-1 border border-zinc-200 dark:border-zinc-800 shadow-sm">
          {STAGES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStageIdx(idx)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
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
      <div className="relative z-10 mx-auto max-w-md bg-white dark:bg-zinc-950 rounded-[1.75rem] shadow-xl border border-zinc-200/90 dark:border-zinc-800 overflow-hidden">
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/70 dark:bg-zinc-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
              RS
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Sharma Auto Rescue
                </p>
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                4.9 • Tyre &amp; Engine Specialist
              </p>
            </div>
          </div>
          <span className="text-[10px] font-bold tracking-wider px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            {stage.badge}
          </span>
        </div>

        {/* Simulated Live Street Map Canvas */}
        <div className="relative h-52 bg-slate-100 dark:bg-zinc-900 overflow-hidden border-b border-zinc-100 dark:border-zinc-800">
          {/* Clean Street Grid */}
          <svg
            className="absolute inset-0 w-full h-full opacity-50 dark:opacity-25"
            viewBox="0 0 400 220"
            preserveAspectRatio="none"
          >
            <rect width="400" height="220" fill="transparent" />
            <path d="M0 55 H400 M0 120 H400 M0 175 H400" stroke="#cbd5e1" strokeWidth="1.5" />
            <path d="M70 0 V220 M175 0 V220 M295 0 V220" stroke="#cbd5e1" strokeWidth="1.5" />
            <path d="M35 190 Q150 40 365 65" stroke="#94a3b8" strokeWidth="10" fill="none" strokeLinecap="round" opacity="0.25" />
            {/* Active Route Line */}
            <path
              d="M90 62 Q175 115 275 142"
              stroke="#2563eb"
              strokeWidth="4"
              strokeDasharray="7 6"
              fill="none"
              strokeLinecap="round"
            />
          </svg>

          {/* Top Floating ETA Pill */}
          <div className="absolute top-3 left-3 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-2.5 text-xs">
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            <span className="font-bold text-zinc-900 dark:text-white">ETA {stage.eta}</span>
            <span className="text-zinc-300 dark:text-zinc-700">|</span>
            <span className="text-muted-foreground font-medium">{stage.distance}</span>
          </div>

          {/* Animated Mechanic Pin */}
          <motion.div
            animate={{ left: stage.mechLeft, top: stage.mechTop }}
            transition={{ type: 'spring', stiffness: 110, damping: 16 }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center"
          >
            <div className="relative">
              <span className="absolute inset-0 rounded-full bg-emerald-500/35 animate-ping" />
              <div className="relative px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold border-2 border-white shadow-lg flex items-center gap-1">
                <Wrench className="w-3 h-3" />
                MECH
              </div>
            </div>
          </motion.div>

          {/* Customer Breakdown Pin */}
          <div
            style={{ left: '70%', top: '65%' }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center"
          >
            <div className="px-2.5 py-1 rounded-full bg-blue-600 text-white text-[10px] font-bold border-2 border-white shadow-lg flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              YOU
            </div>
          </div>

          {/* Bottom Highway Tag */}
          <div className="absolute bottom-2.5 right-3 px-2.5 py-1 rounded-md bg-zinc-900/75 text-white text-[10px] font-medium">
            NH-48 Express Corridor
          </div>
        </div>

        {/* Status Timeline & Action Buttons */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground">Live Status</p>
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {stage.statusText}
              </p>
            </div>
            <Navigation className="w-4 h-4 text-blue-600 shrink-0" />
          </div>

          {/* 4-Step Progress Bar */}
          <div className="grid grid-cols-4 gap-1.5">
            {STEPS.map((step, i) => {
              const active = i <= stage.progressIndex
              return (
                <div key={step} className="space-y-1">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      active ? 'bg-blue-600' : 'bg-zinc-200 dark:bg-zinc-800'
                    }`}
                  />
                  <p
                    className={`text-[10px] font-medium text-center ${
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
          <div className="pt-1 flex items-center gap-2.5">
            <div className="flex-1 px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs flex items-center justify-between">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Honda City • Flat Tyre
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
              <PhoneCall className="w-3.5 h-3.5" />
              Call
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
