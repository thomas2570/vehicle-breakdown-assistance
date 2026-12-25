import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { MapPin } from 'lucide-react'

export default async function AdminJobsPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { data: jobs } = await backendFetch<BreakdownRequest[]>('/api/v1/breakdowns/all', {
    token: session.token,
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Global Job Tracking</h1>
        <p className="text-muted-foreground mt-2">
          Monitor all breakdown requests across the entire platform.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Breakdown Requests</CardTitle>
          <CardDescription>Master list of every job ever created.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Problem</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Assigned Provider</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Escrow &amp; Rating</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs && jobs.length > 0 ? (
                jobs.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell>
                      <div className="font-medium capitalize">
                        {job.problem_type.toLowerCase().replace(/_/g, ' ')}
                      </div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <MapPin className="w-3 h-3" /> Lat {job.latitude.toFixed(2)}, Lng{' '}
                        {job.longitude.toFixed(2)}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {job.customer_name || 'Unknown'}
                    </TableCell>
                    <TableCell className="text-sm">
                      {job.provider_name || (
                        <span className="text-muted-foreground italic">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-xs font-medium px-2 py-1 rounded-full ${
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
                      {job.customer_rating != null && (
                        <div className="text-amber-600 font-medium">
                          ★ {job.customer_rating}/5
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(job.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                    No jobs found.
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
