import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { applyStandardTags, environmentTagValue } from '../lib/tags';

test('environment tag values follow the org tag policy (dev | tst | prd)', () => {
  expect(environmentTagValue('dev')).toBe('dev');
  expect(environmentTagValue('test')).toBe('tst');
  expect(environmentTagValue('prod')).toBe('prd');
  expect(environmentTagValue('PRD')).toBe('prd');
  expect(() => environmentTagValue('sandbox')).toThrow(/dev, tst, prd/);
});

test('security groups get a lowercase environment tag and no "Environment" tag', () => {
  const app = new cdk.App();
  const stack = new cdk.Stack(app, 'S');
  new ec2.SecurityGroup(stack, 'Sg', { vpc: new ec2.Vpc(stack, 'V', { natGateways: 0 }) });
  applyStandardTags(stack, 'ssp', 'prod', { Owner: 'DICT-Cloud' });
  const sg = Object.values(Template.fromStack(stack).findResources('AWS::EC2::SecurityGroup'))[0] as any;
  const tags = Object.fromEntries(sg.Properties.Tags.map((t: any) => [t.Key, t.Value]));
  expect(tags).toMatchObject({ environment: 'prd', Application: 'ssp', ManagedBy: 'aws-cdk', Owner: 'DICT-Cloud' });
  expect(tags).not.toHaveProperty('Environment');
});
