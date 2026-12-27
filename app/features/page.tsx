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
  Car,
  ArrowRight,
  WifiOff,
  CloudSun,
  BadgeCheck,
  Lock,
} from 'lucide-react'

const coreCapabilities = [
  {
    icon: CloudSun,
    title: 'Road & Weather-Aware Matching',
    description:
      'Automatically detects whether you are on city streets, a high-speed motorway, or a remote corridor—plus clear, rain, or fog conditions—so arrival estimates reflect real driving conditions.',
  },
  {
    icon: Navigation,
    title: 'Live Mechanic Map & Real-Time Route',
    description:
      'See nearby online workshops within 50 km before booking, choose your preferred partner or auto-dispatch the top match, and watch their live street route move toward your pin.',
  },
  {
    icon: WifiOff,
    title: '100 km Offline Dead-Zone Resilience',
    description:
      'While connected, RescueRoad caches your vehicles and nearby mechanics up to 100 km. If mobile internet drops, save your SOS offline for automatic dispatch on reconnection or copy a 1-tap SMS.',
  },
  {
    icon: ShieldCheck,
    title: '50 m Arrival Verification & Escrow',
    description:
      'Quotes are reviewed against fair regional standards before approval. Mechanic arrival is checked within 50 meters of your pin, and escrowed payment is captured only once repairs succeed.',
  },
  {
    icon: BadgeCheck,
    title: 'Fair Reputation & Verified Reviews',
    description:
      'Only drivers on completed breakdowns can leave star ratings, rewarding consistently dependable mechanics while ensuring newly verified workshops get a fair opportunity nearby.',
  },
  {
    icon: Car,
    title: 'Guided Vehicle Garage & Locked Portals',
    description:
      'Select your exact vehicle category, manufacturer, and model in seconds. Strict account separation keeps customer, mechanic workshop, and administrator workspaces clean and secure.',
  },
]

const serviceCategories = [
  { icon: Wrench, title: 'Mechanical & Engine Repair', desc: 'On-spot diagnostics, overheating, electrical faults, and brake emergencies.' },
  { icon: Truck, title: 'Flatbed & Recovery Towing', desc: 'Safe vehicle recovery to your preferred workshop, dealership, or home.' },
  { icon: BatteryCharging, title: 'Battery & EV Assistance', desc: '12V/24V jumpstarts, battery checks, and portable EV emergency charging.' },
  { icon: Fuel, title: 'Tyre & Emergency Fuel', desc: 'Flat tyre repair, spare wheel swaps, and petrol or diesel delivery.' },
]

export default function FeaturesPage() {
  return (
    <PublicPageLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-16">
        <section className="text-center max-w-3xl mx-auto space-y-4 pt-4 sm:pt-6">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary">
            Platform Capabilities
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
            Built for Fast, Fair &amp; Resilient Roadside Rescue
          </h1>
          <p className="text-sm sm:text-base md:text-lg text-muted-foreground leading-relaxed">
            Every feature on RescueRoad is engineered to eliminate roadside delays—combining condition-aware dispatch, dead-zone offline fallback, and protected escrow billing.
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

        {/* Privacy Highlight Strip */}
        <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-5 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
          <div className="flex items-start gap-3.5 sm:gap-4 max-w-2xl min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-base sm:text-lg font-bold">
                DPDP Act 2023 Compliant Location Privacy
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                GPS is accessed only while requesting assistance or broadcasting workshop availability. Closed breakdown routes are scheduled for 30-day anonymization to safeguard driver privacy.
              </p>
            </div>
          </div>
          <Link href="/privacy" className="w-full sm:w-auto shrink-0">
            <Button variant="outline" className="w-full sm:w-auto bg-white dark:bg-zinc-950">
              Read Privacy Policy <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </Link>
        </section>

        <section className="space-y-6 sm:space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Supported Roadside Services</h2>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              Choose from 10 emergency categories matched directly to qualified specialists.
            </p>
          </div>
          <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {serviceCategories.map((cat) => (
              <Card key={cat.title} className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
                <CardContent className="pt-5 sm:pt-6 space-y-3">
                  <cat.icon className="w-7 h-7 text-primary" />
                  <h3 className="font-semibold text-base">{cat.title}</h3>
                  <p className="text-sm text-muted-foreground">{cat.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section className="rounded-2xl sm:rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 md:p-12 text-center space-y-5 sm:space-y-6">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <MapPin className="w-6 h-6" />
          </div>
          <h2 className="text-2xl md:text-3xl font-bold">Ready to experience smarter dispatch?</h2>
          <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto">
            Add your vehicle in under 60 seconds and keep real-time and offline roadside backup ready for every trip.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 max-w-md sm:max-w-none mx-auto">
            <Link href="/register" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto rounded-full px-8">
                Get Started <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link href="/pricing" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full sm:w-auto rounded-full px-8">
                View Pricing &amp; Offers
              </Button>
            </Link>
          </div>
        </section>
      </div>
    </PublicPageLayout>
  )
}
