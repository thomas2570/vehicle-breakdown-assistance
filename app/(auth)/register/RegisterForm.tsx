'use client'

import { useEffect, useRef, useState } from 'react'
import { signup } from '@/features/auth/actions'
import Link from 'next/link'
import { Eye, EyeOff, ShieldAlert } from 'lucide-react'
import type { ServiceType } from '@/lib/api/types'

const SERVICE_TYPES: { value: ServiceType; label: string }[] = [
  { value: 'MECHANIC', label: 'General Mechanic' },
  { value: 'TYRE_REPAIR', label: 'Tyre & Puncture Repair' },
  { value: 'BATTERY', label: 'Battery Jumpstart / Replacement' },
  { value: 'FUEL_DELIVERY', label: 'Fuel Delivery' },
  { value: 'TOWING', label: 'Towing Service' },
  { value: 'EV_CHARGING', label: 'EV Mobile Charging' },
  { value: 'ROADSIDE_ASSISTANCE', label: 'Roadside Assistance' },
]

export function RegisterForm({
  initialRole = 'customer',
}: {
  initialRole?: 'customer' | 'mechanic'
}) {
  const [error, setError] = useState<string | null>(null)
  const [role, setRole] = useState<'customer' | 'mechanic'>(initialRole)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const captureLocation = () => {
    if (!('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      },
      () => {
        setError('Unable to read GPS location. Using default coordinates.')
      }
    )
  }

  const handleSignup = async (formData: FormData) => {
    if (loading || submittingRef.current || cooldown > 0) return
    submittingRef.current = true
    setError(null)
    setLoading(true)
    try {
      window.sessionStorage.removeItem('rr_header_session_v1')
    } catch {}
    formData.append('role', role)
    if (coords) {
      formData.append('latitude', String(coords.lat))
      formData.append('longitude', String(coords.lng))
    }

    try {
      const res = await signup(formData)
      if (res?.error) {
        setError(res.error)
        if (res.status === 429 || res.retryAfterSeconds) {
          setCooldown(Math.min(Math.max(res.retryAfterSeconds ?? 30, 5), 900))
        }
        setLoading(false)
      }
    } finally {
      submittingRef.current = false
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-zinc-50 dark:bg-zinc-950">
      <div className="w-full max-w-md p-5 sm:p-8 space-y-5 sm:space-y-6 bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-zinc-100 dark:border-zinc-800">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tighter">Create an account</h1>
          <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400">
            Enter your information to get started
          </p>
        </div>

        {error && (
          <div className="p-3 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p>{error}</p>
              {cooldown > 0 && (
                <p className="text-xs font-medium mt-1">
                  Rate-limit cooldown active: retry in {cooldown}s
                </p>
              )}
              {error.toLowerCase().includes('already registered') && (
                <p className="text-xs mt-1">
                  Already have this account?{' '}
                  <Link href="/login" className="font-semibold underline">
                    Sign in instead →
                  </Link>
                </p>
              )}
            </div>
          </div>
        )}

        <form action={handleSignup} className="space-y-4">
          <div className="flex rounded-md bg-zinc-100 p-1 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setRole('customer')}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-all ${
                role === 'customer'
                  ? 'bg-white text-zinc-950 shadow dark:bg-zinc-900 dark:text-zinc-50'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Customer
            </button>
            <button
              type="button"
              onClick={() => setRole('mechanic')}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition-all ${
                role === 'mechanic'
                  ? 'bg-white text-zinc-950 shadow dark:bg-zinc-900 dark:text-zinc-50'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Mechanic
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium leading-none" htmlFor="full_name">
              Full Name
            </label>
            <input
              id="full_name"
              name="full_name"
              type="text"
              required
              minLength={2}
              className="flex h-11 sm:h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent px-3 py-2 text-base md:text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-300"
              placeholder="Rahul Sharma"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium leading-none" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              className="flex h-11 sm:h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent px-3 py-2 text-base md:text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-300"
              placeholder="m@example.com"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium leading-none" htmlFor="phone">
              Phone Number
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              required
              minLength={10}
              className="flex h-11 sm:h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent px-3 py-2 text-base md:text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-300"
              placeholder="9812345678"
            />
          </div>

          {role === 'mechanic' && (
            <>
              <div className="space-y-2">
                <label className="text-sm font-medium leading-none" htmlFor="shop_name">
                  Shop / Business Name
                </label>
                <input
                  id="shop_name"
                  name="shop_name"
                  type="text"
                  required
                  minLength={2}
                  className="flex h-11 sm:h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent px-3 py-2 text-base md:text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-300"
                  placeholder="Delhi Roadside Mechanics"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium leading-none" htmlFor="service_type">
                  Service Specialty
                </label>
                <select
                  id="service_type"
                  name="service_type"
                  defaultValue="MECHANIC"
                  className="flex h-11 sm:h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-300"
                >
                  {SERVICE_TYPES.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs text-zinc-500">
                <span className="break-words">
                  {coords
                    ? `Shop GPS: ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
                    : 'Shop GPS: Optional (defaults to city center)'}
                </span>
                <button
                  type="button"
                  onClick={captureLocation}
                  className="underline hover:text-zinc-900 dark:hover:text-zinc-100 self-start sm:self-auto whitespace-nowrap shrink-0"
                >
                  Use Current GPS
                </button>
              </div>
            </>
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium leading-none" htmlFor="password">
              Password (min 8 characters)
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                className="flex h-11 sm:h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent px-3 py-2 pr-11 text-base md:text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-300"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || cooldown > 0}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-zinc-900 text-zinc-50 hover:bg-zinc-900/90 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-50/90 h-11 sm:h-10 px-4 py-2 w-full mt-2"
          >
            {cooldown > 0
              ? `Locked (${cooldown}s)`
              : loading
                ? 'Creating Account...'
                : 'Sign Up'}
          </button>
        </form>

        <div className="text-center text-sm">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-medium underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-50"
          >
            Sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
