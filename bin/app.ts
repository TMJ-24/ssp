#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { FargateServiceStack, FargateServiceConfig } from '../lib/fargate-service-stack';
import { PipelineStack, PipelineConfig } from '../lib/pipeline-stack';
import { applyStandardTags } from '../lib/tags';

const app = new cdk.App();

// Read a context value (from cdk.json or `-c key=value` on the CLI).
const ctx = <T>(key: string, fallback: T): T => {
  const v = app.node.tryGetContext(key);
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof fallback === 'number') return Number(v) as unknown as T;
  if (typeof fallback === 'boolean') return (v === true || v === 'true') as unknown as T;
  return v as T;
};

const appName = ctx<string>('appName', 'ssp');
const environment = ctx<string>('environment', 'dev');

const config: FargateServiceConfig = {
  appName,
  environment,
  vpcId: ctx('vpcId', ''),
  appSubnetIds: ctx('appSubnetIds', ''),
  publicLoadBalancer: ctx('publicLoadBalancer', true),
  albSubnetIds: ctx('albSubnetIds', ''),
  maxAzs: ctx('maxAzs', 2),
  natGateways: ctx('natGateways', 1),
  containerImage: ctx('containerImage', ''),
  portalName: ctx('portalName', 'Service Portal'),
  orgName: ctx('orgName', 'Digital Government Platform'),
  allowedEmailDomains: ctx('allowedEmailDomains', ''),
  containerPort: ctx('containerPort', 3000),
  healthCheckPath: ctx('healthCheckPath', '/api/health'),
  cpu: ctx('cpu', 512),
  memoryMiB: ctx('memoryMiB', 1024),
  desiredCount: ctx('desiredCount', 2),
  minCapacity: ctx('minCapacity', 2),
  maxCapacity: ctx('maxCapacity', 6),
  cpuTargetPercent: ctx('cpuTargetPercent', 60),
  certificateArn: ctx('certificateArn', ''),
  domainName: ctx('domainName', ''),
  hostedZoneId: ctx('hostedZoneId', ''),
  allowedIngressCidr: ctx('allowedIngressCidr', '0.0.0.0/0'),
  logRetentionDays: ctx('logRetentionDays', 30),
  useSpot: ctx('useSpot', false),
  accessInstance: ctx('accessInstance', false),
};

const appStackName = `${appName}-${environment}-fargate`;
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION,
};

const stack = new FargateServiceStack(app, appStackName, {
  config,
  // Account/region come from your AWS profile. Required when looking up an existing VPC.
  env,
  description: `ECS Fargate service for ${appName} (${environment})`,
});

// ---------- CI/CD pipeline (deploy once by hand; it then deploys the app stack on every push) ----------
const p = (app.node.tryGetContext('pipeline') ?? {}) as Partial<PipelineConfig>;
const num = (v: unknown, d: number) => (v === undefined || v === null || v === '' ? d : Number(v));
const pipelineConfig: PipelineConfig = {
  appName,
  environment,
  appStackName,
  sourceProvider: (ctx('pipelineSource', p.sourceProvider ?? 'codecommit') as PipelineConfig['sourceProvider']),
  branch: ctx('pipelineBranch', p.branch ?? 'main'),
  codecommitRepoName: p.codecommitRepoName ?? '',
  githubConnectionArn: ctx('githubConnectionArn', p.githubConnectionArn ?? ''),
  githubOwner: ctx('githubOwner', p.githubOwner ?? ''),
  githubRepo: ctx('githubRepo', p.githubRepo ?? ''),
  requireApproval: ctx('requireApproval', p.requireApproval ?? environment === 'prod'),
  notificationEmail: ctx('notificationEmail', p.notificationEmail ?? ''),
  inspectorCriticalThreshold: num(p.inspectorCriticalThreshold, 0),
  inspectorHighThreshold: num(p.inspectorHighThreshold, 5),
};

const pipelineStack = new PipelineStack(app, `${appName}-${environment}-pipeline`, {
  config: pipelineConfig,
  env,
  description: `CI/CD pipeline for ${appName} (${environment})`,
});

// Standard tags on every resource. Keys/values follow the org tag policy (see lib/tags.ts).
const extraTags = (app.node.tryGetContext('tags') ?? {}) as Record<string, string>;
for (const s of [stack, pipelineStack]) applyStandardTags(s, appName, environment, extraTags);
