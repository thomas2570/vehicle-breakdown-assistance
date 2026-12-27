'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { BreakdownRequest } from '@/lib/api/types'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Search,
  ShieldAlert,
  WifiOff,
  XCircle,
} from 'lucide-react'

type JobFilter = 'all' | 'active' | 'completed' | 'disputed' | 'cancelled' | 'offline'

const ACTIVE_SET = new Set([
  'PENDING',
  'SEARCHING',
  'PROVIDER_ASSIGNED',
  'PROVIDER_EN_ROUTE',
  'ARRIVED',
  'IN_PROGRESS',
])

export function AdminJobsClient({
  jobs: initialJobs,
}: {
  jobs: BreakdownRequest[]
}) {
  const router = useRouter()
  const [jobs, setJobs] = useState<BreakdownRequest[]>(initialJobs)
  const [filter, setFilter] = useState<JobFilter>('all')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const counts = useMemo(() => {
    const active = jobs.filter((j) => ACTIVE_SET.has(j.status)).length
    const completed = jobs.filter((j) => j.status === 'COMPLETED').length
    const disputed = jobs.filter((j) => j.payment_status === 'DISPUTED').length
    const cancelled = jobs.filter((j) => j.status === 'CANCELLED').length
    const offline = jobs.filter((j) => Boolean(j.client_outbox_id)).length
    return { total: jobs.length, active, completed, disputed, cancelled, offline }
  }, [jobs])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return jobs.filter((j) => {
      if (filter === 'active' && !ACTIVE_SET.has(j.status)) return false
      if (filter === 'completed' && j.status !== 'COMPLETED') return false
      if (filter === 'disputed' && j.payment_status !== 'DISPUTED') return false
      if (filter === 'cancelled' && j.status !== 'CANCELLED') return false
      if (filter === 'offline' && !j.client_outbox_id) return false
      if (!q) return true
      return (
        String(j.id).includes(q) ||
        j.problem_type.toLowerCase().includes(q) ||
        (j.customer_name || '').toLowerCase().includes(q) ||
        (j.provider_name || '').toLowerCase().includes(q) ||
        (j.vehicle_registration || '').toLowerCase().includes(q)
      )
    })
  }, [jobs, filter, query])

  const resolveDispute = async (
    jobId: number,
    resolution: 'RELEASE_TO_MECHANIC' | 'REFUND_CUSTOMER',
  ) => {
    setBusyId(jobId)
    try {
      const res = await fetch(
        `/api/backend/api/v1/admin/breakdowns/${jobId}/resolve-dispute`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resolution }),
        },
      )
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        toast.error(err.detail || 'Could not resolve dispute.')
        return
      }
      const updated = (await res.json()) as BreakdownRequest
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)))
      toast.success(
        resolution === 'RELEASE_TO_MECHANIC'
          ? `Dispute #${jobId} resolved: Payment released to mechanic.`
          : `Dispute #${jobId} resolved: Customer refunded.`,
      )
      router.refresh()
    } catch {
      toast.error('Network error resolving dispute.')
    } finally {
      setBusyId(null)
    }
  }

  const cancelJob = async (jobId: number) => {
    setBusyId(jobId)
    try {
      const res = await fetch(`/api/backend/api/v1/admin/breakdowns/${jobId}/cancel`, {
        method: 'POST',
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        toast.error(err.detail || 'Could not cancel request.')
        return
      }
      const updated = (await res.json()) as BreakdownRequest
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)))
      toast.success(`Breakdown request #${jobId} cancelled.`)
      router.refresh()
    } catch {
      toast.error('Network error cancelling job.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Requests</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{counts.total}</div>
            <p className="text-xs text-muted-foreground mt-1">Platform job history</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active Live SOS</CardTitle>
            <AlertTriangle className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{counts.active}</div>
            <p className="text-xs text-muted-foreground mt-1">In progress right now</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Completed</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{counts.completed}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {counts.offline} synced from offline dead-zones
            </p>
          </CardContent>
        </Card>

        <Card className={counts.disputed > 0 ? 'border-red-300 bg-red-50/40 dark:bg-red-950/10' : undefined}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Escrow Disputes</CardTitle>
            <ShieldAlert
              className={`h-4 w-4 ${counts.disputed > 0 ? 'text-red-600' : 'text-muted-foreground'}`}
            />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${counts.disputed > 0 ? 'text-red-600' : ''}`}>
              {counts.disputed}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Require admin resolution
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <CardTitle>All Breakdown Requests</CardTitle>
            <CardDescription>
              Filter live jobs, verify 50 m geofenced arrivals, resolve escrow disputes, or cancel stuck jobs.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, customer, reg..."
              className="pl-8 h-9 md:h-8"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'all', label: `All (${counts.total})` },
                { key: 'active', label: `Active (${counts.active})` },
                { key: 'completed', label: `Completed (${counts.completed})` },
                { key: 'disputed', label: `Disputed (${counts.disputed})` },
                { key: 'offline', label: `Offline Synced (${counts.offline})` },
                { key: 'cancelled', label: `Cancelled (${counts.cancelled})` },
              ] as { key: JobFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filter === tab.key
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-muted-foreground sm:hidden">
            Swipe sideways to view all columns →
          </p>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Request</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Assigned Provider</TableHead>
                <TableHead>Status &amp; Arrival</TableHead>
                <TableHead>Escrow &amp; Rating</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Admin Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length > 0 ? (
                filtered.map((job) => {
                  const isBusy = busyId === job.id
                  const isActive = ACTIVE_SET.has(job.status)
                  const isDisputed = job.payment_status === 'DISPUTED'
                  return (
                    <TableRow key={job.id}>
                      <TableCell>
                        <div className="font-medium capitalize">
                          #{job.id} • {job.problem_type.toLowerCase().replace(/_/g, ' ')}
                        </div>
                        {job.vehicle_registration && (
                          <div className="text-xs text-muted-foreground">
                            {job.vehicle_make} {job.vehicle_model} ({job.vehicle_registration})
                          </div>
                        )}
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3" /> {job.latitude.toFixed(3)},{' '}
                          {job.longitude.toFixed(3)}
                        </div>
                        {job.client_outbox_id && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 mt-1">
                            <WifiOff className="w-2.5 h-2.5" /> Offline Queue
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div>{job.customer_name || 'Unknown'}</div>
                        {job.customer_phone && (
                          <div className="text-xs text-muted-foreground">{job.customer_phone}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {job.provider_name ? (
                          <div>
                            <div>{job.provider_name}</div>
                            {job.provider_phone && (
                              <div className="text-xs text-muted-foreground">{job.provider_phone}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground italic">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell className="space-y-1">
                        <span
                          className={`inline-block text-xs font-medium px-2 py-1 rounded-full ${
                            job.status === 'COMPLETED'
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                              : job.status === 'PENDING' || job.status === 'SEARCHING'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                : job.status === 'CANCELLED'
                                  ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                  : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                          }`}
                        >
                          {job.status.replace(/_/g, ' ')}
                        </span>
                        {job.arrival_verified && (
                          <div className="text-[11px] text-emerald-700 font-medium">
                            ✓ Verified within 50 m
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs space-y-1">
                        <div>
                          {job.payment_status && job.payment_status !== 'NONE' ? (
                            <span
                              className={`px-2 py-0.5 rounded-full font-medium ${
                                job.payment_status === 'DISPUTED'
                                  ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                  : job.payment_status === 'CAPTURED'
                                    ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                    : job.payment_status === 'REFUNDED'
                                      ? 'bg-purple-100 text-purple-700'
                                      : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                              }`}
                            >
                              {job.payment_status}
                              {job.quoted_amount != null ? ` ₹${Math.round(job.quoted_amount)}` : ''}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">No quote</span>
                          )}
                        </div>
                        {job.dispute_reason && (
                          <div className="text-[11px] text-red-600 max-w-[200px] truncate" title={job.dispute_reason}>
                            {job.dispute_reason}
                          </div>
                        )}
                        {job.customer_rating != null && (
                          <div className="text-amber-600 font-medium">
                            ★ {job.customer_rating}/5
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(job.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {isDisputed && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                className="h-7 px-2 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                                onClick={() => resolveDispute(job.id, 'RELEASE_TO_MECHANIC')}
                              >
                                Release Pay
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                className="h-7 px-2 text-xs text-purple-700 border-purple-300 hover:bg-purple-50"
                                onClick={() => resolveDispute(job.id, 'REFUND_CUSTOMER')}
                              >
                                Refund
                              </Button>
                            </>
                          )}
                          {isActive && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              className="h-7 px-2 text-xs text-red-600 hover:bg-red-50"
                              onClick={() => cancelJob(job.id)}
                            >
                              <XCircle className="h-3.5 w-3.5 mr-1" />
                              Cancel
                            </Button>
                          )}
                          {!isDisputed && !isActive && (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-muted-foreground">
                    No matching jobs found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
