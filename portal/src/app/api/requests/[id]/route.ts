import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, handler, json } from '@/lib/api';
import { getSession } from '@/lib/auth/server';
import { getRequestStore } from '@/lib/requests/store';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getSession();
  if (!user) return fail(401, 'Not signed in');
  const r = await getRequestStore().get(user.sub, (await params).id);
  return r ? json({ request: r }) : fail(404, 'Request not found');
}

/** Requesters can only cancel their own open requests. Status changes by staff belong in an admin console. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await getSession();
  if (!user) return fail(401, 'Not signed in');
  const { id } = await params;
  return handler(z.object({ action: z.literal('cancel') }), async () => {
    const store = getRequestStore();
    const r = await store.get(user.sub, id);
    if (!r) return fail(404, 'Request not found');
    if (r.status === 'completed' || r.status === 'cancelled')
      return fail(409, 'This request is already closed.');
    return json({ request: await store.setStatus(user.sub, id, 'cancelled') });
  })(req);
}
