import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest } from '@/lib/api/types'
import { AdminJobsClient } from '@/components/admin/AdminJobsClient'

export default async function AdminJobsPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'admin') redirect(`/${session.role}/dashboard`)

  const { data: jobs } = await backendFetch<BreakdownRequest[]>('/api/v1/breakdowns/all', {
    token: session.token,
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Global Job Tracker &amp; Disputes</h1>
        <p className="text-muted-foreground mt-2">
          Monitor every roadside breakdown request, verify geofenced arrivals, and resolve payment disputes.
        </p>
      </div>

      <AdminJobsClient jobs={jobs || []} />
    </div>
  )
}
