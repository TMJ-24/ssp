import type { Metadata } from 'next';
import { PageHeader } from '@/components/dashboard-nav';
import { CatalogBrowser } from './catalog-browser';

export const metadata: Metadata = { title: 'Service catalogue' };

export default function ServicesPage() {
  return (
    <>
      <PageHeader title="Service catalogue" description="Choose a service to start a request. Turnaround times are targets in business days." />
      <CatalogBrowser />
    </>
  );
}
