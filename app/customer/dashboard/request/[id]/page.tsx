import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest } from '@/lib/api/types'
import { CustomerTrackingView } from '@/components/realtime/CustomerTrackingView'

export default async function RequestTrackingPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await getSession()
  if (!session) redirect('/login')

  const { id } = await params
  const { data: request } = await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${id}`,
    { token: session.token }
  )

  if (!request) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Breakdown request not found.
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Live Request Tracking</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          Track your mechanic&apos;s live location, route, and ETA in real-time.
        </p>
      </div>

      <CustomerTrackingView initialRequest={request} />
    </div>
  )
}
