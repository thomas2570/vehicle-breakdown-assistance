'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { backendFetch } from '@/lib/api/backend'
import {
  clearSessionCookies,
  setSessionCookies,
} from '@/lib/api/session'
import type {
  BackendUser,
  Provider,
  ServiceType,
  TokenResponse,
  UserRole,
} from '@/lib/api/types'

async function getForwardedIpHeaders(): Promise<Record<string, string> | undefined> {
  try {
    const hdrs = await headers()
    const ip =
      hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      hdrs.get('x-real-ip')?.trim() ||
      hdrs.get('x-client-ip')?.trim()
    return ip ? { 'x-client-ip': ip, 'x-forwarded-for': ip } : undefined
  } catch {
    return undefined
  }
}

export async function login(formData: FormData) {
  const identifier = ((formData.get('email') as string) || '').trim()
  const password = (formData.get('password') as string) || ''

  if (!identifier || !password) {
    return { error: 'Email/phone and password are required.' }
  }

  const ipHeaders = await getForwardedIpHeaders()
  const body = new URLSearchParams()
  body.set('username', identifier)
  body.set('password', password)

  const {
    data: tokenData,
    error: loginError,
    status,
    retryAfterSeconds,
  } = await backendFetch<TokenResponse>('/api/v1/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...ipHeaders,
    },
    body,
  })

  if (loginError || !tokenData?.access_token) {
    return {
      error: loginError || 'Invalid email/phone or password',
      status,
      retryAfterSeconds,
    }
  }

  let user: BackendUser | null = tokenData.user ?? null
  if (!user) {
    const { data: fetchedUser, error: meError } = await backendFetch<BackendUser>(
      '/api/v1/auth/me',
      {
        token: tokenData.access_token,
      }
    )
    if (meError || !fetchedUser) {
      return { error: meError || 'Could not load user profile' }
    }
    user = fetchedUser
  }

  const role: UserRole =
    user.role === 'mechanic' || user.role === 'admin' ? user.role : 'customer'

  let providerId: number | null = tokenData.provider_id ?? null
  if (role === 'mechanic' && providerId == null) {
    const { data: ownProvider } = await backendFetch<Provider>('/api/v1/providers/me', {
      token: tokenData.access_token,
    })
    if (ownProvider?.id) {
      providerId = ownProvider.id
    }
  }

  await setSessionCookies(tokenData.access_token, role, providerId, user)
  redirect(`/${role}/dashboard`)
}

export async function signup(formData: FormData) {
  const full_name = ((formData.get('full_name') as string) || '').trim()
  const email = ((formData.get('email') as string) || '').trim()
  const phone = ((formData.get('phone') as string) || '').trim()
  const password = (formData.get('password') as string) || ''
  const roleRaw = (formData.get('role') as string) || 'customer'
  const role: 'customer' | 'mechanic' = roleRaw === 'mechanic' ? 'mechanic' : 'customer'

  const shop_name = ((formData.get('shop_name') as string) || '').trim()
  const service_type =
    ((formData.get('service_type') as string) as ServiceType) || 'MECHANIC'
  const latRaw = formData.get('latitude') as string | null
  const lngRaw = formData.get('longitude') as string | null
  const latitude = latRaw ? parseFloat(latRaw) : 28.6139
  const longitude = lngRaw ? parseFloat(lngRaw) : 77.209

  if (password.length < 8) {
    return { error: 'Password must be at least 8 characters long.' }
  }

  if (phone.length < 10) {
    return { error: 'Phone number must be at least 10 characters.' }
  }

  const ipHeaders = await getForwardedIpHeaders()

  const {
    data: createdUser,
    error: registerError,
    status: regStatus,
    retryAfterSeconds,
  } = await backendFetch<BackendUser>('/api/v1/auth/register', {
    method: 'POST',
    headers: ipHeaders,
    body: JSON.stringify({
      full_name,
      email,
      phone,
      password,
      role,
    }),
  })

  if (registerError) {
    return { error: registerError, status: regStatus, retryAfterSeconds }
  }

  const loginBody = new URLSearchParams()
  loginBody.set('username', email)
  loginBody.set('password', password)

  const { data: tokenData, error: loginError } = await backendFetch<TokenResponse>(
    '/api/v1/auth/login',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...ipHeaders,
      },
      body: loginBody,
    }
  )

  if (loginError || !tokenData?.access_token) {
    return { error: loginError || 'Account created! Please log in.' }
  }

  let providerId: number | null = null

  if (role === 'mechanic' && shop_name) {
    const { data: providerData } = await backendFetch<Provider>('/api/v1/providers', {
      method: 'POST',
      token: tokenData.access_token,
      body: JSON.stringify({
        business_name: shop_name,
        contact_name: full_name,
        phone,
        service_type,
        latitude: Number.isFinite(latitude) ? latitude : 28.6139,
        longitude: Number.isFinite(longitude) ? longitude : 77.209,
      }),
    })
    if (providerData?.id) {
      providerId = providerData.id
    }
  }

  await setSessionCookies(
    tokenData.access_token,
    role,
    providerId,
    tokenData.user ?? createdUser ?? null
  )
  redirect(`/${role}/dashboard`)
}

export async function resetPassword() {
  return {
    error:
      'Password reset email flow is not yet enabled in the FastAPI backend. We can add it in the next step.',
  }
}

export async function updatePassword() {
  return {
    error:
      'Password update endpoint is not yet enabled in the FastAPI backend. We can add it in the next step.',
  }
}

export async function signout() {
  await clearSessionCookies()
  revalidatePath('/', 'layout')
  redirect('/login')
}
