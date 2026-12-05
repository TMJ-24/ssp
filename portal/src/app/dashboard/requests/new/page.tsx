import type { Metadata } from 'next';
import { PageHeader } from '@/components/dashboard-nav';
import { NewRequestForm } from './new-request-form';

export const metadata: Metadata = { title: 'New request' };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service } = await searchParams;
  return (
    <>
      <PageHeader title="New request" description="Tell us what you need. You’ll get a reference number when you submit." />
      <NewRequestForm initialService={service} />
    </>
  );
}
