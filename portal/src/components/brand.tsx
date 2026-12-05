import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/** Agency seal + portal name. Replace public/logo.png to rebrand. */
export function Brand({ name, className, invert }: { name: string; className?: string; invert?: boolean }) {
  return (
    <Link href="/" className={cn('inline-flex items-center gap-2.5 font-semibold tracking-tight', className)}>
      <Image src="/logo.png" alt="" width={36} height={36} priority unoptimized className="size-9 shrink-0" />
      <span className={cn('text-[15px]', invert ? 'text-ink-foreground' : 'text-foreground')}>{name}</span>
    </Link>
  );
}
