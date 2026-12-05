import 'server-only';
import {
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { decodeJwt } from 'jose';
import { config } from '@/lib/config';
import { AuthError } from './errors';
import type { AuthProvider } from './provider';

let client: CognitoIdentityProviderClient | undefined;
const cip = () => (client ??= new CognitoIdentityProviderClient({ region: config.region }));
const ClientId = () => config.cognito.clientId;

function mapError(err: unknown): never {
  const name = (err as { name?: string })?.name ?? '';
  const msg = (err as { message?: string })?.message ?? 'Something went wrong';
  switch (name) {
    case 'NotAuthorizedException':
      throw new AuthError('INVALID_CREDENTIALS', 'Incorrect email or password.');
    case 'UserNotFoundException':
      // Avoid account enumeration: same message as a wrong password.
      throw new AuthError('INVALID_CREDENTIALS', 'Incorrect email or password.');
    case 'UsernameExistsException':
      throw new AuthError('USER_EXISTS', 'An account with this email already exists.');
    case 'UserNotConfirmedException':
      throw new AuthError('NOT_CONFIRMED', 'Please verify your email before signing in.');
    case 'CodeMismatchException':
      throw new AuthError('INVALID_CODE', 'That code is not correct.');
    case 'ExpiredCodeException':
      throw new AuthError('EXPIRED_CODE', 'That code has expired. Request a new one.');
    case 'InvalidPasswordException':
      throw new AuthError('WEAK_PASSWORD', msg.replace(/^Password does not conform to policy: /, ''));
    case 'LimitExceededException':
    case 'TooManyRequestsException':
    case 'TooManyFailedAttemptsException':
      throw new AuthError('TOO_MANY_ATTEMPTS', 'Too many attempts. Please wait a few minutes and try again.');
    default:
      console.error('[cognito]', name, msg);
      throw new AuthError('UNKNOWN', 'We could not complete that request. Please try again.');
  }
}

export const cognitoProvider: AuthProvider = {
  async signUp({ name, email, password }) {
    try {
      await cip().send(
        new SignUpCommand({
          ClientId: ClientId(),
          Username: email,
          Password: password,
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'name', Value: name },
          ],
        }),
      );
      return {};
    } catch (e) {
      mapError(e);
    }
  },

  async confirmSignUp({ email, code }) {
    try {
      await cip().send(new ConfirmSignUpCommand({ ClientId: ClientId(), Username: email, ConfirmationCode: code }));
    } catch (e) {
      mapError(e);
    }
  },

  async resendCode({ email }) {
    try {
      await cip().send(new ResendConfirmationCodeCommand({ ClientId: ClientId(), Username: email }));
      return {};
    } catch (e) {
      mapError(e);
    }
  },

  async signIn({ email, password }) {
    try {
      const res = await cip().send(
        new InitiateAuthCommand({
          ClientId: ClientId(),
          AuthFlow: 'USER_PASSWORD_AUTH',
          AuthParameters: { USERNAME: email, PASSWORD: password },
        }),
      );
      const idToken = res.AuthenticationResult?.IdToken;
      if (!idToken) {
        // Challenges (MFA, NEW_PASSWORD_REQUIRED) are not handled in this template.
        throw new AuthError('UNKNOWN', `Additional sign-in step required: ${res.ChallengeName ?? 'unknown'}`);
      }
      // Token came straight from Cognito over TLS, so decoding its claims is sufficient here.
      const claims = decodeJwt(idToken);
      return {
        sub: String(claims.sub),
        email: String(claims.email ?? email),
        name: String(claims.name ?? email.split('@')[0]),
      };
    } catch (e) {
      if (e instanceof AuthError) throw e;
      mapError(e);
    }
  },

  async forgotPassword({ email }) {
    try {
      await cip().send(new ForgotPasswordCommand({ ClientId: ClientId(), Username: email }));
    } catch (e) {
      const name = (e as { name?: string })?.name;
      // Don't reveal whether an account exists.
      if (name !== 'UserNotFoundException') mapError(e);
    }
    return {};
  },

  async resetPassword({ email, code, password }) {
    try {
      await cip().send(
        new ConfirmForgotPasswordCommand({
          ClientId: ClientId(),
          Username: email,
          ConfirmationCode: code,
          Password: password,
        }),
      );
    } catch (e) {
      mapError(e);
    }
  },
};
