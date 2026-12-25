import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { AdminEvaluationResponse } from '@/lib/api/types'
import { EvaluationDashboardClient } from '@/components/admin/EvaluationDashboardClient'

export default async function AdminEvaluationPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'admin') redirect(`/${session.role}/dashboard`)

  const { data, error } = await backendFetch<AdminEvaluationResponse>(
    '/api/v1/admin/evaluation?sample_size=250',
    { token: session.token },
  )

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        Could not load system evaluation metrics: {error || 'Backend unavailable'}
      </div>
    )
  }

  return <EvaluationDashboardClient initialData={data} />
}
