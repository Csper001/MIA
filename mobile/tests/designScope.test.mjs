import test from 'node:test';
import assert from 'node:assert/strict';
import {scopes,normalizeScope,requestScope,consentVersion,requiresPhotoConsent} from '../designScope.js';

test('Home remains the backwards compatible default',()=>{
 assert.equal(normalizeScope(undefined),'home');
 assert.equal(requestScope('home',false),'home');
 assert.equal(consentVersion('home'),'v1');
});
test('Creative modes are explicitly gated and invalid modes rejected',()=>{
 for(const scope of ['personal','creative']){
  assert.throws(()=>requestScope(scope,false),/not available/);
  assert.equal(requestScope(scope,true),scope);
  assert.equal(consentVersion(scope),'v2');
 }
 assert.throws(()=>requestScope('toString',true),/valid editing/);
});
test('Photo editing modes have appropriate guided options and instructions',()=>{
 assert.ok(scopes.personal.categories.includes('Full-body outfit'));
 assert.ok(scopes.personal.categories.includes('Portrait & makeup'));
 assert.match(scopes.personal.guided,/identity/);
 assert.ok(scopes.creative.categories.includes('Fantasy scene'));
 for(const scope of Object.values(scopes)){
  assert.ok(scope.categories.length&&scope.styles.length);
  assert.ok(scope.guided.length<1000);
 }
});

test('New beta builds require permission without enabling public accounts',()=>{
 assert.equal(requiresPhotoConsent(false,false),false);
 assert.equal(requiresPhotoConsent(false,true),true);
 assert.equal(requiresPhotoConsent(true,false),true);
 assert.equal(requiresPhotoConsent(true,true),true);
});
