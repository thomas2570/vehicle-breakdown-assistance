'use server'

import { revalidatePath } from 'next/cache'
import { backendFetch } from '@/lib/api/backend'
import { getToken } from '@/lib/api/session'
import type { Vehicle } from '@/lib/api/types'

export async function addVehicle(formData: FormData) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const make = ((formData.get('make') as string) || '').trim()
  const model = ((formData.get('model') as string) || '').trim()
  const vehicle_type = ((formData.get('vehicle_type') as string) || 'car').trim()
  const registration_number = ((formData.get('registration_number') as string) || '')
    .trim()
    .toUpperCase()

  const { error } = await backendFetch<Vehicle>('/api/v1/vehicles', {
    method: 'POST',
    token,
    body: JSON.stringify({
      make,
      model,
      vehicle_type,
      registration_number,
    }),
  })

  if (error) {
    return { error }
  }

  revalidatePath('/customer/dashboard/vehicles')
  revalidatePath('/customer/dashboard')
  return { success: true }
}

export async function deleteVehicle(id: number | string) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const { error } = await backendFetch<null>(`/api/v1/vehicles/${id}`, {
    method: 'DELETE',
    token,
  })

  if (error) {
    return { error }
  }

  revalidatePath('/customer/dashboard/vehicles')
  revalidatePath('/customer/dashboard')
  return { success: true }
}
