import { SignJWT, jwtVerify } from 'jose';

/** Edge-safe session helpers (used by middleware and server code). */

export const SESSION_COOKIE = 'sp_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export interface SessionUser {
  sub: string;
  email: string;
  name: string;
}

function secretKey(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET must be set (32+ characters) in production');
    }
    return new TextEncoder().encode('dev-only-insecure-session-secret-change-me-please');
  }
  return new TextEncoder().encode(s);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
    if (!payload.sub) return null;
    return { sub: payload.sub, email: String(payload.email ?? ''), name: String(payload.name ?? '') };
  } catch {
    return null;
  }
}
