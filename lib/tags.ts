import * as cdk from 'aws-cdk-lib';
import { IConstruct } from 'constructs';

/**
 * Org tag policy (landing zone): key `environment` must be lowercase with a value of dev | tst | prd.
 * Stack names keep the friendlier `dev` / `test` / `prod`; only the tag value is mapped.
 */
const ENV_TAG_VALUES: Record<string, string> = {
  dev: 'dev', development: 'dev',
  tst: 'tst', test: 'tst', staging: 'tst', uat: 'tst',
  prd: 'prd', prod: 'prd', production: 'prd',
};

export function environmentTagValue(environment: string): string {
  const v = ENV_TAG_VALUES[environment.toLowerCase()];
  if (!v) throw new Error(`environment "${environment}" has no tag-policy value (allowed: dev, tst, prd)`);
  return v;
}

export function applyStandardTags(scope: IConstruct, appName: string, environment: string, extra: Record<string, string> = {}) {
  cdk.Tags.of(scope).add('environment', environmentTagValue(environment));
  cdk.Tags.of(scope).add('Application', appName);
  cdk.Tags.of(scope).add('ManagedBy', 'aws-cdk');
  for (const [k, v] of Object.entries(extra)) cdk.Tags.of(scope).add(k, v);
}
