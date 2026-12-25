'use server'

import { revalidatePath } from 'next/cache'
import { backendFetch } from '@/lib/api/backend'
import { getSession, setProviderIdCookie } from '@/lib/api/session'
import type { BreakdownRequest, Provider, ServiceType } from '@/lib/api/types'

export async function saveProviderProfile(formData: FormData) {
  const session = await getSession()
  if (!session) return { error: 'Not authenticated' }

  const providerIdRaw = formData.get('provider_id') as string | null
  const providerId = providerIdRaw ? Number(providerIdRaw) : null

  const business_name = ((formData.get('business_name') as string) || '').trim()
  const contact_name = ((formData.get('contact_name') as string) || session.user.full_name).trim()
  const phone = ((formData.get('phone') as string) || session.user.phone).trim()
  const service_type = ((formData.get('service_type') as string) || 'MECHANIC') as ServiceType
  const latitude = parseFloat((formData.get('latitude') as string) || '28.6139')
  const longitude = parseFloat((formData.get('longitude') as string) || '77.2090')

  if (providerId && Number.isFinite(providerId)) {
    const { data, error } = await backendFetch<Provider>(`/api/v1/providers/${providerId}`, {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({
        business_name,
        contact_name,
        phone,
        service_type,
        latitude,
        longitude,
      }),
    })
    if (error || !data) return { error: error || 'Failed to update provider' }
    await setProviderIdCookie(data.id)
  } else {
    const { data, error } = await backendFetch<Provider>('/api/v1/providers', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        business_name,
        contact_name,
        phone,
        service_type,
        latitude,
        longitude,
      }),
    })
    if (error || !data) return { error: error || 'Failed to register provider' }
    await setProviderIdCookie(data.id)
  }

  revalidatePath('/mechanic/dashboard')
  revalidatePath('/mechanic/dashboard/settings')
  return { success: true }
}

export async function toggleAvailability(
  providerId: number,
  isAvailable: boolean,
  lat?: number,
  lng?: number
) {
  const session = await getSession()
  if (!session) return { error: 'Not authenticated' }

  const { error } = await backendFetch<Provider>(
    `/api/v1/providers/${providerId}/availability`,
    {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ is_available: isAvailable }),
    }
  )

  if (error) return { error }

  if (lat !== undefined && lng !== undefined) {
    await backendFetch<Provider>(`/api/v1/providers/${providerId}`, {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ latitude: lat, longitude: lng }),
    })
  }

  revalidatePath('/mechanic/dashboard')
  return { success: true }
}

export async function acceptRequest(requestId: number, providerId: number) {
  const session = await getSession()
  if (!session) return { error: 'Not authenticated' }

  const { error } = await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${requestId}/provider-response?provider_id=${providerId}`,
    {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ action: 'ACCEPT' }),
    }
  )

  if (error) return { error }

  revalidatePath('/mechanic/dashboard')
  revalidatePath('/mechanic/dashboard/requests')
  return { success: true }
}

export async function rejectRequest(requestId: number) {
  const session = await getSession()
  if (!session) return { error: 'Not authenticated' }

  const { error } = await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${requestId}/provider-response`,
    {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ action: 'REJECT' }),
    }
  )

  if (error) return { error }

  revalidatePath('/mechanic/dashboard')
  revalidatePath('/mechanic/dashboard/requests')
  return { success: true }
}

export async function updateRequestStatus(requestId: number, newStatus: string) {
  const session = await getSession()
  if (!session) return { error: 'Not authenticated' }

  const { error } = await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${requestId}/provider-status`,
    {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ status: newStatus }),
    }
  )

  if (error) return { error }

  revalidatePath('/mechanic/dashboard')
  revalidatePath('/mechanic/dashboard/requests')
  revalidatePath('/mechanic/dashboard/history')
  return { success: true }
}

export async function submitMechanicQuote(
  requestId: number,
  amount: number,
  notes?: string
) {
  const session = await getSession()
  if (!session) return { error: 'Not authenticated' }

  const { data, error } = await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${requestId}/quote`,
    {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        amount,
        notes: notes?.trim() || null,
      }),
    }
  )

  if (error || !data) return { error: error || 'Failed to submit quote' }

  revalidatePath('/mechanic/dashboard')
  revalidatePath('/mechanic/dashboard/requests')
  return { success: true, breakdown: data }
}
