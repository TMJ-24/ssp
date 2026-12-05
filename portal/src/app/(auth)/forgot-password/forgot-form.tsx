'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { AuthHeader, Field } from '@/components/auth-form';
import { PasswordInput } from '@/components/password-input';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { postJson } from '@/lib/client/post';

export function ForgotForm() {
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson<{ devCode?: string }>('/api/auth/forgot-password', { email });
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setDevCode(res.data.devCode ?? null);
    setStep('reset');
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson('/api/auth/reset-password', { email, code, password });
    if (res.ok) return router.push(`/sign-in?notice=reset&email=${encodeURIComponent(email)}`);
    setError(res.error.message);
    setBusy(false);
  }

  return (
    <>
      <Link href="/sign-in" className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to sign in
      </Link>
      {step === 'request' ? (
        <>
          <AuthHeader title="Reset your password" subtitle="Enter your work email and we’ll send you a code to reset your password." />
          {error && <Alert tone="error" className="mb-6">{error}</Alert>}
          <form onSubmit={requestCode} className="space-y-5" noValidate>
            <Field id="email" label="Email">
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Button type="submit" className="w-full" size="lg" disabled={busy || !email}>
              {busy && <Loader2 className="animate-spin" />} Send reset code
            </Button>
          </form>
        </>
      ) : (
        <>
          <AuthHeader title="Choose a new password" subtitle={<>If an account exists for <span className="font-medium text-foreground">{email}</span>, a code is on its way.</>} />
          {devCode && <Alert className="mb-6">Development code: <span className="font-mono font-semibold">{devCode}</span></Alert>}
          {error && <Alert tone="error" className="mb-6">{error}</Alert>}
          <form onSubmit={reset} className="space-y-5" noValidate>
            <Field id="code" label="Reset code">
              <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="font-mono tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            </Field>
            <Field id="password" label="New password" hint="12+ characters with upper and lowercase letters, a number and a symbol.">
              <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button type="submit" className="w-full" size="lg" disabled={busy || code.length !== 6 || password.length < 12}>
              {busy && <Loader2 className="animate-spin" />} Update password
            </Button>
          </form>
        </>
      )}
    </>
  );
}
