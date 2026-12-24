import { NextResponse } from 'next/server'
import { getSession } from '@/lib/api/session'

export async function GET() {
  const session = await getSession()

  if (!session) {
    return NextResponse.json({ user: null, role: null }, { status: 200 })
  }

  return NextResponse.json(
    {
      user: session.user,
      role: session.role,
    },
    { status: 200 }
  )
}
