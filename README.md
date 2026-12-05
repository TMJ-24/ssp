# AWS CDK – Service Portal on ECS Fargate

A TypeScript CDK app that deploys the **Service Portal** (Next.js, in `portal/`) on **ECS Fargate**
behind an **Application Load Balancer**, with **Amazon Cognito** sign-in and **DynamoDB** storage.

```
Users ──▶ ALB (public subnets) ──▶ Fargate tasks: Service Portal (private subnets)
                                        ├─▶ Cognito user pool   (sign-up, verify, sign-in, reset)
                                        ├─▶ DynamoDB table      (service requests)
                                        ├─▶ Secrets Manager     (session signing key)
                                        └─▶ CloudWatch Logs
```

## The portal

| Area | Pages |
|---|---|
| Landing | `/`: hero, service catalogue, how it works, security, call to action |
| Auth | `/sign-in`, `/sign-up`, `/verify` (email code), `/forgot-password` (code + new password) |
| Dashboard | `/dashboard` overview (stats, recent requests, popular services), `/dashboard/services` catalogue with search and filters, `/dashboard/requests` list with status tabs, `/dashboard/requests/new`, `/dashboard/requests/[id]` detail with progress and cancel, `/dashboard/profile` |

How it works:
- **Auth** runs server-side. API routes call Cognito (`USER_PASSWORD_AUTH`) and set an **httpOnly, signed session cookie** (8 h). No tokens are kept in the browser. The Next.js proxy (`src/proxy.ts`) protects `/dashboard/*`.
- **Hardening**: same-origin checks on every mutating API call, per-IP rate limits on auth routes, generic errors that don't reveal which emails have accounts, and a 12-character password policy with all character classes. Security headers are set, and cookies are marked `Secure` behind HTTPS.
- **Restrict sign-ups** to your domains with `-c allowedEmailDomains=gov.pg` (comma-separated).
- **Service catalogue** is in `portal/src/lib/catalog.ts`. Edit it to match the services you offer.
- **Local development** needs no AWS: without Cognito or DynamoDB env vars, the portal uses in-memory auth and storage, and verification codes are shown on screen.

```bash
cd portal
cp .env.example .env.local   # optional
npm install
npm run dev                  # http://localhost:3000
```

## What it creates

| Area | Resources |
|---|---|
| Network | New VPC (public + private subnets, NAT, rejected-traffic flow logs) **or** an existing VPC via `vpcId` |
| Portal | Cognito user pool + app client, DynamoDB table (`userId`/`id`, on-demand, PITR), Secrets Manager session key; image built from `portal/` on deploy |
| Compute | ECS cluster (Container Insights v2, Fargate + Fargate Spot capacity providers), task definition, Fargate service in **private subnets** (no public IPs) |
| Load balancing | Internet-facing ALB, ingress limited to `allowedIngressCidr`, optional HTTPS (ACM cert) with HTTP→HTTPS redirect, invalid-header dropping, access logs to an encrypted S3 bucket |
| Resilience | Deployment circuit breaker with automatic rollback, 100/200% rolling deploys, health checks |
| Scaling | Target tracking on CPU, memory and ALB request count |
| Observability | CloudWatch log group `/ecs/<app>-<env>` with retention |
| Ops | ECS Exec enabled in non-prod |
| Governance | Tags `Application`, `Environment`, `ManagedBy` + anything in the `tags` context |

## Prerequisites

- **Docker** running locally (CDK builds and pushes the portal image during `cdk deploy`)
- Node.js 18+ and AWS credentials for the target account (`aws sso login --profile <p>`)
- The account/region bootstrapped once: `npx cdk bootstrap aws://<ACCOUNT>/<REGION>`

## Deploy

```bash
npm install
npm test                 # unit tests (assertions on the template)
npx cdk synth            # view the CloudFormation template
npx cdk diff
npx cdk deploy --profile <profile>
```

The `ServiceUrl` output is the ALB URL. Open it, create an account, and check your email for the code.

> **Email sending:** by default, Cognito sends verification emails from its own address, limited to about 50 a day. For production, configure Amazon SES in `lib/fargate-service-stack.ts` (`email: cognito.UserPoolEmail.withSES(...)`) so codes come from your own domain.

## Configuration

Set values in `cdk.json` → `context`, or override per deploy with `-c`:

```bash
npx cdk deploy \
  -c appName=hris-api -c environment=prod \
  -c vpcId=vpc-0abc123 \
  -c containerImage=123456789012.dkr.ecr.ap-southeast-2.amazonaws.com/hris-api:1.4.2 \
  -c containerPort=8080 -c healthCheckPath=/health \
  -c cpu=1024 -c memoryMiB=2048 \
  -c certificateArn=arn:aws:acm:ap-southeast-2:123456789012:certificate/xxxx
```

