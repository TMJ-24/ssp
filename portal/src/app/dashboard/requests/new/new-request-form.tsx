'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Clock, Loader2 } from 'lucide-react';
import { Field } from '@/components/auth-form';
import { ServiceIcon } from '@/components/service-icon';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select, Textarea } from '@/components/ui/input';
import { CATALOG, CATEGORIES, getService } from '@/lib/catalog';
import { postJson } from '@/lib/client/post';
import { cn } from '@/lib/utils';

const PRIORITIES = [
  { v: 'low', l: 'Low', d: 'Whenever convenient' },
  { v: 'normal', l: 'Normal', d: 'Standard turnaround' },
  { v: 'high', l: 'High', d: 'Blocking planned work' },
  { v: 'urgent', l: 'Urgent', d: 'Service is down or at risk' },
] as const;

export function NewRequestForm({ initialService }: { initialService?: string }) {
  const router = useRouter();
  const [serviceId, setServiceId] = useState(getService(initialService ?? '') ? initialService! : '');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]['v']>('normal');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const service = getService(serviceId);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson<{ request: { id: string } }>('/api/requests', { serviceId, title, details, priority });
    if (!res.ok) {
      setError(res.error.message);
      setBusy(false);
      return;
    }
    router.push(`/dashboard/requests/${res.data.request.id}?created=1`);
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card className="p-6">
        {error && <Alert tone="error" className="mb-6">{error}</Alert>}
        <form onSubmit={onSubmit} className="space-y-6" noValidate>
          <Field id="service" label="Service">
            <Select id="service" value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
              <option value="" disabled>Choose a service…</option>
              {CATEGORIES.map((c) => (
                <optgroup key={c} label={c}>
                  {CATALOG.filter((s) => s.category === c).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field id="title" label="Short title" hint="For example: “Production account for the e-Recruitment system”">
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
          </Field>
          <Field id="details" label="Details" hint="Include who it’s for, any deadlines and anything we need to know.">
            <Textarea id="details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={4000} required />
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Priority</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRIORITIES.map((p) => (
                <label
                  key={p.v}
                  className={cn('cursor-pointer rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', priority === p.v ? 'border-primary bg-muted/60' : 'hover:bg-muted/40')}
                >
                  <input type="radio" name="priority" value={p.v} checked={priority === p.v} onChange={() => setPriority(p.v)} className="sr-only" />
                  <span className="block text-sm font-medium">{p.l}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{p.d}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex items-center justify-end gap-2 border-t pt-6">
            <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" disabled={busy || !serviceId || title.trim().length < 4 || details.trim().length < 10}>
              {busy && <Loader2 className="animate-spin" />} Submit request
            </Button>
          </div>
        </form>
      </Card>

      <aside>
        {service ? (
          <Card className="p-5">
            <span className="grid size-10 place-items-center rounded-lg border bg-muted/60"><ServiceIcon icon={service.icon} className="size-[18px]" /></span>
            <p className="mt-4 text-xs text-muted-foreground">{service.category}</p>
            <h2 className="mt-1 font-semibold">{service.name}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{service.summary}</p>
            <p className="mt-4 inline-flex items-center gap-1.5 text-sm"><Clock className="size-4 text-muted-foreground" aria-hidden /> Target: {service.slaDays} business day{service.slaDays > 1 ? 's' : ''}</p>
          </Card>
        ) : (
          <Card className="border-dashed p-5 text-sm text-muted-foreground">Choose a service to see what’s included and the target turnaround.</Card>
        )}
      </aside>
    </div>
  );
}
