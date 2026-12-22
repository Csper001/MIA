import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {build,submit}=JSON.parse(readFileSync(new URL('../eas.json',import.meta.url)));
test('store profile includes the advertised creative modes and account controls',async()=>{
 const profile=build.production;
 assert.equal(profile.distribution,'store');
 assert.equal(profile.environment,'production');
 assert.equal(profile.channel,'production');
 assert.equal(submit.production.ios.ascAppId,submit['creative-testflight'].ios.ascAppId);
 for(const key of ['MOBILE_AUTH','NATIVE_GENERATION','PUBLIC_ACCOUNTS','ACCOUNT_DELETION','CREATIVE_PHOTOS']){
  assert.equal(profile.env['EXPO_PUBLIC_'+key+'_ENABLED'],'true',key);
 }
 Object.assign(process.env,profile.env);
 const catalog=await import('../designScope.js');
 assert.equal(catalog.creativePhotoEnabled,true);
 for(const scope of ['home','personal','creative'])assert.equal(catalog.requestScope(scope),scope);
 assert.equal(catalog.requiresPhotoConsent(true),true);
});

test('first public release is iPhone-first and targets version 1.0',()=>{
 const {expo}=JSON.parse(readFileSync(new URL('../app.json',import.meta.url)));
 assert.equal(expo.version,'1.0');
 assert.equal(expo.ios.supportsTablet,false);
 assert.equal(expo.ios.bundleIdentifier,'com.miahomeai.mobile');
});
