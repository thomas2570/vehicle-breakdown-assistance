import Link from 'next/link'
import { PublicPageLayout } from '@/components/shared/PublicPageLayout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Compass,
  ShieldCheck,
  Users,
  ArrowRight,
  Route,
  Sliders,
  Car,
  Wrench,
  Building2,
  CheckCircle2,
  WifiOff,
  Lock,
} from 'lucide-react'

const pillars = [
  {
    icon: Sliders,
    step: '01',
    title: 'Condition-Aware Proximity Dispatch',
    desc: 'A mechanic 2 km across a divided expressway barrier can take 25 minutes to turn around, while one 5 km behind arrives in 6. RescueRoad automatically reads local road environments (city, motorway, remote) and weather (clear, rain, fog) within a 50 km radius to pick the fastest verified partner.',
  },
  {
    icon: WifiOff,
    step: '02',
    title: 'Offline Highway Continuity & SMS Fallback',
    desc: 'Breakdowns often happen in weak 4G/5G pockets. RescueRoad saves verified nearby mechanics up to 100 km on your device while online, flags caches older than 24 hours, saves emergency submissions locally for automatic dispatch upon signal recovery, and generates a 1-tap offline SMS command.',
  },
  {
    icon: ShieldCheck,
    step: '03',
    title: '50 m Arrival Verification & Escrow Protection',
    desc: 'Before repairs begin, mechanic quotes are checked against fair regional rates for your approval. Once onsite proximity within 50 meters is verified, protected payment progresses smoothly from authorization through completion—backed by verified star ratings and dispute review.',
  },
]

const values = [
  {
    icon: ShieldCheck,
    title: 'Driver Safety & Fair Pricing First',
    desc: 'Breakdowns happen late at night, in heavy rain, and far from home. Transparent quotes, fair-price guardrails, 50 m arrival verification, and verified shop details protect every driver from surprise charges.',
  },
  {
    icon: Compass,
    title: 'Reliable Online or Off-Grid',
    desc: 'Most roadside apps turn blank the moment mobile internet drops. Our local cache and background sync guarantee your emergency help request is never lost in a highway dead zone.',
  },
  {
    icon: Users,
    title: 'Empowering Independent Local Mechanics',
    desc: 'Skilled independent workshops and recovery vans deserve fair visibility. Our balanced reliability ranking prevents new verified garages from being hidden while rewarding consistent service quality.',
  },
  {
    icon: Lock,
    title: 'Privacy by Design (DPDP Act 2023)',
    desc: 'GPS coordinates are tracked only during active emergencies or online availability, roles remain strictly separated, and closed breakdown routes are scheduled for 30-day anonymization.',
  },
]

const audiences = [
  {
    icon: Car,
    title: 'Everyday Drivers & Families',
    points: [
      'Guided Make & Model garage across cars, bikes, trucks, and EVs',
      'Weather-aware matching and 100 km offline cache safety net',
      'Upfront approved quotes with 50 m arrival & escrow protection',
    ],
  },
  {
    icon: Wrench,
    title: 'Verified Mechanics & Workshops',
    points: [
      'Permanent mechanic workspace with 1-tap Online/Offline control',
      'Automatic live GPS sharing while active or en route to a breakdown',
      'Clear job milestones, fair quotes, and earned verified star ratings',
    ],
  },
  {
    icon: Building2,
    title: 'Operations & Quality Oversight',
    points: [
      'Restricted administration hub tracking customers, mechanics, and live fleet maps',
      'Dedicated escrow dispute review (Release Payment or Refund)',
      'Automated 30-day route privacy cleanup & dispatch performance monitoring',
    ],
  },
]

