import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ShieldCheck, Car, PenTool } from 'lucide-react'

export default async function SettingsPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  return (
    <div className="max-w-2xl space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">My Profile</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          Your verified RescueRoad driver profile and account details.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle>Profile Details</CardTitle>
            <CardDescription>Your registered driver profile details.</CardDescription>
          </div>
          <span className="inline-flex self-start sm:self-auto items-center gap-1.5 text-xs font-semibold uppercase px-2.5 py-1 rounded-full bg-primary/10 text-primary shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            {session.role}
          </span>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Full Name</Label>
            <Input defaultValue={session.user.full_name} disabled />
          </div>
          <div className="space-y-2">
            <Label>Email Address</Label>
            <Input defaultValue={session.user.email} disabled />
          </div>
          <div className="space-y-2">
            <Label>Phone Number</Label>
            <Input defaultValue={session.user.phone} disabled />
          </div>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link href="/customer/dashboard/vehicles">
              <Button variant="outline" size="sm">
                <Car className="w-4 h-4 mr-2" />
                Manage Vehicles
              </Button>
            </Link>
            <Link href="/customer/dashboard/request">
              <Button size="sm">
                <PenTool className="w-4 h-4 mr-2" />
                Request Assistance
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
