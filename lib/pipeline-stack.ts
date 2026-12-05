import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import * as codecommit from 'aws-cdk-lib/aws-codecommit';
import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
import * as actions from 'aws-cdk-lib/aws-codepipeline-actions';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as notifications from 'aws-cdk-lib/aws-codestarnotifications';

export interface PipelineConfig {
  appName: string;
  environment: string;
  /** Name of the application stack the pipeline deploys (e.g. ssp-dev-fargate). */
  appStackName: string;
  /** 'codecommit' (default) or 'github' (via an AWS CodeConnections connection). */
  sourceProvider: 'codecommit' | 'github';
  branch: string;
  /** CodeCommit: existing repo name to use. Empty = create `<app>-<env>-service-portal`. */
  codecommitRepoName: string;
  /** GitHub: CodeConnections ARN (create + approve it in the console first), owner and repo. */
  githubConnectionArn: string;
  githubOwner: string;
  githubRepo: string;
  /** Pause for a manual approval before deploying. Recommended for prod. */
  requireApproval: boolean;
  /** Email for pipeline failure and approval notifications. Empty = no email subscription. */
  notificationEmail: string;
  /** Amazon Inspector gates: the scan fails if findings at a severity exceed the threshold. */
  inspectorCriticalThreshold: number;
  inspectorHighThreshold: number;
}

export interface PipelineStackProps extends cdk.StackProps {
  config: PipelineConfig;
}

/**
 * CI/CD for the Service Portal:
 *   Source (CodeCommit | GitHub)
 *     → Test (CodeBuild) ‖ Inspector source-code scan
 *     → Build image (CodeBuild → ECR)
 *     → Inspector container image scan
 *     → [Manual approval]
 *     → Deploy (CodeBuild runs `cdk deploy` with the scanned image)
 */
export class PipelineStack extends cdk.Stack {
  public readonly repository?: codecommit.IRepository;
  public readonly imageRepository: ecr.Repository;

