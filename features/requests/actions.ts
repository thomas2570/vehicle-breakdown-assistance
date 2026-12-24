'use server'

import { revalidatePath } from 'next/cache'
import { backendFetch } from '@/lib/api/backend'
import { getToken } from '@/lib/api/session'
import type { BreakdownRequest, NearbyProvider } from '@/lib/api/types'

export async function createBreakdownRequest(
  formData: FormData,
  lat: number,
  lng: number
) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const problem_type = ((formData.get('problem_type') as string) || '').trim()
  const description = ((formData.get('description') as string) || '').trim() || null
  const vehicle_id = Number(formData.get('vehicle_id'))

  const { error, data } = await backendFetch<BreakdownRequest>('/api/v1/breakdowns', {
    method: 'POST',
    token,
    body: JSON.stringify({
      vehicle_id,
      problem_type,
      description,
      latitude: lat,
      longitude: lng,
    }),
  })

  if (error || !data) {
    return { error: error || 'Could not create breakdown request' }
  }

  revalidatePath('/customer/dashboard')
  return { success: true, data }
}

export async function findNearbyMechanics(
  lat: number,
  lng: number,
  radiusKm: number = 50
) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    radius_km: String(radiusKm),
  })

  const { data, error } = await backendFetch<NearbyProvider[]>(
    `/api/v1/location/nearby-providers?${params.toString()}`
  )

  if (error || !data) {
    return { error: error || 'Failed to find nearby providers' }
  }

  return { success: true, mechanics: data }
}

export async function acceptRequest(requestId: number, providerId: number) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const { error } = await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${requestId}/provider-response?provider_id=${providerId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify({ action: 'ACCEPT' }),
    }
  )

  if (error) {
    return { error }
  }

  revalidatePath('/mechanic/dashboard')
  return { success: true }
}
