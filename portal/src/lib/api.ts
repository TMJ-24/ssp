import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { ZodError, type ZodTypeDef, type ZodType } from 'zod';
import { AuthError } from '@/lib/auth/errors';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

export const fail = (status: number, message: string, code?: string) =>
  NextResponse.json({ error: { message, code } }, { status });

/** Reject cross-site form posts: mutating requests must come from this origin. */
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser clients (curl, health checks)
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Simple fixed-window limiter per client IP (per task; good enough to slow brute force).
const g = globalThis as unknown as { __spRate?: Map<string, { n: number; reset: number }> };
const buckets = (g.__spRate ??= new Map());

export function rateLimited(req: NextRequest, scope: string, limit = 10, windowMs = 60_000): boolean {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  const k = `${scope}:${ip}`;
  const now = Date.now();
  const b = buckets.get(k);
  if (!b || now > b.reset) {
    buckets.set(k, { n: 1, reset: now + windowMs });
    return false;
  }
  b.n += 1;
  return b.n > limit;
}

/** Wraps a JSON route: origin check, rate limit, body validation and error mapping. */
export function handler<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: ZodType<T, ZodTypeDef, any>,
  fn: (body: T, req: NextRequest) => Promise<Response>,
  opts: { rateScope?: string; limit?: number } = {},
) {
  return async (req: NextRequest) => {
    if (!sameOrigin(req)) return fail(403, 'Cross-site request blocked.');
    if (opts.rateScope && rateLimited(req, opts.rateScope, opts.limit))
      return fail(429, 'Too many attempts. Please wait a minute and try again.', 'TOO_MANY_ATTEMPTS');
    let body: T;
    try {
      body = schema.parse(await req.json());
    } catch (e) {
      if (e instanceof ZodError) return fail(400, e.issues[0]?.message ?? 'Invalid input', 'VALIDATION');
      return fail(400, 'Invalid request body', 'VALIDATION');
    }
    try {
      return await fn(body, req);
    } catch (e) {
      if (e instanceof AuthError) {
        const status = e.code === 'TOO_MANY_ATTEMPTS' ? 429 : e.code === 'UNKNOWN' ? 500 : 400;
        return fail(status, e.message, e.code);
      }
      console.error('[api]', e);
      return fail(500, 'Something went wrong. Please try again.');
    }
  };
}
