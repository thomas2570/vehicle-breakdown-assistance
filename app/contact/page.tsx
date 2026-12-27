'use client'

import { useState } from 'react'
import { PublicPageLayout } from '@/components/shared/PublicPageLayout'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { PhoneCall, Mail, Clock, MapPin, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    toast.success('Thank you! Your inquiry has been received by our support team.')
  }

  return (
    <PublicPageLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
        <section className="text-center max-w-2xl mx-auto space-y-4 pt-4 sm:pt-6">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-primary/10 text-primary">
            Get in Touch
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight">
            We&apos;re Here 24/7
          </h1>
          <p className="text-sm sm:text-base md:text-lg text-muted-foreground">
            Whether you need urgent roadside support, want to onboard your workshop, or have a billing question, our team is ready to help.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2 space-y-4 min-w-0">
            <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
              <CardContent className="pt-6 space-y-5 text-sm">
                <div className="flex items-start gap-3">
                  <PhoneCall className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">24/7 Emergency Helpline</p>
                    <p className="text-muted-foreground">+91 1800-120-7372 (Toll-Free)</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div className="min-w-0 break-words">
                    <p className="font-semibold">Support &amp; Partnerships</p>
                    <p className="text-muted-foreground break-all">support@rescueroad.in</p>
                    <p className="text-muted-foreground break-all">partners@rescueroad.in</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Operating Hours</p>
                    <p className="text-muted-foreground">Dispatch: 24 hours, 7 days a week</p>
                    <p className="text-muted-foreground">Business Desk: Mon–Sat, 9 AM – 7 PM IST</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Operations Hub</p>
                    <p className="text-muted-foreground">
                      Sector 62, Noida / Delhi NCR, India
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="lg:col-span-3 bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 min-w-0">
            <CardHeader>
              <CardTitle>Send Us a Message</CardTitle>
              <CardDescription>
                Fill out the form below and our team will respond within 1 business day.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {submitted ? (
                <div className="py-10 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto" />
                  <h3 className="text-lg font-bold">Message Received</h3>
                  <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                    Thank you for contacting RescueRoad. A support specialist will reach out to your email shortly.
                  </p>
                  <Button variant="outline" onClick={() => setSubmitted(false)}>
                    Send Another Inquiry
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Full Name</Label>
                      <Input id="name" required placeholder="Rahul Sharma" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email Address</Label>
                      <Input id="email" type="email" required placeholder="rahul@example.com" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="topic">Inquiry Topic</Label>
                    <select
                      id="topic"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm"
                    >
                      <option>Customer Roadside Support</option>
                      <option>Mechanic / Garage Partnership</option>
                      <option>Fleet &amp; Enterprise Plan</option>
                      <option>Billing or Refund Query</option>
                      <option>General Feedback</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="message">Message</Label>
                    <Textarea
                      id="message"
                      required
                      rows={4}
                      placeholder="How can we help you?"
                      className="resize-none"
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Submit Inquiry
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </PublicPageLayout>
  )
}
