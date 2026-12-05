import { z } from 'zod';
import { handler, json } from '@/lib/api';
import { getAuthProvider } from '@/lib/auth/provider';
import { email } from '../schemas';

export const POST = handler(
  z.object({ email }),
  async (body) => json({ ok: true, ...(await getAuthProvider().forgotPassword(body)) }),
  { rateScope: 'forgot', limit: 5 },
);
