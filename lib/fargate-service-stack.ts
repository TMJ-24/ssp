import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecsPatterns from 'aws-cdk-lib/aws-ecs-patterns';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Platform } from 'aws-cdk-lib/aws-ecr-assets';
import * as path from 'path';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';

export interface FargateServiceConfig {
  appName: string;
  environment: string;
  /** Existing VPC ID to deploy into (e.g. a landing-zone VPC). Leave empty to create a new VPC. */
  vpcId: string;
  /**
   * Existing VPC only: comma-separated subnet IDs for the Fargate tasks (and an internal ALB).
   * Empty = all private subnets CDK finds in the VPC.
   */
  appSubnetIds: string;
  /** Internet-facing ALB (true) or internal ALB reachable only from your network (false). */
  publicLoadBalancer: boolean;
  /** Public ALB in an existing VPC: comma-separated public subnet IDs. Empty = public subnets CDK finds. */
  albSubnetIds: string;
  maxAzs: number;
  natGateways: number;
  /**
   * Leave empty to build the Service Portal from ./portal (needs Docker on deploy).
   * Or set any image URI: ECR (<acct>.dkr.ecr.<region>.amazonaws.com/repo:tag) or public.
   */
  containerImage: string;
  /** Display name and organisation shown in the portal. */
  portalName: string;
  orgName: string;
  /** Comma-separated email domains allowed to register (e.g. "gov.pg"). Empty = any. */
  allowedEmailDomains: string;
  containerPort: number;
  healthCheckPath: string;
  /** Fargate CPU units: 256 | 512 | 1024 | 2048 | 4096 | 8192 | 16384 */
  cpu: number;
  memoryMiB: number;
  desiredCount: number;
  minCapacity: number;
  maxCapacity: number;
  cpuTargetPercent: number;
  /** ACM certificate ARN. When set, the ALB listens on 443 and redirects 80 -> 443. */
  certificateArn: string;
  /**
   * Public domain for the portal (e.g. ssp.digital.gov.pg) and the Route 53 hosted zone ID for it.
   * When both are set (and certificateArn is empty), the stack issues a DNS-validated ACM certificate
   * for the domain plus `internal.<domain>`, serves HTTPS and creates `internal.<domain>` -> internal ALB.
   * The zone must be delegated publicly first, or certificate validation never completes.
   */
  domainName: string;
  hostedZoneId: string;
  allowedIngressCidr: string;
  logRetentionDays: number;
  /** Run tasks on FARGATE_SPOT (cheaper, can be interrupted). Good for dev/test. */
  useSpot: boolean;
  /**
   * Small Session Manager "access" instance in the app subnets, for reaching the internal ALB from a
   * laptop without network connectivity (SSM port forwarding). No inbound rules, no public IP.
   */
  accessInstance: boolean;
}

export interface FargateServiceStackProps extends cdk.StackProps {
  config: FargateServiceConfig;
}

export class FargateServiceStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: FargateServiceStackProps) {
    super(scope, id, props);
    const c = props.config;
    const name = `${c.appName}-${c.environment}`;
    const isProd = ['prod', 'prd', 'production'].includes(c.environment.toLowerCase());

