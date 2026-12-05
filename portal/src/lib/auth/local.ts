import 'server-only';
import { randomInt, randomUUID, scryptSync, timingSafeEqual, randomBytes } from 'node:crypto';
import { AuthError } from './errors';
import type { AuthProvider } from './provider';

/**
 * In-memory auth for local development only (used when Cognito env vars are not set).
 * Verification codes are returned to the UI so you can test flows without email.
 */

interface LocalUser {
  sub: string;
  name: string;
  email: string;
  hash: string;
  salt: string;
  confirmed: boolean;
  code?: { value: string; expires: number; purpose: 'confirm' | 'reset' };
}

const g = globalThis as unknown as { __spUsers?: Map<string, LocalUser> };
const users = (g.__spUsers ??= new Map<string, LocalUser>());

const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 64).toString('hex');
const key = (email: string) => email.trim().toLowerCase();
const newCode = () => String(randomInt(100000, 999999));

export function checkPasswordPolicy(pw: string) {
  const problems: string[] = [];
  if (pw.length < 12) problems.push('at least 12 characters');
  if (!/[a-z]/.test(pw)) problems.push('a lowercase letter');
  if (!/[A-Z]/.test(pw)) problems.push('an uppercase letter');
  if (!/\d/.test(pw)) problems.push('a number');
  if (!/[^A-Za-z0-9]/.test(pw)) problems.push('a symbol');
  if (problems.length) throw new AuthError('WEAK_PASSWORD', `Password needs ${problems.join(', ')}.`);
}

function issueCode(u: LocalUser, purpose: 'confirm' | 'reset') {
  u.code = { value: newCode(), expires: Date.now() + 15 * 60_000, purpose };
  console.info(`[local-auth] ${purpose} code for ${u.email}: ${u.code.value}`);
  return { devCode: u.code.value };
}

function useCode(u: LocalUser, code: string, purpose: 'confirm' | 'reset') {
  if (!u.code || u.code.purpose !== purpose || u.code.value !== code.trim())
    throw new AuthError('INVALID_CODE', 'That code is not correct.');
  if (Date.now() > u.code.expires) throw new AuthError('EXPIRED_CODE', 'That code has expired. Request a new one.');
  u.code = undefined;
}

export const localProvider: AuthProvider = {
  async signUp({ name, email, password }) {
    const k = key(email);
    if (users.get(k)?.confirmed) throw new AuthError('USER_EXISTS', 'An account with this email already exists.');
    checkPasswordPolicy(password);
    const salt = randomBytes(16).toString('hex');
    const u: LocalUser = { sub: randomUUID(), name, email: k, salt, hash: hashPw(password, salt), confirmed: false };
    users.set(k, u);
    return issueCode(u, 'confirm');
  },

  async confirmSignUp({ email, code }) {
    const u = users.get(key(email));
    if (!u) throw new AuthError('INVALID_CODE', 'That code is not correct.');
    useCode(u, code, 'confirm');
    u.confirmed = true;
  },

  async resendCode({ email }) {
    const u = users.get(key(email));
    if (!u || u.confirmed) return {};
    return issueCode(u, 'confirm');
  },

  async signIn({ email, password }) {
    const u = users.get(key(email));
    const ok =
      u && timingSafeEqual(Buffer.from(hashPw(password, u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
    if (!u || !ok) throw new AuthError('INVALID_CREDENTIALS', 'Incorrect email or password.');
    if (!u.confirmed) throw new AuthError('NOT_CONFIRMED', 'Please verify your email before signing in.');
    return { sub: u.sub, email: u.email, name: u.name };
  },

  async forgotPassword({ email }) {
    const u = users.get(key(email));
    if (!u || !u.confirmed) return {};
    return issueCode(u, 'reset');
  },

  async resetPassword({ email, code, password }) {
    const u = users.get(key(email));
    if (!u) throw new AuthError('INVALID_CODE', 'That code is not correct.');
    useCode(u, code, 'reset');
    checkPasswordPolicy(password);
    u.salt = randomBytes(16).toString('hex');
    u.hash = hashPw(password, u.salt);
  },
};
