import Link from 'next/link'
import Image from 'next/image'
import { Mail, Globe, MessageSquare } from 'lucide-react'

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 pt-12 md:pt-16 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <Image
                src="/logo.png"
                alt="RescueRoad Logo"
                width={32}
                height={32}
                className="rounded-lg object-contain"
              />
              <span className="font-bold text-lg tracking-tight">RescueRoad</span>
            </Link>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
              On-demand geo-intelligent roadside assistance connecting stranded drivers with verified local mechanics in minutes.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <Link
                href="/about"
                aria-label="About RescueRoad"
                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-muted-foreground hover:text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
              >
                <Globe className="w-4 h-4" />
              </Link>
              <a
                href="mailto:support@rescueroad.in"
                aria-label="Email RescueRoad Support"
                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-muted-foreground hover:text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
              >
                <Mail className="w-4 h-4" />
              </a>
              <Link
                href="/contact"
                aria-label="Contact RescueRoad"
                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-muted-foreground hover:text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* 3 Evenly Balanced Link Columns */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6 sm:gap-8">
            <div className="space-y-4">
              <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                Product
              </h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <Link href="/features" className="hover:text-foreground transition-colors">
                    Features
                  </Link>
                </li>
                <li>
                  <Link href="/#how-it-works" className="hover:text-foreground transition-colors">
                    How it Works
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-foreground transition-colors">
                    Pricing &amp; Offers
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                Company
              </h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <Link href="/about" className="hover:text-foreground transition-colors">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link
                    href="/register?role=mechanic"
                    className="hover:text-foreground transition-colors"
                  >
                    Become a Mechanic
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-foreground transition-colors">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                Legal
              </h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <Link href="/privacy" className="hover:text-foreground transition-colors">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-foreground transition-colors">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/mechanic-terms" className="hover:text-foreground transition-colors">
                    Mechanic Terms
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="border-t border-zinc-200 dark:border-zinc-800 mt-10 sm:mt-12 pt-6 sm:pt-8 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-center sm:text-left text-xs sm:text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} RescueRoad Technologies. All rights reserved.</p>
          <span>24/7 Roadside Assistance Platform</span>
        </div>
      </div>
    </footer>
  )
}
