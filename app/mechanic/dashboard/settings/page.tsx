import { redirect } from 'next/navigation'
import { getCurrentProvider, getSession } from '@/lib/api/session'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ProviderProfileForm } from '@/components/dashboard/ProviderProfileForm'

export default async function MechanicSettingsPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const provider = await getCurrentProvider(session)

  return (
    <div className="max-w-2xl space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Mechanic Settings</h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1.5 sm:mt-2">
          Manage your shop details and account preferences.
        </p>
      </div>

      <ProviderProfileForm
        provider={provider}
        defaultContactName={session.user.full_name}
        defaultPhone={session.user.phone}
      />

      <Card>
        <CardHeader>
          <CardTitle>Account Details</CardTitle>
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
        </CardContent>
      </Card>
    </div>
  )
}
