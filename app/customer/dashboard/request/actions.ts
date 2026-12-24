'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { backendFetch, parseDistanceKm } from '@/lib/api/backend'
import { getToken } from '@/lib/api/session'
import type { BreakdownRequest, NearbyProvider } from '@/lib/api/types'

export async function submitBreakdownRequest(formData: FormData) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const problem_type = ((formData.get('problem_type') as string) || '').trim()
  const vehicle_id = Number(formData.get('vehicle_id'))
  const description = ((formData.get('description') as string) || '').trim() || null
  const latitude = parseFloat(formData.get('lat') as string)
  const longitude = parseFloat(formData.get('lng') as string)
  const targetMechanicRaw = formData.get('target_mechanic_id') as string | null
  const targetProviderId = targetMechanicRaw ? Number(targetMechanicRaw) : null

  if (!vehicle_id || Number.isNaN(vehicle_id)) {
    return { error: 'Please select a vehicle.' }
  }

  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return { error: 'Location is required. Please allow GPS access.' }
  }

  // 1. Create breakdown request (status starts as PENDING)
  const { data: created, error: createError } = await backendFetch<BreakdownRequest>(
    '/api/v1/breakdowns',
    {
      method: 'POST',
      token,
      body: JSON.stringify({
        vehicle_id,
        problem_type,
        description,
        latitude,
        longitude,
      }),
    }
  )

  if (createError || !created) {
    return { error: createError || 'Could not create breakdown request.' }
  }

  // 2. Move breakdown to SEARCHING
  await backendFetch<BreakdownRequest>(`/api/v1/breakdowns/${created.id}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status: 'SEARCHING' }),
  })

  // 3. Assign selected provider or auto-assign best nearby provider
  const assignQuery = new URLSearchParams({ radius_km: '50' })
  if (targetProviderId && Number.isFinite(targetProviderId)) {
    assignQuery.set('provider_id', String(targetProviderId))
  }

  await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${created.id}/assign-provider?${assignQuery.toString()}`,
    {
      method: 'POST',
      token,
    }
  )

  revalidatePath('/customer/dashboard')
  revalidatePath('/customer/dashboard/history')
  redirect(`/customer/dashboard/request/${created.id}`)
}

export async function getNearbyMechanics(
  lat: number,
  lng: number,
  serviceType?: string
) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    radius_km: '50',
  })
  if (serviceType) {
    params.set('service_type', serviceType)
  }

  const { data, error } = await backendFetch<NearbyProvider[]>(
    `/api/v1/location/nearby-providers?${params.toString()}`
  )

  if (error || !data) {
    return { error: error || 'Could not fetch mechanics', mechanics: [] }
  }

  const mechanics = data.map((p) => ({
    id: String(p.id),
    shop_name: p.business_name,
    contact_name: p.contact_name,
    service_type: p.service_type,
    rating: p.rating,
    distance: parseDistanceKm(p.distance),
    distanceLabel: p.distance,
    current_lat: p.latitude,
    current_lng: p.longitude,
    phone: p.phone,
  }))

  return { mechanics }
}

export async function cancelBreakdownRequest(requestId: number | string) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const { error } = await backendFetch<null>(`/api/v1/breakdowns/${requestId}`, {
    method: 'DELETE',
    token,
  })

  if (error) {
    return { error }
  }

  revalidatePath('/customer/dashboard')
  revalidatePath('/customer/dashboard/history')
  revalidatePath(`/customer/dashboard/request/${requestId}`)
  return { success: true }
}
