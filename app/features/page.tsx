import Link from 'next/link'
import { PublicPageLayout } from '@/components/shared/PublicPageLayout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  MapPin,
  Navigation,
  ShieldCheck,
  Wrench,
  BatteryCharging,
  Fuel,
  Truck,
  Bell,
  Car,
  ArrowRight,
  Zap,
} from 'lucide-react'

const coreCapabilities = [
  {
    icon: MapPin,
    title: 'PostGIS Spatial Radius Matching',
    description:
      'Automatically discovers online service providers within your 50 km radius and ranks them using real geographic distance and customer rating.',
  },
  {
    icon: Navigation,
    title: 'Uber-Style Live GPS & Route ETA',
    description:
      'Watch your assigned mechanic move toward your breakdown location in real time with live road routing, distance updates, and accurate arrival ETAs.',
  },
  {
    icon: Zap,
    title: 'Smart Problem-to-Specialist Routing',
    description:
      'Whether it is an engine failure, flat tyre, dead battery, or EV drain, our dispatch engine routes your ticket directly to the right specialist.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified Roadside Partners',
    description:
      'Every workshop and mobile mechanic goes through identity, phone, and service verification before accepting live breakdown dispatches.',
  },
  {
    icon: Car,
    title: 'Multi-Vehicle Garage Profiles',
    description:
      'Store all your cars, bikes, or commercial vehicles with registration numbers so mechanics arrive prepared with the right tools.',
  },
  {
    icon: Bell,
    title: 'Live Dispatch & Status Alerts',
    description:
      'Instant notifications across every milestone: Request Submitted, Searching, Mechanic Assigned, En Route, Arrived, In Progress, and Completed.',
  },
]

const serviceCategories = [
  { icon: Wrench, title: 'Mechanical & Engine Repair', desc: 'On-spot diagnostics, overheating, belt & brake emergencies.' },
  { icon: Truck, title: 'Flatbed & Hook Towing', desc: 'Safe recovery towing to your preferred service center or home.' },
  { icon: BatteryCharging, title: 'Battery & EV Assistance', desc: 'Jumpstarts, battery replacement, and emergency EV mobile charging.' },
  { icon: Fuel, title: 'Emergency Fuel Delivery', desc: 'Petrol or diesel delivered directly to your stranded location.' },
]

export default function FeaturesPage() {
  return (
    <PublicPageLayout>
      <div className="max-w-6xl mx-auto px-6 sm:px-8 space-y-16">
        <section className="text-center max-w-3xl mx-auto space-y-4 pt-6">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary">
            Platform Capabilities
          </span>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight">
            Built for Fast, Predictable Roadside Rescue
          </h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            RescueRoad combines geospatial intelligence, live GPS telemetry, and a vetted network of local specialists to get drivers moving again without guesswork.
          </p>
        </section>

        <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {coreCapabilities.map((item) => (
            <Card key={item.title} className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
              <CardHeader>
                <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3">
                  <item.icon className="w-5 h-5" />
                </div>
                <CardTitle className="text-xl">{item.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm leading-relaxed">
                  {item.description}
                </CardDescription>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold tracking-tight">Supported Roadside Services</h2>
            <p className="text-muted-foreground mt-2">
              Every breakdown type is mapped automatically to qualified nearby providers.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {serviceCategories.map((cat) => (
              <Card key={cat.title} className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
                <CardContent className="pt-6 space-y-3">
                  <cat.icon className="w-7 h-7 text-primary" />
                  <h3 className="font-semibold text-base">{cat.title}</h3>
                  <p className="text-sm text-muted-foreground">{cat.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 md:p-12 text-center space-y-6">
          <h2 className="text-2xl md:text-3xl font-bold">Ready to experience instant dispatch?</h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            Register your vehicle in under 60 seconds and request emergency roadside assistance anytime.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/register">
              <Button size="lg" className="rounded-full px-8">
                Get Started <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link href="/pricing">
              <Button size="lg" variant="outline" className="rounded-full px-8">
                View Pricing &amp; Offers
              </Button>
            </Link>
          </div>
        </section>
      </div>
    </PublicPageLayout>
  )
}
