import { PublicPageLayout } from '@/components/shared/PublicPageLayout'

const sections = [
  {
    title: '1. Platform Role & Scope of Service',
    body: 'RescueRoad operates a geo-intelligent dispatch and escrow coordination platform connecting drivers experiencing roadside breakdowns with independent verified workshops, mechanics, battery specialists, fuel suppliers, and towing operators. Actual mechanical repair and recovery transport are performed by independent third-party service partners.',
  },
  {
    title: '2. Accounts, Eligibility & Permanent Role Separation',
    body: 'Users must be at least 18 years old and provide truthful contact details and accurate vehicle registration numbers. Each account is permanently assigned a Customer or Mechanic role upon registration to protect platform integrity. Administrative oversight is strictly restricted to authorized RescueRoad operations credentials.',
  },
  {
    title: '3. Live, Offline Dead-Zone & SMS Dispatch Requests',
    body: 'When online, RescueRoad evaluates live proximity, traffic, weather conditions, and partner reliability within 50 km. When signal is unavailable, your device may show locally cached partners within 100 km (marking listings older than 24 hours as unconfirmed) and store your request locally for automatic dispatch once internet reconnects, or generate an SMS fallback command. Offline auto-sync depends on cellular reconnection or manual SMS transmission by the user.',
  },
  {
    title: '4. Fair-Price Quotes, 50 m Arrival & Escrow Payments',
    body: 'Mechanics must submit an itemized repair quote before chargeable work starts, which RescueRoad screens against typical regional pricing. Once you approve and authorize payment protection, funds remain held in escrow until GPS telemetry confirms the mechanic arrived within 50 meters of your pin and you confirm completion—or unless a dispute is raised.',
  },
  {
    title: '5. Cancellations & Billing Dispute Resolution',
    body: 'You may cancel a request without platform penalty while it remains Pending, Searching, or Assigned prior to mechanic arrival. If an overcharge, incomplete repair, or service mismatch occurs before final capture, raise a dispute directly on your tracking page. Authorized platform Administrators review dispute logs and either release escrowed payment or issue a customer refund.',
  },
  {
    title: '6. Ratings & Authentic Reviews',
    body: 'Only customers whose service request has been Completed may submit a 1-to-5-star rating and review. Submitting fake reviews, harassing service partners, or submitting intentionally false emergency pins is grounds for permanent account suspension.',
  },
  {
    title: '7. Road Safety & Life-Threatening Emergencies',
    body: 'RescueRoad is not a substitute for police, fire, or emergency medical services. In severe collisions, vehicle fires, or injuries, immediately dial local emergency authorities (112 in India) and move safely off active traffic lanes before requesting roadside support.',
  },
  {
    title: '8. Governing Law & Jurisdiction',
    body: 'These Terms of Service are governed by the laws of India, including the Digital Personal Data Protection Act, 2023. Unresolved disputes fall under the exclusive jurisdiction of competent courts in New Delhi / Noida, India.',
  },
]

export default function TermsOfServicePage() {
  return (
    <PublicPageLayout>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pt-4 sm:pt-6 break-words">
        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Legal Documentation
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Terms of Service</h1>
          <p className="text-sm text-muted-foreground">
            Effective Date: December 26, 2026 • RescueRoad Technologies
          </p>
        </header>

        <p className="text-sm text-muted-foreground leading-relaxed">
          By registering an account, caching regional data, submitting an emergency request, or approving a service quote on RescueRoad, you agree to these Terms of Service. Please review every section carefully.
        </p>

        <div className="space-y-7">
          {sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h2 className="text-xl font-bold">{section.title}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{section.body}</p>
            </section>
          ))}
        </div>
      </article>
    </PublicPageLayout>
  )
}
