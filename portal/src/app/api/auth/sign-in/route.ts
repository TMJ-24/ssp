import { z } from 'zod';
import { handler, json } from '@/lib/api';
import { getAuthProvider } from '@/lib/auth/provider';
import { startSession } from '@/lib/auth/server';
import { email, password } from '../schemas';

export const POST = handler(
  z.object({ email, password }),
  async (body) => {
    const user = await getAuthProvider().signIn(body);
    await startSession(user);
    return json({ ok: true });
  },
  { rateScope: 'sign-in', limit: 10 },
);
