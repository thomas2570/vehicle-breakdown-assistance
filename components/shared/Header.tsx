'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  LayoutDashboard,
  LogOut,
  Menu,
  User as UserIcon,
  X,
  ChevronDown,
} from 'lucide-react'
import { signout } from '@/features/auth/actions'
import type { BackendUser, UserRole } from '@/lib/api/types'

const HEADER_SESSION_CACHE_KEY = 'rr_header_session_v1'
const HEADER_SESSION_TTL_MS = 45_000

const navLinks = [
  { href: '/features', label: 'Features' },
  { href: '/#how-it-works', label: 'How it Works' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
]

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sessionState, setSessionState] = useState<{
    loaded: boolean
    user: BackendUser | null
    role: UserRole | null
  }>({
    loaded: false,
    user: null,
    role: null,
  })
  const [isPending, startTransition] = useTransition()
  const pathname = usePathname()

  useEffect(() => {
    let active = true
    try {
      const cachedRaw = window.sessionStorage.getItem(HEADER_SESSION_CACHE_KEY)
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as {
          ts: number
          user: BackendUser | null
          role: UserRole | null
        }
        if (Date.now() - parsed.ts < HEADER_SESSION_TTL_MS) {
          Promise.resolve().then(() => {
            if (!active) return
            setSessionState({
              loaded: true,
              user: parsed.user ?? null,
              role: parsed.role ?? null,
            })
          })
          return () => {
            active = false
          }
        }
      }
    } catch {
      // Ignore storage restrictions
    }

    fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { user: null, role: null }))
      .then((data) => {
        if (!active) return
        const next = {
          loaded: true,
          user: data.user ?? null,
          role: data.role ?? null,
        }
        setSessionState(next)
        try {
          window.sessionStorage.setItem(
            HEADER_SESSION_CACHE_KEY,
            JSON.stringify({ ts: Date.now(), user: next.user, role: next.role }),
          )
        } catch {
          // Ignore storage quota
        }
      })
      .catch(() => {
        if (!active) return
        setSessionState({ loaded: true, user: null, role: null })
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!mobileOpen) return
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
    }
  }, [mobileOpen])

  const user = sessionState.user
  const role: UserRole = sessionState.role ?? 'customer'
  const dashboardHref = `/${role}/dashboard`
  const profileHref =
    role === 'admin' ? '/admin/dashboard' : `/${role}/dashboard/settings`

  const initials = user?.full_name
    ? user.full_name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'U'

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 pt-[env(safe-area-inset-top)] transition-colors duration-200 border-b ${
          mobileOpen
            ? 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950'
            : 'border-zinc-200/70 dark:border-white/10 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md'
        }`}
      >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2 group shrink-0 min-w-0">
          <div className="group-hover:opacity-80 transition-opacity shrink-0">
            <Image
              src="/logo.png"
              alt="RescueRoad Logo"
              width={36}
              height={36}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-contain"
            />
          </div>
          <span className="font-bold text-lg sm:text-xl tracking-tight whitespace-nowrap">RescueRoad</span>
        </Link>

        <nav className="hidden lg:flex items-center gap-7">
          {navLinks.map((link) => {
            const active = pathname === link.href
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex items-center gap-2 pl-1 pr-2 sm:pl-1.5 sm:pr-3 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors outline-none focus:ring-2 focus:ring-ring">
                <div className="w-7 h-7 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="hidden sm:flex flex-col items-start text-left leading-tight min-w-0">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 max-w-[120px] truncate">
                    {user.full_name}
                  </span>
                  <span className="text-[10px] capitalize text-muted-foreground">
                    {role}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground hidden sm:block shrink-0" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[min(15rem,calc(100vw-1.5rem))]" align="end">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold leading-none truncate">
                          {user.full_name}
                        </p>
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                          {role}
                        </span>
                      </div>
                      <p className="text-xs leading-none text-muted-foreground truncate">
                        {user.email}
                      </p>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  render={<Link href={profileHref} />}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <UserIcon className="w-4 h-4" />
                  My Profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={<Link href={dashboardHref} />}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Go to Dashboard
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      try {
                        window.sessionStorage.removeItem(HEADER_SESSION_CACHE_KEY)
                      } catch {}
                      await signout()
                    })
                  }
                  className="cursor-pointer text-red-500 hover:text-red-600 flex items-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : sessionState.loaded ? (
            <>
              <Link href="/login" className="hidden sm:inline-flex">
                <Button variant="ghost" className="whitespace-nowrap">Log in</Button>
              </Link>
              <Link href="/register">
                <Button size="sm" className="h-8 sm:h-9 px-2.5 sm:px-4 text-xs sm:text-sm whitespace-nowrap">
                  Get Started
                </Button>
              </Link>
            </>
          ) : (
            <div className="h-8 sm:h-9 w-20 sm:w-28 rounded-full bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>
      </header>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="lg:hidden fixed inset-x-0 bottom-0 top-[calc(4rem+env(safe-area-inset-top))] z-[49] flex flex-col bg-white dark:bg-zinc-950 px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain touch-pan-y"
        >
          <nav className="flex flex-col space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={`block px-3 py-3.5 rounded-xl text-base font-medium border-b border-zinc-100 dark:border-zinc-900 transition-colors ${
                  pathname === link.href
                    ? 'bg-zinc-100 dark:bg-zinc-900 text-foreground font-semibold'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="mt-auto pt-6 border-t border-zinc-200 dark:border-zinc-800 flex flex-col min-[360px]:flex-row gap-3">
            {user ? (
              <>
                <Link
                  href={profileHref}
                  className="flex-1"
                  onClick={() => setMobileOpen(false)}
                >
                  <Button variant="outline" className="w-full h-11 text-sm">
                    My Profile
                  </Button>
                </Link>
                <Link
                  href={dashboardHref}
                  className="flex-1"
                  onClick={() => setMobileOpen(false)}
                >
                  <Button className="w-full h-11 text-sm">Dashboard</Button>
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="flex-1" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full h-11 text-sm">
                    Log in
                  </Button>
                </Link>
                <Link href="/register" className="flex-1" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full h-11 text-sm">Sign Up</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
