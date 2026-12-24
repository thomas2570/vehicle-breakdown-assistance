'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  acceptRequest,
  rejectRequest,
  updateRequestStatus,
} from '@/app/mechanic/dashboard/actions'
import { toast } from 'sonner'
import { ArrowRight, CheckCircle2, Navigation, XCircle } from 'lucide-react'

export function AcceptJobButton({
  requestId,
  providerId,
}: {
  requestId: number
  providerId: number
}) {
  const [isLoading, setIsLoading] = useState(false)

  const handleAccept = async () => {
    setIsLoading(true)
    const result = await acceptRequest(requestId, providerId)
    if (result.error) {
      toast.error('Failed to accept job: ' + result.error)
    } else {
      toast.success('Job accepted! You are marked En Route.')
    }
    setIsLoading(false)
  }

  return (
    <Button
      className="flex-1 text-base h-11 bg-green-600 hover:bg-green-700 text-white"
      onClick={handleAccept}
      disabled={isLoading}
    >
      {isLoading ? 'Accepting...' : 'Accept Job'}
    </Button>
  )
}

export function RejectJobButton({ requestId }: { requestId: number }) {
  const [isLoading, setIsLoading] = useState(false)

  const handleReject = async () => {
    setIsLoading(true)
    const result = await rejectRequest(requestId)
    if (result.error) {
      toast.error('Failed to reject job: ' + result.error)
    } else {
      toast.info('Job declined and returned to search pool.')
    }
    setIsLoading(false)
  }

  return (
    <Button
      variant="outline"
      className="h-11 text-red-600 border-red-200 hover:bg-red-50"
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

  const handleUpdate = async () => {
    setIsLoading(true)
    const result = await updateRequestStatus(requestId, status)
    if (result.error) {
      toast.error('Failed to update status: ' + result.error)
    } else {
      toast.success('Status updated to ' + label)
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

  const handleStep = async () => {
    setMoving(true)
    try {
      const provRes = await fetch(`/api/backend/api/v1/providers/${providerId}`, {
        cache: 'no-store',
      })
      if (!provRes.ok) throw new Error('Could not read provider coordinates')
      const prov = await provRes.json()
      const nextLat = prov.latitude + (targetLat - prov.latitude) * 0.25
      const nextLng = prov.longitude + (targetLng - prov.longitude) * 0.25

      const updateRes = await fetch(`/api/backend/api/v1/providers/${providerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: nextLat, longitude: nextLng }),
      })
      if (!updateRes.ok) throw new Error('Failed to update GPS location')
      toast.success('Moved closer to customer (live GPS updated)')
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
