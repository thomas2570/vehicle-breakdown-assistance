import { redirect } from 'next/navigation'
import { getSession } from '@/lib/api/session'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

export default async function SettingsPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-2">
          Manage your account preferences and personal details.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile Details</CardTitle>
          <CardDescription>Your account details synced from FastAPI backend.</CardDescription>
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
          <p className="text-sm text-muted-foreground pt-2">
            Profile editing endpoint can be added in the next step if needed.
          </p>
          <Button disabled>Save Changes</Button>
        </CardContent>
      </Card>
    </div>
  )
}
