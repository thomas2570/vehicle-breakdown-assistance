'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  acceptRequest,
  rejectRequest,
  submitMechanicQuote,
  updateRequestStatus,
} from '@/app/mechanic/dashboard/actions'
import { toast } from 'sonner'
import { ArrowRight, CheckCircle2, IndianRupee, Navigation, XCircle } from 'lucide-react'

export function AcceptJobButton({
  requestId,
  providerId,
}: {
  requestId: number
  providerId: number
}) {
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleAccept = async () => {
    setIsLoading(true)
    const result = await acceptRequest(requestId, providerId)
    if (result.error) {
      toast.error('Failed to accept job: ' + result.error)
    } else {
      toast.success('Job accepted! You are marked En Route.')
      router.refresh()
    }
    setIsLoading(false)
  }

  return (
    <Button
      className="flex-1 min-w-[140px] text-sm sm:text-base h-11 bg-green-600 hover:bg-green-700 text-white"
      onClick={handleAccept}
      disabled={isLoading}
    >
      {isLoading ? 'Accepting...' : 'Accept Job'}
    </Button>
  )
}

export function RejectJobButton({ requestId }: { requestId: number }) {
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleReject = async () => {
    setIsLoading(true)
    const result = await rejectRequest(requestId)
    if (result.error) {
      toast.error('Failed to reject job: ' + result.error)
    } else {
      toast.info('Job declined and returned to search pool.')
      router.refresh()
    }
    setIsLoading(false)
  }

  return (
    <Button
      variant="outline"
      className="h-11 flex-1 sm:flex-none text-red-600 border-red-200 hover:bg-red-50"
      onClick={handleReject}
      disabled={isLoading}
    >
      <XCircle className="w-4 h-4 mr-2" />
      {isLoading ? 'Declining...' : 'Decline'}
    </Button>
  )
}

export function UpdateStatusButton({
  requestId,
  status,
  label,
  variant = 'default',
  iconName,
}: {
  requestId: number
  status: string
  label: string
  variant?: 'default' | 'amber' | 'green'
  iconName?: 'check'
}) {
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleUpdate = async () => {
    setIsLoading(true)
    const result = await updateRequestStatus(requestId, status)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success('Status updated to ' + label)
      router.refresh()
    }
    setIsLoading(false)
  }

  let className = 'w-full'
  if (variant === 'amber') className += ' bg-amber-600 hover:bg-amber-700 text-white'
  if (variant === 'green') className += ' bg-green-600 hover:bg-green-700 text-white'

  return (
    <Button className={className} onClick={handleUpdate} disabled={isLoading}>
      {iconName === 'check' && <CheckCircle2 className="w-4 h-4 mr-2" />}
      {isLoading ? 'Updating...' : label}
      {iconName !== 'check' && <ArrowRight className="w-4 h-4 ml-2" />}
    </Button>
  )
}

export function SimulateMoveButton({
  providerId,
  targetLat,
  targetLng,
}: {
  providerId: number
  targetLat: number
  targetLng: number
}) {
  const [moving, setMoving] = useState(false)
  const router = useRouter()

  const handleStep = async () => {
    setMoving(true)
    try {
      const provRes = await fetch(`/api/backend/api/v1/providers/${providerId}`, {
        cache: 'no-store',
      })
      if (!provRes.ok) throw new Error('Could not read provider coordinates')
      const prov = await provRes.json()

      const dLat = targetLat - prov.latitude
      const dLng = targetLng - prov.longitude
      const remainingDeg = Math.hypot(dLat, dLng)

      // Within ~140 m (0.0013 deg): snap cleanly inside the 50 m geofence (~18 m away)
      const nextLat =
        remainingDeg < 0.0013
          ? targetLat + 0.00012
          : prov.latitude + dLat * 0.6
      const nextLng =
        remainingDeg < 0.0013
          ? targetLng + 0.00012
          : prov.longitude + dLng * 0.6

      const updateRes = await fetch(`/api/backend/api/v1/providers/${providerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: nextLat, longitude: nextLng }),
      })
      if (!updateRes.ok) throw new Error('Failed to update GPS location')
      toast.success(
        remainingDeg < 0.0013
          ? 'Entered 50 m arrival zone! Arrival verified.'
          : 'Moved closer to customer (live GPS updated)'
      )
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to move')
    } finally {
      setMoving(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      onClick={handleStep}
      disabled={moving}
    >
      <Navigation className="w-4 h-4 mr-2" />
      {moving ? 'Updating GPS...' : 'Simulate Drive Step Closer'}
    </Button>
  )
}

export function MechanicQuoteForm({
  requestId,
  existingAmount,
  existingNotes,
}: {
  requestId: number
  existingAmount?: number | null
  existingNotes?: string | null
}) {
  const [amount, setAmount] = useState(existingAmount ? String(existingAmount) : '')
  const [notes, setNotes] = useState(existingNotes || '')
  const [submitting, setSubmitting] = useState(false)
  const router = useRouter()

  const handleQuote = async (e: React.FormEvent) => {
    e.preventDefault()
    const num = parseFloat(amount)
    if (!Number.isFinite(num) || num <= 0) {
      toast.error('Please enter a valid positive quote amount.')
      return
    }
    setSubmitting(true)
    const res = await submitMechanicQuote(requestId, num, notes)
    setSubmitting(false)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success(`Quote of ₹${Math.round(num)} sent to customer!`)
    router.refresh()
  }

  return (
    <form
      onSubmit={handleQuote}
      className="w-full space-y-2 p-3 rounded-xl border bg-zinc-50 dark:bg-zinc-900/60"
    >
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium">
        <span className="flex items-center gap-1">
          <IndianRupee className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          Service Quote (Escrow Protected)
        </span>
        {existingAmount != null && (
          <span className="text-muted-foreground">Current: ₹{Math.round(existingAmount)}</span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <Input
          type="number"
          min={50}
          step="10"
          placeholder="Amount ₹"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="h-10 sm:h-9 w-full sm:w-28"
          required
        />
        <Input
          type="text"
          placeholder="Parts/service note (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="h-10 sm:h-9 w-full sm:flex-1"
        />
        <Button type="submit" size="sm" className="h-10 sm:h-9 w-full sm:w-auto shrink-0" disabled={submitting}>
          {submitting ? 'Sending...' : existingAmount != null ? 'Update Quote' : 'Send Quote'}
        </Button>
      </div>
    </form>
  )
}
