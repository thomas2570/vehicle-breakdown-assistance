'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import {
  Car,
  LayoutDashboard,
  Settings,
  LogOut,
  FileClock,
  PenTool,
  Users,
  Wrench,
  Activity,
  BarChart3,
} from 'lucide-react'
import { signout } from '@/features/auth/actions'
import type { UserRole } from '@/lib/api/types'

const customerLinks = [
  { href: '/customer/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/customer/dashboard/request', label: 'Request Help', icon: PenTool },
  { href: '/customer/dashboard/vehicles', label: 'My Vehicles', icon: Car },
  { href: '/customer/dashboard/history', label: 'Service History', icon: FileClock },
  { href: '/customer/dashboard/settings', label: 'Settings', icon: Settings },
]

const mechanicLinks = [
  { href: '/mechanic/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/mechanic/dashboard/requests', label: 'Active Requests', icon: PenTool },
  { href: '/mechanic/dashboard/history', label: 'Job History', icon: FileClock },
  { href: '/mechanic/dashboard/settings', label: 'Settings', icon: Settings },
]

const adminLinks = [
  { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/dashboard/users', label: 'Manage Users', icon: Users },
  { href: '/admin/dashboard/mechanics', label: 'Manage Providers', icon: Wrench },
  { href: '/admin/dashboard/jobs', label: 'Global Job Tracker', icon: Activity },
  { href: '/admin/dashboard/evaluation', label: 'System Evaluation', icon: BarChart3 },
]

export function SidebarNavContent({
  role,
  onNavigate,
}: {
  role: UserRole
  onNavigate?: () => void
}) {
  const pathname = usePathname()

  let links = customerLinks
  if (role === 'mechanic') links = mechanicLinks
  if (role === 'admin') links = adminLinks

  return (
    <div className="flex flex-col h-full">
      <div className="h-16 flex items-center px-6 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        <Link href="/" onClick={onNavigate} className="flex items-center gap-2 group">
          <div className="group-hover:opacity-80 transition-opacity">
            <Image
              src="/logo.png"
              alt="RescueRoad Logo"
              width={28}
              height={28}
              className="rounded-md object-contain"
            />
          </div>
          <span className="font-bold tracking-tight">RescueRoad</span>
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto py-5 px-3.5 space-y-1">
        {links.map((link) => {
          const isActive = pathname === link.href
          const Icon = link.icon
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 px-3 py-2.5 lg:py-2 rounded-md text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{link.label}</span>
            </Link>
          )
        })}
      </div>

      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800">
        <form action={signout}>
          <button
            type="submit"
            onClick={() => {
              try {
                window.sessionStorage.removeItem('rr_header_session_v1')
              } catch {}
            }}
            className="flex w-full items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </form>
      </div>
    </div>
  )
}

export function Sidebar({ role }: { role: UserRole }) {
  return (
    <div className="w-60 xl:w-64 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hidden lg:flex flex-col h-full shrink-0">
      <SidebarNavContent role={role} />
    </div>
  )
}