| Key | Default | Notes |
|---|---|---|
| `appName`, `environment` | `ssp`, `dev` | Stack name is `<appName>-<environment>-fargate`. `prod` retains logs/buckets on delete and disables ECS Exec. |
| `vpcId` | `vpc-0c7bcb72da946e739` | Landing-zone VPC `Network-Small`. An SCP blocks creating VPCs and internet gateways in this account. Empty = create a new VPC (only where SCPs allow it). |
| `appSubnetIds` | `Network-Small-A`, `Network-Small-B` | Subnets for the Fargate tasks and the internal ALB. Leave out the Transit Gateway attachment subnets. |
| `publicLoadBalancer` | `false` | `false` = internal ALB, reachable from your network over the Transit Gateway. Public access should come through central ingress. `true` needs public subnets (`albSubnetIds`). |
| `maxAzs`, `natGateways` | `2`, `1` | Only for a new VPC. Use one NAT per AZ for prod. |
| `containerImage` | *(empty)* | Empty = build the portal from `portal/`. Set an image URI (e.g. from your CI pipeline) to deploy a prebuilt image instead. |
| `portalName`, `orgName` | `Service Portal`, `Digital Government Platform` | Shown across the portal. |
| `allowedEmailDomains` | `gov.pg` | Only `gov.pg` addresses (including subdomains such as `ict.gov.pg`) can register. Comma-separated; empty = any domain. |
| `containerPort`, `healthCheckPath` | `3000`, `/api/health` | |
| `cpu`, `memoryMiB` | `512`, `1024` | Must be a [valid Fargate combination](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definition_parameters.html#task_size). |
| `desiredCount`, `minCapacity`, `maxCapacity` | `2`, `2`, `6` | |
| `cpuTargetPercent` | `60` | |
| `certificateArn` | *(empty)* | An existing ACM certificate, which takes precedence over `domainName`. Must be in the same region. |
| `domainName` + `hostedZoneId` | *(empty)*, `Z09873413VHCA0B2ZLHP5` | When both are set, the stack issues a DNS-validated certificate for the domain and `internal.<domain>`, enables HTTPS (80 redirects to 443) and creates `internal.<domain>` pointing at the internal ALB. **Set `domainName` to `ssp.digital.gov.pg` (see `domainNameWhenDelegated`) only once `digital.gov.pg` delegates `ssp` to the zone's name servers.** Otherwise certificate validation never completes and the deploy hangs. |
| `allowedIngressCidr` | `10.0.0.0/8` | Who can reach the ALB. Narrow this to your network's ranges if needed. |
| `logRetentionDays` | `30` | Must be a CloudWatch-allowed value (1, 3, 5, 7, 14, 30, 60, 90, 180, 365…). |
| `useSpot` | `false` | `true` = mostly FARGATE_SPOT with 1 on-demand task as a base. Good for dev/test. |
| `tags` | Owner / CostCentre | Extra tags on every resource. Every resource also gets `environment` (`dev`/`tst`/`prd`, mapped from `environment`), `Application` and `ManagedBy`. The org tag policy requires the lowercase `environment` key; see `lib/tags.ts`. To enrol the requests table in AWS Backup, add `"BackupPlan": "Daily"` (allowed values: Hourly, Daily, Weekly, Monthly). |

## CI/CD pipeline (CodeCommit / GitHub → CodeBuild → Inspector → CodePipeline)

A second stack, `<app>-<env>-pipeline`, builds, scans and deploys the portal on every push:

```
Source ─────────▶ Test & code scan ─────────────▶ Build image ──────▶ Image scan ───────────▶ [Approve] ─▶ Deploy
CodeCommit        CodeBuild: jest, tsc,             CodeBuild:          Amazon Inspector:        manual,      CodeBuild:
(or GitHub via    portal build                      docker build →      container image          optional     cdk deploy
 CodeConnections) ‖ Amazon Inspector:               ECR (immutable      (ECR) scan                            -c containerImage=
                    source code scan (SCA)          tag = commit-build#)                                       <scanned image>
```

- **Amazon Inspector gates** run twice: once on the source code (dependency vulnerabilities), and once on the built image in ECR. Each stops the pipeline if findings go over the thresholds: `inspectorCriticalThreshold` (default `0`, so any critical fails) and `inspectorHighThreshold` (default `5`). Scan reports are saved as pipeline artifacts.
- **The deploy step runs exactly the image that passed the scan.** Tags are immutable, and the deploy passes that image's URI to `cdk deploy`.
- **Least privilege**: the deploy project can only assume the CDK bootstrap roles. The image project can only push to its own ECR repo.
- **Notifications**: failures, successes and pending approvals go to an SNS topic. Set `notificationEmail` to subscribe an address.
- **Manual approval** before deploy is on by default when `environment=prod` (`requireApproval`).

### Set it up (once)

```bash
npx cdk bootstrap aws://<ACCOUNT>/<REGION>     # if not already done
npx cdk deploy ssp-dev-pipeline -c notificationEmail=you@agency.gov.pg
```

**This project is configured for GitHub** (`TMJ-24/ssp` via the `tuteveta-test` connection in ap-southeast-2). Deploy the pipeline with:

```bash
npx cdk deploy ssp-dev-pipeline
```

**Option A: CodeCommit.** Set `pipeline.sourceProvider` to `codecommit`. The stack creates the repo `<app>-<env>-service-portal`. Push this project to it:

```bash
pip install git-remote-codecommit
git remote add aws codecommit::<REGION>://ssp-dev-service-portal
git push aws main          # pipeline starts automatically
```
To use an existing repo instead, set `pipeline.codecommitRepoName` in `cdk.json`.

**Option B: GitHub.**
1. In the console, go to **Developer Tools → Settings → Connections**, create a GitHub connection and click **Update pending connection** to authorise it. Copy its ARN.
2. Deploy the pipeline pointing at your repo:
   ```bash
   npx cdk deploy ssp-dev-pipeline \
     -c pipelineSource=github -c githubOwner=TMJ-24 -c githubRepo=ssp \
     -c githubConnectionArn=arn:aws:codeconnections:<REGION>:<ACCOUNT>:connection/<id>
   ```
3. `git push` to `main` on GitHub. The pipeline starts automatically.

You can also use both: GitHub as the main repo, with CodeCommit as an AWS-side mirror for teams that need it.

> After the pipeline is set up, let it own app deployments. A manual `cdk deploy ssp-dev-fargate` without `-c containerImage=...` rebuilds the image locally, which bypasses the Inspector gates.

### Pipeline settings (`cdk.json` → `context.pipeline`, or `-c` flags)

| Key | Default | Notes |
|---|---|---|
| `sourceProvider` / `-c pipelineSource` | `codecommit` | `codecommit` or `github` |
| `branch` / `-c pipelineBranch` | `main` | |
| `codecommitRepoName` | *(empty)* | Empty = create a repo |
| `githubConnectionArn`, `githubOwner`, `githubRepo` | | Required for GitHub |
| `requireApproval` | `true` for prod, else `false` | Manual approval before deploy |
| `notificationEmail` | *(empty)* | Confirm the SNS subscription email after deploying |
| `inspectorCriticalThreshold` | `0` | Max critical findings allowed |
| `inspectorHighThreshold` | `5` | Max high findings allowed |

### Security exceptions

| Item | Detail |
|---|---|
| **Gate changed** | Inspector `inspectorHighThreshold` raised from **5 to 15** (in `cdk.json`). Critical findings remain blocked at **0**. |
| **Raised on** | 2026-12-05 |
| **Review by** | **2027-01-05**, or sooner if Node.js or the base image ships OpenSSL 3.5.10 |
| **Findings** | OpenSSL 3.5.9 bundled in Node.js 22 (`node:22-alpine`): CVE-2026-107493, CVE-2026-107494, CVE-2026-107496, CVE-2026-95692. Each one is reported 3 times (once per header folder under `/usr/local/include/node/openssl/archs/`), giving 12 rows. |
| **Why accepted** | No stable fix is available. The fix is in OpenSSL 3.5.10, but the newest Node.js 22 release (22.23.5) and Alpine's stable `openssl` package are both still on 3.5.9. OpenSSL rates CVE-2026-107493 and CVE-2026-107496 as low severity; Inspector rates them high. |
| **Mitigations** | The image has no npm/yarn/corepack and runs as a non-root user. Alpine packages are upgraded at build. Tasks run in private subnets behind the ALB. |
| **Also fixed** | 3 Next.js RSC findings (CVE-2026-23869, GHSA-h25m-26qc-wcjf, GHSA-q4gf-8mx6-v5v3), cleared by upgrading to Next.js 16.5. |
| **To revert** | Once a Node.js 22 (or 24) release bundles OpenSSL ≥ 3.5.10, set `inspectorHighThreshold` back to `5` and run `cdk deploy ssp-dev-pipeline`. |

**Continuous scanning**: the pipeline gates scan each image once, at build time. To have Inspector keep re-scanning images in ECR as new CVEs are published, turn on Inspector's ECR scanning for the account. If your organisation manages Inspector through a delegated administrator, enable it there rather than in this stack, so the org-wide settings aren't overwritten.

## Common extensions

- **Staff/admin console**: requesters can create and cancel their own requests. Staff progress (in review → in progress → completed) isn't built yet. Add a Cognito group (e.g. `service-desk`), an admin route, and a GSI on `status` to list requests across users.
- **MFA**: set `mfa: cognito.Mfa.OPTIONAL` on the user pool and handle the `SOFTWARE_TOKEN_MFA` challenge in `portal/src/lib/auth/cognito.ts`.
- **Microsoft Entra ID / SSO**: add a SAML or OIDC identity provider to the user pool and switch sign-in to the Cognito hosted UI.

- **Secrets**: uncomment `secrets` in `lib/fargate-service-stack.ts` and pass `ecs.Secret.fromSecretsManager(...)` or `fromSsmParameter(...)`.
- **Task permissions** (S3, DynamoDB, etc.): `service.taskDefinition.taskRole.addToPrincipalPolicy(...)`.
- **Internal-only service**: set `publicLoadBalancer: false`.
- **WAF**: attach a `wafv2.CfnWebACLAssociation` to `service.loadBalancer.loadBalancerArn`.
- **ARM/Graviton** (≈20% cheaper): change `cpuArchitecture` to `ARM64` if your image is multi-arch.

## Tear down

```bash
npx cdk destroy
```
