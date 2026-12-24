import Link from 'next/link'
import { PublicPageLayout } from '@/components/shared/PublicPageLayout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Compass,
  ShieldCheck,
  Cpu,
  Users,
  ArrowRight,
  MapPin,
  Route,
  Sliders,
  Car,
  Wrench,
  Building2,
  CheckCircle2,
} from 'lucide-react'

const pillars = [
  {
    icon: MapPin,
    step: '01',
    title: 'PostGIS Spatial Radius Matching',
    desc: 'Traditional roadside assistance relies on static phone directories and guesswork. RescueRoad converts every breakdown pin and partner garage into geographic coordinates and queries available specialists within a 50 km radius in milliseconds.',
  },
  {
    icon: Sliders,
    step: '02',
    title: 'Explainable Distance + Rating Ranking',
    desc: 'Every candidate mechanic is matched by required specialty (engine, tyre, battery, fuel delivery, towing, EV charging) and scored using a transparent 60% proximity + 40% verified rating formula so help arrives fast and reliably.',
  },
  {
    icon: Route,
    step: '03',
    title: 'Real-Time Telemetry & Milestone Accountability',
    desc: 'From the moment a ticket moves from Searching to Assigned, En Route, Arrived, In Progress, and Completed, both driver and mechanic share live GPS telemetry, road route ETA, and direct phone access.',
  },
]

const values = [
  {
    icon: ShieldCheck,
    title: 'Safety & Accountability First',
    desc: 'Breakdowns happen late at night, in harsh weather, and on unfamiliar highways. Verified provider details, live map tracking, and transparent communication protect every driver.',
  },
  {
    icon: Compass,
    title: 'Sub-15-Minute Dispatch Urgency',
    desc: 'Every unnecessary step costs stranded motorists valuable time. Our one-tap vehicle selection and auto-GPS matching minimize friction when every minute matters.',
  },
  {
    icon: Users,
    title: 'Empowering Local Mechanics',
    desc: 'Independent garages and mobile technicians are the backbone of roadside recovery. We give local experts modern dispatch tooling without heavy marketing overhead.',
  },
  {
    icon: Cpu,
    title: 'Engineering Built for Reliability',
    desc: 'Powered by a modular Next.js frontend and a FastAPI + PostgreSQL/PostGIS backend architecture designed for resilience, clean APIs, and future road-intelligence scaling.',
  },
]

const audiences = [
  {
    icon: Car,
    title: 'Everyday Drivers & Families',
    points: [
      'Register multiple family cars or two-wheelers once',
      'Instant emergency dispatch with zero forced monthly fees',
      'Live mechanic tracking, ETA, and direct call support',
    ],
  },
  {
    icon: Wrench,
    title: 'Independent Mechanics & Garages',
    points: [
      'Go Online/Offline anytime with one availability toggle',
      'Receive nearby breakdown jobs matched to your specialty',
      'Broadcast live GPS and manage every job stage cleanly',
    ],
  },
  {
    icon: Building2,
    title: 'Commercial & Fleet Operators',
    points: [
      'Centralized platform visibility across active breakdowns',
      'Consistent SLA monitoring and global job tracking',
      'Scalable partner network across urban & highway corridors',
    ],
  },
]

export default function AboutPage() {
  return (
    <PublicPageLayout>
      <div className="max-w-6xl mx-auto px-6 sm:px-8 space-y-20">
        {/* Hero */}
        <section className="max-w-3xl mx-auto text-center space-y-5 pt-6">
          <span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary">
            About RescueRoad
          </span>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
            Turning Roadside Emergencies Into Predictable, Fast Rescues
          </h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            RescueRoad is a geo-intelligent roadside assistance platform built to make getting help on the road as clear and dependable as ordering a cab—connecting stranded motorists with verified local mechanics in real time.
          </p>
        </section>

        {/* Story & Problem Statement */}
        <section className="grid lg:grid-cols-12 gap-8 items-center rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 md:p-12">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
              Why We Built RescueRoad
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Every day, thousands of drivers experience flat tyres, dead batteries, empty fuel tanks, or sudden engine faults far from familiar neighborhoods. Most are forced to search random phone numbers, explain landmarks over poor calls, and wait hours without knowing if help is actually on the way.
            </p>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Meanwhile, skilled local mechanics and towing operators only a few kilometers away have no real-time visibility into nearby breakdowns. RescueRoad solves both sides of that gap with precision spatial matching, live GPS tracking, and clear milestone workflows.
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            {[
              { value: '15 min', label: 'Target Dispatch ETA' },
              { value: '50 km', label: 'PostGIS Search Radius' },
              { value: '7+', label: 'Specialist Categories' },
              { value: '24/7', label: 'Live Telemetry Ready' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-center"
              >
                <div className="text-2xl sm:text-3xl font-extrabold text-primary">
                  {stat.value}
                </div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground mt-1.5">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Geo-Intelligent Architecture */}
        <section className="space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              How Our Technology Works
            </span>
            <h2 className="text-3xl font-bold tracking-tight mt-2">
              Precision Dispatch Under the Hood
            </h2>
            <p className="text-muted-foreground mt-2 text-sm sm:text-base">
              Built on spatial databases, transparent scoring, and live route tracking.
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
                      STEP {pillar.step}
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
              The standards that guide our product, engineering, and partner ecosystem.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {values.map((val) => (
              <Card
                key={val.title}
                className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              >
                <CardHeader className="flex flex-row items-center gap-3 pb-2">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <val.icon className="w-5 h-5" />
                  </div>
                  <CardTitle className="text-lg">{val.title}</CardTitle>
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
            <h2 className="text-3xl font-bold tracking-tight">Built for Every Side of the Road</h2>
            <p className="text-muted-foreground mt-2">
              Dedicated portals for drivers, mechanics, and fleet operations.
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
        <section className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl md:text-3xl font-bold">
              Drive with confidence or grow your garage with RescueRoad
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Create an account in under a minute as a vehicle owner or join our verified roadside partner network.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link href="/register">
              <Button size="lg" className="rounded-full px-7">
                Request Help <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link href="/register?role=mechanic">
              <Button size="lg" variant="outline" className="rounded-full px-7">
                Join as Mechanic
              </Button>
            </Link>
          </div>
        </section>
      </div>
    </PublicPageLayout>
  )
}
