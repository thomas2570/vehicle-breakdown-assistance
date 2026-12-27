import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BackendUser } from '@/lib/api/types'
import { AdminUsersTable } from '@/components/admin/AdminUsersTable'

export default async function AdminUsersPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'admin') redirect(`/${session.role}/dashboard`)

  const { data: users } = await backendFetch<BackendUser[]>('/api/v1/auth/users', {
    token: session.token,
  })

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">User Management</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          Track registered Customers, Mechanics, and Admins across the platform.
        </p>
      </div>

      <AdminUsersTable users={users || []} currentUserId={session.user.id} />
    </div>
  )
}
