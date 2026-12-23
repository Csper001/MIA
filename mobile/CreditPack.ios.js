import React,{useEffect,useRef,useState} from 'react';
import {Button,Text,View} from 'react-native';
import {initConnection,endConnection,fetchProducts,getAppTransactionIOS,getPendingTransactionsIOS,
  purchaseUpdatedListener,purchaseErrorListener,requestPurchase,finishTransaction} from 'expo-iap';
import {getTestSession} from './testSession';
import {miaGet} from './miaApi';
import {PRODUCT,requestOptions,redeemSandboxPurchase,sandboxReady} from './applePurchase.mjs';

const ENABLED=process.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP==='true';
async function authorize(accountId){
  const s=await getTestSession();
  if(s?.user?.id!==accountId)throw Error('Sign in again.');
  const status=await miaGet('/api/apple/sandbox/status',s.access_token);
  if(!sandboxReady(status,await getAppTransactionIOS()))throw Error('Sandbox testing is unavailable.');
}
async function redeem(signed_transaction,token){
  const r=await fetch('https://miahomeai.com/api/apple/sandbox/redeem',{
    method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({signed_transaction})});
  if(!r.ok)throw Error('Mia could not confirm the purchase. Retry pending purchase.');
  return r.json();
}
export default function CreditPack(props){return ENABLED?<SandboxPack {...props}/>:null;}
function SandboxPack({accountId,disabled}){
  const [price,setPrice]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(true);
  const control=useRef(null);
  useEffect(()=>{
    let active=true, connected=false, processing=false, requesting=false;
    const pending=new Set();
    const set=(fn,value)=>{if(active)fn(value);};
    async function deliver(purchase){
      if(!active||!connected||pending.has(purchase?.id))return;
      pending.add(purchase?.id); processing=true;set(setBusy,true);
      try{
        await authorize(accountId);
        await redeemSandboxPurchase({purchase,accountId,getSession:getTestSession,redeem,finish:finishTransaction});
        set(setMessage,'Sandbox transaction recorded. No real credits or charges.');
      }catch{set(setMessage,'Purchase not confirmed. Retry pending purchase from the original Mia account.');}
      finally{pending.delete(purchase?.id);processing=pending.size>0;set(setBusy,processing||requesting);}
    }
    const updates=purchaseUpdatedListener(deliver);
    const errors=purchaseErrorListener(()=>{requesting=false;set(setBusy,processing);set(setMessage,'Purchase did not complete. Check pending purchases before retrying.');});
    async function retry(){
      if(!connected||processing||requesting||!active)return;
      requesting=true;set(setBusy,true);
      try{
        await authorize(accountId);
        for(const p of await getPendingTransactionsIOS())await deliver(p);
        const products=await fetchProducts({skus:[PRODUCT],type:'in-app'});
        const product=products?.find(p=>p.id===PRODUCT&&p.type==='in-app');
        if(!product?.displayPrice)throw Error();
        set(setPrice,product.displayPrice);
      }catch{set(setPrice,'');set(setMessage,'Sandbox testing is not available.');}
      finally{requesting=false;set(setBusy,processing);}
    }
    async function buy(){
      if(!active||!connected||processing||requesting)return;
      requesting=true;set(setBusy,true);
      try{
        await authorize(accountId);
        const unresolved=await getPendingTransactionsIOS();
        if(unresolved.length){for(const p of unresolved)await deliver(p);return;}
        if(!active)return;
        // StoreKit reports completion through purchaseUpdatedListener.
        await requestPurchase(requestOptions(accountId));
      }catch{set(setMessage,'Purchase did not complete. Retry any pending purchase.');}
      finally{requesting=false;set(setBusy,processing);}
    }
    control.current={buy,retry};
    (async()=>{try{
      connected=await initConnection();
      if(!active){if(connected)await endConnection();return;}
      if(!connected)throw Error();
      await retry();
    }catch{set(setBusy,false);set(setMessage,'Sandbox testing is not available.');}})();
    return()=>{active=false;control.current=null;updates.remove();errors.remove();if(connected)endConnection().catch(()=>{});};
  },[accountId]);
  return <View style={{gap:8,padding:12,borderRadius:12,backgroundColor:'#F3F5EF'}}>
    <Text style={{fontWeight:'600',color:'#34473A'}}>Sandbox: 3 makeover credits</Text>
    <Text>Test transactions only. No real charges or credits.</Text>
    <Button title={price?'Test purchase — '+price:'Test purchase unavailable'} disabled={disabled||busy||!price} onPress={()=>control.current?.buy()}/>
    <Button title="Retry pending purchase" disabled={disabled||busy} onPress={()=>control.current?.retry()}/>
    <Text accessibilityLiveRegion="polite">{message}</Text>
  </View>;
}
