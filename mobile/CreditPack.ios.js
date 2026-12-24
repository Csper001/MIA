import React,{useEffect,useRef,useState} from 'react';
import {Alert,Pressable,Text,View,StyleSheet} from 'react-native';
import {initConnection,endConnection,fetchProducts,getPendingTransactionsIOS,
  purchaseUpdatedListener,purchaseErrorListener,requestPurchase,finishTransaction} from 'expo-iap';
import {requireOptionalNativeModule} from 'expo';
import {getTestSession} from './testSession';
import {BASE,miaGet} from './miaApi';
import {PRODUCT,requestOptions,redeemSandboxPurchase,authorizeTestPurchase,purchaseFailureMessage,purchaseResults,releasePurchaseMode,belongsToPurchaseMode,redeemApplePurchase} from './applePurchase.mjs';

const ENABLED=process.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP==='true' && process.env.EXPO_PUBLIC_NATIVE_GENERATION_ENABLED==='false';
const RELEASE_ENABLED=process.env.EXPO_PUBLIC_APPLE_PRODUCTION_IAP==='true'
  && process.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP!=='true'
  && process.env.EXPO_PUBLIC_NATIVE_GENERATION_ENABLED==='true'
  && process.env.EXPO_PUBLIC_PUBLIC_ACCOUNTS_ENABLED==='true';
