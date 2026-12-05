'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Clock, Search } from 'lucide-react';
import { ServiceIcon } from '@/components/service-icon';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CATALOG, CATEGORIES } from '@/lib/catalog';
import { cn } from '@/lib/utils';

export function CatalogBrowser() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('All');
  const items = useMemo(() => {
    const t = q.trim().toLowerCase();
    return CATALOG.filter((s) => (cat === 'All' || s.category === cat) && (!t || `${s.name} ${s.summary} ${s.category}`.toLowerCase().includes(t)));
  }, [q, cat]);

  return (
    <>
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {['All', ...CATEGORIES].map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              aria-pressed={cat === c}
              className={cn('rounded-full border px-3 py-1.5 text-[13px] transition-colors', cat === c ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted')}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="relative md:w-64">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services" className="pl-9" aria-label="Search services" />
        </div>
      </div>

      {items.length === 0 ? (
        <Card className="py-14 text-center">
          <p className="font-medium">No services match “{q}”</p>
          <button className="mt-2 text-sm text-muted-foreground underline" onClick={() => { setQ(''); setCat('All'); }}>Clear filters</button>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((s) => (
            <Card key={s.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-10 place-items-center rounded-lg border bg-muted/60"><ServiceIcon icon={s.icon} className="size-[18px]" /></span>
                <span className="text-xs text-muted-foreground">{s.category}</span>
              </div>
              <h2 className="mt-4 font-semibold">{s.name}</h2>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{s.summary}</p>
              <div className="mt-5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="size-3.5" aria-hidden /> ~{s.slaDays} day{s.slaDays > 1 ? 's' : ''}</span>
                <Link href={`/dashboard/requests/new?service=${s.id}`} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>Request</Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
