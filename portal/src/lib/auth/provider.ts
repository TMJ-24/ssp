import 'server-only';
import { authMode } from '@/lib/config';
import type { SessionUser } from '@/lib/session';
import { cognitoProvider } from './cognito';
import { localProvider } from './local';

export { AuthError } from './errors';

export interface SignUpResult {
  /** Only returned in local dev mode so the code can be shown on screen. */
  devCode?: string;
}

export interface AuthProvider {
  signUp(input: { name: string; email: string; password: string }): Promise<SignUpResult>;
  confirmSignUp(input: { email: string; code: string }): Promise<void>;
  resendCode(input: { email: string }): Promise<SignUpResult>;
  signIn(input: { email: string; password: string }): Promise<SessionUser>;
  forgotPassword(input: { email: string }): Promise<SignUpResult>;
  resetPassword(input: { email: string; code: string; password: string }): Promise<void>;
}

export function getAuthProvider(): AuthProvider {
  return authMode() === 'cognito' ? cognitoProvider : localProvider;
}
