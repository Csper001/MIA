import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_SHARING_POLICY,consentKey,consentGranted,readPhotoConsent,writePhotoConsent} from '../photoConsent.mjs';
const a='12345678-1234-1234-1234-123456789abc', b='87654321-1234-1234-1234-123456789abc';
const memory=()=>{const map=new Map();return {getItem:async k=>map.get(k)??null,setItem:async(k,v)=>map.set(k,v)}};
test('permission starts off; explicitly allowing persists across reloads for this account only',async()=>{
 const storage=memory(); assert.equal(await readPhotoConsent(storage,a),false);
 await writePhotoConsent(storage,a,true); assert.equal(await readPhotoConsent(storage,a),true);
 assert.equal(await readPhotoConsent(storage,b),false);
 assert.notEqual(consentKey(a),consentKey(b));
});
test('withdrawal disables sharing across reloads; explicit re-acceptance can restore it',async()=>{
 const storage=memory(); await writePhotoConsent(storage,a,true);
 await writePhotoConsent(storage,a,false); assert.equal(await readPhotoConsent(storage,a),false);
 await writePhotoConsent(storage,a,true); assert.equal(await readPhotoConsent(storage,a),true);
});
test('outdated, malformed, cross-account and implicit permissions fail closed',()=>{
 const good={accountId:a,policy:AI_SHARING_POLICY,allowed:true,updatedAt:new Date().toISOString()};
 assert.equal(consentGranted(JSON.stringify(good),a),true);
 for(const change of [{policy:'old'},{allowed:'true'},{updatedAt:'bad'},{accountId:b}])
  assert.equal(consentGranted(JSON.stringify({...good,...change}),a),false);
 assert.equal(consentGranted(null,a),false); assert.equal(consentGranted('true',a),false);
 assert.throws(()=>consentKey(null),/Sign in/);
});
test('storage errors never claim a successful permission choice',async()=>{
 const storage={getItem:async()=>{throw Error('storage unavailable')},setItem:async()=>{throw Error('storage unavailable')}};
 await assert.rejects(readPhotoConsent(storage,a),/unavailable/);
 await assert.rejects(writePhotoConsent(storage,a,true),/unavailable/);
 await assert.rejects(writePhotoConsent(storage,a,false),/unavailable/);
 await assert.rejects(writePhotoConsent(memory(),a,undefined),/explicit/);
});
