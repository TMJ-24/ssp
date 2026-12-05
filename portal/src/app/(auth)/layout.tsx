import { CheckCircle2 } from 'lucide-react';
import { Brand } from '@/components/brand';
import { authMode, config } from '@/lib/config';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden flex-col justify-between bg-ink p-10 text-ink-foreground lg:flex">
        <Brand name={config.portalName} invert />
        <div className="max-w-md">
          <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-accent">{config.orgName}</p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-tight">
            Request, track and manage ICT services in one place.
          </h2>
          <ul className="mt-8 space-y-3.5 text-ink-muted">
            {['Every request gets a reference and a target turnaround', 'See status changes without chasing by email', 'One account for every service in the catalogue'].map((t) => (
              <li key={t} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 size-[18px] shrink-0 text-accent" aria-hidden />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-ink-muted">© {new Date().getFullYear()} {config.orgName}</p>
      </aside>

      <main className="flex flex-col px-6 py-8 sm:px-10">
        <div className="lg:hidden">
          <Brand name={config.portalName} />
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12">{children}</div>
        {authMode() === 'local' && (
          <p className="mx-auto max-w-[400px] text-center text-xs text-muted-foreground">
            Local development mode: accounts are kept in memory and verification codes are shown on screen.
          </p>
        )}
      </main>
    </div>
  );
}
