'use client'

import { motion } from 'framer-motion'
import { Header } from '@/components/shared/Header'
import { Footer } from '@/components/shared/Footer'
import { LiveDispatchShowcase } from '@/components/landing/LiveDispatchShowcase'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  MapPin,
  Clock,
  Wrench,
  Shield,
  ArrowRight,
  Star,
  Car,
  PhoneCall,
  BatteryCharging,
  Fuel,
  Truck,
  Zap,
  CheckCircle2,
  Compass,
  Route,
  Sliders,
  WifiOff,
  ShieldCheck,
} from 'lucide-react'
import Link from 'next/link'

const fadeIn = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45 },
}

const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.08,
    },
  },
}

const services = [
  { icon: Wrench, title: 'Engine & Mechanical', desc: 'On-spot breakdown diagnostics & quick repairs' },
  { icon: Car, title: 'Flat Tyre & Puncture', desc: 'Tube/tubeless repair or spare wheel swap' },
  { icon: BatteryCharging, title: 'Dead Battery', desc: '12V/24V jumpstarts & alternator check' },
  { icon: Fuel, title: 'Fuel Delivery', desc: 'Emergency petrol or diesel at your GPS pin' },
  { icon: Truck, title: 'Flatbed Towing', desc: 'Safe vehicle recovery to the nearest service bay' },
  { icon: Zap, title: 'EV Emergency Boost', desc: 'Portable charging to reach the nearest station' },
]

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950 font-sans selection:bg-primary/30 overflow-x-clip">
      <Header />

      <main>
        {/* HERO SECTION */}
        <section className="relative pt-[calc(6.5rem+env(safe-area-inset-top))] pb-14 sm:pt-32 md:pt-36 md:pb-24 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-500/10 via-background to-background" />
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
            <motion.div
              initial="initial"
              animate="animate"
              variants={staggerContainer}
              className="max-w-3xl mx-auto space-y-5 sm:space-y-6"
            >
              <motion.div
                variants={fadeIn}
                className="inline-flex max-w-full items-center justify-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] sm:text-sm font-medium shadow-xs leading-snug text-center"
              >
                <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>24/7 Smart Roadside Dispatch • Works Even in Low-Signal Zones</span>
              </motion.div>

              <motion.h1
                variants={fadeIn}
                className="text-[1.95rem] min-[380px]:text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-zinc-900 dark:text-white leading-[1.12]"
              >
                Stuck on the road? <br className="hidden sm:block" />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-zinc-900 via-blue-600 to-emerald-600 dark:from-white dark:via-blue-400 dark:to-emerald-400">
                  Help is already on the map.
                </span>
              </motion.h1>

              <motion.p
                variants={fadeIn}
                className="text-sm sm:text-base md:text-lg text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed"
              >
                On-demand breakdown assistance with weather- and traffic-aware dispatch, live street-map tracking, fair upfront quotes, and protected payment release—with zero mandatory subscriptions.
              </motion.p>

              <motion.div
                variants={fadeIn}
                className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-3.5 pt-2 max-w-md sm:max-w-none mx-auto"
              >
                <Link href="/register" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto h-12 px-6 sm:px-7 text-sm sm:text-base rounded-full shadow-md hover:shadow-lg transition-all"
                  >
                    Request Emergency Help <ArrowRight className="ml-2 w-4 h-4 shrink-0" />
                  </Button>
                </Link>
                <Link href="/register?role=mechanic" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full sm:w-auto h-12 px-6 sm:px-7 text-sm sm:text-base rounded-full bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm"
                  >
                    Join as a Mechanic
                  </Button>
                </Link>
              </motion.div>

              <motion.div
                variants={fadeIn}
                className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-2 text-xs sm:text-sm text-muted-foreground"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> ₹0 Platform Fee on 1st Rescue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> 100 km Offline Highway Cache
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> 50 m Arrival &amp; Escrow Shield
                </span>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* PLATFORM METRICS STRIP */}
        <section className="py-8 sm:py-10 border-y border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 md:divide-x md:divide-zinc-200 dark:md:divide-zinc-800">
              {[
                { label: 'Live Dispatch Radius', value: '50 km' },
                { label: 'Offline Dead-Zone Cache', value: '100 km' },
                { label: 'On-Site Arrival Check', value: 'Within 50 m' },
                { label: 'Mandatory Subscription', value: '₹0' },
              ].map((stat, i) => (
                <div key={i} className="text-center px-1 sm:px-2">
                  <h4 className="text-xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white mb-1">
                    {stat.value}
                  </h4>
                  <p className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider leading-snug">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SUPPORTED SERVICES STRIP */}
        <section className="py-14 md:py-20 bg-white dark:bg-zinc-950 border-b border-zinc-200/70 dark:border-zinc-800/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-8 sm:mb-10">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Instant Specialist Matching
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
                  Every Breakdown Covered
                </h2>
              </div>
              <Link
                href="/features"
                className="text-sm font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
              >
                Explore all capabilities <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid gap-3.5 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
                <div
                  key={service.title}
                  className="p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 hover:bg-white dark:hover:bg-zinc-900 transition-colors flex items-start gap-3.5 sm:gap-4"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <service.icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-base leading-snug">{service.title}</h3>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                      {service.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="py-14 md:py-20 bg-zinc-50 dark:bg-zinc-900">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Simple 3-Step Rescue
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold mt-2 mb-3">
                Get back on the road in 3 simple steps
              </h2>
              <p className="text-zinc-600 dark:text-zinc-400 text-sm sm:text-base">
                Engineered for real highways—whether you have 5G signal or lose connectivity in a remote dead zone.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-5 sm:gap-6">
              {[
                {
                  icon: MapPin,
                  title: '1. Pin Location & Vehicle',
                  desc: 'Select your vehicle from your guided Make & Model garage, choose the issue, and confirm your live GPS or interactive map pin.',
                },
                {
                  icon: Clock,
                  title: '2. Smart Road & Weather Match',
                  desc: 'RescueRoad automatically detects city congestion, highway speed, and rain or fog delays to rank verified mechanics nearby—and keeps an offline 100 km backup ready.',
                },
                {
                  icon: ShieldCheck,
                  title: '3. Track, Verify & Pay Safely',
                  desc: 'Track your mechanic’s live approach, review a fair-price quote before work starts, verify arrival within 50 m, and release payment only after repair.',
                },
              ].map((step, i) => (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.12 }}
                  key={i}
                  className={i === 2 ? 'sm:col-span-2 md:col-span-1' : undefined}
                >
                  <Card className="border border-zinc-200/80 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 h-full">
                    <CardContent className="pt-6 sm:pt-7 text-center px-5 sm:px-6 pb-6 sm:pb-7 space-y-3">
                      <div className="mx-auto w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mb-3">
                        <step.icon className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold">{step.title}</h3>
                      <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
                        {step.desc}
                      </p>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* FEATURES SECTION WITH LIVE DISPATCH SHOWCASE */}
        <section id="features" className="py-14 md:py-20 bg-white dark:bg-zinc-950">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-6 sm:space-y-7 min-w-0">
                <div className="space-y-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Built for Real Emergencies
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-bold leading-tight">
                    Everything you need when stranded on the road
                  </h2>
                  <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
                    From automatic road and weather sensing to offline queuing and escrow-protected quotes, RescueRoad replaces anxious waiting with total clarity.
                  </p>
                </div>

                <div className="space-y-4 sm:space-y-5">
                  {[
                    {
                      icon: MapPin,
                      title: 'Weather & Traffic-Aware ETA',
                      desc: 'Matches you based on actual driving corridor times across city streets, expressways, and remote roads—not just straight-line distance.',
                    },
                    {
                      icon: WifiOff,
                      title: 'Offline Dead-Zone Queue & SMS Backup',
                      desc: 'View previously saved workshops up to 100 km offline, queue requests to auto-dispatch on reconnection, or copy a 1-tap emergency SMS.',
                    },
                    {
                      icon: Shield,
                      title: 'Fair-Price Guard & Protected Escrow',
                      desc: 'Quotes are checked against regional repair rates before work begins, confirmed by 50 m arrival verification and dispute protection.',
                    },
                    {
                      icon: PhoneCall,
                      title: 'Live Map Tracking, Call & Garage Profiles',
                      desc: 'Store all your cars, bikes, and trucks in one garage, watch live mechanic movement, and call directly in one tap.',
                    },
                  ].map((feature, i) => (
                    <div key={i} className="flex gap-3.5">
                      <div className="shrink-0 mt-0.5">
                        <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                          <feature.icon className="w-5 h-5" />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-base font-semibold mb-0.5">{feature.title}</h4>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          {feature.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 w-full min-w-0">
                <LiveDispatchShowcase />
              </div>
            </div>
          </div>
        </section>

        {/* ABOUT RESCUEROAD SECTION */}
        <section className="py-14 md:py-20 bg-zinc-50 dark:bg-zinc-900 border-y border-zinc-200 dark:border-zinc-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-6 space-y-5 min-w-0">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  <Compass className="w-4 h-4 shrink-0" /> About RescueRoad
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
                  Engineered to eliminate roadside helplessness and billing guesswork
                </h2>
                <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
                  RescueRoad was created so no driver has to rely on blind directory calls, inflated highway towing charges, or dead mobile apps when a vehicle breaks down away from home. We unite smart dispatch, offline resilience, transparent escrow, and verified local workshops in one trustworthy platform.
                </p>
                <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
                  <Link href="/about" className="w-full sm:w-auto">
                    <Button className="w-full sm:w-auto rounded-full px-6">
                      Read Full Story <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                  </Link>
                  <Link href="/pricing" className="w-full sm:w-auto">
                    <Button variant="outline" className="w-full sm:w-auto rounded-full px-6 bg-white dark:bg-zinc-950">
                      Pricing &amp; Offers
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6 grid sm:grid-cols-2 gap-3.5 sm:gap-4 min-w-0">
                {[
                  {
                    icon: WifiOff,
                    title: '50 km Live & 100 km Offline',
                    desc: 'Live radar nearby plus regional offline caching for highway dead zones.',
                  },
                  {
                    icon: Sliders,
                    title: 'Reliability-Weighted Dispatch',
                    desc: 'Balances arrival time, live road weather, and verified service ratings.',
                  },
                  {
                    icon: Route,
                    title: '50 m Arrival & Escrow',
                    desc: 'Confirms on-site arrival and protects every quote until repair completion.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'DPDP Act 2023 Privacy',
                    desc: 'Active-only GPS tracking and 30-day closed route anonymization.',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2"
                  >
                    <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                      <item.icon className="w-4 h-4" />
                    </div>
                    <h3 className="font-semibold text-sm">{item.title}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* TESTIMONIALS */}
        <section id="testimonials" className="py-14 md:py-20 bg-white dark:bg-zinc-950">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-xl mx-auto mb-10 sm:mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold mb-3">
                Trusted by drivers &amp; local workshops
              </h2>
              <p className="text-muted-foreground text-sm sm:text-base">
                Real scenarios across city commutes, expressways, and verified service bays.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-5 sm:gap-6">
              {[
                {
                  name: 'Ananya Verma',
                  role: 'Daily Commuter • Noida',
                  review:
                    'My car battery died late evening near Sector 62. RescueRoad matched a mechanic within seconds and I approved his quote upfront before watching his live ETA.',
                },
                {
                  name: 'Rohan Malhotra',
                  role: 'Highway Traveler • Delhi-Jaipur NH48',
                  review:
                    'My signal kept dropping after a flat tyre outside town. Having cached local mechanics and automatic dispatch when 4G came back saved me hours.',
                },
                {
                  name: 'Vikram Singh',
                  role: 'Partner Mechanic • Singh Auto Care',
                  review:
                    'Verified jobs come straight to our workshop with exact vehicle model details and GPS pins—no wasted calls and clear escrow payments on completion.',
                },
              ].map((test, i) => (
                <Card
                  key={i}
                  className={`bg-zinc-50/70 dark:bg-zinc-900/60 text-left border-zinc-200 dark:border-zinc-800 flex flex-col justify-between ${
                    i === 2 ? 'sm:col-span-2 md:col-span-1' : ''
                  }`}
                >
                  <CardContent className="pt-5 sm:pt-6 pb-5 sm:pb-6 flex flex-col justify-between h-full gap-5 sm:gap-6">
                    <div>
                      <div className="flex gap-1 mb-3 text-amber-500">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star key={star} className="w-4 h-4 fill-current" />
                        ))}
                      </div>
                      <p className="text-zinc-600 dark:text-zinc-300 text-sm leading-relaxed">
                        &quot;{test.review}&quot;
                      </p>
                    </div>
                    <div className="flex items-center gap-3 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                      <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center font-bold text-sm text-primary shrink-0">
                        {test.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{test.name}</p>
                        <p className="text-xs text-muted-foreground break-words">{test.role}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* CTA SECTION */}
        <section className="py-14 md:py-20 bg-zinc-50 dark:bg-zinc-900 border-t border-zinc-200 dark:border-zinc-800">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
              Ready to hit the road with peace of mind?
            </h2>
            <p className="text-sm sm:text-base md:text-lg text-zinc-600 dark:text-zinc-400 mb-7 sm:mb-8">
              Register your vehicles once and carry smart breakdown protection—online or offline—everywhere you drive.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-3.5 max-w-md sm:max-w-none mx-auto">
              <Link href="/register" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto h-12 px-7 sm:px-8 text-sm sm:text-base rounded-full">
                  Get Started Now <ArrowRight className="w-4 h-4 ml-2 shrink-0" />
                </Button>
              </Link>
              <Link href="/pricing" className="w-full sm:w-auto">
                <Button size="lg" variant="outline" className="w-full sm:w-auto h-12 px-7 sm:px-8 text-sm sm:text-base rounded-full bg-white dark:bg-zinc-950">
                  View Pricing &amp; Offers
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