const verification = requireOptionalNativeModule('MiaStoreVerification');
async function authorizeServer(accountId){
  const s=await getTestSession();
  if(s?.user?.id!==accountId)throw Error('Sign in again.');
  let status;
  try{status=await miaGet('/api/apple/sandbox/status',s.access_token);}catch{throw Error('Payment test server could not be reached.');}
  if(status?.sandbox_enabled!==true)throw Error('Payment test server is not enabled.');
  return status;
}
// This path is shipped only through the private TestFlight payment workflow.
// Apple runs all TestFlight purchases in sandbox. A signed purchase is still
// required before granting credits; a confirmed non-sandbox install is blocked.
function confirmTestFlight(){
  return new Promise(resolve=>Alert.alert('TestFlight purchase',
    'Continue only if you installed this payment-test build from TestFlight. Apple will not charge you for TestFlight purchases. Never use this build outside TestFlight.',
    [{text:'Cancel',style:'cancel',onPress:()=>resolve(false)},
     {text:'Installed from TestFlight',onPress:()=>resolve(true)}],
    {cancelable:true,onDismiss:()=>resolve(false)}));
}
async function authorizePurchase(accountId){
  const status=await authorizeServer(accountId);
  let installation;
  try{installation=verification?.localInstallationHint();}catch{}
  return authorizeTestPurchase({status,installation,privateBuild:ENABLED,confirmTestFlight:async()=>{
    const confirmed=await confirmTestFlight();
    // Allow the native confirmation dialog to dismiss before StoreKit presents its sheet.
    if(confirmed)await new Promise(resolve=>setTimeout(resolve,650));
    return confirmed;
  }});
}
async function redeem(signed_transaction,token){
  const r=await fetch(BASE+'/api/apple/sandbox/redeem',{
    method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({signed_transaction})});
  if(!r.ok)throw Error('Mia could not confirm the purchase. Retry pending purchase.');
  return r.json();
}
export default function CreditPack(props){return ENABLED?<SandboxPack {...props}/>:RELEASE_ENABLED?<ReleasePack {...props}/>:null;}
function SandboxPack({accountId,disabled,onCreditsChanged}){
  const [price,setPrice]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(true);
  const control=useRef(null), refresh=useRef(onCreditsChanged);
  refresh.current=onCreditsChanged;
  useEffect(()=>{
    let active=true, connected=false, processing=false, requesting=false;
    const pending=new Set(), completed=new Set();
    let storeError='', updateCount=0;
    const set=(fn,value)=>{if(active)fn(value);};
    async function deliver(purchase){
      if(!active||!connected||pending.has(purchase?.id)||completed.has(purchase?.id))return;
      updateCount++;
      if(purchase?.purchaseState==='pending'){set(setMessage,'Apple is still processing the purchase.');return;}
      pending.add(purchase?.id); processing=true;set(setBusy,true);
      try{
        await authorizeServer(accountId);
        await redeemSandboxPurchase({purchase,accountId,getSession:getTestSession,redeem,finish:finishTransaction});
        completed.add(purchase.id);
        set(setMessage,'Sandbox purchase confirmed.');
        try{if(active)await refresh.current?.();}catch{set(setMessage,'Purchase confirmed. Refresh your credit balance.');}
      }catch{set(setMessage,'Purchase not confirmed. Retry pending purchase from the original Mia account.');}
      finally{pending.delete(purchase?.id);processing=pending.size>0;set(setBusy,processing||requesting);}
    }
    const updates=purchaseUpdatedListener(deliver);
    const errors=purchaseErrorListener(error=>{storeError=purchaseFailureMessage(error);set(setMessage,storeError);});
    async function retry(initial=false){
      if(!connected||processing||requesting||!active)return;
      requesting=true;set(setBusy,true);
      try{
        await authorizeServer(accountId);
        let products;
        try{products=await fetchProducts({skus:[PRODUCT],type:'in-app'});}catch{throw Error('Apple could not load the test credit pack.');}
        const product=products?.find(p=>p.id===PRODUCT&&p.type==='in-app');
        if(!product?.displayPrice)throw Error('Apple has not returned the test credit pack.');
        set(setPrice,product.displayPrice);set(setMessage,'');
        try{const transactions=await getPendingTransactionsIOS();for(const p of transactions)await deliver(p);if(!transactions.length&&!initial)set(setMessage,'No unfinished Apple purchases found. You can try the test purchase again.');}catch{set(setMessage,'Apple could not check pending purchases. Retry before buying.');}
      }catch(e){set(setPrice,'');set(setMessage,['Sign in again.','Payment test server could not be reached.','Payment test server is not enabled.','Apple could not load the test credit pack.','Apple has not returned the test credit pack.'].includes(e.message)?e.message:'Could not check pending purchases.');}
      finally{requesting=false;set(setBusy,processing);}
    }
    async function buy(){
      if(!active||!connected||processing||requesting)return;
      requesting=true;set(setBusy,true);storeError='';set(setMessage,'');
      try{
        const unresolved=await getPendingTransactionsIOS();
        if(unresolved.length){for(const p of unresolved)await deliver(p);return;}
        if(!active||!(await authorizePurchase(accountId))||!active)return;
        // StoreKit can report completion via the listener or the returned transaction.
        await authorizeServer(accountId);
        if(!active)return;
        const before=updateCount;
        const result=await requestPurchase(requestOptions(accountId));
        const purchases=purchaseResults(result);
        for(const p of purchases){
          if(belongsToPurchaseMode(p,accountId,expected))await deliver(p);
          else set(setMessage,'Apple returned a purchase for another account or environment. Contact support before trying again.');
        }
        if(!purchases.length&&before===updateCount&&!storeError)set(setMessage,'Apple returned no completed transaction (no-transaction). If no purchase sheet appeared, check Media & Purchases.');
      }catch(e){set(setMessage,['This installation is not eligible for a TestFlight purchase.','Sign in again.','Payment test server could not be reached.','Payment test server is not enabled.'].includes(e.message)?e.message:storeError||purchaseFailureMessage(e));}
      finally{requesting=false;set(setBusy,processing);}
    }
    control.current={buy,retry};
    (async()=>{try{
      connected=await initConnection();
      if(!active){if(connected)await endConnection();return;}
      if(!connected)throw Error();
      await retry(true);
    }catch{set(setBusy,false);set(setMessage,'Could not connect to Apple. Reopen Account to retry.');}})();
    return()=>{active=false;control.current=null;updates.remove();errors.remove();if(connected)endConnection().catch(()=>{});};
  },[accountId]);
  return <View style={styles.card}>
    <Text style={styles.title}>3 additional makeovers</Text>
    <Text style={styles.note}>Sandbox pack · No charge</Text>
    <Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||busy||!price}} disabled={disabled||busy||!price} style={[styles.buy,(disabled||busy||!price)&&styles.disabled]} onPress={()=>control.current?.buy()}>
      <Text style={styles.buyText}>{busy?'Checking Apple…':price?'Test purchase · '+price:'Purchase unavailable'}</Text>
    </Pressable>
    {!!message&&<Text accessibilityLiveRegion="polite" style={styles.note}>{message}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||busy}} disabled={disabled||busy} style={styles.retry} onPress={()=>control.current?.retry()}><Text style={[styles.link,(disabled||busy)&&styles.dim]}>Retry Apple / pending purchases</Text></Pressable>
  </View>;
}

