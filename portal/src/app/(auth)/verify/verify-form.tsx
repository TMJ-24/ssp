'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthHeader, Field } from '@/components/auth-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { postJson } from '@/lib/client/post';

export function VerifyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get('email') ?? '';
  const [devCode, setDevCode] = useState(params.get('devCode'));
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resent = useRef(false);

  async function resend() {
    setError(null);
    const res = await postJson<{ devCode?: string }>('/api/auth/resend', { email });
    if (!res.ok) return setError(res.error.message);
    if (res.data.devCode) setDevCode(res.data.devCode);
    setInfo('We sent a new code.');
  }

  useEffect(() => {
    if (params.get('resend') === '1' && email && !resent.current) {
      resent.current = true;
      void resend();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson('/api/auth/confirm', { email, code });
    if (res.ok) return router.push(`/sign-in?notice=verified&email=${encodeURIComponent(email)}`);
    setError(res.error.message);
    setBusy(false);
  }

  if (!email) {
    return (
      <>
        <AuthHeader title="Verify your email" />
        <Alert tone="error">This link is missing an email address. <Link className="underline" href="/sign-up">Start again</Link>.</Alert>
      </>
    );
  }

  return (
    <>
      <AuthHeader title="Check your email" subtitle={<>We sent a 6-digit code to <span className="font-medium text-foreground">{email}</span>.</>} />
      {devCode && <Alert className="mb-6">Development code: <span className="font-mono font-semibold">{devCode}</span></Alert>}
      {info && !error && <Alert tone="success" className="mb-6">{info}</Alert>}
      {error && <Alert tone="error" className="mb-6">{error}</Alert>}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field id="code" label="Verification code">
          <Input
            id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required
            className="h-12 text-center font-mono text-lg tracking-[0.5em]"
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <Button type="submit" className="w-full" size="lg" disabled={busy || code.length !== 6}>
          {busy && <Loader2 className="animate-spin" />} Verify email
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Didn’t get it? Check your spam folder or{' '}
        <button type="button" onClick={resend} className="font-medium text-foreground hover:underline">send a new code</button>
      </p>
    </>
  );
}
