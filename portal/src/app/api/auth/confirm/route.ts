import { z } from 'zod';
import { handler, json } from '@/lib/api';
import { getAuthProvider } from '@/lib/auth/provider';
import { code, email } from '../schemas';

export const POST = handler(
  z.object({ email, code }),
  async (body) => {
    await getAuthProvider().confirmSignUp(body);
    return json({ ok: true });
  },
  { rateScope: 'confirm', limit: 10 },
);
