import Link from 'next/link'
import { PublicPageLayout } from '@/components/shared/PublicPageLayout'
import { Button } from '@/components/ui/button'

const clauses = [
  {
    title: '1. Independent Contractor & Dedicated Partner Account',
    body: 'Mechanics, workshops, mobile technicians, and towing operators on RescueRoad operate as independent businesses, not employees of RescueRoad. Mechanic accounts are permanently locked to the partner workspace and retain full autonomy over workshop hours via the Online/Offline toggle.',
  },
  {
    title: '2. Onboarding Verification & Accurate Workshop Coordinates',
    body: 'Partners must maintain truthful business names, contact names, active phone numbers, authentic service categories (Mechanic, Tyre Repair, Battery, Fuel Delivery, Towing, EV Charging, or Roadside Assistance), and accurate shop coordinates. Misleading listings may be paused offline or permanently removed by Platform Administration.',
  },
  {
    title: '3. Availability Discipline & Live GPS Broadcasting',
    body: 'While Online or assigned to an active rescue, partners agree to transmit accurate real-time GPS coordinates so customers receive dependable arrival ETAs. Partners must toggle Offline when unable to respond promptly to dispatches.',
  },
  {
    title: '4. 50-Meter Arrival Verification & Honest Milestones',
    body: 'Partners must accept or decline incoming breakdown assignments promptly and follow accurate milestones (En Route → Arrived → In Progress → Completed). Arrival confirmation uses 50-meter GPS proximity verification at the customer’s breakdown pin; spoofing coordinates or falsely triggering arrival status is strictly prohibited.',
  },
  {
    title: '5. Fair-Price Quotes, Escrow Workflow & Dispute Compliance',
    body: 'Before performing repair work, partners must issue an itemized quote through the platform. Quotes exceeding fair regional thresholds by abnormal margins are automatically rejected. Payment stays protected in escrow upon customer authorization and is released once verified arrival and repair completion occur. If a dispute is raised, RescueRoad Administrators review service telemetry and quote logs to release funds or refund the customer.',
  },
  {
    title: '6. Reputation Integrity & Roadside Safety Gear',
    body: 'Partner trust scores reflect verified completion ratings over time—creating an even playing field for newly verified shops while rewarding sustained reliability. Soliciting fake ratings, demanding off-platform cash surges, or operating without safe towing/safety equipment results in immediate account termination.',
  },
]

export default function MechanicTermsPage() {
  return (
    <PublicPageLayout>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pt-4 sm:pt-6 break-words">
        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Partner Agreement
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Mechanic Partner Terms</h1>
          <p className="text-sm text-muted-foreground">
            Effective Date: December 26, 2026 • RescueRoad Partner Network
          </p>
        </header>

        <p className="text-sm text-muted-foreground leading-relaxed">
          These Mechanic Partner Terms govern your participation as a roadside repair or recovery service provider on RescueRoad. By toggling Online or accepting breakdown dispatches, you agree to abide by these operational, pricing, and safety standards.
        </p>

        <div className="space-y-7">
          {clauses.map((clause) => (
            <section key={clause.title} className="space-y-2">
              <h2 className="text-xl font-bold">{clause.title}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{clause.body}</p>
            </section>
          ))}
        </div>

        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Ready to join our verified roadside partner network?
          </p>
          <Link href="/register?role=mechanic" className="w-full sm:w-auto shrink-0">
            <Button className="w-full sm:w-auto">Register as Mechanic Partner</Button>
          </Link>
        </div>
      </article>
    </PublicPageLayout>
  )
}
