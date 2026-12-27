import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { Provider } from '@/lib/api/types'
import { AdminMechanicsClient } from '@/components/admin/AdminMechanicsClient'

export default async function AdminMechanicsPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'admin') redirect(`/${session.role}/dashboard`)

  const { data: providers } = await backendFetch<Provider[]>('/api/v1/providers', {
    token: session.token,
  })

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Service Providers &amp; Fleet</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          Monitor live workshop positions, verify service partners, and manage availability.
        </p>
      </div>

      <AdminMechanicsClient providers={providers || []} />
    </div>
  )
}
