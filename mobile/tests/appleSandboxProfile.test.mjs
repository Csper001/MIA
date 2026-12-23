import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {build,submit}=JSON.parse(readFileSync(new URL('../eas.json',import.meta.url)));
test('Apple sandbox profile keeps test auth and generation isolated',()=>{
  const s=build['apple-sandbox'];
  assert.equal(s.environment,'preview');
  assert.equal(s.channel,'apple-sandbox');
  assert.equal(s.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP,'true');
  assert.match(s.env.EXPO_PUBLIC_APPLE_TEST_SUPABASE_KEY,/^sb_publishable_/);
  assert.equal(s.env.EXPO_PUBLIC_NATIVE_GENERATION_ENABLED,'false');
  assert.equal(s.env.EXPO_PUBLIC_ACCOUNT_DELETION_ENABLED,'false');
  assert.equal(submit['apple-sandbox'].ios.ascAppId,'6845186047');
  for(const [name,p] of Object.entries(build)){
    if(name!=='apple-sandbox') assert.notEqual(p.env?.EXPO_PUBLIC_APPLE_SANDBOX_IAP,'true');
  }
});
