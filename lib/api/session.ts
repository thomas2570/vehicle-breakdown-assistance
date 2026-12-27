import { cache } from 'react'
import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { backendFetch } from './backend'
import type { BackendUser, Provider, UserRole } from './types'

export const TOKEN_COOKIE = 'rr_token'
export const ROLE_COOKIE = 'rr_role'
export const PROVIDER_ID_COOKIE = 'rr_provider_id'
export const USER_COOKIE = 'rr_user'

const COOKIE_MAX_AGE = 60 * 60 // 60 minutes, matching JWT expiration
const USER_COOKIE_MAX_AGE = 60 * 3 // 3 minutes short-lived profile cache

function tokenFingerprint(token: string): string {
  return createHash('sha256').update(token).digest('hex').slice(0, 16)
}

function encodeCachedUser(token: string, user: BackendUser): string {
  return Buffer.from(
    JSON.stringify({
      fp: tokenFingerprint(token),
      u: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        created_at: user.created_at ?? null,
      },
    }),
    'utf8'
  ).toString('base64url')
}

function decodeCachedUser(raw: string | undefined, token: string): BackendUser | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
      fp?: string
      u?: BackendUser
    }
    if (parsed?.fp !== tokenFingerprint(token) || !parsed?.u?.id) return null
    return parsed.u
  } catch {
    return null
  }
}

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
  providerId?: number | null,
  user?: BackendUser | null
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

  if (user) {
    store.set(USER_COOKIE, encodeCachedUser(token, user), {
      ...commonOptions,
      maxAge: USER_COOKIE_MAX_AGE,
    })
  } else {
    store.delete(USER_COOKIE)
  }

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
  store.delete(USER_COOKIE)
}

export const getSession = cache(async (): Promise<AppSession | null> => {
  const store = await cookies()
  const token = store.get(TOKEN_COOKIE)?.value ?? null
  if (!token) return null

  const providerIdRaw = store.get(PROVIDER_ID_COOKIE)?.value
  const providerNum = providerIdRaw ? Number(providerIdRaw) : NaN
  const providerId = Number.isFinite(providerNum) && providerNum > 0 ? providerNum : null

  const cachedUser = decodeCachedUser(store.get(USER_COOKIE)?.value, token)
  if (cachedUser) {
    const role: UserRole =
      cachedUser.role === 'mechanic' || cachedUser.role === 'admin'
        ? cachedUser.role
        : 'customer'
    return {
      token,
      user: { ...cachedUser, role },
      role,
      providerId,
    }
  }

  const { data: user } = await backendFetch<BackendUser>('/api/v1/auth/me', {
    token,
  })

  if (!user) return null

  const role: UserRole =
    user.role === 'mechanic' || user.role === 'admin' ? user.role : 'customer'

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

    const { data: ownProvider } = await backendFetch<Provider>('/api/v1/providers/me', {
      token: session.token,
    })
    return ownProvider ?? null
  }
)
