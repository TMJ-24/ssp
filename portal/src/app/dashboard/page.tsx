import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Inbox, Plus } from 'lucide-react';
import { PageHeader } from '@/components/dashboard-nav';
import { RequestsTable } from '@/components/requests-table';
import { ServiceIcon } from '@/components/service-icon';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireSession } from '@/lib/auth/server';
import { CATALOG } from '@/lib/catalog';
import { getRequestStore } from '@/lib/requests/store';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Overview' };

const QUICK = ['aws-account', 'sso-access', 'app-hosting', 'mailbox'];

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hour12: false, timeZone: process.env.TZ || 'Pacific/Port_Moresby' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default async function Overview() {
  const user = await requireSession();
  const requests = await getRequestStore().list(user.sub);
  const count = (...s: string[]) => requests.filter((r) => s.includes(r.status)).length;

  const stats = [
    { label: 'Open', value: count('submitted', 'in_review'), hint: 'Waiting to be picked up' },
    { label: 'In progress', value: count('in_progress'), hint: 'Being worked on' },
    { label: 'Completed', value: count('completed'), hint: 'Delivered' },
    { label: 'All requests', value: requests.length, hint: 'Since you joined' },
  ];

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        description="Here’s where your service requests stand."
        action={<Link href="/dashboard/requests/new" className={cn(buttonVariants())}><Plus /> New request</Link>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-sm text-muted-foreground">{s.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">{s.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.hint}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent requests</CardTitle>
            {requests.length > 0 && (
              <Link href="/dashboard/requests" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                View all <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </CardHeader>
          {requests.length ? (
            <RequestsTable requests={requests.slice(0, 6)} />
          ) : (
            <CardContent className="flex flex-col items-center py-14 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-muted"><Inbox className="size-5 text-muted-foreground" aria-hidden /></span>
              <p className="mt-4 font-medium">No requests yet</p>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">When you submit a request, you can track it here.</p>
              <Link href="/dashboard/services" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mt-5')}>Browse services</Link>
            </CardContent>
          )}
        </Card>

        <Card>
          <CardHeader><CardTitle>Popular services</CardTitle></CardHeader>
          <CardContent className="space-y-1 px-3">
            {CATALOG.filter((s) => QUICK.includes(s.id)).map((s) => (
              <Link key={s.id} href={`/dashboard/requests/new?service=${s.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-background"><ServiceIcon icon={s.icon} className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{s.name}</span>
                  <span className="block text-xs text-muted-foreground">~{s.slaDays} business day{s.slaDays > 1 ? 's' : ''}</span>
                </span>
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
