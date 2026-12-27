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
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Global Job Tracker &amp; Disputes</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          Monitor every roadside breakdown request, verify geofenced arrivals, and resolve payment disputes.
        </p>
      </div>

      <AdminJobsClient jobs={jobs || []} />
    </div>
  )
}
