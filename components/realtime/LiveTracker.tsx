'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Clock, CheckCircle2, Navigation, AlertTriangle, Truck, Search } from 'lucide-react'
import type { BreakdownRequest, BreakdownStatus } from '@/lib/api/types'

export function LiveTracker({
  initialRequest,
}: {
  initialRequest: BreakdownRequest
}) {
  const [status, setStatus] = useState<BreakdownStatus>(initialRequest.status)
  const [providerName, setProviderName] = useState<string | null | undefined>(
    initialRequest.provider_name
  )
  const router = useRouter()

  useEffect(() => {
    if (status === 'COMPLETED' || status === 'CANCELLED') return

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/backend/api/v1/breakdowns/${initialRequest.id}`, {
          cache: 'no-store',
        })
        if (!res.ok) return
        const updated: BreakdownRequest = await res.json()

        if (updated.provider_name && updated.provider_name !== providerName) {
          setProviderName(updated.provider_name)
        }

        if (updated.status !== status) {
          setStatus(updated.status)

          switch (updated.status) {
            case 'SEARCHING':
              toast.info('Searching for nearby service providers...')
              break
            case 'PROVIDER_ASSIGNED':
              toast.success('A mechanic has been assigned to your request!')
              break
            case 'PROVIDER_EN_ROUTE':
              toast.info('Your mechanic is on the way!')
              break
            case 'ARRIVED':
              toast.info('Your mechanic has arrived at your location!')
              break
            case 'IN_PROGRESS':
              toast.info('Mechanic has started working on your vehicle.')
              break
            case 'COMPLETED':
              toast.success('Request resolved successfully!')
              break
            case 'CANCELLED':
              toast.error('This request has been cancelled.')
              break
          }

          router.refresh()
        }
      } catch {
        // Ignore transient polling error
      }
    }, 4000)

    return () => clearInterval(interval)
  }, [initialRequest.id, status, providerName, router])

  const getStatusDisplay = () => {
    switch (status) {
      case 'PENDING':
        return {
          icon: <Clock className="w-12 h-12 text-amber-500 animate-pulse" />,
          title: 'Request Submitted',
          desc: 'Preparing to match you with nearby roadside assistance.',
          color:
            'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/10',
        }
      case 'SEARCHING':
        return {
          icon: <Search className="w-12 h-12 text-amber-500 animate-pulse" />,
          title: 'Searching for nearby mechanics...',
          desc: 'Please wait while we connect you with the closest available service provider.',
          color:
            'border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/10',
        }
      case 'PROVIDER_ASSIGNED':
        return {
          icon: <CheckCircle2 className="w-12 h-12 text-blue-500" />,
          title: 'Mechanic Assigned!',
          desc: `${providerName || 'A service provider'} has been assigned and is reviewing your request.`,
          color:
            'border-blue-200 bg-blue-50 dark:border-blue-900/50 dark:bg-blue-900/10',
        }
      case 'PROVIDER_EN_ROUTE':
        return {
          icon: <Truck className="w-12 h-12 text-blue-500 animate-bounce" />,
          title: 'Mechanic is En Route!',
          desc: `${providerName || 'Your mechanic'} is on the way. Please stay with your vehicle.`,
          color:
            'border-blue-200 bg-blue-50 dark:border-blue-900/50 dark:bg-blue-900/10',
        }
      case 'ARRIVED':
        return {
          icon: <Navigation className="w-12 h-12 text-indigo-500" />,
          title: 'Mechanic Has Arrived',
          desc: `${providerName || 'Your mechanic'} is at your location.`,
          color:
            'border-indigo-200 bg-indigo-50 dark:border-indigo-900/50 dark:bg-indigo-900/10',
        }
      case 'IN_PROGRESS':
        return {
          icon: <Navigation className="w-12 h-12 text-purple-500" />,
          title: 'Service in Progress',
          desc: 'The mechanic is currently working on your vehicle.',
          color:
            'border-purple-200 bg-purple-50 dark:border-purple-900/50 dark:bg-purple-900/10',
        }
      case 'COMPLETED':
        return {
          icon: <CheckCircle2 className="w-12 h-12 text-green-500" />,
          title: 'Request Resolved',
          desc: 'Your vehicle has been serviced. Safe travels!',
          color:
            'border-green-200 bg-green-50 dark:border-green-900/50 dark:bg-green-900/10',
        }
      case 'CANCELLED':
        return {
          icon: <AlertTriangle className="w-12 h-12 text-red-500" />,
          title: 'Request Cancelled',
          desc: 'This service request was cancelled.',
          color: 'border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-900/10',
        }
    }
  }

  const display = getStatusDisplay()

  return (
    <Card className={`overflow-hidden transition-colors duration-500 ${display.color}`}>
      <CardContent className="p-5 sm:p-8 flex flex-col items-center text-center">
        <div className="mb-5 sm:mb-6 p-3.5 sm:p-4 bg-white/50 dark:bg-black/20 rounded-full shadow-sm">
          {display.icon}
        </div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-2">{display.title}</h2>
        <p className="text-muted-foreground max-w-md">{display.desc}</p>

        <div className="mt-8 flex items-center justify-center gap-2 text-sm font-medium">
          <span className="relative flex h-3 w-3">
            {status !== 'COMPLETED' && status !== 'CANCELLED' && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            )}
            <span
              className={`relative inline-flex rounded-full h-3 w-3 ${
                status === 'COMPLETED' || status === 'CANCELLED'
                  ? 'bg-zinc-400'
                  : 'bg-primary'
              }`}
            ></span>
          </span>
          {status === 'COMPLETED' || status === 'CANCELLED'
            ? 'Session Closed'
            : 'Live Polling Active'}
        </div>
      </CardContent>
    </Card>
  )
}
