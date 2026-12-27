import { PublicPageLayout } from '@/components/shared/PublicPageLayout'

const sections = [
  {
    title: '1. Information We Collect',
    body: [
      'Account & Identity Data: When you create a Driver (Customer) or Workshop Partner (Mechanic) account, we collect your full name, email address, phone number, assigned permanent account role, and a securely salted password hash.',
      'Vehicle Garage Data: Vehicle category, manufacturer (make), model, and registration number you register in My Vehicles so dispatched technicians carry compatible tools and spare components.',
      'Location & Environmental Context: We collect GPS coordinates only when you request emergency roadside assistance, place a pin on the dispatch map, or actively toggle a workshop Online. When online, coarse coordinates are also used to determine live local weather (clear, rain, fog) and road category for accurate arrival times.',
      'Quote, Escrow & Feedback Records: Submitted service quotes, authorization/escrow status transitions, 50-meter arrival verification measurements, dispute reasons, and verified post-service star ratings and reviews.',
    ],
  },
  {
    title: '2. Local Offline Caching & Dead-Zone Storage',
    body: [
      'To preserve emergency continuity when mobile signal drops, your browser securely stores a temporary snapshot of your saved vehicles and nearby online service providers within a 100 km radius.',
      'If cached workshop listings exceed 24 hours without an internet refresh, the interface warns you that live workshop availability is unconfirmed.',
      'When you submit a breakdown request offline, your request payload and tamper-verification checksum stay stored locally on your device until connectivity resumes, are transmitted in chronological order, and are automatically cleared from local device storage once confirmed by the server.',
    ],
  },
  {
    title: '3. How We Use Your Data',
    body: [
      'Smart Proximity Matching: Identifying qualified mechanics within 50 km online (or 100 km offline cache) using corridor distance, traffic, weather conditions, and verified partner reliability.',
      'Arrival Verification & Fair Pricing: Confirming mechanic physical presence within 50 meters of the breakdown pin and checking repair quotes against regional norms to prevent overcharging.',
      'Account Isolation & Safety: Enforcing strict portal boundaries separating Customers, Mechanics, and authorized Platform Administration.',
    ],
  },
  {
    title: '4. Data Sharing & Strict Role Confidentiality',
    body: [
      'During an active breakdown request, your name, phone number, vehicle information, and breakdown GPS coordinates are shared strictly with the assigned mechanic or recovery workshop so they can locate and assist you.',
      'When you copy and transmit an Offline SMS Command over your mobile carrier network during a data blackout, standard telecom carrier messaging logs apply.',
      'We never sell, rent, or monetize personal contact details, vehicle records, or GPS locations to third-party data brokers or advertisers.',
    ],
  },
  {
    title: '5. Security, DPDP Act 2023 Retention & 30-Day Anonymization',
    body: [
      'All passwords are encrypted using strong bcrypt hashing, and web sessions rely on signed HTTP-only cookies. Live tracking operates solely while a service ticket is active or a mechanic chooses Online status.',
      'In alignment with India’s Digital Personal Data Protection Act, 2023 (DPDP Act 2023), closed (Completed or Cancelled) breakdown records older than 30 days are eligible for privacy anonymization: incident notes are cleared and precise pickup coordinates are coarsened to city-region precision while keeping aggregate platform statistics intact.',
    ],
  },
  {
    title: '6. Your Rights & Contact',
    body: [
      'You may add, manage, or delete your saved vehicles, cancel pending requests, revoke browser GPS permissions at any time, or contact platform support for account closure or data erasure.',
      'For privacy inquiries, grievance redressal, or DPDP data requests, contact our Data Protection Desk at privacy@rescueroad.in.',
    ],
  },
]

export default function PrivacyPolicyPage() {
  return (
    <PublicPageLayout>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pt-4 sm:pt-6 break-words">
        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            DPDP Act 2023 Compliant • Legal Documentation
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground">
            Effective Date: December 26, 2026 • RescueRoad Technologies
          </p>
        </header>

        <p className="text-sm text-muted-foreground leading-relaxed">
          RescueRoad Technologies (&quot;RescueRoad&quot;, &quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) is committed to transparent, minimal data collection and strict location privacy under India&apos;s Digital Personal Data Protection Act, 2023 (DPDP Act 2023). This Privacy Policy explains how personal, vehicle, offline-cached, payment escrow, and GPS data are handled across our web platform and APIs.
        </p>

        <div className="space-y-8">
          {sections.map((section) => (
            <section key={section.title} className="space-y-3">
              <h2 className="text-xl font-bold">{section.title}</h2>
              <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed list-disc pl-5">
                {section.body.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </article>
    </PublicPageLayout>
  )
}
