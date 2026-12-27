import { redirect } from 'next/navigation'
import { getCurrentProvider, getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest } from '@/lib/api/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Wrench, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { MechanicStatusToggle } from '@/components/dashboard/MechanicStatusToggle'
import { MechanicLiveFeed } from '@/components/realtime/MechanicLiveFeed'
import { MechanicLocationBroadcaster } from '@/components/realtime/MechanicLocationBroadcaster'
import { ProviderProfileForm } from '@/components/dashboard/ProviderProfileForm'
import DynamicMap from '@/components/realtime/DynamicMap'

export default async function MechanicDashboard() {
  const session = await getSession()
  if (!session) redirect('/login')

  const provider = await getCurrentProvider(session)

  let allJobs: BreakdownRequest[] = []
  if (provider) {
    const { data } = await backendFetch<BreakdownRequest[]>(
      `/api/v1/breakdowns/provider/${provider.id}`,
      { token: session.token }
    )
    allJobs = data || []
  }

  const activeJobsCount = allJobs.filter(
    (r) =>
      r.provider_id === provider?.id &&
      ['PROVIDER_ASSIGNED', 'PROVIDER_EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(r.status)
  ).length

  const completedJobsCount = allJobs.filter(
    (r) => r.provider_id === provider?.id && r.status === 'COMPLETED'
  ).length

  const pendingRequests = allJobs.filter(
    (r) =>
      r.status === 'PENDING' ||
      r.status === 'SEARCHING' ||
      (r.status === 'PROVIDER_ASSIGNED' && r.provider_id === provider?.id)
  )

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Mechanic Hub</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
            Manage your availability and accept new breakdown requests.
          </p>
        </div>

        <div className="w-full md:w-auto md:max-w-md">
          <MechanicStatusToggle
            providerId={provider?.id ?? null}
            initialStatus={provider?.is_available || false}
          />
        </div>
      </div>

      {provider && (
        <MechanicLocationBroadcaster
          providerId={provider.id}
          enabled={provider.is_available || activeJobsCount > 0}
        />
      )}

      {!provider && (
        <ProviderProfileForm
          provider={null}
          defaultContactName={session.user.full_name}
          defaultPhone={session.user.phone}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Active Jobs</CardTitle>
            <Wrench className="h-4 w-4 text-primary shrink-0" />
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold mb-2">{activeJobsCount}</div>
            <Link href="/mechanic/dashboard/requests">
              <Button className="w-full">View Active Jobs</Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Completed Jobs</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold mb-2">{completedJobsCount}</div>
            <Link href="/mechanic/dashboard/history">
              <Button variant="outline" className="w-full">
                View History
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-7">
        <MechanicLiveFeed
          initialRequests={pendingRequests}
          mechanicLat={provider?.latitude}
          mechanicLng={provider?.longitude}
          currentProviderId={provider?.id ?? null}
        />

        <div className="lg:col-span-3 h-[300px] sm:h-[360px] lg:h-full lg:min-h-[400px] border border-primary/20 rounded-xl overflow-hidden shadow-lg shadow-primary/5 min-w-0">
          <DynamicMap
            center={
              provider
                ? [provider.latitude, provider.longitude]
                : [20.5937, 78.9629]
            }
            zoom={provider ? 12 : 5}
            interactive={true}
            markers={[
              ...(provider
                ? [
                    {
                      id: 'mechanic',
                      position: [provider.latitude, provider.longitude] as [number, number],
                      title: provider.business_name,
                      popup: 'Your shop location',
                    },
                  ]
                : []),
              ...pendingRequests.map((req) => ({
                id: String(req.id),
                position: [req.latitude, req.longitude] as [number, number],
                title: 'Breakdown',
                popup: `${req.customer_name || 'Customer'} - ${req.problem_type}`,
              })),
            ]}
          />
        </div>
      </div>
    </div>
  )
}
