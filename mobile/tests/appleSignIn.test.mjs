import {test} from 'node:test';
import assert from 'node:assert/strict';
import {completeAppleSignIn} from '../appleSignIn.mjs';
const credential={identityToken:'id',authorizationCode:'code',state:'s'};
function fixture(overrides={}){let calls=[];return {calls,args:{credential,nonce:'raw',state:'s',termsVersion:'v',transient:{auth:{signInWithIdToken:async options=>{calls.push(['token',options]);return {data:{session:{access_token:'session'},user:{id:'u',user_metadata:{}}}};}}},complete:async()=>{calls.push('complete');return {ready:true};},confirmTerms:async()=>{calls.push('terms');return true;},publish:async()=>{calls.push('publish');},...overrides}};}
test('raw nonce sent to Supabase and session only published after completion',async()=>{const {args,calls}=fixture();assert.equal(await completeAppleSignIn(args),true);assert.deepEqual(calls,[['token',{provider:'apple',token:'id',nonce:'raw'}],'terms','complete','publish']);});
test('mismatched state blocks everything',async()=>{const {args,calls}=fixture({state:'other'});await assert.rejects(completeAppleSignIn(args));assert.deepEqual(calls,[]);});
test('declining terms blocks session publication',async()=>{const {args,calls}=fixture({confirmTerms:async()=>false});assert.equal(await completeAppleSignIn(args),false);assert.equal(calls.length,1);});
test('unverified server blocks publication',async()=>{const {args,calls}=fixture({complete:async()=>({ready:false})});await assert.rejects(completeAppleSignIn(args));assert.equal(calls.includes('publish'),false);});
