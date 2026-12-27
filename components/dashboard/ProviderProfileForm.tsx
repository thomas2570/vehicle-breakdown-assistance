'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { saveProviderProfile } from '@/app/mechanic/dashboard/actions'
import { toast } from 'sonner'
import type { Provider, ServiceType } from '@/lib/api/types'

const SERVICE_TYPES: { value: ServiceType; label: string }[] = [
  { value: 'MECHANIC', label: 'General Mechanic' },
  { value: 'TYRE_REPAIR', label: 'Tyre & Puncture Repair' },
  { value: 'BATTERY', label: 'Battery Jumpstart / Replacement' },
  { value: 'FUEL_DELIVERY', label: 'Fuel Delivery' },
  { value: 'TOWING', label: 'Towing Service' },
  { value: 'EV_CHARGING', label: 'EV Mobile Charging' },
  { value: 'ROADSIDE_ASSISTANCE', label: 'Roadside Assistance' },
]

export function ProviderProfileForm({
  provider,
  defaultContactName,
  defaultPhone,
}: {
  provider: Provider | null
  defaultContactName: string
  defaultPhone: string
}) {
  const [loading, setLoading] = useState(false)
  const [lat, setLat] = useState(provider?.latitude ?? 28.6139)
  const [lng, setLng] = useState(provider?.longitude ?? 77.209)

  const handleUseGps = () => {
    if (!('geolocation' in navigator)) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude)
        setLng(pos.coords.longitude)
        toast.success('GPS coordinates updated!')
      },
      () => toast.error('Could not capture GPS coordinates.')
    )
  }

  const handleSubmit = async (formData: FormData) => {
    setLoading(true)
    const res = await saveProviderProfile(formData)
    if (res?.error) {
      toast.error(res.error)
    } else {
      toast.success(provider ? 'Provider profile updated!' : 'Shop profile registered!')
    }
    setLoading(false)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{provider ? 'Shop Profile' : 'Register Your Service Shop'}</CardTitle>
        <CardDescription>
          {provider
            ? 'Update your roadside assistance workshop profile and service radius.'
            : 'Complete your provider registration to receive nearby breakdown jobs.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={handleSubmit} className="space-y-4">
          {provider && <input type="hidden" name="provider_id" value={provider.id} />}

          <div className="space-y-2">
            <Label htmlFor="business_name">Shop / Business Name</Label>
            <Input
              id="business_name"
              name="business_name"
              defaultValue={provider?.business_name || ''}
              placeholder="Delhi Roadside Mechanics"
              required
              minLength={2}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="contact_name">Contact Name</Label>
              <Input
                id="contact_name"
                name="contact_name"
                defaultValue={provider?.contact_name || defaultContactName}
                required
                minLength={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Business Phone</Label>
              <Input
                id="phone"
                name="phone"
                defaultValue={provider?.phone || defaultPhone}
                required
                minLength={10}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="service_type">Primary Service Type</Label>
            <select
              id="service_type"
              name="service_type"
              defaultValue={provider?.service_type || 'MECHANIC'}
              className="flex h-11 sm:h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm"
            >
              {SERVICE_TYPES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="latitude">Latitude</Label>
              <Input
                id="latitude"
                name="latitude"
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(parseFloat(e.target.value) || 0)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="longitude">Longitude</Label>
              <Input
                id="longitude"
                name="longitude"
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(parseFloat(e.target.value) || 0)}
                required
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button type="button" variant="outline" onClick={handleUseGps} className="w-full sm:w-auto">
              Use My Current GPS
            </Button>
            <Button type="submit" disabled={loading} className="w-full sm:w-auto">
              {loading ? 'Saving...' : provider ? 'Save Changes' : 'Register Shop'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
