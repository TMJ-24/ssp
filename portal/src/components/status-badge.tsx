import { Badge } from '@/components/ui/badge';
import type { Priority, RequestStatus } from '@/lib/requests/types';

const STATUS: Record<RequestStatus, { label: string; tone: 'info' | 'progress' | 'success' | 'neutral' | 'outline' }> = {
  submitted: { label: 'Submitted', tone: 'info' },
  in_review: { label: 'In review', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'progress' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'outline' },
};

export const statusLabel = (s: RequestStatus) => STATUS[s].label;

export function StatusBadge({ status }: { status: RequestStatus }) {
  const s = STATUS[status];
  return (
    <Badge tone={s.tone}>
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {s.label}
    </Badge>
  );
}

const PRIORITY: Record<Priority, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' };

export function PriorityText({ priority }: { priority: Priority }) {
  return (
    <span className={priority === 'urgent' ? 'font-medium text-destructive' : priority === 'high' ? 'font-medium' : 'text-muted-foreground'}>
      {PRIORITY[priority]}
    </span>
  );
}
