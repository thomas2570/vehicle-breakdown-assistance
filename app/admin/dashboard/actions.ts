'use server'

import { revalidatePath } from 'next/cache'
import { backendFetch } from '@/lib/api/backend'
import { getSession } from '@/lib/api/session'
import type { Provider } from '@/lib/api/types'

export async function toggleProviderAvailabilityAdmin(
  providerId: number,
  isAvailable: boolean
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

  revalidatePath('/admin/dashboard/mechanics')
  revalidatePath('/admin/dashboard')
  return { success: true }
}

export async function deleteProviderAdmin(providerId: number) {
  const session = await getSession()
  if (!session) return { error: 'Not authenticated' }

  const { error } = await backendFetch<null>(`/api/v1/providers/${providerId}`, {
    method: 'DELETE',
    token: session.token,
  })

  if (error) return { error }

  revalidatePath('/admin/dashboard/mechanics')
  revalidatePath('/admin/dashboard')
  return { success: true }
}
