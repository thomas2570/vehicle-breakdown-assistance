import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest, Vehicle } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Plus, PenTool, Clock, MapPin, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'

export default async function CustomerDashboard() {
  const session = await getSession()
  if (!session) redirect('/login')

  const [{ data: breakdowns }, { data: vehicles }] = await Promise.all([
    backendFetch<BreakdownRequest[]>('/api/v1/breakdowns', { token: session.token }),
    backendFetch<Vehicle[]>('/api/v1/vehicles', { token: session.token }),
  ])

  const recentRequests = (breakdowns || []).slice(0, 3)
  const vehiclesCount = vehicles?.length || 0

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Welcome back, {session.user.full_name.split(' ')[0] || 'User'}!
        </h1>
        <p className="text-muted-foreground mt-2">
          Here is what is happening with your vehicles and requests.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Quick Request</CardTitle>
            <PenTool className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold mb-2">Need Help?</div>
            <Link href="/customer/dashboard/request">
              <Button className="w-full">Request Assistance</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">My Vehicles</CardTitle>
            <Plus className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold mb-2">{vehiclesCount}</div>
            <Link href="/customer/dashboard/vehicles">
              <Button variant="outline" className="w-full">
                Manage Vehicles
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Recent Requests</CardTitle>
            <CardDescription>Your most recent breakdown assistance requests.</CardDescription>
          </CardHeader>
          <CardContent>
            {recentRequests.length > 0 ? (
              <div className="space-y-6">
                {recentRequests.map((request) => (
                  <Link
                    key={request.id}
                    href={`/customer/dashboard/request/${request.id}`}
                    className="flex items-center p-2 -mx-2 rounded-lg hover:bg-zinc-100/70 dark:hover:bg-zinc-900/70 transition-colors"
                  >
                    <div className="bg-zinc-100 dark:bg-zinc-800 p-2 rounded-full mr-4">
                      {request.status === 'COMPLETED' ? (
                        <CheckCircle2 className="h-5 w-5 text-green-500" />
                      ) : (
                        <Clock className="h-5 w-5 text-amber-500" />
                      )}
                    </div>
                    <div className="space-y-1 flex-1">
                      <p className="text-sm font-medium leading-none capitalize">
                        {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                      </p>
                      <p className="text-sm text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> Lat: {request.latitude.toFixed(4)}, Lng:{' '}
                        {request.longitude.toFixed(4)}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium capitalize">
                        {request.status.toLowerCase().replace(/_/g, ' ')}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(request.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-center py-10 text-muted-foreground">
                <p>No requests found.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
