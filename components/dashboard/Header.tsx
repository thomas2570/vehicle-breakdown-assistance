'use client'

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, Menu, User, CheckCheck, Clock, Wrench, Settings, LogOut } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuGroup,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { SidebarNavContent } from '@/components/dashboard/Sidebar'
import { signout } from '@/features/auth/actions'
import type { BackendUser, BreakdownRequest, UserRole } from '@/lib/api/types'

interface NotificationItem {
  id: string
  key: string
  title: string
  subtitle: string
  href: string
  time: string
  urgent?: boolean
}

function buildNotifications(
  role: UserRole,
  items: BreakdownRequest[],
  providerId?: number | null
): NotificationItem[] {
  const activeOrRecent = items.slice(0, 8)

  if (role === 'customer') {
    return activeOrRecent.map((b) => {
      const problem = b.problem_type.toLowerCase().replace(/_/g, ' ')
      let title = `Request #${b.id}: ${problem}`
      let subtitle = `Status: ${b.status.toLowerCase().replace(/_/g, ' ')}`
      let urgent = false

      if (b.status === 'PROVIDER_ASSIGNED') {
        title = `${b.provider_name || 'Mechanic'} assigned`
        subtitle = `Accepted for ${problem}`
        urgent = true
      } else if (b.status === 'PROVIDER_EN_ROUTE') {
        title = `${b.provider_name || 'Mechanic'} is on the way`
        subtitle = `Heading to your location (${problem})`
        urgent = true
      } else if (b.status === 'ARRIVED') {
        title = `${b.provider_name || 'Mechanic'} has arrived`
        subtitle = `At your breakdown location`
        urgent = true
      } else if (b.status === 'IN_PROGRESS') {
        title = `Repair in progress`
        subtitle = `${b.provider_name || 'Mechanic'} is working on your vehicle`
      } else if (b.status === 'SEARCHING' || b.status === 'PENDING') {
        title = `Finding nearby mechanic`
        subtitle = `Waiting for acceptance (${problem})`
      }

      return {
        id: String(b.id),
        key: `${b.id}:${b.status}:${b.provider_id ?? ''}`,
        title,
        subtitle,
        href: `/customer/dashboard/request/${b.id}`,
        time: new Date(b.created_at).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        urgent,
      }
    })
  }

  if (role === 'mechanic') {
    return activeOrRecent
      .filter(
        (b) =>
          b.status === 'PENDING' ||
          b.status === 'SEARCHING' ||
          (b.provider_id === providerId &&
            ['PROVIDER_ASSIGNED', 'PROVIDER_EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(
              b.status
            ))
      )
      .map((b) => {
        const problem = b.problem_type.toLowerCase().replace(/_/g, ' ')
        const isAssigned = b.provider_id === providerId && b.status === 'PROVIDER_ASSIGNED'
        const isOpen = b.status === 'PENDING' || b.status === 'SEARCHING'
        return {
          id: String(b.id),
          key: `${b.id}:${b.status}:${b.provider_id ?? ''}`,
          title: isAssigned
            ? `Direct job assigned: ${problem}`
            : isOpen
              ? `New breakdown nearby: ${problem}`
              : `Active job: ${problem}`,
          subtitle: `${b.customer_name || 'Customer'} • ${b.vehicle_make || ''} ${b.vehicle_model || ''}`.trim(),
          href: '/mechanic/dashboard/requests',
          time: new Date(b.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          urgent: isAssigned || isOpen,
        }
      })
  }

  // Admin
  return activeOrRecent.map((b) => ({
    id: String(b.id),
    key: `${b.id}:${b.status}:${b.provider_id ?? ''}`,
    title: `${b.problem_type.toLowerCase().replace(/_/g, ' ')} (#${b.id})`,
    subtitle: `${b.customer_name || 'Customer'} • ${b.status.replace(/_/g, ' ')}`,
    href: '/admin/dashboard/jobs',
    time: new Date(b.created_at).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    urgent: b.status === 'PENDING' || b.status === 'SEARCHING',
  }))
}

export function DashboardHeader({
  user,
  role = 'customer',
  providerId = null,
}: {
  user: BackendUser | null
  role?: UserRole
  providerId?: number | null
}) {
  const [isPending, startTransition] = useTransition()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [seenKeys, setSeenKeys] = useState<string[]>([])
  const router = useRouter()

  const storageKey = `rr_notif_seen_${role}_${user?.id ?? 'guest'}`
  const cacheKey = `rr_notif_cache_${role}_${user?.id ?? 'guest'}`

  const settingsHref =
    role === 'admin' ? '/admin/dashboard' : `/${role}/dashboard/settings`

  const fetchNotifications = useCallback(async (allowCache = false) => {
    if (!user) return
    if (allowCache) {
      try {
        const cachedRaw = sessionStorage.getItem(cacheKey)
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw) as { ts: number; items: NotificationItem[] }
          if (Date.now() - parsed.ts < 20_000 && Array.isArray(parsed.items)) {
            setNotifications(parsed.items)
            return
          }
        }
      } catch {
        // Ignore storage errors
      }
    }

    let endpoint = '/api/backend/api/v1/breakdowns?limit=8'
    if (role === 'mechanic') {
      if (!providerId) {
        setNotifications([])
        return
      }
      endpoint = `/api/backend/api/v1/breakdowns/provider/${providerId}?limit=8`
    } else if (role === 'admin') {
      endpoint = '/api/backend/api/v1/breakdowns/all?limit=8'
    }

    try {
      const res = await fetch(endpoint, { cache: 'no-store' })
      if (!res.ok) return
      const data: BreakdownRequest[] = await res.json()
      const items = buildNotifications(role, data, providerId)
      setNotifications(items)
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items }))
      } catch {
        // Ignore quota errors
      }
    } catch {
      // Ignore transient poll error
    }
  }, [user, role, providerId, cacheKey])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        Promise.resolve().then(() => setSeenKeys(JSON.parse(saved)))
      }
    } catch {
      // Ignore storage error
    }
  }, [storageKey])

  useEffect(() => {
    Promise.resolve().then(() => fetchNotifications(true))
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications(false)
      }
    }, 15000)
    return () => clearInterval(interval)
  }, [fetchNotifications])

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !seenKeys.includes(n.key)),
    [notifications, seenKeys]
  )

  const markAllRead = () => {
    const allKeys = notifications.map((n) => n.key)
    setSeenKeys(allKeys)
    try {
      localStorage.setItem(storageKey, JSON.stringify(allKeys))
    } catch {
      // Ignore storage error
    }
  }

  const markOneRead = (key: string) => {
    const next = Array.from(new Set([...seenKeys, key]))
    setSeenKeys(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // Ignore storage error
    }
  }

  return (
    <header className="pt-[env(safe-area-inset-top)] border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shrink-0">
      <div className="h-14 sm:h-16 flex items-center justify-between gap-2 px-3 sm:px-4 lg:px-6">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </SheetTrigger>
          <SheetContent
            side="left"
            className="p-0 w-[min(17rem,84vw)] max-h-dvh overflow-y-auto pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            showCloseButton={false}
          >
            <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
            <SidebarNavContent
              role={role}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </SheetContent>
        </Sheet>
        <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 whitespace-nowrap truncate">
          {role} Portal
        </span>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Live Notification Bell */}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Notifications"
            className="relative inline-flex items-center justify-center h-9 w-9 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          >
            <Bell className="w-5 h-5" />
            {unreadNotifications.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shadow">
                {unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}
              </span>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-[min(21rem,calc(100vw-1.5rem))]" align="end">
            <div className="flex items-center justify-between px-2 py-1.5">
              <span className="text-sm font-semibold">Notifications</span>
              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-xs text-primary hover:underline flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
            </div>
            <DropdownMenuSeparator />

            {notifications.length > 0 ? (
              <div className="max-h-72 overflow-y-auto">
                {notifications.map((item) => {
                  const isUnread = !seenKeys.includes(item.key)
                  return (
                    <DropdownMenuItem
                      key={item.key}
                      onClick={() => {
                        markOneRead(item.key)
                        router.push(item.href)
                      }}
                      className={`cursor-pointer flex items-start gap-2.5 py-2.5 ${
                        isUnread ? 'bg-primary/5' : ''
                      }`}
                    >
                      <div
                        className={`mt-0.5 p-1.5 rounded-full shrink-0 ${
                          item.urgent
                            ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {role === 'mechanic' ? (
                          <Wrench className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold capitalize truncate">
                            {item.title}
                          </p>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            {item.time}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-red-500 mt-1.5 shrink-0" />
                      )}
                    </DropdownMenuItem>
                  )
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No notifications right now.
              </div>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Account Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger className="relative h-8 w-8 rounded-full outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
            <div className="flex h-full w-full items-center justify-center rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 transition-colors">
              <User className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
            </div>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-[min(15rem,calc(100vw-1.5rem))]" align="end">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1 min-w-0">
                  <p className="text-sm font-medium leading-none truncate">
                    {user?.full_name || 'User'}
                  </p>
                  <p className="text-xs leading-none text-muted-foreground truncate">
                    {user?.email}
                  </p>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href={settingsHref} />} className="flex items-center gap-2">
              <Settings className="w-3.5 h-3.5" />
              Profile &amp; Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={isPending}
              onClick={() =>
                startTransition(async () => {
                  try {
                    window.sessionStorage.removeItem('rr_header_session_v1')
                    window.sessionStorage.removeItem(cacheKey)
                  } catch {}
                  await signout()
                })
              }
              className="cursor-pointer text-red-500 hover:text-red-600 flex items-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      </div>
    </header>
  )
}
