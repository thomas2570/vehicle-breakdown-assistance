import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Clock, MapPin, CheckCircle2 } from 'lucide-react'
import { CancelRequestButton } from '@/components/dashboard/CancelRequestButton'

const CANCELLABLE_STATUSES = new Set([
  'PENDING',
  'SEARCHING',
  'PROVIDER_ASSIGNED',
  'PROVIDER_EN_ROUTE',
  'ARRIVED',
])

export default async function HistoryPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { data: requests } = await backendFetch<BreakdownRequest[]>(
    '/api/v1/breakdowns',
    { token: session.token }
  )

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Service History</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          A record of all your past breakdown requests.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Requests</CardTitle>
          <CardDescription>
            View your full history of assistance requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests && requests.length > 0 ? (
            <div className="space-y-4 sm:space-y-5">
              {requests.map((request) => (
                <div
                  key={request.id}
                  className="flex flex-col sm:flex-row sm:items-center p-3.5 sm:p-4 border rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors gap-3 sm:gap-4"
                >
                  <div className="bg-zinc-100 dark:bg-zinc-800 p-2.5 sm:p-3 rounded-full self-start sm:self-center shrink-0">
                    {request.status === 'COMPLETED' ? (
                      <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6 text-green-500" />
                    ) : (
                      <Clock className="h-5 w-5 sm:h-6 sm:w-6 text-amber-500" />
                    )}
                  </div>
                  <div className="space-y-1 flex-1 min-w-0 break-words">
                    <Link
                      href={`/customer/dashboard/request/${request.id}`}
                      className="font-semibold capitalize hover:underline inline-block"
                    >
                      {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                    </Link>
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      Vehicle: {request.vehicle_make} {request.vehicle_model} (
                      {request.vehicle_registration})
                    </p>
                    {request.provider_name && (
                      <p className="text-xs sm:text-sm text-muted-foreground">
                        Provider: {request.provider_name}
                      </p>
                    )}
                    <p className="text-xs sm:text-sm text-muted-foreground flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        Lat: {request.latitude.toFixed(4)}, Lng: {request.longitude.toFixed(4)}
                      </span>
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0 flex flex-col sm:items-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0">
                    <div
                      className={`text-xs sm:text-sm font-medium capitalize px-2.5 py-1 rounded-full inline-block self-start sm:self-end ${
                        request.status === 'COMPLETED'
                          ? 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                      }`}
                    >
                      {request.status.toLowerCase().replace(/_/g, ' ')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(request.created_at).toLocaleString()}
                    </div>
                    {CANCELLABLE_STATUSES.has(request.status) && (
                      <CancelRequestButton
                        requestId={request.id}
                        className="mt-1 text-xs h-8 px-3 w-full sm:w-auto"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-10 text-muted-foreground border border-dashed rounded-xl">
              <p>No service history found.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
