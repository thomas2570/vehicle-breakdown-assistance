'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import DynamicMap, { type MapMarker } from '@/components/realtime/DynamicMap'
import type { Provider } from '@/lib/api/types'
import {
  CheckCircle2,
  Clock,
  MapPin,
  Search,
  Star,
  Trash2,
  Wrench,
} from 'lucide-react'

type StatusFilter = 'all' | 'online' | 'offline'

export function AdminMechanicsClient({
  providers: initialProviders,
}: {
  providers: Provider[]
}) {
  const router = useRouter()
  const [providers, setProviders] = useState<Provider[]>(initialProviders)
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  const stats = useMemo(() => {
    const online = providers.filter((p) => p.is_available).length
    const offline = providers.length - online
    const totalJobs = providers.reduce((sum, p) => sum + (p.completed_jobs ?? 0), 0)
    const rated = providers.filter((p) => (p.rating || 0) > 0)
    const avgRating =
      rated.length > 0
        ? Number((rated.reduce((s, p) => s + p.rating, 0) / rated.length).toFixed(2))
        : 0
    return { total: providers.length, online, offline, totalJobs, avgRating }
  }, [providers])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return providers.filter((p) => {
      if (filter === 'online' && !p.is_available) return false
      if (filter === 'offline' && p.is_available) return false
      if (!q) return true
      return (
        p.business_name.toLowerCase().includes(q) ||
        p.contact_name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.service_type.toLowerCase().includes(q)
      )
    })
  }, [providers, filter, query])

  const markers = useMemo<MapMarker[]>(() => {
    return filtered.map((p) => ({
      id: `admin-mech-${p.id}`,
      position: [p.latitude, p.longitude],
      title: p.business_name,
      popup: `${p.is_available ? 'ONLINE' : 'OFFLINE'} • ${p.service_type.replace(/_/g, ' ')} • ${p.phone}`,
      variant: p.is_available ? 'mechanic' : 'breakdown',
    }))
  }, [filtered])

  const mapCenter: [number, number] =
    markers.length > 0 ? markers[0].position : [28.6139, 77.209]

  const toggleAvailability = async (provider: Provider) => {
    setBusyId(provider.id)
    try {
      const nextStatus = !provider.is_available
      const res = await fetch(
        `/api/backend/api/v1/providers/${provider.id}/availability`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_available: nextStatus }),
        },
      )
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        toast.error(err.detail || 'Could not update workshop availability.')
        return
      }
      const updated = (await res.json()) as Provider
      setProviders((prev) => prev.map((p) => (p.id === provider.id ? updated : p)))
      toast.success(
        `${provider.business_name} is now ${nextStatus ? 'ONLINE' : 'OFFLINE'}.`,
      )
      router.refresh()
    } catch {
      toast.error('Network error toggling availability.')
    } finally {
      setBusyId(null)
    }
  }

  const deleteProvider = async (provider: Provider) => {
    setBusyId(provider.id)
    try {
      const res = await fetch(`/api/backend/api/v1/providers/${provider.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        toast.error(err.detail || 'Could not delete workshop.')
        return
      }
      setProviders((prev) => prev.filter((p) => p.id !== provider.id))
      setConfirmDeleteId(null)
      toast.success(`Deleted ${provider.business_name}.`)
      router.refresh()
    } catch {
      toast.error('Network error deleting workshop.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Workshops</CardTitle>
            <Wrench className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-xs text-muted-foreground mt-1">Registered service shops</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Online Fleet</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{stats.online}</div>
            <p className="text-xs text-muted-foreground mt-1">Available for dispatch</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Offline Fleet</CardTitle>
            <Clock className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{stats.offline}</div>
            <p className="text-xs text-muted-foreground mt-1">Paused / inactive</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Fleet Rating</CardTitle>
            <Star className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.avgRating > 0 ? `${stats.avgRating} ★` : 'New Fleet'}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.totalJobs} completed rescues
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-600" />
            Live Mechanic Fleet Map
          </CardTitle>
          <CardDescription>
            Green markers show active online workshops; red markers indicate offline workshops.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="w-full h-[240px] sm:h-[300px] rounded-xl overflow-hidden border">
            <DynamicMap
              center={mapCenter}
              zoom={11}
              interactive={true}
              markers={markers}
              fitBoundsToMarkers={markers.length > 1}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <CardTitle>Registered Providers</CardTitle>
            <CardDescription>
              Search workshops, verify ratings, toggle availability, or remove inactive shops.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search mechanics..."
              className="pl-8 h-9 md:h-8"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'all', label: `All (${stats.total})` },
                { key: 'online', label: `Online (${stats.online})` },
                { key: 'offline', label: `Offline (${stats.offline})` },
              ] as { key: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filter === tab.key
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-muted-foreground sm:hidden">
            Swipe sideways to view all columns →
          </p>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business Name</TableHead>
                <TableHead>Contact Info</TableHead>
                <TableHead>Specialty &amp; Rating</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Availability</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length > 0 ? (
                filtered.map((provider) => {
                  const isBusy = busyId === provider.id
                  const isConfirming = confirmDeleteId === provider.id
                  return (
                    <TableRow key={provider.id}>
                      <TableCell className="font-medium">
                        {provider.business_name}
                        <div className="text-xs text-muted-foreground">
                          Added {new Date(provider.created_at).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{provider.contact_name}</div>
                        <div className="text-xs text-muted-foreground">{provider.phone}</div>
                      </TableCell>
                      <TableCell className="text-xs space-y-1">
                        <div className="font-medium">
                          {provider.service_type.replace(/_/g, ' ')}
                        </div>
                        <div className="text-muted-foreground">
                          {provider.rating > 0 ? `★ ${provider.rating.toFixed(1)}` : 'New'} •{' '}
                          {provider.completed_jobs ?? 0} jobs
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {provider.latitude.toFixed(3)}, {provider.longitude.toFixed(3)}
                      </TableCell>
                      <TableCell>
                        <div
                          className={`flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-full w-fit ${
                            provider.is_available
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                          }`}
                        >
                          {provider.is_available ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {provider.is_available ? 'ONLINE' : 'OFFLINE'}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => toggleAvailability(provider)}
                          >
                            {provider.is_available ? 'Set Offline' : 'Set Online'}
                          </Button>
                          {isConfirming ? (
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={isBusy}
                                onClick={() => deleteProvider(provider)}
                              >
                                Confirm
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(provider.id)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              title={`Delete ${provider.business_name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                    No matching providers found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
