import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { FargateServiceStack, FargateServiceConfig } from '../lib/fargate-service-stack';

const base: FargateServiceConfig = {
  appName: 'test-app',
  environment: 'dev',
  vpcId: '',
  appSubnetIds: '',
  publicLoadBalancer: true,
  albSubnetIds: '',
  maxAzs: 2,
  natGateways: 1,
  containerImage: '',
  portalName: 'Service Portal',
  orgName: 'Test Org',
  allowedEmailDomains: 'gov.pg',
  containerPort: 3000,
  healthCheckPath: '/api/health',
  cpu: 512,
  memoryMiB: 1024,
  desiredCount: 2,
  minCapacity: 2,
  maxCapacity: 6,
  cpuTargetPercent: 60,
  certificateArn: '',
  domainName: '',
  hostedZoneId: '',
  allowedIngressCidr: '0.0.0.0/0',
  logRetentionDays: 30,
  useSpot: false,
  accessInstance: false,
};

const synth = (overrides: Partial<FargateServiceConfig> = {}) => {
  const app = new cdk.App();
  const stack = new FargateServiceStack(app, 'TestStack', {
    config: { ...base, ...overrides },
    env: { account: '111111111111', region: 'ap-southeast-2' },
  });
  return Template.fromStack(stack);
};

test('creates a Fargate service in private subnets with circuit breaker', () => {
  const t = synth();
  t.hasResourceProperties('AWS::ECS::Service', {
    DesiredCount: 2,
    DeploymentConfiguration: Match.objectLike({
      DeploymentCircuitBreaker: { Enable: true, Rollback: true },
    }),
    NetworkConfiguration: {
      AwsvpcConfiguration: Match.objectLike({ AssignPublicIp: 'DISABLED' }),
    },
  });
  t.hasResourceProperties('AWS::ECS::TaskDefinition', {
    Cpu: '512',
    Memory: '1024',
    RequiresCompatibilities: ['FARGATE'],
  });
});

test('creates an internet-facing ALB and auto scaling', () => {
  const t = synth();
  t.hasResourceProperties('AWS::ElasticLoadBalancingV2::LoadBalancer', {
    Scheme: 'internet-facing',
  });
  t.resourceCountIs('AWS::ApplicationAutoScaling::ScalingPolicy', 3);
});

test('adds HTTPS listener and redirect when a certificate is given', () => {
  const t = synth({
    certificateArn: 'arn:aws:acm:ap-southeast-2:111111111111:certificate/abc',
  });
  t.hasResourceProperties('AWS::ElasticLoadBalancingV2::Listener', { Port: 443, Protocol: 'HTTPS' });
  t.hasResourceProperties('AWS::ElasticLoadBalancingV2::Listener', {
    Port: 80,
    DefaultActions: [Match.objectLike({ Type: 'redirect' })],
  });
});

test('portal gets Cognito, DynamoDB and a session secret wired into the container', () => {
  const t = synth();
  t.hasResourceProperties('AWS::Cognito::UserPool', {
    Policies: { PasswordPolicy: Match.objectLike({ MinimumLength: 12, RequireSymbols: true }) },
  });
  t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
    GenerateSecret: false,
    ExplicitAuthFlows: Match.arrayWith(['ALLOW_USER_PASSWORD_AUTH']),
    PreventUserExistenceErrors: 'ENABLED',
  });
  t.hasResourceProperties('AWS::DynamoDB::GlobalTable', {
    KeySchema: [
      { AttributeName: 'userId', KeyType: 'HASH' },
      { AttributeName: 'id', KeyType: 'RANGE' },
    ],
  });
  t.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: [
      Match.objectLike({
        PortMappings: [Match.objectLike({ ContainerPort: 3000 })],
        Environment: Match.arrayWith([
          { Name: 'ALLOWED_EMAIL_DOMAINS', Value: 'gov.pg' },
          Match.objectLike({ Name: 'COGNITO_USER_POOL_ID' }),
          Match.objectLike({ Name: 'REQUESTS_TABLE' }),
        ]),
        Secrets: [Match.objectLike({ Name: 'SESSION_SECRET' })],
      }),
    ],
  });
  t.hasResourceProperties('AWS::ElasticLoadBalancingV2::TargetGroup', { HealthCheckPath: '/api/health' });
});