    // ---------- Networking ----------
    const vpc = c.vpcId
      ? ec2.Vpc.fromLookup(this, 'Vpc', { vpcId: c.vpcId })
      : new ec2.Vpc(this, 'Vpc', {
          maxAzs: c.maxAzs,
          natGateways: c.natGateways,
          subnetConfiguration: [
            { name: 'public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
            { name: 'app', subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS, cidrMask: 22 },
          ],
          flowLogs: {
            all: { trafficType: ec2.FlowLogTrafficType.REJECT },
          },
        });

    const ids = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
    const appSubnets: ec2.SubnetSelection = ids(c.appSubnetIds).length
      ? { subnetFilters: [ec2.SubnetFilter.byIds(ids(c.appSubnetIds))] }
      : { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS };
    const albSubnets: ec2.SubnetSelection = !c.publicLoadBalancer
      ? appSubnets
      : ids(c.albSubnetIds).length
        ? { subnetFilters: [ec2.SubnetFilter.byIds(ids(c.albSubnetIds))] }
        : { subnetType: ec2.SubnetType.PUBLIC };

    // ---------- ECS cluster ----------
    const cluster = new ecs.Cluster(this, 'Cluster', {
      vpc,
      clusterName: `${name}-cluster`,
      containerInsightsV2: ecs.ContainerInsights.ENABLED,
      enableFargateCapacityProviders: true,
    });

    // ---------- Logs ----------
    const logGroup = new logs.LogGroup(this, 'LogGroup', {
      logGroupName: `/ecs/${name}`,
      retention: c.logRetentionDays as logs.RetentionDays,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    // ALB access logs bucket
    const albLogsBucket = new s3.Bucket(this, 'AlbAccessLogs', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      lifecycleRules: [{ expiration: cdk.Duration.days(90) }],
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    // ---------- Portal auth: Cognito user pool ----------
    const userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `${name}-users`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      keepOriginal: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
        fullname: { required: true, mutable: true },
      },
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
        tempPasswordValidity: cdk.Duration.days(3),
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      userVerification: {
        emailSubject: `Your ${c.portalName} verification code`,
        emailBody: `Your ${c.portalName} verification code is {####}. It expires in 24 hours.`,
        emailStyle: cognito.VerificationEmailStyle.CODE,
      },
      deletionProtection: isProd,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    const userPoolClient = userPool.addClient('PortalClient', {
      userPoolClientName: `${name}-portal`,
      generateSecret: false,
      authFlows: { userPassword: true },
      preventUserExistenceErrors: true,
      accessTokenValidity: cdk.Duration.hours(1),
      idTokenValidity: cdk.Duration.hours(1),
      refreshTokenValidity: cdk.Duration.days(1),
      enableTokenRevocation: true,
    });

    // ---------- Portal data: service requests ----------
    const requestsTable = new dynamodb.TableV2(this, 'RequestsTable', {
      tableName: `${name}-service-requests`,
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'id', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: isProd,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    // ---------- Portal session signing key ----------
    const sessionSecret = new secretsmanager.Secret(this, 'SessionSecret', {
      secretName: `${name}/portal/session-secret`,
      description: 'Signs Service Portal session cookies',
      generateSecretString: { passwordLength: 64, excludePunctuation: true },
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    // ---------- Container image ----------
    const image = c.containerImage
      ? ecs.ContainerImage.fromRegistry(c.containerImage)
      : ecs.ContainerImage.fromAsset(path.join(__dirname, '..', 'portal'), {
          platform: Platform.LINUX_AMD64,
          exclude: ['node_modules', '.next', '.env*'],
        });

    // ---------- TLS (optional) ----------
    const zone = c.domainName && c.hostedZoneId
      ? route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', { hostedZoneId: c.hostedZoneId, zoneName: c.domainName })
      : undefined;
    const internalName = c.domainName ? `internal.${c.domainName}` : '';
    const certificate: acm.ICertificate | undefined = c.certificateArn
      ? acm.Certificate.fromCertificateArn(this, 'Cert', c.certificateArn)
      : zone
        ? new acm.Certificate(this, 'Cert', {
            domainName: c.domainName,
            subjectAlternativeNames: [internalName],
            validation: acm.CertificateValidation.fromDns(zone),
          })
        : undefined;

    // ---------- Load balancer ----------
    // Internal when deploying into a landing-zone VPC without an internet gateway; public
    // access then comes through central ingress (network account, CloudFront/WAF, etc.).
    const loadBalancer = new elbv2.ApplicationLoadBalancer(this, 'Alb', {
      vpc,
      loadBalancerName: `${name}-alb`.slice(0, 32),
      internetFacing: c.publicLoadBalancer,
      vpcSubnets: albSubnets,
      dropInvalidHeaderFields: true,
    });

    // ---------- Fargate service ----------
    const service = new ecsPatterns.ApplicationLoadBalancedFargateService(this, 'Service', {
      cluster,
      serviceName: `${name}-svc`,
      loadBalancer,
      openListener: false, // ingress is restricted below
      cpu: c.cpu,
      memoryLimitMiB: c.memoryMiB,
      desiredCount: c.desiredCount,
      runtimePlatform: {
        cpuArchitecture: ecs.CpuArchitecture.X86_64,
        operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
      },
      taskSubnets: appSubnets,
      assignPublicIp: false,
      circuitBreaker: { enable: true, rollback: true },
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      healthCheckGracePeriod: cdk.Duration.seconds(60),
      enableExecuteCommand: !isProd,
      capacityProviderStrategies: c.useSpot
        ? [
            { capacityProvider: 'FARGATE_SPOT', weight: 4 },
            { capacityProvider: 'FARGATE', weight: 1, base: 1 },
          ]
        : [{ capacityProvider: 'FARGATE', weight: 1 }],
      ...(certificate
        ? {
            certificate,
            protocol: elbv2.ApplicationProtocol.HTTPS,
            redirectHTTP: true,
            sslPolicy: elbv2.SslPolicy.RECOMMENDED_TLS,
          }
        : {}),
      taskImageOptions: {
        image,
        containerName: 'app',
        containerPort: c.containerPort,
        environment: {
          APP_ENV: c.environment,
          AWS_REGION: this.region,
          PORTAL_NAME: c.portalName,
          ORG_NAME: c.orgName,
          ALLOWED_EMAIL_DOMAINS: c.allowedEmailDomains,
          COGNITO_USER_POOL_ID: userPool.userPoolId,
          COGNITO_CLIENT_ID: userPoolClient.userPoolClientId,
          REQUESTS_TABLE: requestsTable.tableName,
          TZ: 'Pacific/Port_Moresby',
        },
        secrets: {
          SESSION_SECRET: ecs.Secret.fromSecretsManager(sessionSecret),
        },
        logDriver: ecs.LogDrivers.awsLogs({ streamPrefix: 'app', logGroup }),
      },
    });

    // Allow ECR pulls for private images in this account (no-op for public images).
    service.taskDefinition.obtainExecutionRole().addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy'),
    );

    // Task role: read/write service requests only.
    requestsTable.grantReadWriteData(service.taskDefinition.taskRole);

    // ---------- ALB hardening ----------
    const albSg = service.loadBalancer.connections.securityGroups[0];
    const listenPorts = certificate ? [80, 443] : [80];
    for (const port of listenPorts) {
      albSg.addIngressRule(ec2.Peer.ipv4(c.allowedIngressCidr), ec2.Port.tcp(port), `HTTP(S) ${port}`);
    }
    service.loadBalancer.logAccessLogs(albLogsBucket, 'alb');

    // ---------- Target group health check ----------
    service.targetGroup.configureHealthCheck({
      path: c.healthCheckPath,
      healthyHttpCodes: '200-399',
      interval: cdk.Duration.seconds(30),
      timeout: cdk.Duration.seconds(5),
      healthyThresholdCount: 2,
      unhealthyThresholdCount: 3,
    });
    service.targetGroup.setAttribute('deregistration_delay.timeout_seconds', '30');

    // ---------- Auto scaling ----------
    const scaling = service.service.autoScaleTaskCount({
      minCapacity: c.minCapacity,
      maxCapacity: c.maxCapacity,
    });
    scaling.scaleOnCpuUtilization('CpuScaling', {
      targetUtilizationPercent: c.cpuTargetPercent,
      scaleInCooldown: cdk.Duration.seconds(120),
      scaleOutCooldown: cdk.Duration.seconds(60),
    });
    scaling.scaleOnMemoryUtilization('MemoryScaling', {
      targetUtilizationPercent: 75,
    });
    scaling.scaleOnRequestCount('RequestScaling', {
      requestsPerTarget: 1000,
      targetGroup: service.targetGroup,
    });

    // ---------- DNS: internal.<domain> -> internal ALB (staff on the network) ----------
    if (zone) {
      new route53.ARecord(this, 'InternalRecord', {
        zone,
        recordName: internalName,
        target: route53.RecordTarget.fromAlias(new targets.LoadBalancerTarget(service.loadBalancer)),
        comment: 'Service Portal internal ALB. The apex record should point at the public perimeter.',
      });
      new cdk.CfnOutput(this, 'InternalUrl', { value: `https://${internalName}` });
    }

    // ---------- Optional Session Manager access instance ----------
    if (c.accessInstance) {
      const accessSg = new ec2.SecurityGroup(this, 'AccessSg', {
        vpc,
        description: 'SSM access instance: no inbound, outbound only',
        allowAllOutbound: true,
      });
      const access = new ec2.Instance(this, 'AccessInstance', {
        vpc,
        vpcSubnets: appSubnets,
        instanceName: `${name}-access`,
        instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.NANO),
        machineImage: ec2.MachineImage.latestAmazonLinux2023({ cpuType: ec2.AmazonLinuxCpuType.ARM_64 }),
        securityGroup: accessSg,
        ssmSessionPermissions: true,
        requireImdsv2: true,
        propagateTagsToVolumeOnCreation: true, // tag policy also applies to ec2:volume
        blockDevices: [{ deviceName: '/dev/xvda', volume: ec2.BlockDeviceVolume.ebs(8, { encrypted: true, volumeType: ec2.EbsDeviceVolumeType.GP3 }) }],
      });
      new cdk.CfnOutput(this, 'AccessInstanceId', { value: access.instanceId });
      const host = c.domainName ? `internal.${c.domainName}` : service.loadBalancer.loadBalancerDnsName;
      const port = certificate ? '443' : '80';
      new cdk.CfnOutput(this, 'AccessTunnelCommand', {
        description: 'Run on your laptop (AWS CLI v2 + Session Manager plugin), then browse the local port',
        value: cdk.Fn.join('', [
          'aws ssm start-session --region ', this.region, ' --target ', access.instanceId,
          ' --document-name AWS-StartPortForwardingSessionToRemoteHost',
          ` --parameters host=${host},portNumber=${port},localPortNumber=8443`,
        ]),
      });
    }

    // ---------- Outputs ----------
    const scheme = certificate ? 'https' : 'http';
    new cdk.CfnOutput(this, 'ServiceUrl', {
      value: `${scheme}://${service.loadBalancer.loadBalancerDnsName}`,
    });
    new cdk.CfnOutput(this, 'AlbDnsName', { value: service.loadBalancer.loadBalancerDnsName });
    new cdk.CfnOutput(this, 'ClusterName', { value: cluster.clusterName });
    new cdk.CfnOutput(this, 'ServiceName', { value: service.service.serviceName });
    new cdk.CfnOutput(this, 'LogGroupName', { value: logGroup.logGroupName });
    new cdk.CfnOutput(this, 'VpcId', { value: vpc.vpcId });
    new cdk.CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new cdk.CfnOutput(this, 'UserPoolClientId', { value: userPoolClient.userPoolClientId });
    new cdk.CfnOutput(this, 'RequestsTableName', { value: requestsTable.tableName });
  }
}
