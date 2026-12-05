import { Cloud, Database, Globe, KeyRound, Mail, Plug, ScanSearch, Server, ShieldCheck, Users, type LucideProps } from 'lucide-react';
import type { CatalogService } from '@/lib/catalog';

const MAP = {
  cloud: Cloud,
  server: Server,
  globe: Globe,
  key: KeyRound,
  users: Users,
  mail: Mail,
  shield: ShieldCheck,
  scan: ScanSearch,
  database: Database,
  plug: Plug,
} as const;

export function ServiceIcon({ icon, ...props }: { icon: CatalogService['icon'] } & LucideProps) {
  const Icon = MAP[icon];
  return <Icon aria-hidden {...props} />;
}
