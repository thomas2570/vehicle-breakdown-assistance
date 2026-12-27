import { resolveBackendUrl } from './config'

export interface ApiResult<T> {
  data: T | null
  error: string | null
  status: number
  retryAfterSeconds?: number
}

export function extractErrorMessage(payload: unknown, fallback = 'Request failed'): string {
  if (!payload || typeof payload !== 'object') return fallback
  const obj = payload as Record<string, unknown>

  if (typeof obj.detail === 'string') return obj.detail
  if (obj.detail && typeof obj.detail === 'object') {
    if (Array.isArray(obj.detail)) {
      const first = obj.detail[0] as Record<string, unknown> | undefined
      if (first?.msg) {
        const loc = Array.isArray(first.loc) ? first.loc.slice(1).join('.') : ''
        return loc ? `${loc}: ${String(first.msg)}` : String(first.msg)
      }
    } else {
      const detailObj = obj.detail as Record<string, unknown>
      if (typeof detailObj.message === 'string') return detailObj.message
    }
  }
  if (typeof obj.message === 'string') return obj.message
  if (typeof obj.error === 'string') return obj.error
  return fallback
}

export async function backendFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null; requestOrigin?: string } = {}
): Promise<ApiResult<T>> {
  const { token, requestOrigin, headers: customHeaders, ...rest } = options
  const headers = new Headers(customHeaders)
  const baseUrl = await resolveBackendUrl(requestOrigin)

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim()
  if (bypassSecret && baseUrl.startsWith('https://')) {
    headers.set('x-vercel-protection-bypass', bypassSecret)
  }

  if (
    rest.body &&
    !(rest.body instanceof FormData) &&
    !(rest.body instanceof URLSearchParams) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json')
  }

  try {
    const signal =
      rest.signal ??
      (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(15000)
        : undefined)

    const response = await fetch(`${baseUrl}${path}`, {
      ...rest,
      headers,
      signal,
      cache: rest.cache ?? 'no-store',
    })

    if (response.status === 204) {
      return { data: null, error: null, status: 204 }
    }

    const text = await response.text()
    let parsed: unknown = null
    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = { detail: text }
      }
    }

    if (!response.ok) {
      const retryRaw = response.headers.get('retry-after')
      const retryNum = retryRaw ? Number.parseInt(retryRaw, 10) : NaN
      return {
        data: null,
        error: extractErrorMessage(parsed, `Backend error (${response.status})`),
        status: response.status,
        retryAfterSeconds: Number.isFinite(retryNum) && retryNum > 0 ? retryNum : undefined,
      }
    }

    return {
      data: parsed as T,
      error: null,
      status: response.status,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach backend server'
    return {
      data: null,
      error: `Backend connection failed (${baseUrl}): ${message}`,
      status: 503,
    }
  }
}

export function parseDistanceKm(distanceStr: string | number | null | undefined): number {
  if (typeof distanceStr === 'number') return distanceStr
  if (!distanceStr) return 0
  const trimmed = distanceStr.trim().toLowerCase()
  const numeric = parseFloat(trimmed)
  if (Number.isNaN(numeric)) return 0
  if (trimmed.endsWith('km')) return numeric
  if (trimmed.endsWith('m')) return numeric / 1000
  return numeric
}
