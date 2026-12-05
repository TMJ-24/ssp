import 'server-only';

const list = (v?: string) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const config = {
  portalName: process.env.PORTAL_NAME || 'Service Portal',
  orgName: process.env.ORG_NAME || 'Digital Government Platform',
  region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'ap-southeast-2',
  cognito: {
    userPoolId: process.env.COGNITO_USER_POOL_ID || '',
    clientId: process.env.COGNITO_CLIENT_ID || '',
  },
  requestsTable: process.env.REQUESTS_TABLE || '',
  allowedEmailDomains: list(process.env.ALLOWED_EMAIL_DOMAINS),
};

export const authMode = (): 'cognito' | 'local' =>
  config.cognito.userPoolId && config.cognito.clientId ? 'cognito' : 'local';

export const storeMode = (): 'dynamodb' | 'memory' => (config.requestsTable ? 'dynamodb' : 'memory');

export function isAllowedEmail(email: string): boolean {
  if (config.allowedEmailDomains.length === 0) return true;
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  return config.allowedEmailDomains.some((d) => domain === d || domain.endsWith(`.${d}`));
}
