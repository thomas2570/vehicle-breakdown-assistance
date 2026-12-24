import { PublicPageLayout } from '@/components/shared/PublicPageLayout'

const sections = [
  {
    title: '1. Platform Scope',
    body: 'RescueRoad operates a technology marketplace connecting motorists experiencing vehicle breakdowns with independent roadside mechanics, tyre technicians, battery specialists, and towing providers. RescueRoad facilitates geospatial matching, live tracking, and status updates; actual physical repair and towing services are performed by independent third-party service providers.',
  },
  {
    title: '2. Eligibility & Account Responsibilities',
    body: 'You must be at least 18 years old and provide accurate name, email, phone number, and vehicle registration details. You are responsible for maintaining the confidentiality of your login credentials and all activity conducted through your account.',
  },
  {
    title: '3. Breakdown Requests & Cancellations',
    body: 'Customers may cancel a breakdown request without platform penalty while the request is in Pending, Searching, Assigned, or En Route stages prior to mechanic arrival. Repeated fraudulent requests or abusive cancellations may result in account suspension.',
  },
  {
    title: '4. Service Fees & Estimates',
    body: 'Indicative base pricing covers callout and standard roadside diagnosis. Any spare parts, fuel, extra towing mileage beyond base distance, or major workshop repairs must be approved by the customer directly with the provider before work commences.',
  },
  {
    title: '5. Safety & Emergency Conduct',
    body: 'In the event of a severe road accident, fire, or medical emergency, drivers must immediately contact local emergency services (Police/Ambulance) before or alongside submitting a roadside request. Always move to a safe shoulder or well-lit area when waiting for assistance.',
  },
  {
    title: '6. Limitation of Liability',
    body: 'While RescueRoad verifies partner profiles and monitors live GPS telemetry, RescueRoad is not liable for indirect, incidental, or consequential vehicle damages arising from pre-existing mechanical faults or third-party repair workmanship, except where prohibited by applicable law.',
  },
  {
    title: '7. Governing Law & Disputes',
    body: 'These Terms of Service are governed by the laws of India. Any unresolved disputes shall be subject to the exclusive jurisdiction of competent courts in New Delhi, India.',
  },
]

export default function TermsOfServicePage() {
  return (
    <PublicPageLayout>
      <article className="max-w-3xl mx-auto px-6 sm:px-8 space-y-8 pt-6">
        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Legal Documentation
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight">Terms of Service</h1>
          <p className="text-sm text-muted-foreground">
            Effective Date: January 1, 2026 • RescueRoad Technologies
          </p>
        </header>

        <p className="text-sm text-muted-foreground leading-relaxed">
          By accessing or using the RescueRoad platform, you agree to be bound by these Terms of Service. Please read them carefully before requesting roadside assistance.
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
