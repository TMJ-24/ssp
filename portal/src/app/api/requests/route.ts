import { NextRequest } from 'next/server';
import { fail, handler, json } from '@/lib/api';
import { getSession } from '@/lib/auth/server';
import { getService } from '@/lib/catalog';
import { getRequestStore } from '@/lib/requests/store';
import { NewRequestSchema } from '@/lib/requests/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSession();
  if (!user) return fail(401, 'Not signed in');
  return json({ requests: await getRequestStore().list(user.sub) });
}

export async function POST(req: NextRequest) {
  const user = await getSession();
  if (!user) return fail(401, 'Not signed in');
  return handler(NewRequestSchema, async (body) => {
    if (!getService(body.serviceId)) return fail(400, 'Unknown service', 'VALIDATION');
    const created = await getRequestStore().create(user.sub, body);
    return json({ request: created }, 201);
  }, { rateScope: 'create-request', limit: 30 })(req);
}
