import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BackendUser, BreakdownRequest, Provider } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Users,
  Wrench,
  FileText,
  UserCheck,
  BarChart3,
  ArrowRight,
  ShieldCheck,
  Activity,
} from 'lucide-react'
import Link from 'next/link'

export default async function AdminDashboard() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'admin') redirect(`/${session.role}/dashboard`)

  const [{ data: users }, { data: providers }, { data: breakdowns }] = await Promise.all([
    backendFetch<BackendUser[]>('/api/v1/auth/users', { token: session.token }),
    backendFetch<Provider[]>('/api/v1/providers', { token: session.token }),
    backendFetch<BreakdownRequest[]>('/api/v1/breakdowns/all', { token: session.token }),
  ])

  const allUsers = users || []
  const allProviders = providers || []
  const allBreakdowns = breakdowns || []

  const usersCount = allUsers.length
  const customersCount = allUsers.filter(
    (u) => (u.role || 'customer').toLowerCase() === 'customer'
  ).length
  const mechanicsCount = allUsers.filter(
    (u) => (u.role || '').toLowerCase() === 'mechanic'
  ).length
  const adminsCount = allUsers.filter(
    (u) => (u.role || '').toLowerCase() === 'admin'
  ).length

  const providersCount = allProviders.length
  const onlineProvidersCount = allProviders.filter((p) => p.is_available).length
  const ratedProviders = allProviders.filter((p) => (p.rating || 0) > 0)
  const avgFleetRating =
    ratedProviders.length > 0
      ? (ratedProviders.reduce((s, p) => s + p.rating, 0) / ratedProviders.length).toFixed(1)
      : null

  const activeJobsCount = allBreakdowns.filter((b) =>
    ['PENDING', 'SEARCHING', 'PROVIDER_ASSIGNED', 'PROVIDER_EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(
      b.status
    )
  ).length
  const completedJobsCount = allBreakdowns.filter((b) => b.status === 'COMPLETED').length
  const offlineSyncedCount = allBreakdowns.filter((b) => Boolean(b.client_outbox_id)).length
  const disputedCount = allBreakdowns.filter((b) => b.payment_status === 'DISPUTED').length
  const recentRequests = allBreakdowns.slice(0, 6)

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Headquarters</h1>
          <p className="text-muted-foreground mt-2">
            Signed in as <span className="font-medium text-foreground">{session.user.email}</span> • Manage Users, Mechanics Fleet, Disputes, and System Evaluation.
          </p>
        </div>

        <Link
          href="/admin/dashboard/evaluation"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity self-start"
        >
          <BarChart3 className="h-4 w-4" />
          System Evaluation &amp; DPDP
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{usersCount}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Customers: {customersCount} • Mechanics: {mechanicsCount}
              {adminsCount > 0 ? ` • Admins: ${adminsCount}` : ''}
            </p>
            <Link
              href="/admin/dashboard/users"
              className="text-xs text-primary hover:underline mt-1.5 inline-block"
            >
              Filter &amp; Manage Users →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Customers vs Mechanics</CardTitle>
            <UserCheck className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-3">
              <div>
                <span className="text-2xl font-bold text-blue-600">{customersCount}</span>
                <span className="text-xs text-muted-foreground ml-1">Customers</span>
              </div>
              <span className="text-muted-foreground">/</span>
              <div>
                <span className="text-2xl font-bold text-emerald-600">{mechanicsCount}</span>
                <span className="text-xs text-muted-foreground ml-1">Mechanics</span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              Permanent role-locked accounts
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Registered Workshops</CardTitle>
            <Wrench className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {providersCount}{' '}
              {avgFleetRating && (
                <span className="text-sm font-medium text-amber-600 ml-1">
                  ★ {avgFleetRating}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {onlineProvidersCount} online now • {providersCount - onlineProvidersCount} offline
            </p>
            <Link
              href="/admin/dashboard/mechanics"
              className="text-xs text-primary hover:underline mt-1.5 inline-block"
            >
              View Fleet Map &amp; Manage →
            </Link>
          </CardContent>
        </Card>

        <Card className={disputedCount > 0 ? 'border-red-300 bg-red-50/40 dark:bg-red-950/10' : undefined}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Jobs &amp; Escrow</CardTitle>
            <FileText className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {completedJobsCount}{' '}
              <span className="text-sm font-normal text-muted-foreground">
                done / {activeJobsCount} active
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {offlineSyncedCount} offline syncs •{' '}
              <span className={disputedCount > 0 ? 'text-red-600 font-semibold' : undefined}>
                {disputedCount} disputes
              </span>
            </p>
            <Link
              href="/admin/dashboard/jobs"
              className="text-xs text-primary hover:underline mt-1.5 inline-block"
            >
              {disputedCount > 0 ? 'Resolve Disputes →' : 'Inspect All Jobs →'}
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Quick Control Center */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/dashboard/users"
          className="group rounded-xl border bg-card p-4 hover:border-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between">
            <Users className="h-5 w-5 text-blue-600" />
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
          </div>
          <p className="font-semibold text-sm mt-3">Users &amp; Role Controls</p>
          <p className="text-xs text-muted-foreground mt-1">
            Inspect Customers vs Mechanics, change roles, or remove inactive accounts.
          </p>
        </Link>

        <Link
          href="/admin/dashboard/mechanics"
          className="group rounded-xl border bg-card p-4 hover:border-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between">
            <Wrench className="h-5 w-5 text-emerald-600" />
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
          </div>
          <p className="font-semibold text-sm mt-3">Mechanics &amp; Live Fleet Map</p>
          <p className="text-xs text-muted-foreground mt-1">
            View workshop coordinates live on map and toggle availability.
          </p>
        </Link>

        <Link
          href="/admin/dashboard/jobs"
          className="group rounded-xl border bg-card p-4 hover:border-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between">
            <Activity className="h-5 w-5 text-amber-600" />
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
          </div>
          <p className="font-semibold text-sm mt-3">Jobs &amp; Dispute Desk</p>
          <p className="text-xs text-muted-foreground mt-1">
            Track live breakdowns, verify 50 m arrivals, and resolve payment disputes.
          </p>
        </Link>

        <Link
          href="/admin/dashboard/evaluation"
          className="group rounded-xl border bg-card p-4 hover:border-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between">
            <ShieldCheck className="h-5 w-5 text-purple-600" />
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
          </div>
          <p className="font-semibold text-sm mt-3">Evaluation &amp; DPDP Privacy</p>
          <p className="text-xs text-muted-foreground mt-1">
            Run Model A/B/C/D ablation benchmarks and 30-day route anonymization.
          </p>
        </Link>
      </div>

      <Card className="col-span-4">
        <CardHeader>
          <CardTitle>Recent Platform Activity</CardTitle>
          <CardDescription>Latest breakdown requests across all users and workshops.</CardDescription>
        </CardHeader>
        <CardContent>
          {recentRequests.length > 0 ? (
            <div className="space-y-4">
              {recentRequests.map((request) => (
                <div
                  key={request.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-4 last:border-0 last:pb-0"
                >
                  <div className="space-y-1">
                    <p className="font-medium capitalize">
                      #{request.id} • {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                      {request.vehicle_registration ? ` (${request.vehicle_registration})` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      <span>Customer: {request.customer_name || 'Unknown'}</span>
                      <span>•</span>
                      <span>Provider: {request.provider_name || 'Unassigned'}</span>
                      {request.quoted_amount != null && (
                        <>
                          <span>•</span>
                          <span>₹{Math.round(request.quoted_amount)} ({request.payment_status})</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex sm:flex-col sm:items-end items-center justify-between gap-1">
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
