import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/dashboard-nav';
import { RequestsTable } from '@/components/requests-table';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { requireSession } from '@/lib/auth/server';
import { getRequestStore } from '@/lib/requests/store';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'My requests' };

const FILTERS = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'open', label: 'Open', match: (s: string) => ['submitted', 'in_review', 'in_progress'].includes(s) },
  { key: 'completed', label: 'Completed', match: (s: string) => s === 'completed' },
  { key: 'cancelled', label: 'Cancelled', match: (s: string) => s === 'cancelled' },
];

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const user = await requireSession();
  const { filter = 'all' } = await searchParams;
  const all = await getRequestStore().list(user.sub);
  const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[0];
  const shown = all.filter((r) => active.match(r.status));

  return (
    <>
      <PageHeader
        title="My requests"
        description="Everything you’ve asked for, newest first."
        action={<Link href="/dashboard/requests/new" className={cn(buttonVariants())}><Plus /> New request</Link>}
      />
      <nav className="mb-4 flex gap-1 border-b" aria-label="Filter requests">
        {FILTERS.map((f) => {
          const n = all.filter((r) => f.match(r.status)).length;
          return (
            <Link
              key={f.key}
              href={f.key === 'all' ? '/dashboard/requests' : `/dashboard/requests?filter=${f.key}`}
              aria-current={active.key === f.key ? 'page' : undefined}
              className={cn('-mb-px border-b-2 px-3 py-2.5 text-sm', active.key === f.key ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
            >
              {f.label} <span className="ml-1 tabular-nums text-muted-foreground">{n}</span>
            </Link>
          );
        })}
      </nav>
      <Card>
        {shown.length ? (
          <RequestsTable requests={shown} />
        ) : (
          <div className="py-14 text-center">
            <p className="font-medium">{all.length ? 'No requests in this view' : 'You haven’t made any requests yet'}</p>
            <Link href="/dashboard/services" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mt-4')}>Browse services</Link>
          </div>
        )}
      </Card>
    </>
  );
}
