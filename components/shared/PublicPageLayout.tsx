import { Header } from '@/components/shared/Header'
import { Footer } from '@/components/shared/Footer'

export function PublicPageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-zinc-50 dark:bg-zinc-950 font-sans selection:bg-primary/30 overflow-x-clip">
      <Header />
      <main className="flex-1 pt-[calc(5.25rem+env(safe-area-inset-top))] sm:pt-[calc(6rem+env(safe-area-inset-top))] pb-14 sm:pb-20">
        {children}
      </main>
      <Footer />
    </div>
  )
}
