import { NextRequest, NextResponse } from 'next/server'
import twilio from 'twilio'
import { backendFetch } from '@/lib/api/backend'
import { sendSMS } from '@/lib/sms/sms'

interface SmsDispatchResult {
  success: boolean
  reason?: string | null
  message: string
  breakdown_id?: number | null
  status?: string | null
  customer_name?: string | null
  assigned_provider_name?: string | null
  assigned_provider_phone?: string | null
}

function resolvePublicRequestUrl(req: NextRequest): string {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host')
  if (!host) return req.url
  const proto = req.headers.get('x-forwarded-proto') || 'https'
  return `${proto}://${host}${req.nextUrl.pathname}${req.nextUrl.search}`
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const params = new URLSearchParams(rawBody)
    const paramsObj = Object.fromEntries(params.entries())

    // Verify request authenticity via Twilio signature or configured shared webhook secret
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim()
    const configuredSecret =
      process.env.SMS_WEBHOOK_SECRET?.trim() || process.env.JWT_SECRET_KEY?.trim()
    const providedSecret = req.headers.get('x-sms-webhook-secret')?.trim()
    const twilioSignature = req.headers.get('x-twilio-signature')?.trim()

    if (authToken && authToken !== 'MOCK_AUTH_TOKEN') {
      const validTwilio =
        Boolean(twilioSignature) &&
        twilio.validateRequest(authToken, twilioSignature!, resolvePublicRequestUrl(req), paramsObj)
      const validSecret = Boolean(configuredSecret && providedSecret === configuredSecret)
      if (!validTwilio && !validSecret) {
        return NextResponse.json({ error: 'Invalid Twilio signature' }, { status: 401 })
      }
    } else if (process.env.NODE_ENV === 'production') {
      if (!configuredSecret || providedSecret !== configuredSecret) {
        return NextResponse.json(
          { error: 'Unauthorized SMS webhook invocation in production' },
          { status: 401 }
        )
      }
    }

    const fromNumber = params.get('From')?.trim()
    const body = params.get('Body')?.trim()

    if (!fromNumber || !body) {
      return NextResponse.json({ error: 'Missing From or Body' }, { status: 400 })
    }

    // Expected format: HELP <REG_NO> <LAT>,<LNG> <PROBLEM_TYPE>
    const parts = body.split(/\s+/)
    if (parts[0]?.toUpperCase() !== 'HELP' || parts.length < 4) {
      const usageMsg = 'Invalid format. Send: HELP <REG_NO> <LAT>,<LNG> <PROBLEM_TYPE>'
      await sendSMS(fromNumber, usageMsg)
      return NextResponse.json({ success: false, reason: 'invalid_format' })
    }

    const regNo = parts[1]
    const coords = parts[2].split(',')
    const problemType = parts.slice(3).join('_').toUpperCase()

    const lat = coords.length === 2 ? parseFloat(coords[0]) : NaN
    const lng = coords.length === 2 ? parseFloat(coords[1]) : NaN

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      await sendSMS(fromNumber, 'Invalid GPS coordinates. Format: <LAT>,<LNG>')
      return NextResponse.json({ success: false, reason: 'invalid_coordinates' })
    }

    if (!configuredSecret) {
      return NextResponse.json(
        { error: 'SMS_WEBHOOK_SECRET or JWT_SECRET_KEY is not configured' },
        { status: 503 }
      )
    }

    const { data, error, status } = await backendFetch<SmsDispatchResult>(
      '/api/v1/breakdowns/sms-dispatch',
      {
        method: 'POST',
        requestOrigin: req.nextUrl.origin,
        headers: {
          'x-sms-webhook-secret': configuredSecret,
        },
        body: JSON.stringify({
          from_phone: fromNumber,
          registration_number: regNo,
          latitude: lat,
          longitude: lng,
          problem_type: problemType,
        }),
      }
    )

    if (error || !data) {
      return NextResponse.json(
        { success: false, error: error || 'Failed to dispatch SMS request' },
        { status: status || 502 }
      )
    }

    await sendSMS(fromNumber, data.message)

    if (data.success && data.assigned_provider_phone) {
      const mechMsg = `URGENT (Offline SMS): Breakdown #${data.breakdown_id} assigned to you. Customer: ${data.customer_name || 'Driver'}, Phone: ${fromNumber}, Issue: ${problemType}, GPS: ${lat},${lng}`
      await sendSMS(data.assigned_provider_phone, mechMsg)
    }

    return NextResponse.json(data, { status: 200 })
  } catch (err) {
    console.error('[SMS Webhook Error]', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
