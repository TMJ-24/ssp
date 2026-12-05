'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ClipboardList, LayoutGrid, LogOut, Menu, Plus, UserRound, X, Home } from 'lucide-react';
import { Brand } from '@/components/brand';
import { buttonVariants } from '@/components/ui/button';
import { postJson } from '@/lib/client/post';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/dashboard', label: 'Overview', Icon: Home },
  { href: '/dashboard/services', label: 'Service catalogue', Icon: LayoutGrid },
  { href: '/dashboard/requests', label: 'My requests', Icon: ClipboardList },
  { href: '/dashboard/profile', label: 'Profile', Icon: UserRound },
];

function isActive(path: string, href: string) {
  return href === '/dashboard' ? path === href : path.startsWith(href) && !(href === '/dashboard/requests' && path === '/dashboard/requests/new');
}

export function DashboardShell({ portalName, user, children }: {
  portalName: string; user: { name: string; email: string }; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'U';

  async function signOut() {
    await postJson('/api/auth/sign-out', {});
    router.replace('/sign-in');
    router.refresh();
  }

  const nav = (
    <nav className="flex flex-col gap-0.5" aria-label="Dashboard">
      {NAV.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={() => setOpen(false)}
          aria-current={isActive(path, href) ? 'page' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            isActive(path, href) && 'bg-muted font-medium text-foreground',
          )}
        >
          <Icon className="size-4" aria-hidden /> {label}
        </Link>
      ))}
    </nav>
  );

  const account = (
    <div className="flex items-center gap-3 border-t pt-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-[13px] font-semibold text-accent">{initials}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{user.name}</p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
      </div>
      <button onClick={signOut} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Sign out" title="Sign out">
        <LogOut className="size-4" />
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-muted/40 lg:grid lg:grid-cols-[248px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r bg-background p-4 lg:flex">
        <div className="px-2 pt-1"><Brand name={portalName} /></div>
        <Link href="/dashboard/requests/new" className={cn(buttonVariants({ size: 'sm' }), 'justify-start')}>
          <Plus /> New request
        </Link>
        <div className="flex-1">{nav}</div>
        {account}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background px-4 lg:hidden">
        <Brand name={portalName} />
        <button onClick={() => setOpen(true)} className="rounded-md p-2 hover:bg-muted" aria-label="Open menu"><Menu className="size-5" /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col gap-6 bg-background p-4">
            <div className="flex items-center justify-between px-2">
              <Brand name={portalName} />
              <button onClick={() => setOpen(false)} className="rounded-md p-2 hover:bg-muted" aria-label="Close menu"><X className="size-5" /></button>
            </div>
            <Link href="/dashboard/requests/new" onClick={() => setOpen(false)} className={cn(buttonVariants({ size: 'sm' }), 'justify-start')}><Plus /> New request</Link>
            <div className="flex-1">{nav}</div>
            {account}
          </div>
        </div>
      )}

      <main className="min-w-0">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 lg:py-10">{children}</div>
      </main>
    </div>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
