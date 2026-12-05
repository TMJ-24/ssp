import Link from 'next/link';
import { ArrowRight, ClipboardList, FileCheck2, History, Lock, Send, Timer } from 'lucide-react';
import { Brand } from '@/components/brand';
import { ServiceIcon } from '@/components/service-icon';
import { buttonVariants } from '@/components/ui/button';
import { getSession } from '@/lib/auth/server';
import { CATALOG, CATEGORIES } from '@/lib/catalog';
import { config } from '@/lib/config';
import { cn } from '@/lib/utils';

export default async function LandingPage() {
  const user = await getSession();

  return (
    <div className="flex min-h-dvh flex-col">
      {/* ---------- Header + hero (ink) ---------- */}
      <div className="bg-ink text-ink-foreground">
        <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Brand name={config.portalName} invert />
          <nav className="hidden items-center gap-7 text-sm text-ink-muted md:flex">
            <a href="#services" className="hover:text-ink-foreground">Services</a>
            <a href="#how-it-works" className="hover:text-ink-foreground">How it works</a>
            <a href="#security" className="hover:text-ink-foreground">Security</a>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/dashboard" className={cn(buttonVariants({ variant: 'accent', size: 'sm' }))}>
                Open dashboard <ArrowRight />
              </Link>
            ) : (
              <>
                <Link href="/sign-in" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'text-ink-foreground hover:bg-white/10')}>
                  Sign in
                </Link>
                <Link href="/sign-up" className={cn(buttonVariants({ variant: 'accent', size: 'sm' }))}>
                  Create account
                </Link>
              </>
            )}
          </div>
        </header>

        <section className="mx-auto grid max-w-6xl gap-14 px-6 pb-20 pt-14 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:pb-28 lg:pt-20">
          <div>
            <p className="mb-5 text-[13px] font-medium uppercase tracking-[0.14em] text-accent">{config.orgName}</p>
            <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[56px]">
              One place to request and track government ICT services.
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-muted">
              Ask for cloud accounts, hosting, access changes and security reviews through one form. Then follow each
              request from submission to completion. No email threads needed.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href={user ? '/dashboard/services' : '/sign-up'} className={cn(buttonVariants({ variant: 'accent', size: 'lg' }))}>
                {user ? 'Request a service' : 'Get started'} <ArrowRight />
              </Link>
              <a href="#services" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'text-ink-foreground hover:bg-white/10')}>
                Browse the catalogue
              </a>
            </div>
          </div>

          {/* Product preview (illustrative) */}
          <div aria-hidden className="relative">
            <div className="rounded-2xl border border-ink-border bg-[#161b21] p-1.5 shadow-2xl shadow-black/40">
              <div className="rounded-xl bg-background text-foreground">
                <div className="flex items-center justify-between border-b px-5 py-3.5">
                  <span className="text-sm font-semibold">My requests</span>
                  <span className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">New request</span>
                </div>
                <ul className="divide-y text-sm">
                  {[
                    ['New AWS account', 'In progress', 'bg-amber-50 text-amber-800'],
                    ['Cloud console access', 'Completed', 'bg-emerald-50 text-emerald-800'],
                    ['Security review', 'In review', 'bg-sky-50 text-sky-800'],
                    ['Domain & DNS record', 'Submitted', 'bg-sky-50 text-sky-800'],
                  ].map(([t, s, c], i) => (
                    <li key={t} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{t}</p>
                        <p className="font-mono text-xs text-muted-foreground">SR-2026120{i + 1}-0{i}A{i}</p>
                      </div>
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', c)}>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>

      <main className="flex-1">
        {/* ---------- Services ---------- */}
        <section id="services" className="mx-auto max-w-6xl scroll-mt-8 px-6 py-24">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight">Services you can request</h2>
            <p className="mt-3 text-[17px] text-muted-foreground">
              {CATALOG.length} services across {CATEGORIES.length} areas. Each one shows its target turnaround up front.
            </p>
          </div>
          <div className="mt-12 grid gap-x-10 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
            {CATEGORIES.map((cat) => (
              <div key={cat}>
                <h3 className="border-b pb-3 text-[13px] font-medium uppercase tracking-[0.1em] text-muted-foreground">{cat}</h3>
                <ul className="mt-2">
                  {CATALOG.filter((s) => s.category === cat).map((s) => (
                    <li key={s.id} className="flex gap-3.5 py-3">
                      <ServiceIcon icon={s.icon} className="mt-0.5 size-[18px] shrink-0 text-foreground/70" />
                      <div>
                        <p className="font-medium">{s.name}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{s.summary}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how-it-works" className="scroll-mt-8 border-y bg-muted/60">
          <div className="mx-auto max-w-6xl px-6 py-24">
            <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
            <ol className="mt-12 grid gap-10 md:grid-cols-3">
              {[
                { Icon: ClipboardList, t: 'Choose a service', d: 'Pick from the catalogue and see the target turnaround before you start.' },
                { Icon: Send, t: 'Submit your request', d: 'Describe what you need and set a priority. You get a reference number straight away.' },
                { Icon: FileCheck2, t: 'Track it to completion', d: 'Check progress any time from your dashboard, and cancel if plans change.' },
              ].map(({ Icon, t, d }, i) => (
                <li key={t}>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm text-muted-foreground">0{i + 1}</span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <Icon className="mt-6 size-6" aria-hidden />
                  <h3 className="mt-4 text-lg font-semibold">{t}</h3>
                  <p className="mt-2 leading-relaxed text-muted-foreground">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Security ---------- */}
        <section id="security" className="mx-auto max-w-6xl scroll-mt-8 px-6 py-24">
          <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Built for public-sector work</h2>
              <p className="mt-3 text-[17px] leading-relaxed text-muted-foreground">
                The portal runs in your own AWS account. Your data stays in the region you choose.
              </p>
            </div>
            <div className="grid gap-8 sm:grid-cols-3">
              {[
                { Icon: Lock, t: 'Managed sign-in', d: 'Amazon Cognito handles accounts, email verification and password resets.' },
                { Icon: History, t: 'Full history', d: 'Every request keeps its reference, status and timestamps.' },
                { Icon: Timer, t: 'Clear expectations', d: 'Each service has a target turnaround that requesters can see.' },
              ].map(({ Icon, t, d }) => (
                <div key={t}>
                  <Icon className="size-5" aria-hidden />
                  <h3 className="mt-4 font-semibold">{t}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- CTA ---------- */}
        <section className="mx-auto max-w-6xl px-6 pb-24">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-ink px-8 py-10 text-ink-foreground md:flex-row md:items-center md:px-12">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Ready to make a request?</h2>
              <p className="mt-2 text-ink-muted">Sign up with your work email. It takes about a minute.</p>
            </div>
            <Link href={user ? '/dashboard' : '/sign-up'} className={cn(buttonVariants({ variant: 'accent', size: 'lg' }))}>
              {user ? 'Go to dashboard' : 'Create your account'} <ArrowRight />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} {config.orgName}</span>
          <span>{config.portalName}</span>
        </div>
      </footer>
    </div>
  );
}
