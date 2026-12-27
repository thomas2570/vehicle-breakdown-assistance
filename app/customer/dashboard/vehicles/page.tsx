import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { Vehicle } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Car, Bike, Truck } from 'lucide-react'
import { deleteVehicle } from './actions'
import { AddVehicleForm } from '@/components/dashboard/AddVehicleForm'

function VehicleTypeIcon({ type }: { type: string }) {
  const normalized = (type || '').toLowerCase()
  if (normalized === 'bike') return <Bike className="h-5 w-5 text-primary" />
  if (normalized === 'truck') return <Truck className="h-5 w-5 text-primary" />
  return <Car className="h-5 w-5 text-primary" />
}

export default async function VehiclesPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { data: vehicles } = await backendFetch<Vehicle[]>('/api/v1/vehicles', {
    token: session.token,
  })

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">My Vehicles</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1 sm:mt-2">
            Manage your registered vehicles.
          </p>
        </div>

        <div className="self-start sm:self-auto shrink-0">
          <AddVehicleForm />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {vehicles && vehicles.length > 0 ? (
          vehicles.map((vehicle) => (
            <Card key={vehicle.id}>
              <CardHeader className="flex flex-row items-center justify-between pb-2 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 bg-primary/10 rounded-lg shrink-0">
                    <VehicleTypeIcon type={vehicle.vehicle_type} />
                  </div>
                  <div className="min-w-0">
                    <CardTitle className="text-base sm:text-lg leading-snug break-words">
                      {vehicle.make} {vehicle.model}
                    </CardTitle>
                    <CardDescription className="capitalize">
                      {vehicle.vehicle_type}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="mt-3 p-2.5 sm:p-3 bg-zinc-100 dark:bg-zinc-800 rounded-md border border-zinc-200 dark:border-zinc-700 text-center font-mono text-sm sm:text-base font-bold tracking-wider sm:tracking-widest uppercase break-all">
                  {vehicle.registration_number}
                </div>
                <div className="mt-4 flex gap-2">
                  <form
                    action={async () => {
                      'use server'
                      await deleteVehicle(vehicle.id)
                    }}
                    className="w-full"
                  >
                    <Button variant="destructive" size="sm" className="w-full">
                      Delete
                    </Button>
                  </form>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="col-span-full flex flex-col items-center justify-center p-8 sm:p-12 text-center border rounded-xl border-dashed">
            <Car className="w-12 h-12 text-muted-foreground mb-4 opacity-20" />
            <h3 className="text-lg font-bold">No vehicles found</h3>
            <p className="text-sm text-muted-foreground mt-2 max-w-sm">
              You haven&apos;t added any vehicles yet. Add your vehicle to request assistance faster.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
