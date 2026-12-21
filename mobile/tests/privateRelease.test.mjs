import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import guard from '../.eas/validate-private-release.cjs';

const read = relative => JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));
const make = () => {
  const app = read('../app.json');
  const eas = read('../eas.json');
  const request = { target: 'private-testflight', version: app.expo.version,
    expectedBuildNumber: Number(app.expo.ios.buildNumber) + 1,
    requestedAt: '2026-12-21T13:00:00Z' };
  return { app, eas, request };
};
test('private release configuration passes', () => {
  const { app, eas, request } = make();
  guard.validatePrivateRelease(app, eas, request);
});
test('public accounts cannot be enabled in the private build', () => {
  const { app, eas, request } = make();
  eas.build['creative-testflight'].env.EXPO_PUBLIC_PUBLIC_ACCOUNTS_ENABLED = 'true';
  assert.throws(() => guard.validatePrivateRelease(app, eas, request));
});
test('production environment and wrong build numbers are rejected', () => {
  const { app, eas, request } = make();
  const badEas = structuredClone(eas);
  badEas.build['creative-testflight'].environment = 'production';
  assert.throws(() => guard.validatePrivateRelease(app, badEas, request));
  assert.throws(() => guard.validatePrivateRelease(app, eas, { ...request, expectedBuildNumber: 1 }));
});
test('wrong Apple app or release target is rejected', () => {
  const { app, eas, request } = make();
  const badEas = structuredClone(eas);
  badEas.submit['creative-testflight'].ios.ascAppId = '12345';
  assert.throws(() => guard.validatePrivateRelease(app, badEas, request));
  assert.throws(() => guard.validatePrivateRelease(app, eas, { ...request, target: 'public' }));
});
