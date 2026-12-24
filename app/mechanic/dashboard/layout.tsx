import { DashboardShell } from '@/components/dashboard/DashboardShell'

export default function MechanicDashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <DashboardShell role="mechanic">{children}</DashboardShell>
}
