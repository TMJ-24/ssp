import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { PipelineStack, PipelineConfig } from '../lib/pipeline-stack';

const base: PipelineConfig = {
  appName: 'test-app',
  environment: 'dev',
  appStackName: 'test-app-dev-fargate',
  sourceProvider: 'codecommit',
  branch: 'main',
  codecommitRepoName: '',
  githubConnectionArn: '',
  githubOwner: '',
  githubRepo: '',
  requireApproval: false,
  notificationEmail: 'ops@example.gov.pg',
  inspectorCriticalThreshold: 0,
  inspectorHighThreshold: 5,
};

const synth = (o: Partial<PipelineConfig> = {}) =>
  Template.fromStack(
    new PipelineStack(new cdk.App(), 'P', { config: { ...base, ...o }, env: { account: '111111111111', region: 'ap-southeast-2' } }),
  );

const stageNames = (t: Template): string[] => {
  const p = Object.values(t.findResources('AWS::CodePipeline::Pipeline'))[0] as any;
  return p.Properties.Stages.map((s: any) => s.Name);
};

test('CodeCommit source → test + Inspector code scan → image → Inspector image scan → deploy', () => {
  const t = synth();
  t.resourceCountIs('AWS::CodeCommit::Repository', 1);
  t.hasResourceProperties('AWS::CodePipeline::Pipeline', { PipelineType: 'V2' });
  expect(stageNames(t)).toEqual(['Source', 'Test_and_Code_Scan', 'Build_Image', 'Image_Scan', 'Deploy']);
  t.hasResourceProperties('AWS::CodePipeline::Pipeline', {
    Stages: Match.arrayWith([
      Match.objectLike({
        Name: 'Test_and_Code_Scan',
        Actions: Match.arrayWith([
          Match.objectLike({
            ActionTypeId: Match.objectLike({ Category: 'Invoke', Provider: 'InspectorScan' }),
            Configuration: Match.objectLike({ InspectorRunMode: 'SourceCodeScan', CriticalThreshold: 0, HighThreshold: 5 }),
          }),
        ]),
      }),
      Match.objectLike({
        Name: 'Image_Scan',
        Actions: [
          Match.objectLike({
            ActionTypeId: Match.objectLike({ Provider: 'InspectorScan' }),
            Configuration: Match.objectLike({ InspectorRunMode: 'ECRImageScan', ImageTag: '#{Image.IMAGE_TAG}' }),
          }),
        ],
      }),
    ]),
  });
});

test('three CodeBuild projects; image build is privileged; ECR tags are immutable', () => {
  const t = synth();
  t.resourceCountIs('AWS::CodeBuild::Project', 3);
  t.hasResourceProperties('AWS::CodeBuild::Project', {
    Name: 'test-app-dev-image',
    Environment: Match.objectLike({ PrivilegedMode: true }),
  });
  t.hasResourceProperties('AWS::ECR::Repository', { ImageTagMutability: 'IMMUTABLE' });
  t.hasResourceProperties('AWS::SNS::Subscription', { Protocol: 'email', Endpoint: 'ops@example.gov.pg' });
});

test('manual approval stage is added when required', () => {
  expect(stageNames(synth({ requireApproval: true }))).toEqual([
    'Source', 'Test_and_Code_Scan', 'Build_Image', 'Image_Scan', 'Approve', 'Deploy',
  ]);
});

test('GitHub source uses a CodeConnections connection and creates no CodeCommit repo', () => {
  const t = synth({
    sourceProvider: 'github',
    githubConnectionArn: 'arn:aws:codeconnections:ap-southeast-2:111111111111:connection/abc',
    githubOwner: 'TMJ-24',
    githubRepo: 'dict-service-portal',
  });
  t.resourceCountIs('AWS::CodeCommit::Repository', 0);
  t.hasResourceProperties('AWS::CodePipeline::Pipeline', {
    Stages: Match.arrayWith([
      Match.objectLike({
        Name: 'Source',
        Actions: [Match.objectLike({
          ActionTypeId: Match.objectLike({ Provider: 'CodeStarSourceConnection' }),
          Configuration: Match.objectLike({ FullRepositoryId: 'TMJ-24/dict-service-portal', BranchName: 'main' }),
        })],
      }),
    ]),
  });
});

test('GitHub source without a connection fails fast', () => {
  expect(() => synth({ sourceProvider: 'github' })).toThrow(/githubConnectionArn/);
});

test('notification rule is created after the pipeline and topic policy exist', () => {
  const t = synth();
  const rule = Object.values(t.findResources('AWS::CodeStarNotifications::NotificationRule'))[0] as any;
  const pipelineId = Object.keys(t.findResources('AWS::CodePipeline::Pipeline'))[0];
  const policyId = Object.keys(t.findResources('AWS::SNS::TopicPolicy'))[0];
  expect(rule.DependsOn).toEqual(expect.arrayContaining([pipelineId, policyId]));
});

test('Inspector log group exists up front and the pipeline waits for it', () => {
  const t = synth();
  t.hasResourceProperties('AWS::Logs::LogGroup', { LogGroupName: '/aws/codepipeline/test-app-dev-service-portal', RetentionInDays: 90 });
  const pipeline = Object.values(t.findResources('AWS::CodePipeline::Pipeline'))[0] as any;
  const lgId = Object.entries(t.findResources('AWS::Logs::LogGroup')).find(([, v]: any) => v.Properties.LogGroupName.startsWith('/aws/codepipeline'))![0];
  expect(pipeline.DependsOn).toEqual(expect.arrayContaining([lgId]));
});
