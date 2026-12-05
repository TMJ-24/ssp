'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { AuthHeader, Field } from '@/components/auth-form';
import { PasswordInput } from '@/components/password-input';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { postJson } from '@/lib/client/post';
import { cn } from '@/lib/utils';

const RULES: [string, (p: string) => boolean][] = [
  ['12+ characters', (p) => p.length >= 12],
  ['Upper & lowercase', (p) => /[a-z]/.test(p) && /[A-Z]/.test(p)],
  ['A number', (p) => /\d/.test(p)],
  ['A symbol', (p) => /[^A-Za-z0-9]/.test(p)],
];

export function SignUpForm() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const strong = RULES.every(([, ok]) => ok(form.password));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!strong) return setError('Your password does not meet all the requirements yet.');
    setBusy(true);
    setError(null);
    const res = await postJson<{ devCode?: string }>('/api/auth/sign-up', form);
    if (!res.ok) {
      setError(res.error.message);
      setBusy(false);
      return;
    }
    const q = new URLSearchParams({ email: form.email.trim().toLowerCase() });
    if (res.data.devCode) q.set('devCode', res.data.devCode);
    router.push(`/verify?${q}`);
  }

  return (
    <>
      <AuthHeader title="Create your account" subtitle="Use your official work email. We’ll send you a code to verify it." />
      {error && <Alert tone="error" className="mb-6">{error}</Alert>}
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field id="name" label="Full name">
          <Input id="name" autoComplete="name" required value={form.name} onChange={set('name')} />
        </Field>
        <Field id="email" label="Work email">
          <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} placeholder="name@agency.gov.pg" />
        </Field>
        <Field id="password" label="Password">
          <PasswordInput id="password" autoComplete="new-password" required value={form.password} onChange={set('password')} aria-describedby="pw-rules" />
          <ul id="pw-rules" className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-1 text-[13px]">
            {RULES.map(([label, ok]) => {
              const met = ok(form.password);
              return (
                <li key={label} className={cn('flex items-center gap-1.5', met ? 'text-emerald-700' : 'text-muted-foreground')}>
                  <Check className={cn('size-3.5', !met && 'opacity-30')} aria-hidden />
                  {label}
                </li>
              );
            })}
          </ul>
        </Field>
        <Button type="submit" className="w-full" size="lg" disabled={busy || !form.name || !form.email || !form.password}>
          {busy && <Loader2 className="animate-spin" />} Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link href="/sign-in" className="font-medium text-foreground hover:underline">Sign in</Link>
      </p>
    </>
  );
}
