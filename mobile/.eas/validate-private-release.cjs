const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function validatePrivateRelease(appConfig, easConfig, request) {
  const app = appConfig.expo;
  assert.equal(app.owner, 'csper001s-team');
  assert.equal(app.extra.eas.projectId, '49bc588f-d1f2-4abb-8d9f-955429909369');
  assert.equal(app.ios.bundleIdentifier, 'com.miahomeai.mobile');
  assert.equal(request.target, 'private-testflight');
  assert.equal(request.version, app.version);
  assert.ok(Number.isFinite(Date.parse(request.requestedAt)), 'A dated release request is required');
  assert.equal(easConfig.cli.appVersionSource, 'local');
  const seed = Number(app.ios.buildNumber);
  assert.ok(Number.isSafeInteger(seed) && seed >= 1, 'Expected numeric iOS build number');
  assert.equal(request.expectedBuildNumber, seed + 1, 'Release request must match the next local build number');
  const profile = easConfig.build['creative-testflight'];
  assert.equal(profile.distribution, 'store');
  assert.equal(profile.environment, 'preview');
  assert.equal(profile.channel, 'creative-testflight');
  assert.equal(profile.autoIncrement, true);
  assert.equal(profile.ios.simulator, false);
  assert.equal(profile.env.EXPO_PUBLIC_MOBILE_AUTH_ENABLED, 'true');
  assert.equal(profile.env.EXPO_PUBLIC_NATIVE_GENERATION_ENABLED, 'true');
  assert.equal(profile.env.EXPO_PUBLIC_CREATIVE_PHOTOS_ENABLED, 'true');
  assert.equal(profile.env.EXPO_PUBLIC_PUBLIC_ACCOUNTS_ENABLED, 'false');
  assert.equal(profile.env.EXPO_PUBLIC_ACCOUNT_DELETION_ENABLED, 'false');
  assert.equal(easConfig.submit['creative-testflight'].ios.ascAppId, '6845186047');
}

if (require.main === module) {
  const read = relative => JSON.parse(fs.readFileSync(path.join(__dirname, relative), 'utf8'));
  const request = read('release-request.json');
  validatePrivateRelease(read('../app.json'), read('../eas.json'), request);
  console.log('Private release validated:', request.version, 'expected build', request.expectedBuildNumber);
}
module.exports = { validatePrivateRelease };