test('a registry image can replace the bundled portal', () => {
  const t = synth({ containerImage: 'public.ecr.aws/nginx/nginx:stable' });
  t.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: [Match.objectLike({ Image: 'public.ecr.aws/nginx/nginx:stable' })],
  });
});

test('internal load balancer option keeps the ALB and tasks off the internet', () => {
  const t = synth({ publicLoadBalancer: false, allowedIngressCidr: '10.0.0.0/8' });
  t.hasResourceProperties('AWS::ElasticLoadBalancingV2::LoadBalancer', { Scheme: 'internal' });
  t.hasResourceProperties('AWS::EC2::SecurityGroup', {
    SecurityGroupIngress: Match.arrayWith([Match.objectLike({ CidrIp: '10.0.0.0/8', FromPort: 80 })]),
  });
});

test('domain + hosted zone: DNS-validated certificate, HTTPS listener and internal record', () => {
  const t = synth({ domainName: 'ssp.digital.gov.pg', hostedZoneId: 'Z09873413VHCA0B2ZLHP5', publicLoadBalancer: false });
  t.hasResourceProperties('AWS::CertificateManager::Certificate', {
    DomainName: 'ssp.digital.gov.pg',
    SubjectAlternativeNames: ['internal.ssp.digital.gov.pg'],
    ValidationMethod: 'DNS',
    DomainValidationOptions: Match.arrayWith([Match.objectLike({ HostedZoneId: 'Z09873413VHCA0B2ZLHP5' })]),
  });
  t.hasResourceProperties('AWS::ElasticLoadBalancingV2::Listener', { Port: 443, Protocol: 'HTTPS' });
  t.hasResourceProperties('AWS::ElasticLoadBalancingV2::Listener', { Port: 80, DefaultActions: [Match.objectLike({ Type: 'redirect' })] });
  t.hasResourceProperties('AWS::Route53::RecordSet', { Name: 'internal.ssp.digital.gov.pg.', Type: 'A', HostedZoneId: 'Z09873413VHCA0B2ZLHP5' });
});

test('no domain configured: plain HTTP, no certificate or DNS record', () => {
  const t = synth();
  t.resourceCountIs('AWS::CertificateManager::Certificate', 0);
  t.resourceCountIs('AWS::Route53::RecordSet', 0);
});

test('access instance: SSM-only, no inbound, encrypted, tags propagate to volumes', () => {
  const t = synth({ accessInstance: true, publicLoadBalancer: false });
  t.hasResourceProperties('AWS::EC2::Instance', {
    InstanceType: 't4g.nano',
    PropagateTagsToVolumeOnCreation: true,
    BlockDeviceMappings: [Match.objectLike({ Ebs: Match.objectLike({ Encrypted: true, VolumeType: 'gp3' }) })],
  });
  const sgs = Object.values(t.findResources('AWS::EC2::SecurityGroup')) as any[];
  const accessSg = sgs.find((s) => s.Properties.GroupDescription.startsWith('SSM access'));
  expect(accessSg.Properties.SecurityGroupIngress).toBeUndefined();
  t.hasResourceProperties('AWS::IAM::Role', {
    ManagedPolicyArns: Match.arrayWith([Match.objectLike({ 'Fn::Join': Match.arrayWith([Match.arrayWith([Match.stringLikeRegexp('AmazonSSMManagedInstanceCore')])]) })]),
  });
});

test('no access instance by default', () => {
  synth().resourceCountIs('AWS::EC2::Instance', 0);
});
