export type AuthErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'USER_EXISTS'
  | 'NOT_CONFIRMED'
  | 'INVALID_CODE'
  | 'EXPIRED_CODE'
  | 'WEAK_PASSWORD'
  | 'TOO_MANY_ATTEMPTS'
  | 'USER_NOT_FOUND'
  | 'DOMAIN_NOT_ALLOWED'
  | 'UNKNOWN';

export class AuthError extends Error {
  constructor(public code: AuthErrorCode, message: string) {
    super(message);
  }
}
