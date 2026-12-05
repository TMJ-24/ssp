import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { PriorityText, StatusBadge } from '@/components/status-badge';
import { getService } from '@/lib/catalog';
import type { ServiceRequest } from '@/lib/requests/types';
import { formatDate } from '@/lib/utils';

export function RequestsTable({ requests }: { requests: ServiceRequest[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="px-5 py-3 font-medium">Request</th>
            <th className="hidden px-5 py-3 font-medium sm:table-cell">Priority</th>
            <th className="px-5 py-3 font-medium">Status</th>
            <th className="hidden px-5 py-3 font-medium sm:table-cell">Submitted</th>
            <th className="w-10" aria-hidden />
          </tr>
        </thead>
        <tbody className="divide-y">
          {requests.map((r) => (
            <tr key={r.id} className="group relative hover:bg-muted/50">
              <td className="px-5 py-3.5">
                <Link href={`/dashboard/requests/${r.id}`} className="font-medium after:absolute after:inset-0">{r.title}</Link>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span className="font-mono">{r.id}</span>
                  <span className="mx-1.5" aria-hidden>·</span>
                  {getService(r.serviceId)?.name ?? r.serviceId}
                </p>
              </td>
              <td className="hidden px-5 py-3.5 sm:table-cell"><PriorityText priority={r.priority} /></td>
              <td className="whitespace-nowrap px-5 py-3.5"><StatusBadge status={r.status} /></td>
              <td className="hidden whitespace-nowrap px-5 py-3.5 tabular-nums text-muted-foreground sm:table-cell">{formatDate(r.createdAt)}</td>
              <td className="pr-4 text-muted-foreground"><ChevronRight className="size-4 opacity-0 group-hover:opacity-100" aria-hidden /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
