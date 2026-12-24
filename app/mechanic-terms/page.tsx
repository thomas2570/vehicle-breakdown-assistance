import Link from 'next/link'
import { PublicPageLayout } from '@/components/shared/PublicPageLayout'
import { Button } from '@/components/ui/button'

const clauses = [
  {
    title: '1. Independent Partner Relationship',
    body: 'Mechanics, workshops, and towing operators registered on RescueRoad operate as independent contractors and business entities, not employees of RescueRoad. Partners retain sole control over their working hours, availability toggle, tools, and repair execution.',
  },
  {
    title: '2. Onboarding & Verification Standards',
    body: 'Partners must provide accurate business name, primary contact name, valid phone number, service specialty (Mechanic, Tyre Repair, Battery, Fuel Delivery, Towing, EV Charging, or Roadside Assistance), and valid shop/service coordinates. Providing misleading credentials or operating without required local licenses may lead to immediate removal.',
  },
  {
    title: '3. Availability & Live GPS Telemetry',
    body: 'When toggled Online or actively handling an En Route job, partners agree to broadcast accurate GPS coordinates so customers receive truthful arrival ETAs. Partners should toggle Offline when unable to accept dispatches to maintain platform response quality.',
  },
  {
    title: '4. Job Acceptance & Status Accuracy',
    body: 'Upon accepting an assigned breakdown request, partners must promptly proceed to the breakdown site and update job milestones accurately (En Route → Arrived → In Progress → Completed). Declining an assigned job returns it to the search pool for another nearby partner.',
  },
  {
    title: '5. Transparent Customer Quotes & Conduct',
    body: 'Partners must communicate all repair, spare part, or towing charges clearly before performing chargeable work. Harassment, off-platform price gouging, or unsafe roadside practices are strictly prohibited and result in permanent deactivation.',
  },
  {
    title: '6. Safety, Tools & Insurance',
    body: 'Partners are responsible for maintaining safe recovery vehicles, reflective roadside safety gear, calibrated diagnostic tools, and applicable commercial/liability insurance as required by local transport laws.',
  },
]

export default function MechanicTermsPage() {
  return (
    <PublicPageLayout>
      <article className="max-w-3xl mx-auto px-6 sm:px-8 space-y-8 pt-6">
        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Partner Agreement
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight">Mechanic Partner Terms</h1>
          <p className="text-sm text-muted-foreground">
            Effective Date: January 1, 2026 • RescueRoad Partner Network
          </p>
        </header>

        <p className="text-sm text-muted-foreground leading-relaxed">
          These Mechanic Partner Terms govern your participation as a roadside service provider on the RescueRoad platform. By registering a shop or accepting breakdown jobs, you agree to uphold the standards below.
        </p>

        <div className="space-y-7">
          {clauses.map((clause) => (
            <section key={clause.title} className="space-y-2">
              <h2 className="text-xl font-bold">{clause.title}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{clause.body}</p>
            </section>
          ))}
        </div>

        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Ready to join our verified roadside partner network?
          </p>
          <Link href="/register">
            <Button>Register as Mechanic Partner</Button>
          </Link>
        </div>
      </article>
    </PublicPageLayout>
  )
}
