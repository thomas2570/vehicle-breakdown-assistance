import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'
import { TOKEN_COOKIE } from '@/lib/api/session'

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params
  const targetPath = path.join('/')
  const search = request.nextUrl.search
  const targetUrl = `${BACKEND_URL}/${targetPath}${search}`

  const token = request.cookies.get(TOKEN_COOKIE)?.value
  const headers = new Headers()

  const contentType = request.headers.get('content-type')
  if (contentType) {
    headers.set('Content-Type', contentType)
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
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

    const responseText = await upstream.text()
    return new NextResponse(responseText, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backend unavailable'
    return NextResponse.json(
      { detail: `Cannot reach backend (${BACKEND_URL}): ${message}` },
      { status: 503 }
    )
  }
}

export const GET = proxyRequest
export const POST = proxyRequest
export const PATCH = proxyRequest
export const PUT = proxyRequest
export const DELETE = proxyRequest
