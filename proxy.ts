import { NextResponse, type NextRequest } from 'next/server'

const TOKEN_COOKIE = 'rr_token'
const ROLE_COOKIE = 'rr_role'

function matchesPortalPrefix(pathname: string, portal: 'customer' | 'mechanic' | 'admin'): boolean {
  return pathname === `/${portal}` || pathname.startsWith(`/${portal}/`)
}

export function proxy(request: NextRequest) {
  const token = request.cookies.get(TOKEN_COOKIE)?.value
  const rawRole = request.cookies.get(ROLE_COOKIE)?.value
  const role =
    rawRole === 'mechanic' || rawRole === 'admin' || rawRole === 'customer'
      ? rawRole
      : 'customer'

  const url = request.nextUrl.clone()
  const { pathname } = url

  const isAuthRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password')

  const isProtectedDashboard =
    matchesPortalPrefix(pathname, 'customer') ||
    matchesPortalPrefix(pathname, 'mechanic') ||
    matchesPortalPrefix(pathname, 'admin')

  if (!token && isProtectedDashboard) {
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (token) {
    if (isAuthRoute) {
      url.pathname = `/${role}/dashboard`
      return NextResponse.redirect(url)
    }

    if (matchesPortalPrefix(pathname, 'customer') && role !== 'customer') {
      url.pathname = `/${role}/dashboard`
      return NextResponse.redirect(url)
    }
    if (matchesPortalPrefix(pathname, 'mechanic') && role !== 'mechanic') {
      url.pathname = `/${role}/dashboard`
      return NextResponse.redirect(url)
    }
    if (matchesPortalPrefix(pathname, 'admin') && role !== 'admin') {
      url.pathname = `/${role}/dashboard`
      return NextResponse.redirect(url)
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
