import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PRODUCT,sandboxReady,sandboxPurchaseAllowed,requestOptions,redeemSandboxPurchase} from '../applePurchase.mjs';
const id='12345678-1234-4234-9234-123456789abc';
const p={id:'1',store:'apple',productId:PRODUCT,purchaseState:'purchased',quantity:1,environmentIOS:'Sandbox',appAccountToken:id,purchaseToken:'abc.def.ghi'};
const response={environment:'Sandbox',status:'sandbox_granted',credits_granted:3,finish_transaction:true};
function args(overrides={}){let finished=0;return {input:{purchase:p,accountId:id,getSession:async()=>({user:{id},access_token:'token'}),redeem:async()=>response,finish:async()=>{finished++},...overrides},finished:()=>finished};}
test('requires sandbox server and app transaction',()=>{let t={environment:'Sandbox',bundleId:'com.miahomeai.mobile'};assert.equal(sandboxReady({sandbox_enabled:true},t),true);assert.equal(sandboxReady({},t),false);assert.equal(sandboxReady({sandbox_enabled:true},{...t,environment:'Production'}),false);assert.equal(sandboxReady({sandbox_enabled:true},{...t,bundleId:'other'}),false);});
test('purchase request ties to account without auto-finish',()=>{const a=requestOptions(id);assert.equal(a.request.apple.appAccountToken,id);assert.equal(a.request.apple.andDangerouslyFinishTransactionAutomatically,false);assert.throws(()=>requestOptions('bad'));});
test('confirmed sandbox transaction is finished',async()=>{const a=args();await redeemSandboxPurchase(a.input);assert.equal(a.finished(),1);});
test('idempotent replay is finished',async()=>{const a=args({redeem:async()=>({...response,status:'already_recorded',credits_granted:0})});await redeemSandboxPurchase(a.input);assert.equal(a.finished(),1);});
for(const patch of [{environmentIOS:'Production'},{productId:'wrong'},{quantity:2},{appAccountToken:'wrong'},{purchaseState:'pending'},{purchaseToken:'bad'},{store:'play'}])test('reject invalid '+Object.keys(patch)[0],async()=>{const a=args({purchase:{...p,...patch},redeem:async()=>{assert.fail('called redeem')}});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);});
test('wrong session cannot redeem',async()=>{const a=args({getSession:async()=>({user:{id:'other'},access_token:'token'}),redeem:async()=>{assert.fail('called redeem')}});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);});
test('backend failure leaves pending',async()=>{const a=args({redeem:async()=>{throw Error('offline')}});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);});
test('missing credits or unexpected acknowledgment rejected',async()=>{for(const patch of [{credits_granted:0},{environment:'Production'},{finish_transaction:false},{status:'unknown'}]){const a=args({redeem:async()=>({...response,...patch})});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);}});

test('private TestFlight fallback requires explicit confirmation and sandbox server',()=>{
 const base={status:{sandbox_enabled:true},privateBuild:true,installation:null};
 assert.equal(sandboxPurchaseAllowed(base),false);
 assert.equal(sandboxPurchaseAllowed({...base,confirmedTestFlight:true}),true);
 assert.equal(sandboxPurchaseAllowed({...base,confirmedTestFlight:true,privateBuild:false}),false);
 assert.equal(sandboxPurchaseAllowed({...base,confirmedTestFlight:true,status:{sandbox_enabled:false}}),false);
 for(const installation of [{environment:'Production',bundleId:'com.miahomeai.mobile'},{environment:'Sandbox',bundleId:'other'},{}])
   assert.equal(sandboxPurchaseAllowed({...base,installation,confirmedTestFlight:true}),false);
 assert.equal(sandboxPurchaseAllowed({...base,installation:{environment:'Sandbox',bundleId:'com.miahomeai.mobile'}}),true);
});

import {purchaseFailureMessage,purchaseResults} from '../applePurchase.mjs';
test('StoreKit diagnostics expose only controlled codes and messages',()=>{
 assert.match(purchaseFailureMessage({code:'user-error',message:'private'}),/user-error/);
 assert.match(purchaseFailureMessage({code:'user-cancelled'}),/user-cancelled/);
 assert.equal(purchaseFailureMessage({code:'secret-value',message:'private'}),'Apple did not complete the purchase (unclassified).');
 assert.match(purchaseFailureMessage({code:'__proto__'}),/unclassified/);
});
test('accept direct transaction and array results, not empty response',()=>{
 assert.deepEqual(purchaseResults(p),[p]);
 assert.deepEqual(purchaseResults([null,p,{}]),[p]);
 assert.deepEqual(purchaseResults(null),[]);
});
