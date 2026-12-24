import { Header } from '@/components/shared/Header'
import { Footer } from '@/components/shared/Footer'

export function PublicPageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 font-sans selection:bg-primary/30">
      <Header />
      <main className="flex-1 pt-24 pb-20">{children}</main>
      <Footer />
    </div>
  )
}
