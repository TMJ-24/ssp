'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { postJson } from '@/lib/client/post';

export function CancelButton({ id }: { id: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    const res = await postJson(`/api/requests/${id}`, { action: 'cancel' }, 'PATCH');
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setConfirming(false);
    router.refresh();
  }

  if (!confirming) return <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>Cancel request</Button>;
  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-destructive">{error}</span>}
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>Keep it</Button>
      <Button variant="destructive" size="sm" onClick={cancel} disabled={busy}>
        {busy && <Loader2 className="animate-spin" />} Cancel {id}
      </Button>
    </div>
  );
}
