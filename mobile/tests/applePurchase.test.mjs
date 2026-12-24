import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PRODUCT,sandboxPurchaseAllowed,authorizeTestPurchase,requestOptions,redeemSandboxPurchase} from '../applePurchase.mjs';
const id='12345678-1234-4234-9234-123456789abc';
const p={id:'1',store:'apple',productId:PRODUCT,purchaseState:'purchased',quantity:1,environmentIOS:'Sandbox',appAccountToken:id,purchaseToken:'abc.def.ghi'};
const response={environment:'Sandbox',status:'sandbox_granted',credits_granted:3,finish_transaction:true};
function args(overrides={}){let finished=0;return {input:{purchase:p,accountId:id,getSession:async()=>({user:{id},access_token:'token'}),redeem:async()=>response,finish:async()=>{finished++},...overrides},finished:()=>finished};}
test('purchase request ties to account without auto-finish',()=>{const a=requestOptions(id);assert.equal(a.request.apple.appAccountToken,id);assert.equal(a.request.apple.andDangerouslyFinishTransactionAutomatically,false);assert.throws(()=>requestOptions('bad'));});
test('confirmed sandbox transaction is finished',async()=>{const a=args();await redeemSandboxPurchase(a.input);assert.equal(a.finished(),1);});
test('idempotent replay is finished',async()=>{const a=args({redeem:async()=>({...response,status:'already_recorded',credits_granted:0})});await redeemSandboxPurchase(a.input);assert.equal(a.finished(),1);});
for(const patch of [{environmentIOS:'Production'},{productId:'wrong'},{quantity:2},{appAccountToken:'wrong'},{purchaseState:'pending'},{purchaseToken:'bad'},{store:'play'}])test('reject invalid '+Object.keys(patch)[0],async()=>{const a=args({purchase:{...p,...patch},redeem:async()=>{assert.fail('called redeem')}});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);});
test('wrong session cannot redeem',async()=>{const a=args({getSession:async()=>({user:{id:'other'},access_token:'token'}),redeem:async()=>{assert.fail('called redeem')}});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);});
test('backend failure leaves pending',async()=>{const a=args({redeem:async()=>{throw Error('offline')}});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);});
test('missing credits or unexpected acknowledgment rejected',async()=>{for(const patch of [{credits_granted:0},{environment:'Production'},{finish_transaction:false},{status:'unknown'}]){const a=args({redeem:async()=>({...response,...patch})});await assert.rejects(redeemSandboxPurchase(a.input));assert.equal(a.finished(),0);}});

test('local sandbox receipt allows only the private enabled test build',()=>{
 const base={status:{sandbox_enabled:true},privateBuild:true,installation:{marker:'SandboxReceipt',bundleId:'com.miahomeai.mobile'}};
 assert.equal(sandboxPurchaseAllowed(base),true);
 assert.equal(sandboxPurchaseAllowed({...base,privateBuild:false}),false);
 assert.equal(sandboxPurchaseAllowed({...base,status:{sandbox_enabled:false}}),false);
 for(const installation of [null,{}, {marker:'ProductionReceipt',bundleId:'com.miahomeai.mobile'}, {marker:'UnexpectedReceipt',bundleId:'com.miahomeai.mobile'}, {marker:'SandboxReceipt',bundleId:'other'}])
   assert.equal(sandboxPurchaseAllowed({...base,installation,confirmedTestFlight:true}),false);
});
test('missing receipt requires explicit confirmation without Apple installation authentication',async()=>{
 const base={status:{sandbox_enabled:true},privateBuild:true,installation:{marker:'MissingReceipt',bundleId:'com.miahomeai.mobile'}};
 assert.equal(sandboxPurchaseAllowed(base),false);
 assert.equal(await authorizeTestPurchase({...base,confirmTestFlight:async()=>true}),true);
 assert.equal(await authorizeTestPurchase({...base,confirmTestFlight:async()=>false}),false);
 assert.equal(await authorizeTestPurchase({...base,installation:{...base.installation,marker:'SandboxReceipt'},confirmTestFlight:async()=>assert.fail('unnecessary prompt')}),true);
 for(const patch of [{installation:null},{installation:{...base.installation,marker:'ProductionReceipt'}},{privateBuild:false},{status:{}}])
   await assert.rejects(authorizeTestPurchase({...base,...patch,confirmTestFlight:async()=>assert.fail('prompted for ineligible install')}),/not eligible/);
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

import {readFileSync} from 'node:fs';
test('native purchase path never calls app installation authentication',()=>{
 const source=readFileSync(new URL('../CreditPack.ios.js',import.meta.url),'utf8');
 assert.match(source,/verification\?\.localInstallationHint\(\)/);
 assert.doesNotMatch(source,/verifyInstallation\(|getAppTransactionIOS\(|refreshReceiptIOS\(/);
});


import {redeemApplePurchase, releasePurchaseMode, belongsToPurchaseMode} from '../applePurchase.mjs';
test('only explicit mutually exclusive server modes authorize release purchases',()=>{
 assert.equal(releasePurchaseMode({production_enabled:true,review_enabled:false,purchase_environment:'Production'}),'production');
 assert.equal(releasePurchaseMode({production_enabled:false,review_enabled:true,purchase_environment:'Sandbox'}),'review');
 for(const status of [null,{}, {production_enabled:true}, {production_enabled:true,review_enabled:true,purchase_environment:'Production'}, {production_enabled:true,purchase_environment:'Sandbox'}, {review_enabled:true,purchase_environment:'Production'}])
   assert.equal(releasePurchaseMode(status),null);
});
for(const [mode,environment,status] of [['production','Production','production_granted'],['review','Sandbox','review_granted']]){
 test(mode+' grants and idempotent replays finish only after confirmation',async()=>{
   for(const [ack,credits] of [[status,3],['already_recorded',0]]){
     const a=args({purchase:{...p,environmentIOS:environment},mode,redeem:async()=>({environment,status:ack,credits_granted:credits,finish_transaction:true})});
     await redeemApplePurchase(a.input);assert.equal(a.finished(),1);
   }
 });
 test(mode+' rejects a wrong environment, wrong account or invalid grant',async()=>{
   const valid={...p,environmentIOS:environment};
   for(const patch of [{environmentIOS:environment==='Sandbox'?'Production':'Sandbox'},{appAccountToken:'other'},{productId:'other'}]){
     assert.equal(belongsToPurchaseMode({...valid,...patch},id,mode),false);
     const a=args({purchase:{...valid,...patch},mode,redeem:async()=>assert.fail('called backend')});
     await assert.rejects(redeemApplePurchase(a.input));assert.equal(a.finished(),0);
   }
   for(const patch of [{environment:environment==='Sandbox'?'Production':'Sandbox'},{status:'sandbox_granted'},{credits_granted:0},{finish_transaction:false}]){
     const a=args({purchase:valid,mode,redeem:async()=>({environment,status,credits_granted:3,finish_transaction:true,...patch})});
     await assert.rejects(redeemApplePurchase(a.input));assert.equal(a.finished(),0);
   }
 });
}
