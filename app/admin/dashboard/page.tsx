import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BackendUser, BreakdownRequest, Provider } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Users, Wrench, FileText, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'

export default async function AdminDashboard() {
  const session = await getSession()
  if (!session) redirect('/login')

  const [{ data: users }, { data: providers }, { data: breakdowns }] = await Promise.all([
    backendFetch<BackendUser[]>('/api/v1/auth/users', { token: session.token }),
    backendFetch<Provider[]>('/api/v1/providers', { token: session.token }),
    backendFetch<BreakdownRequest[]>('/api/v1/breakdowns/all', { token: session.token }),
  ])

  const allBreakdowns = breakdowns || []
  const usersCount = users?.length || 0
  const providersCount = providers?.length || 0
  const activeJobsCount = allBreakdowns.filter((b) =>
    ['PENDING', 'SEARCHING', 'PROVIDER_ASSIGNED', 'PROVIDER_EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(
      b.status
    )
  ).length
  const completedJobsCount = allBreakdowns.filter((b) => b.status === 'COMPLETED').length
  const recentRequests = allBreakdowns.slice(0, 5)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Admin Headquarters</h1>
        <p className="text-muted-foreground mt-2">
          Platform overview and global statistics from FastAPI backend.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{usersCount}</div>
            <Link
              href="/admin/dashboard/users"
              className="text-xs text-primary hover:underline mt-1 inline-block"
            >
              View Users →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Registered Providers</CardTitle>
            <Wrench className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{providersCount}</div>
            <Link
              href="/admin/dashboard/mechanics"
              className="text-xs text-primary hover:underline mt-1 inline-block"
            >
              Manage Providers →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active Jobs</CardTitle>
            <FileText className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeJobsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Requests in progress</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Completed Jobs</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completedJobsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Successfully resolved</p>
          </CardContent>
        </Card>
      </div>

      <Card className="col-span-4">
        <CardHeader>
          <CardTitle>Recent Platform Activity</CardTitle>
          <CardDescription>Latest breakdown requests across all users.</CardDescription>
        </CardHeader>
        <CardContent>
          {recentRequests.length > 0 ? (
            <div className="space-y-4">
              {recentRequests.map((request) => (
                <div
                  key={request.id}
                  className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0"
                >
                  <div className="space-y-1">
                    <p className="font-medium capitalize">
                      {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                    </p>
                    <div className="flex gap-2 text-sm text-muted-foreground">
                      <span>Customer: {request.customer_name || 'Unknown'}</span>
                      <span>•</span>
                      <span>Provider: {request.provider_name || 'Unassigned'}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`text-xs font-medium px-2 py-1 rounded-full ${
                        request.status === 'COMPLETED'
                          ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                          : request.status === 'PENDING' || request.status === 'SEARCHING'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300'
                            : 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                      }`}
                    >
                      {request.status.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(request.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
              No recent activity.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