  constructor(scope: Construct, id: string, props: PipelineStackProps) {
    super(scope, id, props);
    const c = props.config;
    const name = `${c.appName}-${c.environment}`;
    const isProd = ['prod', 'prd', 'production'].includes(c.environment.toLowerCase());

    // ---------- Shared resources ----------
    const artifactBucket = new s3.Bucket(this, 'Artifacts', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      lifecycleRules: [{ expiration: cdk.Duration.days(30), noncurrentVersionExpiration: cdk.Duration.days(7) }],
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    this.imageRepository = new ecr.Repository(this, 'ImageRepo', {
      repositoryName: `${name}-service-portal`,
      imageTagMutability: ecr.TagMutability.IMMUTABLE,
      encryption: ecr.RepositoryEncryption.AES_256,
      lifecycleRules: [{ description: 'Keep the 30 most recent images', maxImageCount: 30 }],
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      emptyOnDelete: !isProd,
    });

    const topic = new sns.Topic(this, 'PipelineEvents', { displayName: `${name} pipeline`, enforceSSL: true });
    if (c.notificationEmail) topic.addSubscription(new subs.EmailSubscription(c.notificationEmail));

    const buildLogs = new logs.LogGroup(this, 'BuildLogs', {
      logGroupName: `/codebuild/${name}-pipeline`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    const logging: codebuild.LoggingOptions = { cloudWatch: { logGroup: buildLogs } };
    const environment: codebuild.BuildEnvironment = {
      buildImage: codebuild.LinuxBuildImage.STANDARD_7_0,
      computeType: codebuild.ComputeType.MEDIUM,
    };

    // ---------- Source ----------
    const sourceOutput = new codepipeline.Artifact('Source');
    let sourceAction: codepipeline.IAction;
    if (c.sourceProvider === 'github') {
      if (!c.githubConnectionArn || !c.githubOwner || !c.githubRepo) {
        throw new Error('GitHub source needs pipeline.githubConnectionArn, githubOwner and githubRepo');
      }
      sourceAction = new actions.CodeStarConnectionsSourceAction({
        actionName: 'GitHub',
        connectionArn: c.githubConnectionArn,
        owner: c.githubOwner,
        repo: c.githubRepo,
        branch: c.branch,
        output: sourceOutput,
        codeBuildCloneOutput: false,
        triggerOnPush: true,
      });
    } else {
      const repo = c.codecommitRepoName
        ? codecommit.Repository.fromRepositoryName(this, 'Repo', c.codecommitRepoName)
        : new codecommit.Repository(this, 'Repo', {
            repositoryName: `${name}-service-portal`,
            description: `${c.appName} Service Portal and infrastructure (CDK)`,
          });
      this.repository = repo;
      sourceAction = new actions.CodeCommitSourceAction({
        actionName: 'CodeCommit',
        repository: repo,
        branch: c.branch,
        output: sourceOutput,
        trigger: actions.CodeCommitTrigger.EVENTS,
      });
    }

    // ---------- Test: CDK unit tests + portal typecheck/build ----------
    const testProject = new codebuild.PipelineProject(this, 'TestProject', {
      projectName: `${name}-test`,
      description: 'CDK unit tests and Service Portal typecheck + production build',
      environment,
      logging,
      timeout: cdk.Duration.minutes(20),
      cache: codebuild.Cache.local(codebuild.LocalCacheMode.CUSTOM),
      buildSpec: codebuild.BuildSpec.fromObject({
        version: '0.2',
        phases: {
          install: {
            'runtime-versions': { nodejs: 22 },
            commands: ['npm ci --no-audit --no-fund', 'cd portal && npm ci --no-audit --no-fund && cd ..'],
          },
          build: {
            commands: [
              'npx tsc --noEmit',
              'npx jest --ci',
              'cd portal && npm run lint && NEXT_TELEMETRY_DISABLED=1 npm run build',
            ],
          },
        },
        reports: {
          'cdk-tests': { files: ['junit.xml'], 'file-format': 'JUNITXML', 'discard-paths': 'yes' },
        },
        cache: { paths: ['/root/.npm/**/*'] },
      }),
    });

    // ---------- Build: Docker image → ECR ----------
    const imageProject = new codebuild.PipelineProject(this, 'ImageProject', {
      projectName: `${name}-image`,
      description: 'Builds the Service Portal container image and pushes it to ECR',
      environment: { ...environment, privileged: true }, // required for docker build
      logging,
      timeout: cdk.Duration.minutes(30),
      environmentVariables: {
        REPO_URI: { value: this.imageRepository.repositoryUri },
      },
      buildSpec: codebuild.BuildSpec.fromObject({
        version: '0.2',
        env: { 'exported-variables': ['IMAGE_TAG', 'IMAGE_URI'] },
        phases: {
          pre_build: {
            commands: [
              'aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin ${REPO_URI%%/*}',
              'COMMIT=$(echo ${CODEBUILD_RESOLVED_SOURCE_VERSION:-manual} | cut -c1-12)',
              'export IMAGE_TAG="${COMMIT}-${CODEBUILD_BUILD_NUMBER}"',
              'export IMAGE_URI="$REPO_URI:$IMAGE_TAG"',
            ],
          },
          build: {
            commands: [
              'docker build --platform linux/amd64 --label org.opencontainers.image.revision=$CODEBUILD_RESOLVED_SOURCE_VERSION -t $IMAGE_URI portal',
            ],
          },
          post_build: {
            commands: ['docker push $IMAGE_URI', 'echo "Pushed $IMAGE_URI"'],
          },
        },
      }),
    });
    this.imageRepository.grantPullPush(imageProject);

    // ---------- Deploy: cdk deploy with the scanned image ----------
    const deployProject = new codebuild.PipelineProject(this, 'DeployProject', {
      projectName: `${name}-deploy`,
      description: `Runs cdk deploy for ${c.appStackName}`,
      environment,
      logging,
      timeout: cdk.Duration.minutes(60),
      environmentVariables: {
        APP_STACK: { value: c.appStackName },
      },
      buildSpec: codebuild.BuildSpec.fromObject({
        version: '0.2',
        phases: {
          install: { 'runtime-versions': { nodejs: 22 }, commands: ['npm ci --no-audit --no-fund'] },
          build: {
            commands: [
              'echo "Deploying $IMAGE_URI to $APP_STACK"',
              `npx cdk deploy "$APP_STACK" --require-approval never --exclusively -c containerImage="$IMAGE_URI" -c appName=${c.appName} -c environment=${c.environment}`,
            ],
          },
        },
      }),
    });
    // The CLI assumes the CDK bootstrap roles (deploy, file/image publishing, lookups).
    deployProject.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['sts:AssumeRole'],
        resources: [`arn:${this.partition}:iam::${this.account}:role/cdk-*`],
        conditions: { StringEquals: { 'iam:ResourceTag/aws-cdk:bootstrap-role': ['deploy', 'file-publishing', 'image-publishing', 'lookup'] } },
      }),
    );

    // ---------- Pipeline ----------
    const imageVars = 'Image';
    const pipeline = new codepipeline.Pipeline(this, 'Pipeline', {
      pipelineName: `${name}-service-portal`,
      pipelineType: codepipeline.PipelineType.V2,
      executionMode: codepipeline.ExecutionMode.QUEUED,
      artifactBucket,
      restartExecutionOnUpdate: false,
    });

    // Log group used by the Inspector scan actions. Created up front (with retention) so the
    // actions don't depend on creating it at run time.
    const pipelineLogs = new logs.LogGroup(this, 'PipelineActionLogs', {
      logGroupName: `/aws/codepipeline/${name}-service-portal`,
      retention: logs.RetentionDays.THREE_MONTHS,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    pipeline.addStage({ stageName: 'Source', actions: [sourceAction] });

    pipeline.addStage({
      stageName: 'Test_and_Code_Scan',
      actions: [
        new actions.CodeBuildAction({ actionName: 'UnitTests_and_Build', project: testProject, input: sourceOutput }),
        new actions.InspectorSourceCodeScanAction({
          actionName: 'Inspector_SourceCode',
          input: sourceOutput,
          output: new codepipeline.Artifact('SourceScanReport'),
          criticalThreshold: c.inspectorCriticalThreshold,
          highThreshold: c.inspectorHighThreshold,
        }),
      ],
    });

    const imageAction = new actions.CodeBuildAction({
      actionName: 'Docker_Build_Push',
      project: imageProject,
      input: sourceOutput,
      variablesNamespace: imageVars,
    });
    pipeline.addStage({ stageName: 'Build_Image', actions: [imageAction] });

    pipeline.addStage({
      stageName: 'Image_Scan',
      actions: [
        new actions.InspectorEcrImageScanAction({
          actionName: 'Inspector_ContainerImage',
          repository: this.imageRepository,
          imageTag: imageAction.variable('IMAGE_TAG'),
          output: new codepipeline.Artifact('ImageScanReport'),
          criticalThreshold: c.inspectorCriticalThreshold,
          highThreshold: c.inspectorHighThreshold,
        }),
      ],
    });

    if (c.requireApproval) {
      pipeline.addStage({
        stageName: 'Approve',
        actions: [
          new actions.ManualApprovalAction({
            actionName: 'Approve_Deploy',
            notificationTopic: topic,
            additionalInformation: `Deploy image #{${imageVars}.IMAGE_TAG} to ${c.appStackName}? Inspector scans passed.`,
          }),
        ],
      });
    }

    pipeline.addStage({
      stageName: 'Deploy',
      actions: [
        new actions.CodeBuildAction({
          actionName: 'CDK_Deploy',
          project: deployProject,
          input: sourceOutput,
          environmentVariables: {
            IMAGE_URI: { value: imageAction.variable('IMAGE_URI') },
          },
        }),
      ],
    });

    // Inspector scan actions call the Inspector Scan API, read the image from ECR and write to
    // the pipeline log group. CDK grants this to each action role; the service role gets the
    // same as a fallback.
    pipeline.role.addToPrincipalPolicy(
      new iam.PolicyStatement({ actions: ['inspector-scan:ScanSbom'], resources: ['*'] }),
    );
    pipeline.role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        actions: ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'],
        resources: [pipelineLogs.logGroupArn, `${pipelineLogs.logGroupArn}:*`],
      }),
    );
    this.imageRepository.grantPull(pipeline.role);
    // Don't let the first execution start before the log group exists.
    pipeline.node.addDependency(pipelineLogs);

