import { z } from 'zod';
import { fail, handler, json } from '@/lib/api';
import { getAuthProvider } from '@/lib/auth/provider';
import { isAllowedEmail } from '@/lib/config';
import { email } from '../schemas';

export const POST = handler(
  z.object({
    name: z.string().trim().min(2, 'Enter your full name').max(100),
    email,
    password: z.string().min(12, 'Password must be at least 12 characters').max(256),
  }),
  async (body) => {
    if (!isAllowedEmail(body.email))
      return fail(400, 'Please register with your official work email address.', 'DOMAIN_NOT_ALLOWED');
    const res = await getAuthProvider().signUp(body);
    return json({ ok: true, ...res });
  },
  { rateScope: 'sign-up', limit: 5 },
);
