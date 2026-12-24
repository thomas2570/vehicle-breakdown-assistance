import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { backendFetch } from '@/lib/api/backend'
import type { Provider } from '@/lib/api/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { CheckCircle2, Clock } from 'lucide-react'
import {
  deleteProviderAdmin,
  toggleProviderAvailabilityAdmin,
} from '../actions'

export default async function AdminMechanicsPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { data: providers } = await backendFetch<Provider[]>('/api/v1/providers', {
    token: session.token,
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Service Providers</h1>
        <p className="text-muted-foreground mt-2">
          Manage roadside assistance providers registered in PostgreSQL/PostGIS.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Registered Providers</CardTitle>
          <CardDescription>All roadside assistance providers on the platform.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business Name</TableHead>
                <TableHead>Contact Info</TableHead>
                <TableHead>Service Type</TableHead>
                <TableHead>Availability</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers && providers.length > 0 ? (
                providers.map((provider) => (
                  <TableRow key={provider.id}>
                    <TableCell className="font-medium">
                      {provider.business_name}
                      <div className="text-xs text-muted-foreground">
                        Added {new Date(provider.created_at).toLocaleDateString()}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">{provider.contact_name}</div>
                      <div className="text-xs text-muted-foreground">{provider.phone}</div>
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {provider.service_type.replace(/_/g, ' ')}
                    </TableCell>
                    <TableCell>
                      <div
                        className={`flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-full w-fit ${
                          provider.is_available
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                        }`}
                      >
                        {provider.is_available ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {provider.is_available ? 'ONLINE' : 'OFFLINE'}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <form
                          action={async () => {
                            'use server'
                            await toggleProviderAvailabilityAdmin(
                              provider.id,
                              !provider.is_available
                            )
                          }}
                        >
                          <Button size="sm" variant="outline">
                            {provider.is_available ? 'Set Offline' : 'Set Online'}
                          </Button>
                        </form>
                        <form
                          action={async () => {
                            'use server'
                            await deleteProviderAdmin(provider.id)
                          }}
                        >
                          <Button size="sm" variant="destructive">
                            Delete
                          </Button>
                        </form>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                    No providers registered yet.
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