    // ---------- Notifications ----------
    const rule = new notifications.NotificationRule(this, 'PipelineNotifications', {
      notificationRuleName: `${name}-pipeline`,
      source: pipeline,
      events: [
        'codepipeline-pipeline-pipeline-execution-failed',
        'codepipeline-pipeline-pipeline-execution-succeeded',
        'codepipeline-pipeline-manual-approval-needed',
      ],
      targets: [topic],
      detailType: notifications.DetailType.BASIC,
    });
    // The pipeline ARN is built from its fixed name, so CloudFormation would not otherwise wait
    // for the pipeline (or the topic policy) to exist before creating the rule.
    rule.node.addDependency(pipeline, topic);

    // ---------- Outputs ----------
    new cdk.CfnOutput(this, 'PipelineName', { value: pipeline.pipelineName });
    new cdk.CfnOutput(this, 'PipelineConsoleUrl', {
      value: `https://${this.region}.console.aws.amazon.com/codesuite/codepipeline/pipelines/${pipeline.pipelineName}/view`,
    });
    new cdk.CfnOutput(this, 'ImageRepositoryUri', { value: this.imageRepository.repositoryUri });
    if (this.repository) {
      new cdk.CfnOutput(this, 'CodeCommitCloneUrlGrc', {
        value: `codecommit::${this.region}://${this.repository.repositoryName}`,
        description: 'git remote URL for git-remote-codecommit (pip install git-remote-codecommit)',
      });
      new cdk.CfnOutput(this, 'CodeCommitCloneUrlHttp', { value: this.repository.repositoryCloneUrlHttp });
    }
    new cdk.CfnOutput(this, 'NotificationTopicArn', { value: topic.topicArn });
  }
}
