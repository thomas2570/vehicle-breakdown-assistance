import { PublicPageLayout } from '@/components/shared/PublicPageLayout'

const sections = [
  {
    title: '1. Information We Collect',
    body: [
      'Account Information: When you register on RescueRoad, we collect your full name, email address, phone number, and an encrypted password hash.',
      'Vehicle Information: Details you add to your garage such as vehicle make, model, vehicle type, and registration number to help mechanics diagnose and prepare for your breakdown.',
      'Location Data: When you request roadside assistance or toggle availability as a service provider, we collect real-time GPS latitude and longitude coordinates solely to match nearby mechanics and display live arrival tracking.',
    ],
  },
  {
    title: '2. How We Use Your Data',
    body: [
      'To dispatch the nearest qualified mechanic using geospatial distance and service-type matching.',
      'To provide real-time status updates, route visualization, and estimated time of arrival (ETA) between the customer and assigned service provider.',
      'To verify service provider identities, prevent fraud, maintain service history, and improve platform reliability.',
    ],
  },
  {
    title: '3. Data Sharing & Disclosure',
    body: [
      'During an active breakdown request, your name, phone number, vehicle details, and breakdown GPS coordinates are shared strictly with the assigned mechanic/provider so they can reach and assist you.',
      'We do not sell, rent, or trade your personal information or location history to third-party advertisers.',
      'We may disclose information when required by applicable law, court order, or emergency safety authorities.',
    ],
  },
  {
    title: '4. Data Security & Retention',
    body: [
      'Passwords are stored using strong industry-standard bcrypt hashing, and authenticated sessions are protected with signed JWT tokens transmitted over secure HTTP-only cookies.',
      'We retain account and service records only as long as your account remains active or as required for legal, tax, and dispute-resolution purposes.',
    ],
  },
  {
    title: '5. Your Rights & Contact',
    body: [
      'You may update your vehicle and shop details, revoke browser GPS permissions at any time, or request deletion of your account data.',
      'For privacy inquiries or data deletion requests, contact our Data Protection Officer at privacy@rescueroad.in.',
    ],
  },
]

export default function PrivacyPolicyPage() {
  return (
    <PublicPageLayout>
      <article className="max-w-3xl mx-auto px-6 sm:px-8 space-y-8 pt-6">
        <header className="space-y-3 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Legal Documentation
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground">
            Effective Date: January 1, 2026 • RescueRoad Technologies
          </p>
        </header>

        <p className="text-sm text-muted-foreground leading-relaxed">
          RescueRoad (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) is committed to safeguarding your privacy. This Privacy Policy explains how we collect, use, disclose, and protect personal and location data across our web application and APIs.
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
