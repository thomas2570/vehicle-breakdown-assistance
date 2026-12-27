import { redirect } from 'next/navigation'
import { getCurrentProvider, getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { MapPin, CheckCircle2, User, Car } from 'lucide-react'

export default async function MechanicHistoryPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const provider = await getCurrentProvider(session)

  let requests: BreakdownRequest[] = []
  if (provider) {
    const { data } = await backendFetch<BreakdownRequest[]>(
      `/api/v1/breakdowns/provider/${provider.id}`,
      { token: session.token }
    )
    requests = (data || []).filter(
      (r) =>
        r.provider_id === provider.id &&
        (r.status === 'COMPLETED' || r.status === 'CANCELLED')
    )
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Job History</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          A record of all your completed and cancelled jobs.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Past Jobs</CardTitle>
          <CardDescription>
            View your full history of handled breakdown requests.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {requests.length > 0 ? (
            <div className="space-y-4 sm:space-y-5">
              {requests.map((request) => (
                <div
                  key={request.id}
                  className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4 p-3.5 sm:p-4 border rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors"
                >
                  <div className="bg-zinc-100 dark:bg-zinc-800 p-2.5 sm:p-3 rounded-full self-start md:self-center shrink-0">
                    <CheckCircle2
                      className={`h-5 w-5 sm:h-6 sm:w-6 ${
                        request.status === 'COMPLETED' ? 'text-green-500' : 'text-zinc-400'
                      }`}
                    />
                  </div>

                  <div className="space-y-1 flex-1 min-w-0 break-words">
                    <p className="font-semibold capitalize text-base sm:text-lg">
                      {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-sm text-muted-foreground mt-1">
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3 shrink-0" /> {request.customer_name || 'Customer'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Car className="w-3 h-3 shrink-0" /> {request.vehicle_make}{' '}
                        {request.vehicle_model}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground flex items-center gap-1 mt-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>
                        Lat: {request.latitude.toFixed(4)}, Lng: {request.longitude.toFixed(4)}
                      </span>
                    </p>
                  </div>

                  <div className="text-left md:text-right shrink-0 pt-2 md:pt-0 border-t md:border-t-0">
                    <div
                      className={`text-xs sm:text-sm font-medium capitalize px-3 py-1 rounded-full inline-block ${
                        request.status === 'COMPLETED'
                          ? 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400'
                          : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {request.status.toLowerCase()}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1.5 font-medium">
                      {new Date(request.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-10 text-muted-foreground border border-dashed rounded-xl">
              <p>No job history found.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
