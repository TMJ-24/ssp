import { z } from 'zod';
import { handler, json } from '@/lib/api';
import { getAuthProvider } from '@/lib/auth/provider';
import { code, email } from '../schemas';

export const POST = handler(
  z.object({ email, code, password: z.string().min(12, 'Password must be at least 12 characters').max(256) }),
  async (body) => {
    await getAuthProvider().resetPassword(body);
    return json({ ok: true });
  },
  { rateScope: 'reset', limit: 10 },
);
