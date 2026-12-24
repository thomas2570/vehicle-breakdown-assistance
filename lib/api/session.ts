import { cache } from 'react'
import { cookies } from 'next/headers'
import { backendFetch } from './backend'
import type { BackendUser, Provider, UserRole } from './types'

export const TOKEN_COOKIE = 'rr_token'
export const ROLE_COOKIE = 'rr_role'
export const PROVIDER_ID_COOKIE = 'rr_provider_id'

const COOKIE_MAX_AGE = 60 * 60 // 60 minutes, matching JWT expiration

export interface AppSession {
  token: string
  user: BackendUser
  role: UserRole
  providerId: number | null
}

export async function getToken(): Promise<string | null> {
  const store = await cookies()
  return store.get(TOKEN_COOKIE)?.value ?? null
}

export async function getRole(): Promise<UserRole> {
  const store = await cookies()
  const raw = store.get(ROLE_COOKIE)?.value
  if (raw === 'mechanic' || raw === 'admin' || raw === 'customer') {
    return raw
  }
  return 'customer'
}

export async function getProviderId(): Promise<number | null> {
  const store = await cookies()
  const raw = store.get(PROVIDER_ID_COOKIE)?.value
  if (!raw) return null
  const num = Number(raw)
  return Number.isFinite(num) && num > 0 ? num : null
}

export async function setSessionCookies(
  token: string,
  role: UserRole = 'customer',
  providerId?: number | null
) {
  const store = await cookies()
  const commonOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  }

  store.set(TOKEN_COOKIE, token, commonOptions)
  store.set(ROLE_COOKIE, role, commonOptions)

  if (providerId && providerId > 0) {
    store.set(PROVIDER_ID_COOKIE, String(providerId), commonOptions)
  } else {
    store.delete(PROVIDER_ID_COOKIE)
  }
}

export async function setProviderIdCookie(providerId: number) {
  const store = await cookies()
  store.set(PROVIDER_ID_COOKIE, String(providerId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  })
}

export async function clearSessionCookies() {
  const store = await cookies()
  store.delete(TOKEN_COOKIE)
  store.delete(ROLE_COOKIE)
  store.delete(PROVIDER_ID_COOKIE)
}

export const getSession = cache(async (): Promise<AppSession | null> => {
  const token = await getToken()
  if (!token) return null

  const { data: user } = await backendFetch<BackendUser>('/api/v1/auth/me', {
    token,
  })

  if (!user) return null

  const role: UserRole =
    user.role === 'mechanic' || user.role === 'admin' ? user.role : 'customer'
  const providerId = await getProviderId()

  return {
    token,
    user: { ...user, role },
    role,
    providerId,
  }
})

export const getCurrentProvider = cache(
  async (session: AppSession): Promise<Provider | null> => {
    if (session.providerId) {
      const { data } = await backendFetch<Provider>(
        `/api/v1/providers/${session.providerId}`,
        {
          token: session.token,
        }
      )
      if (data) return data
    }

    const { data: providers } = await backendFetch<Provider[]>('/api/v1/providers', {
      token: session.token,
    })

    if (!providers || providers.length === 0) return null

    const normalizedPhone = session.user.phone.replace(/\s+/g, '')
    const match = providers.find(
      (p) => p.phone.replace(/\s+/g, '') === normalizedPhone
    )

    return match ?? null
  }
)
