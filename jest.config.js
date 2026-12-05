module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.test.ts'],
  reporters: process.env.CI || process.env.CODEBUILD_BUILD_ID
    ? ['default', ['jest-junit', { outputName: 'junit.xml' }]]
    : ['default'],
  transform: { '^.+\\.tsx?$': 'ts-jest' },
};
