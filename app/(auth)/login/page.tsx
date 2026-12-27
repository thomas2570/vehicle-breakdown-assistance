'use client'

import { useEffect, useRef, useState } from 'react'
import { login } from '@/features/auth/actions'
import Link from 'next/link'
import { Eye, EyeOff, ShieldAlert } from 'lucide-react'

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const handleSubmit = async (formData: FormData) => {
    if (loading || submittingRef.current || cooldown > 0) return
    submittingRef.current = true
    setError(null)
    setLoading(true)
    try {
      window.sessionStorage.removeItem('rr_header_session_v1')
    } catch { }
    try {
      const res = await login(formData)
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
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tighter">Welcome back</h1>
          <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400">
            Sign in with your email or phone number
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
            </div>
          </div>
        )}

        <form action={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium leading-none" htmlFor="email">
              Email or Phone
            </label>
            <input
              id="email"
              name="email"
              type="text"
              required
              className="flex h-11 sm:h-10 w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-transparent px-3 py-2 text-base md:text-sm placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-950 dark:focus:ring-zinc-300"
              placeholder="m@example.com or 9812345678"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-medium leading-none" htmlFor="password">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs sm:text-sm font-medium underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-50 text-zinc-500"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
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
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-zinc-900 text-zinc-50 hover:bg-zinc-900/90 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-50/90 h-11 sm:h-10 px-4 py-2 w-full"
          >
            {cooldown > 0
              ? `Locked (${cooldown}s)`
              : loading
                ? 'Signing In...'
                : 'Sign In'}
          </button>
        </form>

        <div className="text-center text-sm">
          Don&apos;t have an account?{' '}
          <Link
            href="/register"
            className="font-medium underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-50"
          >
            Sign up
          </Link>
        </div>
      </div>
    </div>
  )
}
