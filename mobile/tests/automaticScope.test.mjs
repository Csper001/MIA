import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const contents=readFileSync(new URL('../designScope.js',import.meta.url),'utf8');
const {automaticScope,requestScope,consentVersion}=await import('data:text/javascript;base64,'+Buffer.from(contents).toString('base64'));
test('one automatic scope uses v2 consent and preserves disabled legacy fallback',()=>{
 assert.equal(automaticScope(true),'auto');
 assert.equal(automaticScope(false),'home');
 assert.equal(requestScope('auto',true),'auto');
 assert.throws(()=>requestScope('auto',false));
 assert.equal(consentVersion('auto'),'v2');
});
test('app has no category selector and trusts backend estimate scope',()=>{
 const app=readFileSync(new URL('../App.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/What would you like to reimagine|Object.keys\(scopes\)|setScope\(/);
 assert.match(app,/const scope=automaticScope\(\)/);
 assert.match(app,/item.scope=output.scope;item.estimateAvailable=output.scope==='home'/);
});
