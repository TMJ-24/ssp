import { DashboardShell } from '@/components/dashboard-nav';
import { requireSession } from '@/lib/auth/server';
import { config } from '@/lib/config';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession();
  return (
    <DashboardShell portalName={config.portalName} user={{ name: user.name, email: user.email }}>
      {children}
    </DashboardShell>
  );
}
