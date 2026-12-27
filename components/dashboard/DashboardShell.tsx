import { redirect } from 'next/navigation'
import { getCurrentProvider, getSession } from '@/lib/api/session'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { DashboardHeader } from '@/components/dashboard/Header'
import { OfflineSyncBanner } from '@/components/offline/OfflineSyncBanner'
import type { UserRole } from '@/lib/api/types'

export async function DashboardShell({
  role,
  children,
}: {
  role: UserRole
  children: React.ReactNode
}) {
  const session = await getSession()

  if (!session) {
    redirect('/login')
  }

  // Strictly lock users to their permanent registered role
  if (session.role !== role) {
    redirect(`/${session.role}/dashboard`)
  }

  const provider = role === 'mechanic' ? await getCurrentProvider(session) : null

  return (
    <div className="flex h-dvh bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      <Sidebar role={role} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <DashboardHeader
          user={session.user}
          role={role}
          providerId={provider?.id ?? session.providerId}
        />
        <main className="flex-1 overflow-y-auto overflow-x-clip overscroll-y-contain p-3.5 sm:p-5 lg:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {role === 'customer' && <OfflineSyncBanner />}
          {children}
        </main>
      </div>
    </div>
  )
}
