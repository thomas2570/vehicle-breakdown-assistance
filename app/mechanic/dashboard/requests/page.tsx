import { redirect } from 'next/navigation'
import { getCurrentProvider, getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { BreakdownRequest } from '@/lib/api/types'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MapPin, User, Car, Clock, CheckCircle2, CloudSun, ShieldCheck } from 'lucide-react'
import {
  AcceptJobButton,
  MechanicQuoteForm,
  RejectJobButton,
  SimulateMoveButton,
  UpdateStatusButton,
} from '@/components/dashboard/MechanicActionButtons'
import { MechanicLocationBroadcaster } from '@/components/realtime/MechanicLocationBroadcaster'
import { ProviderProfileForm } from '@/components/dashboard/ProviderProfileForm'
import DynamicMap from '@/components/realtime/DynamicMap'

export const dynamic = 'force-dynamic'

export default async function MechanicRequestsPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const provider = await getCurrentProvider(session)

  if (!provider) {
    return (
      <div className="max-w-2xl space-y-5 sm:space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Job Management</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
            Register your service shop below to start viewing and accepting jobs.
          </p>
        </div>
        <ProviderProfileForm
          provider={null}
          defaultContactName={session.user.full_name}
          defaultPhone={session.user.phone}
        />
      </div>
    )
  }

  const { data: allJobs } = await backendFetch<BreakdownRequest[]>(
    `/api/v1/breakdowns/provider/${provider.id}`,
    { token: session.token }
  )

  const jobs = allJobs || []

  const pendingRequests = jobs.filter(
    (r) =>
      r.status === 'PENDING' ||
      r.status === 'SEARCHING' ||
      (r.status === 'PROVIDER_ASSIGNED' && r.provider_id === provider.id)
  )

  const activeRequests = jobs.filter(
    (r) =>
      r.provider_id === provider.id &&
      ['PROVIDER_EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED'].includes(r.status)
  )

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Job Management</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
            Accept new jobs and update the status of your active requests.
          </p>
        </div>
        <MechanicLocationBroadcaster
          providerId={provider.id}
          enabled={
            provider.is_available ||
            activeRequests.some((r) => r.status === 'PROVIDER_EN_ROUTE')
          }
        />
      </div>

      <Tabs defaultValue="pending" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2 h-auto min-h-9">
          <TabsTrigger value="active" className="text-xs sm:text-sm py-1.5 px-2 truncate">
            Active Jobs ({activeRequests.length})
          </TabsTrigger>
          <TabsTrigger value="pending" className="text-xs sm:text-sm py-1.5 px-2 truncate">
            New Requests ({pendingRequests.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-5 sm:mt-6">
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            {activeRequests.length > 0 ? (
              activeRequests.map((request) => (
                <Card key={request.id} className="border-primary/20 shadow-md min-w-0">
                  <CardHeader className="bg-primary/5 pb-4 border-b">
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div className="min-w-0">
                        <CardTitle className="text-lg sm:text-xl capitalize break-words">
                          {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                        </CardTitle>
                        <CardDescription className="mt-1 flex items-center gap-1 text-primary font-medium text-xs sm:text-sm">
                          <span className="relative flex h-2 w-2 mr-1 shrink-0">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                          </span>
                          Status: {request.status.replace(/_/g, ' ')}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-5 sm:pt-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-sm">
                      <div className="space-y-1 min-w-0 break-words">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <User className="w-3 h-3 shrink-0" /> Customer
                        </span>
                        <p className="font-medium">{request.customer_name || 'Customer'}</p>
                        {request.customer_phone && (
                          <p className="text-muted-foreground">{request.customer_phone}</p>
                        )}
                      </div>
                      <div className="space-y-1 min-w-0 break-words">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Car className="w-3 h-3 shrink-0" /> Vehicle
                        </span>
                        <p className="font-medium">
                          {request.vehicle_make} {request.vehicle_model}
                        </p>
                        <p className="text-muted-foreground font-mono text-xs sm:text-sm break-all">
                          {request.vehicle_registration}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 w-full h-48 sm:h-56 rounded-xl relative isolate z-0 overflow-hidden flex items-center justify-center border border-zinc-300 dark:border-zinc-800">
                      <div className="absolute top-2 left-2 max-w-[calc(100%-1rem)] bg-white/90 dark:bg-zinc-900/90 backdrop-blur p-1.5 sm:p-2 rounded shadow-sm text-[11px] sm:text-xs font-mono border border-zinc-200 dark:border-zinc-800 z-[400]">
                        <span className="text-muted-foreground">Customer Location</span>
                        <br />
                        Lat: {request.latitude.toFixed(5)} <br />
                        Lng: {request.longitude.toFixed(5)}
                      </div>
                      <DynamicMap
                        center={[request.latitude, request.longitude]}
                        zoom={14}
                        interactive={false}
                        markers={[
                          {
                            id: String(request.id),
                            position: [request.latitude, request.longitude],
                            title: 'Customer Location',
                            popup: `${request.customer_name || 'Customer'} - ${request.vehicle_make || ''}`,
                          },
                        ]}
                      />
                    </div>

                    {request.description && (
                      <div>
                        <span className="text-sm text-muted-foreground">Notes:</span>
                        <p className="text-sm bg-zinc-50 dark:bg-zinc-900 p-2 rounded border mt-1">
                          {request.description}
                        </p>
                      </div>
                    )}

                    {(request.dispatch_road_env || request.dispatch_weather) && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground bg-zinc-50 dark:bg-zinc-900 px-3 py-2 rounded-lg border">
                        <CloudSun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="capitalize">
                          Conditions: {request.dispatch_road_env || 'urban'} road •{' '}
                          {request.dispatch_weather || 'clear'} weather
                        </span>
                      </div>
                    )}

                    {/* Geofence & Payment Escrow Badges */}
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium ${
                          request.arrival_verified
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {request.arrival_verified
                          ? `Verified Arrival (${Math.round(request.arrival_distance_meters ?? 0)} m)`
                          : request.arrival_distance_meters != null
                            ? `${Math.round(request.arrival_distance_meters)} m from pin`
                            : 'Move within 50 m to verify arrival'}
                      </span>

                      {request.payment_status && request.payment_status !== 'NONE' && (
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full font-medium ${
                            request.payment_status === 'CAPTURED'
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
                              : request.payment_status === 'DISPUTED'
                                ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                                : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                          }`}
                        >
                          Escrow: {request.payment_status}
                          {request.quoted_amount != null
                            ? ` • ₹${Math.round(request.quoted_amount)}`
                            : ''}
                        </span>
                      )}
                    </div>

                    {request.status !== 'COMPLETED' &&
                      (request.payment_status === 'NONE' ||
                        request.payment_status === 'QUOTED' ||
                        !request.payment_status) && (
                        <MechanicQuoteForm
                          requestId={request.id}
                          existingAmount={request.quoted_amount}
                          existingNotes={request.quote_notes}
                        />
                      )}
                  </CardContent>
                  <CardFooter className="border-t bg-zinc-50/50 dark:bg-zinc-900/20 pt-4 flex gap-2 flex-wrap">
                    <div className="flex gap-2 flex-wrap w-full">
                      {request.status === 'PROVIDER_EN_ROUTE' && (
                        <>
                          <SimulateMoveButton
                            providerId={provider.id}
                            targetLat={request.latitude}
                            targetLng={request.longitude}
                          />
                          <UpdateStatusButton
                            requestId={request.id}
                            status="ARRIVED"
                            label="Mark as Arrived"
                          />
                        </>
                      )}
                      {request.status === 'ARRIVED' && (
                        <UpdateStatusButton
                          requestId={request.id}
                          status="IN_PROGRESS"
                          label="Start Repair Work"
                          variant="amber"
                        />
                      )}
                      {request.status === 'IN_PROGRESS' && (
                        <UpdateStatusButton
                          requestId={request.id}
                          status="COMPLETED"
                          label="Mark Completed"
                          variant="green"
                          iconName="check"
                        />
                      )}
                      {request.status === 'COMPLETED' && (
                        <div className="w-full text-center py-2 text-green-600 dark:text-green-500 font-medium flex items-center justify-center gap-2">
                          <CheckCircle2 className="w-5 h-5" /> Completed Service
                        </div>
                      )}
                    </div>
                  </CardFooter>
                </Card>
              ))
            ) : (
              <div className="col-span-full text-center py-12 text-muted-foreground border border-dashed rounded-xl">
                <CheckCircle2 className="w-12 h-12 mx-auto text-zinc-300 mb-4 opacity-50" />
                <p className="text-lg font-medium">You have no active jobs.</p>
                <p className="text-sm mt-1">
                  Check the New Requests tab to find people who need help.
                </p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="pending" className="mt-5 sm:mt-6">
          <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
            {pendingRequests.length > 0 ? (
              pendingRequests.map((request) => (
                <Card key={request.id} className="min-w-0">
                  <CardHeader>
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div className="min-w-0">
                        <CardTitle className="text-lg sm:text-xl capitalize break-words">
                          {request.problem_type.toLowerCase().replace(/_/g, ' ')}
                        </CardTitle>
                        <CardDescription className="mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" /> Reported{' '}
                          {new Date(request.created_at).toLocaleTimeString()}
                        </CardDescription>
                      </div>
                      <span className="text-xs font-medium px-2 py-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 whitespace-nowrap shrink-0">
                        {request.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-sm">
                      <div className="space-y-1 min-w-0 break-words">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <User className="w-3 h-3 shrink-0" /> Customer
                        </span>
                        <p className="font-medium">{request.customer_name || 'Customer'}</p>
                      </div>
                      <div className="space-y-1 min-w-0 break-words">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Car className="w-3 h-3 shrink-0" /> Vehicle
                        </span>
                        <p className="font-medium">
                          {request.vehicle_make} {request.vehicle_model}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 bg-zinc-100 dark:bg-zinc-900 rounded-md">
                      <span className="text-sm text-muted-foreground flex items-center gap-1 mb-1">
                        <MapPin className="w-3 h-3 shrink-0" /> Location
                      </span>
                      <p className="text-xs sm:text-sm font-medium break-words">
                        Lat: {request.latitude.toFixed(5)}, Lng: {request.longitude.toFixed(5)}
                      </p>
                    </div>
                    {(request.dispatch_road_env || request.dispatch_weather) && (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground bg-zinc-50 dark:bg-zinc-900 px-3 py-2 rounded-lg border">
                        <CloudSun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="capitalize">
                          Conditions: {request.dispatch_road_env || 'urban'} road •{' '}
                          {request.dispatch_weather || 'clear'} weather
                        </span>
                      </div>
                    )}
                  </CardContent>
                  <CardFooter className="border-t pt-4 flex flex-wrap gap-2">
                    <AcceptJobButton requestId={request.id} providerId={provider.id} />
                    {request.status === 'PROVIDER_ASSIGNED' && (
                      <RejectJobButton requestId={request.id} />
                    )}
                  </CardFooter>
                </Card>
              ))
            ) : (
              <div className="col-span-full text-center py-12 text-muted-foreground border border-dashed rounded-xl">
                <MapPin className="w-12 h-12 mx-auto text-zinc-300 mb-4 opacity-50" />
                <p className="text-lg font-medium">No new requests in your area.</p>
                <p className="text-sm mt-1">
                  We will notify you when a stranded driver needs assistance.
                </p>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
