import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { ServiceIcon } from '@/components/service-icon';
import { PriorityText, StatusBadge } from '@/components/status-badge';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { requireSession } from '@/lib/auth/server';
import { getService } from '@/lib/catalog';
import { getRequestStore } from '@/lib/requests/store';
import type { RequestStatus } from '@/lib/requests/types';
import { cn, formatDateTime } from '@/lib/utils';
import { CancelButton } from './cancel-button';

export const metadata: Metadata = { title: 'Request' };

const STEPS: { key: RequestStatus; label: string }[] = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'in_review', label: 'In review' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
];

export default async function RequestDetail({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }>;
}) {
  const user = await requireSession();
  const { id } = await params;
  const { created } = await searchParams;
  const r = await getRequestStore().get(user.sub, id);
  if (!r) notFound();
  const service = getService(r.serviceId);
  const stepIndex = STEPS.findIndex((s) => s.key === r.status);
  const open = !['completed', 'cancelled'].includes(r.status);

  return (
    <>
      <Link href="/dashboard/requests" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> My requests
      </Link>
      {created && <Alert tone="success" className="mb-6">Request submitted. Your reference is <span className="font-mono font-medium">{r.id}</span>.</Alert>}

      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-mono text-sm text-muted-foreground">{r.id}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{r.title}</h1>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={r.status} />
          {open && <CancelButton id={r.id} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="text-sm font-medium text-muted-foreground">Progress</h2>
            {r.status === 'cancelled' ? (
              <p className="mt-4 text-sm">This request was cancelled on {formatDateTime(r.updatedAt)}.</p>
            ) : (
              <ol className="mt-5 grid grid-cols-4 gap-2">
                {STEPS.map((s, i) => {
                  const done = i <= stepIndex;
                  return (
                    <li key={s.key} className="flex flex-col gap-2.5">
                      <span className={cn('h-1 rounded-full', done ? 'bg-primary' : 'bg-border')} />
                      <span className={cn('flex items-center gap-1.5 text-xs sm:text-sm', done ? 'font-medium' : 'text-muted-foreground')}>
                        {done && <Check className="size-3.5" aria-hidden />} {s.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
          <Card className="p-6">
            <h2 className="text-sm font-medium text-muted-foreground">Details</h2>
            <p className="mt-3 whitespace-pre-wrap leading-relaxed">{r.details}</p>
          </Card>
        </div>

        <Card className="h-fit p-5">
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Service</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium">
                {service && <ServiceIcon icon={service.icon} className="size-4" />} {service?.name ?? r.serviceId}
              </dd>
            </div>
            <div><dt className="text-muted-foreground">Priority</dt><dd className="mt-1"><PriorityText priority={r.priority} /></dd></div>
            {service && <div><dt className="text-muted-foreground">Target turnaround</dt><dd className="mt-1">{service.slaDays} business day{service.slaDays > 1 ? 's' : ''}</dd></div>}
            <div><dt className="text-muted-foreground">Submitted</dt><dd className="mt-1 tabular-nums">{formatDateTime(r.createdAt)}</dd></div>
            <div><dt className="text-muted-foreground">Last updated</dt><dd className="mt-1 tabular-nums">{formatDateTime(r.updatedAt)}</dd></div>
          </dl>
        </Card>
      </div>
    </>
  );
}
