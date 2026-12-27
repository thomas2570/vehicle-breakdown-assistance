import { NextRequest, NextResponse } from 'next/server'
import { resolveBackendUrl } from '@/lib/api/config'
import { TOKEN_COOKIE } from '@/lib/api/session'

function isAllowedUpstreamPath(segments: string[]): boolean {
  if (!segments || segments.length === 0) return false
  if (segments.some((seg) => !seg || seg === '.' || seg === '..' || seg.includes('..'))) {
    return false
  }
  const joined = segments.join('/')
  return joined.startsWith('api/v1/') || joined.startsWith('health/')
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params
  if (!isAllowedUpstreamPath(path)) {
    return NextResponse.json(
      { detail: 'Blocked proxy path. Only api/v1/* and health/* endpoints are permitted.' },
      { status: 400 }
    )
  }

  const targetPath = path.join('/')
  const search = request.nextUrl.search
  const baseUrl = await resolveBackendUrl(request.nextUrl.origin)
  const targetUrl = `${baseUrl}/${targetPath}${search}`

  const token = request.cookies.get(TOKEN_COOKIE)?.value
  const headers = new Headers()

  const contentType = request.headers.get('content-type')
  if (contentType) {
    headers.set('Content-Type', contentType)
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const forwardedFor = request.headers.get('x-forwarded-for')
  const realIp = request.headers.get('x-real-ip')
  const clientIp =
    forwardedFor?.split(',')[0]?.trim() || realIp?.trim() || ''
  if (clientIp) {
    headers.set('x-client-ip', clientIp)
    headers.set('x-forwarded-for', forwardedFor || clientIp)
  }

  const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim()
  if (bypassSecret && baseUrl.startsWith('https://')) {
    headers.set('x-vercel-protection-bypass', bypassSecret)
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
  const body = hasBody ? await request.arrayBuffer() : undefined

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
    })

    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 })
    }

    const upstreamContentType = upstream.headers.get('content-type') || 'application/json'
    if (upstreamContentType.includes('text/event-stream') && upstream.body) {
      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      })
    }

    const responseText = await upstream.text()
    return new NextResponse(responseText, {
      status: upstream.status,
      headers: {
        'Content-Type': upstreamContentType,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backend unavailable'
    return NextResponse.json(
      { detail: `Cannot reach backend (${baseUrl}): ${message}` },
      { status: 503 }
    )
  }
}

export const GET = proxyRequest
export const POST = proxyRequest
export const PATCH = proxyRequest
export const PUT = proxyRequest
export const DELETE = proxyRequest
