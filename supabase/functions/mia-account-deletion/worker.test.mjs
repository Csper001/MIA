import test from 'node:test';
import assert from 'node:assert/strict';
import {processOne} from './worker.mjs';
const id='12345678-1234-1234-1234-123456789abc';
const other='87654321-1234-1234-1234-123456789abc';
const job='22345678-1234-1234-1234-123456789abc';
const token='32345678-1234-1234-1234-123456789abc';
function fixture(opts={}){
 const state={stage:'pending',recipient:null,user:{id,email:'fixture@example.invalid',email_confirmed_at:'2026-12-18'},request:true,paths:[id+'/a.png',id+'/orphan.png'],remaining:true,events:[],...opts};
 const api={
  claim:async()=>state.idle?null:{job_id:job,user_id:id,lease_token:token,stage:state.stage,recipient:state.recipient},
  preflight:async()=>({has_request:state.request,paths:[...state.paths],remaining_data:state.remaining,blocked:state.blocked}),
  progress:async(j,t,next,email)=>{
   assert.equal(j,job);assert.equal(t,token);state.events.push(next);state.stage=next;if(email)state.recipient=email;if(next==='done')state.recipient=null;return true;
  },
  user:async(u)=>{assert.equal(u,id);return state.user},
  ban:async(u)=>{assert.equal(u,id);state.events.push('ban')},
  remove:async(paths)=>{state.events.push('remove');assert(paths.every(p=>p.startsWith(id+'/')));if(!state.failStorage)state.paths=[]},
  deleteUser:async(u)=>{
   assert.equal(u,id);state.events.push('delete');if(state.failDelete)throw Error('failed');
   state.request=false;state.user=null;state.remaining=Boolean(state.failCleanup);if(state.ambiguousDelete)throw Error('network');
  },
  notify:async(email,j)=>{assert.equal(j,job);assert.equal(email,'fixture@example.invalid');state.events.push('notice');if(state.failMail)throw Error('mail')},
  release:async(j,t,reason)=>{assert.equal(j,job);assert.equal(t,token);state.events.push('retry:'+reason)}
 };
 return {api,state};
}
test('successful request bans, removes all owned files, deletes identity, verifies, then notifies and scrubs',async()=>{
 const {api,state}=fixture();
 assert.deepEqual(await processOne(api),{status:'completed'});
 assert.deepEqual(state.events,['prepared','ban','remove','ready','delete','notify','notice','done']);
 assert.equal(state.user,null);assert.equal(state.recipient,null);assert.deepEqual(state.paths,[]);
});
test('idle queue does not mutate',async()=>{const {api,state}=fixture({idle:true});assert.deepEqual(await processOne(api),{status:'idle'});assert.deepEqual(state.events,[])});
for(const blocked of ['active_work','billing_hold','storage_scope']){
 test(blocked+' defers without deleting or notifying',async()=>{const {api,state}=fixture({blocked});assert.equal((await processOne(api)).status,'deferred');assert.deepEqual(state.events,['retry:'+blocked])});
}
test('missing request fails closed',async()=>{const {api,state}=fixture({request:false});assert.equal((await processOne(api)).reason,'missing_request');assert(!state.events.includes('ban'))});
test('unknown identity is not deleted',async()=>{const {api,state}=fixture({user:{id:other,email:'fixture@example.invalid',email_confirmed_at:'2026-12-18'}});assert.equal((await processOne(api)).reason,'identity_unverified');assert(!state.events.includes('delete'))});
test('unverified email is blocked',async()=>{const {api,state}=fixture({user:{id,email:'fixture@example.invalid'}});assert.equal((await processOne(api)).reason,'identity_unverified');assert(!state.events.includes('delete'))});
test('cross-user storage file is never removed',async()=>{const {api,state}=fixture({paths:[other+'/secret.png']});assert.equal((await processOne(api)).reason,'storage_scope');assert(!state.events.includes('remove'))});
test('storage failure keeps identity and suppresses completion email',async()=>{const {api,state}=fixture({failStorage:true});assert.equal((await processOne(api)).reason,'storage_failed');assert(state.user);assert(!state.events.includes('delete'));assert(!state.events.includes('notice'))});
test('auth failure never sends completion',async()=>{const {api,state}=fixture({failDelete:true});assert.equal((await processOne(api)).status,'deferred');assert(!state.events.includes('notice'))});
test('ambiguous delete response can retry safely from durable ready state',async()=>{const {api,state}=fixture({ambiguousDelete:true});assert.equal((await processOne(api)).status,'deferred');assert.equal(state.stage,'ready');state.ambiguousDelete=false;assert.equal((await processOne(api)).status,'completed');assert.equal(state.events.filter(e=>e==='delete').length,1)});
test('leftover personal data holds notification',async()=>{const {api,state}=fixture({failCleanup:true});assert.equal((await processOne(api)).reason,'incomplete_removal');assert(!state.events.includes('notice'))});
test('email failure retries notification only, without repeated deletion',async()=>{const {api,state}=fixture({failMail:true});assert.equal((await processOne(api)).status,'deferred');assert.equal(state.stage,'notify');state.failMail=false;assert.equal((await processOne(api)).status,'completed');assert.equal(state.events.filter(e=>e==='delete').length,1)});
test('missing identity before ready is not treated as proof of deletion',async()=>{const {api,state}=fixture({stage:'prepared',recipient:'fixture@example.invalid',user:null,request:false,remaining:false,paths:[]});assert.equal((await processOne(api)).reason,'identity_unverified');assert(!state.events.includes('notice'))});