export default function AboutPage() {
  return (
    <PublicPageLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14 sm:space-y-20">
        {/* Hero */}
        <section className="max-w-3xl mx-auto text-center space-y-4 sm:space-y-5 pt-4 sm:pt-6">
          <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary">
            About RescueRoad
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
            Turning Roadside Emergencies Into Predictable, Protected Rescues
          </h1>
          <p className="text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed">
            RescueRoad is a geo-intelligent roadside assistance platform built to make highway and city breakdowns calm, transparent, and resilient—even when mobile signal disappears.
          </p>
        </section>

        {/* Story & Problem Statement */}
        <section className="grid lg:grid-cols-12 gap-6 sm:gap-8 items-center rounded-2xl sm:rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-8 md:p-12">
          <div className="lg:col-span-7 space-y-4 min-w-0">
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
              Why We Built RescueRoad
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Every day, drivers face sudden punctures, dead batteries, fuel exhaustion, or mechanical failures on busy flyovers, divided expressways, and remote roads. Traditional help relies on frantic phone calls, landmark guesswork, blind ETAs, and unverified roadside fees.
            </p>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Meanwhile, qualified local workshops just kilometers away never see nearby emergencies in time. RescueRoad closes this gap end to end—combining live road-and-weather-smart dispatch, 100 km offline dead-zone caching, SMS emergency fallback, and escrow-protected quotes under one roof.
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-3 sm:gap-4 min-w-0">
            {[
              { value: '50 km', label: 'Live Smart Radius' },
              { value: '100 km', label: 'Offline Cache Coverage' },
              { value: '50 m', label: 'Verified Arrival Radius' },
              { value: '30 Days', label: 'Privacy Route Retention' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="p-3.5 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-center"
              >
                <div className="text-xl sm:text-3xl font-extrabold text-primary">
                  {stat.value}
                </div>
                <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-muted-foreground mt-1.5 leading-snug">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Three Pillars */}
        <section className="space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Built End to End
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2">
              Three Pillars Behind Every Rescue
            </h2>
            <p className="text-muted-foreground mt-2 text-sm sm:text-base">
              Designed for Indian urban bottlenecks, expressways, and low-connectivity stretches alike.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {pillars.map((pillar) => (
              <Card
                key={pillar.title}
                className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              >
                <CardHeader>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                      <pillar.icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-mono font-bold text-muted-foreground">
                      PILLAR {pillar.step}
                    </span>
                  </div>
                  <CardTitle className="text-xl">{pillar.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-relaxed">
                    {pillar.desc}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Core Values */}
        <section className="space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold tracking-tight">Our Core Principles</h2>
            <p className="text-muted-foreground mt-2">
              The standards shaping our platform, privacy controls, and workshop ecosystem.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {values.map((val) => (
              <Card
                key={val.title}
                className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              >
                <CardHeader className="flex flex-row items-center gap-3 pb-2 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <val.icon className="w-5 h-5" />
                  </div>
                  <CardTitle className="text-base sm:text-lg leading-snug min-w-0">{val.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground leading-relaxed">{val.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Who We Serve */}
        <section className="space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold tracking-tight">Role-Isolated Portals for Everyone</h2>
            <p className="text-muted-foreground mt-2">
              Strict, dedicated experiences for motorists, workshops, and platform administration.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {audiences.map((aud) => (
              <Card
                key={aud.title}
                className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              >
                <CardHeader>
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-2">
                    <aud.icon className="w-5 h-5" />
                  </div>
                  <CardTitle className="text-lg">{aud.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2.5 text-sm text-muted-foreground">
                    {aud.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Dual CTA */}
        <section className="rounded-2xl sm:rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 md:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl min-w-0">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-bold flex items-start sm:items-center gap-2">
              <Route className="w-6 h-6 text-primary shrink-0 mt-0.5 sm:mt-0" />
              <span>Drive with confidence or grow your garage</span>
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Create your account in under a minute as a driver or verified mechanic partner, or explore platform policies anytime.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto shrink-0">
            <Link href="/register" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto rounded-full px-7">
                Request Help <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link href="/register?role=mechanic" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full sm:w-auto rounded-full px-7">
                Join as Mechanic
              </Button>
            </Link>
          </div>
        </section>
      </div>
    </PublicPageLayout>
  )
}
