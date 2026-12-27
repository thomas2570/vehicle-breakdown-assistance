import Link from 'next/link'
import { PublicPageLayout } from '@/components/shared/PublicPageLayout'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Check, Sparkles, ShieldCheck, Truck, ArrowRight } from 'lucide-react'

const plans = [
  {
    name: 'Pay-As-You-Go',
    badge: 'Zero Subscription',
    price: '₹0',
    period: '/ month',
    description: 'Ideal for everyday drivers. Pay only when a verified mechanic helps you.',
    features: [
      'Free account & guided vehicle garage profiles',
      'Live road & weather-smart nearby matching (50 km)',
      '100 km offline dead-zone cache & SMS emergency fallback',
      'Fair-price quote screening & 50 m arrival protection',
      'Protected 4-stage escrow release after service completion',
    ],
    cta: 'Create Free Account',
    href: '/register',
    highlighted: false,
  },
  {
    name: 'RescueRoad Plus',
    badge: 'Most Popular',
    price: '₹499',
    period: '/ year',
    description: 'Priority dispatch and towing discounts for frequent travelers and highway commuters.',
    features: [
      'Everything in Pay-As-You-Go',
      'Zero platform dispatch fee on all rescues',
      '2 complimentary battery jumpstarts or tyre swaps per year',
      '20% savings on flatbed towing up to 50 km',
      'Priority support desk during dispute reviews',
    ],
    cta: 'Get Started with Plus',
    href: '/register',
    highlighted: true,
  },
  {
    name: 'Fleet & Commercial',
    badge: 'Teams & Logistics',
    price: 'Custom',
    period: 'per fleet',
    description: 'Centralized breakdown monitoring, escrow billing, and priority coverage for fleets.',
    features: [
      'Multi-vehicle commercial fleet tracking',
      'Priority highway and regional corridor matching',
      'Consolidated monthly GST invoicing',
      'Extended corridor coverage up to 100 km',
      'Dedicated escalation and settlement support',
    ],
    cta: 'Contact Sales',
    href: '/contact',
    highlighted: false,
  },
]

const standardRates = [
  { service: 'Flat Tyre / Puncture Repair', price: 'From ₹299', note: 'Includes on-site plug/tube repair or spare wheel swap' },
  { service: 'Battery Jumpstart', price: 'From ₹399', note: '12V/24V jumpstart & basic alternator voltage check' },
  { service: 'Emergency Fuel Delivery', price: '₹199 + Fuel', note: 'Up to 5L petrol or diesel delivered to your GPS pin' },
  { service: 'On-Spot Engine / Electrical Check', price: 'From ₹499', note: 'Diagnostic scan & minor roadside fix by certified mechanic' },
  { service: 'EV Mobile Emergency Charge', price: 'From ₹799', note: 'Portable boost charge to reach nearest fast charger' },
  { service: 'Flatbed / Recovery Towing', price: 'From ₹1,299', note: 'Base hookup + per-km transparent quote approved upfront' },
]

const activeOffers = [
  {
    tag: 'WELCOME OFFER',
    title: '₹0 Platform Fee on Your First Rescue',
    desc: 'New motorists pay zero RescueRoad platform fee on their first emergency request — only the approved mechanic quote.',
  },
  {
    tag: 'ESCROW SHIELD',
    title: 'Fair-Price Quote Protection Included',
    desc: 'Every mechanic repair quote is checked against regional averages, and funds remain protected until verified arrival and repair completion.',
  },
  {
    tag: 'MECHANIC PARTNER OFFER',
    title: '0% Commission for First 30 Days',
    desc: 'Workshops and independent mechanics joining RescueRoad keep 100% of verified earnings during their first month.',
  },
]

export default function PricingPage() {
  return (
    <PublicPageLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-16">
        <section className="text-center max-w-3xl mx-auto space-y-4 pt-4 sm:pt-6">
          <span className="inline-flex max-w-full items-center gap-1.5 px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary leading-snug">
            <Sparkles className="w-3.5 h-3.5 shrink-0" /> Transparent Pricing &amp; Escrow Protection
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
            Clear Quotes Approved Before Repairs Begin
          </h1>
          <p className="text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed">
            No surprise surge fees or arbitrary highway towing bills. Review itemized base rates upfront, approve quotes with fair-price protection, and release payment only after repair completion.
          </p>
        </section>

        {/* Offers Banner */}
        <section className="space-y-6">
          <h2 className="text-2xl font-bold tracking-tight text-center">Included Protections &amp; Offers</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {activeOffers.map((offer) => (
              <Card
                key={offer.title}
                className="border-primary/20 bg-gradient-to-br from-primary/5 via-white to-white dark:from-primary/10 dark:via-zinc-900 dark:to-zinc-900"
              >
                <CardHeader className="pb-2">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-primary">
                    {offer.tag}
                  </span>
                  <CardTitle className="text-lg mt-1">{offer.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground leading-relaxed">{offer.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Plans */}
        <section className="grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => (
            <Card
              key={plan.name}
              className={`flex flex-col bg-white dark:bg-zinc-900 ${
                plan.highlighted
                  ? 'border-primary shadow-xl ring-2 ring-primary/15'
                  : 'border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-xl">{plan.name}</CardTitle>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 whitespace-nowrap">
                    {plan.badge}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-baseline gap-1">
                  <span className="text-3xl sm:text-4xl font-extrabold">{plan.price}</span>
                  <span className="text-sm text-muted-foreground">{plan.period}</span>
                </div>
                <CardDescription className="pt-2">{plan.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                <ul className="space-y-3 text-sm">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter>
                <Link href={plan.href} className="w-full">
                  <Button
                    className="w-full"
                    variant={plan.highlighted ? 'default' : 'outline'}
                  >
                    {plan.cta} <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Link>
              </CardFooter>
            </Card>
          ))}
        </section>

        {/* Transparent Service Rate Card */}
        <section className="space-y-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-bold">Standard Pay-Per-Rescue Guide</h2>
            <p className="text-muted-foreground mt-2 text-sm">
              Indicative base callout &amp; labor rates across major cities. Quotes significantly exceeding regional norms are automatically flagged, and extra spare parts require your explicit authorization.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {standardRates.map((item) => (
              <div
                key={item.service}
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4 p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              >
                <div className="space-y-1 min-w-0">
                  <h3 className="font-semibold flex items-center gap-2 text-sm sm:text-base">
                    <Truck className="w-4 h-4 text-primary shrink-0" />
                    <span>{item.service}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">{item.note}</p>
                </div>
                <span className="font-bold text-sm whitespace-nowrap text-primary self-start pl-6 sm:pl-0">
                  {item.price}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <ShieldCheck className="w-7 h-7 sm:w-8 sm:h-8 text-green-600 shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0">
              <p className="font-semibold text-sm sm:text-base">Escrow Release &amp; Dispute Protection Guarantee</p>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Cancel penalty-free during Pending/Searching stages, or flag a billing dispute anytime before release for platform Admin resolution.
              </p>
            </div>
          </div>
          <Link href="/register" className="w-full sm:w-auto shrink-0">
            <Button className="w-full sm:w-auto">Request Assistance</Button>
          </Link>
        </section>
      </div>
    </PublicPageLayout>
  )
}
