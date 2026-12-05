/** Service catalogue shown in the portal. Edit to match the services your team offers. */

export type ServiceCategory = 'Cloud & hosting' | 'Identity & access' | 'Email & collaboration' | 'Security' | 'Data & integration';

export interface CatalogService {
  id: string;
  name: string;
  category: ServiceCategory;
  summary: string;
  /** Target turnaround in business days. */
  slaDays: number;
  icon: 'server' | 'cloud' | 'key' | 'users' | 'mail' | 'globe' | 'shield' | 'scan' | 'database' | 'plug';
}

export const CATALOG: CatalogService[] = [
  { id: 'aws-account', name: 'New AWS account', category: 'Cloud & hosting', summary: 'A governed AWS account in the landing zone, with guardrails, budgets and SSO access.', slaDays: 5, icon: 'cloud' },
  { id: 'app-hosting', name: 'Application hosting', category: 'Cloud & hosting', summary: 'Host a containerised web app on the shared Fargate platform with TLS and monitoring.', slaDays: 7, icon: 'server' },
  { id: 'domain-dns', name: 'Domain & DNS record', category: 'Cloud & hosting', summary: 'Register a subdomain or change DNS records for an agency service.', slaDays: 2, icon: 'globe' },
  { id: 'sso-access', name: 'Cloud console access', category: 'Identity & access', summary: 'Grant or change a staff member’s single sign-on access to AWS accounts.', slaDays: 1, icon: 'key' },
  { id: 'group-access', name: 'Group & role change', category: 'Identity & access', summary: 'Add or remove people from directory groups and application roles.', slaDays: 2, icon: 'users' },
  { id: 'mailbox', name: 'Mailbox or shared inbox', category: 'Email & collaboration', summary: 'Create a user mailbox, shared mailbox or distribution list.', slaDays: 2, icon: 'mail' },
  { id: 'security-review', name: 'Security review', category: 'Security', summary: 'Architecture and configuration review before a system goes live.', slaDays: 10, icon: 'shield' },
  { id: 'vuln-scan', name: 'Vulnerability scan', category: 'Security', summary: 'Scheduled or ad-hoc scan of a public endpoint or cloud account.', slaDays: 3, icon: 'scan' },
  { id: 'database', name: 'Managed database', category: 'Data & integration', summary: 'Provision a managed PostgreSQL or MySQL database with backups.', slaDays: 5, icon: 'database' },
  { id: 'api-integration', name: 'API integration', category: 'Data & integration', summary: 'Publish or consume an API through the central API gateway.', slaDays: 10, icon: 'plug' },
];

export const CATEGORIES = Array.from(new Set(CATALOG.map((s) => s.category)));

export const getService = (id: string) => CATALOG.find((s) => s.id === id);
