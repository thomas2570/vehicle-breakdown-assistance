'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { BackendUser, UserRole } from '@/lib/api/types'
import { Search, ShieldCheck, Trash2, UserCheck, Users, Wrench } from 'lucide-react'

type RoleFilter = 'all' | 'customer' | 'mechanic' | 'admin'

export function AdminUsersTable({
  users: initialUsers,
  currentUserId,
}: {
  users: BackendUser[]
  currentUserId: number
}) {
  const router = useRouter()
  const [users, setUsers] = useState<BackendUser[]>(initialUsers)
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  const counts = useMemo(() => {
    const customers = users.filter((u) => (u.role || 'customer').toLowerCase() === 'customer').length
    const mechanics = users.filter((u) => (u.role || '').toLowerCase() === 'mechanic').length
    const admins = users.filter((u) => (u.role || '').toLowerCase() === 'admin').length
    return { total: users.length, customers, mechanics, admins }
  }, [users])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return users.filter((u) => {
      const role = (u.role || 'customer').toLowerCase()
      if (roleFilter !== 'all' && role !== roleFilter) return false
      if (!q) return true
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      )
    })
  }, [users, roleFilter, query])

  const handleRoleChange = async (userId: number, nextRole: UserRole) => {
    setBusyId(userId)
    try {
      const res = await fetch(`/api/backend/api/v1/admin/users/${userId}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        toast.error(err.detail || 'Could not update role.')
        return
      }
      const updated = (await res.json()) as BackendUser
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)))
      toast.success(`Updated ${updated.full_name}'s role to ${nextRole}.`)
      router.refresh()
    } catch {
      toast.error('Network error updating user role.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteUser = async (userId: number, fullName: string) => {
    setBusyId(userId)
    try {
      const res = await fetch(`/api/backend/api/v1/admin/users/${userId}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string }
        toast.error(err.detail || 'Could not delete user.')
        return
      }
      setUsers((prev) => prev.filter((u) => u.id !== userId))
      setConfirmDeleteId(null)
      toast.success(`Deleted account for ${fullName}.`)
      router.refresh()
    } catch {
      toast.error('Network error deleting user.')
    } finally {
      setBusyId(null)
    }
  }

  const roleBadgeClass = (role: string) => {
    const r = (role || 'customer').toLowerCase()
    if (r === 'mechanic') {
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
    }
    if (r === 'admin') {
      return 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
    }
    return 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{counts.total}</div>
            <p className="text-xs text-muted-foreground mt-1">All registered accounts</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Customers</CardTitle>
            <UserCheck className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{counts.customers}</div>
            <p className="text-xs text-muted-foreground mt-1">Drivers using platform</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Mechanics</CardTitle>
            <Wrench className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{counts.mechanics}</div>
            <p className="text-xs text-muted-foreground mt-1">Service partner accounts</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Admins</CardTitle>
            <ShieldCheck className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">{counts.admins}</div>
            <p className="text-xs text-muted-foreground mt-1">Platform operators</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <CardTitle>All Registered Accounts</CardTitle>
            <CardDescription>
              Filter by account role, search users, update permissions, or remove inactive accounts.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search users..."
              className="pl-8 h-9 md:h-8"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'all', label: `All (${counts.total})` },
                { key: 'customer', label: `Customers (${counts.customers})` },
                { key: 'mechanic', label: `Mechanics (${counts.mechanics})` },
                { key: 'admin', label: `Admins (${counts.admins})` },
              ] as { key: RoleFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRoleFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  roleFilter === tab.key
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
                <TableHead>ID</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length > 0 ? (
                filtered.map((user) => {
                  const isSelf = user.id === currentUserId
                  const isBusy = busyId === user.id
                  const isConfirming = confirmDeleteId === user.id
                  return (
                    <TableRow key={user.id}>
                      <TableCell className="font-mono text-xs">#{user.id}</TableCell>
                      <TableCell className="font-medium">
                        {user.full_name}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            You
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize ${roleBadgeClass(
                            user.role,
                          )}`}
                        >
                          {(user.role || 'customer').toLowerCase()}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {user.email}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {user.phone}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {user.created_at
                          ? new Date(user.created_at).toLocaleDateString()
                          : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        {isSelf || (user.role || '').toLowerCase() === 'admin' ? (
                          <span className="text-xs text-muted-foreground">Protected</span>
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <select
                              aria-label={`Change role for ${user.full_name}`}
                              value={(user.role || 'customer').toLowerCase()}
                              disabled={isBusy}
                              onChange={(e) =>
                                handleRoleChange(user.id, e.target.value as UserRole)
                              }
                              className="h-9 md:h-8 rounded-md border bg-background px-2 text-sm md:text-xs"
                            >
                              <option value="customer">Customer</option>
                              <option value="mechanic">Mechanic</option>
                            </select>

                            {isConfirming ? (
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={isBusy}
                                  className="h-8 px-2 text-xs"
                                  onClick={() => handleDeleteUser(user.id, user.full_name)}
                                >
                                  Confirm
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={isBusy}
                                  className="h-8 px-2 text-xs"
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
                                onClick={() => setConfirmDeleteId(user.id)}
                                className="h-8 px-2 text-red-600 hover:text-red-700 hover:bg-red-50"
                                title={`Delete ${user.full_name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-muted-foreground">
                    No matching users found.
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
