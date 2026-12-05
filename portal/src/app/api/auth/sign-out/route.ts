import { NextRequest } from 'next/server';
import { fail, json, sameOrigin } from '@/lib/api';
import { endSession } from '@/lib/auth/server';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, 'Cross-site request blocked.');
  await endSession();
  return json({ ok: true });
}
