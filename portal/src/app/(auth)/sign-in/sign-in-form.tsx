'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthHeader, Field } from '@/components/auth-form';
import { PasswordInput } from '@/components/password-input';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { postJson } from '@/lib/client/post';

export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const notice = params.get('notice');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson('/api/auth/sign-in', { email, password });
    if (res.ok) {
      const next = params.get('next');
      router.replace(next && next.startsWith('/dashboard') ? next : '/dashboard');
      router.refresh();
      return;
    }
    setError(res.error);
    setBusy(false);
  }

  return (
    <>
      <AuthHeader title="Sign in" subtitle="Welcome back. Sign in with your work email." />
      {notice === 'verified' && <Alert tone="success" className="mb-6">Email verified. You can sign in now.</Alert>}
      {notice === 'reset' && <Alert tone="success" className="mb-6">Password updated. Sign in with your new password.</Alert>}
      {error && (
        <Alert tone="error" className="mb-6">
          {error.message}{' '}
          {error.code === 'NOT_CONFIRMED' && (
            <Link className="font-medium underline" href={`/verify?email=${encodeURIComponent(email)}&resend=1`}>
              Verify now
            </Link>
          )}
        </Alert>
      )}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field id="email" label="Email">
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@agency.gov.pg" />
        </Field>
        <Field
          id="password"
          label="Password"
          aside={<Link href="/forgot-password" className="text-[13px] text-muted-foreground hover:text-foreground">Forgot password?</Link>}
        >
          <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" className="w-full" size="lg" disabled={busy || !email || !password}>
          {busy && <Loader2 className="animate-spin" />} Sign in
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        New here?{' '}
        <Link href="/sign-up" className="font-medium text-foreground hover:underline">Create an account</Link>
      </p>
    </>
  );
}