// A release installation must not apply the private TestFlight installation check.
// The server determines eligibility and verifies Apple's signed transaction before
// granting either real credits or an isolated App Review test balance.
async function releaseAuthorization(accountId){
  const session=await getTestSession();
  if(session?.user?.id!==accountId)throw Error('Sign in again.');
  const status=await miaGet('/api/apple/production/status',session.access_token);
  const mode=releasePurchaseMode(status);
  if(!mode)throw Error('Purchases are temporarily unavailable.');
  return mode;
}
async function redeemRelease(mode,signed_transaction,token){
  const path=mode==='production'?'/api/apple/production/redeem':'/api/apple/review/redeem';
  const r=await fetch(BASE+path,{method:'POST',redirect:'error',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({signed_transaction})});
  if(!r.ok)throw Error('Purchase verification is pending.');
  return r.json();
}
function ReleasePack({accountId,disabled,onCreditsChanged}){
  const [mode,setMode]=useState(null),[price,setPrice]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(true);
  const control=useRef(null),refresh=useRef(onCreditsChanged);
  refresh.current=onCreditsChanged;
  useEffect(()=>{
    let active=true,connected=false,requesting=false,currentMode=null,storeError='',updateCount=0;
    const processing=new Set(),completed=new Set();
    const set=(fn,value)=>{if(active)fn(value);};
    const settle=()=>set(setBusy,requesting||processing.size>0);
    const authorize=async()=>{
      const next=await releaseAuthorization(accountId);
      if(!active)throw Error('Sign in again.');
      currentMode=next;set(setMode,next);
      return next;
    };
    async function deliver(purchase){
      if(!active||!connected||!purchase?.id||processing.has(purchase.id)||completed.has(purchase.id))return;
      processing.add(purchase.id);settle();
      try{
        const expected=await authorize();
        if(!belongsToPurchaseMode(purchase,accountId,expected))return;
        updateCount++;
        if(purchase.purchaseState==='pending'){set(setMessage,'Apple is still processing the purchase.');return;}
        await redeemApplePurchase({purchase,accountId,mode:expected,getSession:getTestSession,
          redeem:(jws,token)=>redeemRelease(expected,jws,token),finish:finishTransaction});
        completed.add(purchase.id);
        set(setMessage,expected==='review'?'Test purchase confirmed.':'Purchase confirmed.');
        try{if(active)await refresh.current?.();}catch{set(setMessage,'Purchase confirmed. Refresh your credit balance.');}
      }catch{set(setMessage,'Purchase not confirmed yet. Retry pending purchases from the original Mia account.');}
      finally{processing.delete(purchase.id);settle();}
    }
    const updates=purchaseUpdatedListener(deliver);
    const errors=purchaseErrorListener(error=>{storeError=purchaseFailureMessage(error);set(setMessage,storeError);});
    async function retry(initial=false){
      if(!connected||processing.size||requesting||!active)return;
      requesting=true;settle();
      try{
        const expected=await authorize();
        const products=await fetchProducts({skus:[PRODUCT],type:'in-app'});
        const product=products?.find(p=>p.id===PRODUCT&&p.type==='in-app');
        if(!product?.displayPrice)throw Error('Apple has not returned the credit pack.');
        set(setPrice,product.displayPrice);set(setMessage,'');
        // Leave transactions for other Mia accounts/environments unfinished.
        const transactions=(await getPendingTransactionsIOS()).filter(p=>belongsToPurchaseMode(p,accountId,expected));
        for(const p of transactions)await deliver(p);
        if(!transactions.length&&!initial)set(setMessage,'No unfinished purchases for this account.');
      }catch(e){set(setPrice,'');set(setMessage,['Sign in again.','Purchases are temporarily unavailable.','Apple has not returned the credit pack.'].includes(e.message)?e.message:'Could not check Apple purchases. Try again.');}
      finally{requesting=false;settle();}
    }
    async function buy(){
      if(!active||!connected||processing.size||requesting)return;
      requesting=true;settle();storeError='';set(setMessage,'');
      try{
        const expected=await authorize();
        const unresolved=(await getPendingTransactionsIOS()).filter(p=>belongsToPurchaseMode(p,accountId,expected));
        if(unresolved.length){for(const p of unresolved)await deliver(p);return;}
        if(!active||currentMode!==expected)return;
        const before=updateCount;
        const result=await requestPurchase(requestOptions(accountId));
        const purchases=purchaseResults(result);
        for(const p of purchases){
          if(belongsToPurchaseMode(p,accountId,expected))await deliver(p);
          else set(setMessage,'Apple returned a purchase for another account or environment. Contact support before trying again.');
        }
        if(!purchases.length&&before===updateCount&&!storeError)set(setMessage,'Apple returned no completed transaction. Try again or check pending purchases.');
      }catch(e){set(setMessage,['Sign in again.','Purchases are temporarily unavailable.'].includes(e.message)?e.message:storeError||purchaseFailureMessage(e));}
      finally{requesting=false;settle();}
    }
    control.current={buy,retry};
    (async()=>{try{
      connected=await initConnection();
      if(!active){if(connected)await endConnection();return;}
      if(!connected)throw Error();
      await retry(true);
    }catch{set(setBusy,false);set(setMessage,'Could not connect to Apple. Reopen Account to retry.');}})();
    return()=>{active=false;control.current=null;updates.remove();errors.remove();if(connected)endConnection().catch(()=>{});};
  },[accountId]);
  return <View style={styles.card}>
    <Text style={styles.title}>3 additional makeovers</Text>
    <Text style={styles.note}>{mode==='review'?'Review sandbox · No charge':'One-time purchase · No subscription'}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||busy||!price}} disabled={disabled||busy||!price} style={[styles.buy,(disabled||busy||!price)&&styles.disabled]} onPress={()=>control.current?.buy()}>
      <Text style={styles.buyText}>{busy?'Checking Apple…':price?(mode==='review'?'Test purchase · ':'Buy credits · ')+price:'Purchase unavailable'}</Text>
    </Pressable>
    {!!message&&<Text accessibilityLiveRegion="polite" style={styles.note}>{message}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||busy}} disabled={disabled||busy} style={styles.retry} onPress={()=>control.current?.retry()}><Text style={[styles.link,(disabled||busy)&&styles.dim]}>Retry pending purchases</Text></Pressable>
  </View>;
}

const styles=StyleSheet.create({
 card:{gap:9,padding:14,borderRadius:14,backgroundColor:'#F1F4EF'},
 title:{fontWeight:'700',fontSize:17,color:'#34473A'},
 note:{fontSize:14,lineHeight:20,color:'#59675A'},
 buy:{minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:'#34473A',padding:12},
 disabled:{backgroundColor:'#69766C'},
 buyText:{fontSize:16,fontWeight:'600',color:'#FFF',textAlign:'center'},
 retry:{minHeight:44,justifyContent:'center',alignItems:'center'},
 link:{fontSize:15,fontWeight:'600',color:'#34473A'},
 dim:{opacity:0.6},
});

