function trimTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

function getVercelFallbackUrl(): string | null {
  const prodHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (prodHost) return `https://${prodHost}`

  const previewHost = process.env.VERCEL_URL?.trim()
  if (previewHost) return `https://${previewHost}`

  return null
}

export const BACKEND_URL = trimTrailingSlash(
  process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    getVercelFallbackUrl() ||
    'http://127.0.0.1:8000'
)

/**
 * Resolve the upstream FastAPI base URL.
 * - Uses BACKEND_URL / NEXT_PUBLIC_API_URL when explicitly set (local dev or external API).
 * - On Vercel dual-hosting (same domain), derives the deployment origin from request headers
 *   or VERCEL_* env vars so Next.js cleanly reaches /api/v1/* on Python Serverless Functions.
 */
export async function resolveBackendUrl(requestOrigin?: string): Promise<string> {
  const explicit =
    process.env.BACKEND_URL?.trim() || process.env.NEXT_PUBLIC_API_URL?.trim()
  if (explicit) {
    return trimTrailingSlash(explicit)
  }

  if (requestOrigin) {
    return trimTrailingSlash(requestOrigin)
  }

  if (typeof window === 'undefined') {
    try {
      const { headers } = await import('next/headers')
      const reqHeaders = await headers()
      const forwardedHost = reqHeaders.get('x-forwarded-host') || reqHeaders.get('host')
      if (forwardedHost) {
        const defaultProto =
          forwardedHost.startsWith('localhost') || forwardedHost.startsWith('127.0.0.1')
            ? 'http'
            : 'https'
        const proto = reqHeaders.get('x-forwarded-proto') || defaultProto
        return `${proto}://${forwardedHost}`
      }
    } catch {
      // Called outside an active request context
    }
  }

  return getVercelFallbackUrl() || 'http://127.0.0.1:8000'
}
