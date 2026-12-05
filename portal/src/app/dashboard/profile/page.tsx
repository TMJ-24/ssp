import type { Metadata } from 'next';
import { PageHeader } from '@/components/dashboard-nav';
import { Card } from '@/components/ui/card';
import { requireSession } from '@/lib/auth/server';
import { authMode } from '@/lib/config';

export const metadata: Metadata = { title: 'Profile' };

export default async function ProfilePage() {
  const user = await requireSession();
  const rows = [
    ['Full name', user.name],
    ['Email', user.email],
    ['User ID', user.sub],
    ['Sign-in provider', authMode() === 'cognito' ? 'Amazon Cognito' : 'Local development'],
  ];
  return (
    <>
      <PageHeader title="Profile" description="Your account details." />
      <Card className="max-w-2xl">
        <dl className="divide-y">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-6 py-4 sm:grid-cols-[180px_1fr]">
              <dt className="text-sm text-muted-foreground">{k}</dt>
              <dd className={k === 'User ID' ? 'break-all font-mono text-sm' : 'text-sm font-medium'}>{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className="mt-4 max-w-2xl text-sm text-muted-foreground">
        To change your password, sign out and use “Forgot password?” on the sign-in page.
      </p>
    </>
  );
}
