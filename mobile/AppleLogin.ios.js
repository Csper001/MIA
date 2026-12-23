import React,{useEffect,useRef,useState} from 'react';
import {View,Text,Alert,Linking} from 'react-native';
import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import {authClient,transientAppleClient,mobileAuthEnabled,publicAccountsEnabled} from './auth';
import {BASE,miaGet} from './miaApi';
import {SIGNUP_TERMS_VERSION} from './signupTerms.mjs';
import {completeAppleSignIn} from './appleSignIn.mjs';

// Deliberately OFF: requires provider configuration, server verification,
// protected consent + token storage, and end-to-end Apple revocation tests.
const RELEASE_READY=false;
const ENABLED=RELEASE_READY&&mobileAuthEnabled&&publicAccountsEnabled;
function consent(){
 return new Promise(resolve=>Alert.alert('Create your Mia account','By continuing, you agree to Mia’s Terms of Service and acknowledge the Privacy Policy.',[
  {text:'Cancel',style:'cancel',onPress:()=>resolve(false)},
  {text:'Agree and continue',onPress:()=>resolve(true)}
 ],{cancelable:true,onDismiss:()=>resolve(false)}));
}
async function complete({session,authorizationCode,identityToken,termsVersion}){
 const response=await fetch(BASE+'/api/apple/auth/complete',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({authorization_code:authorizationCode,identity_token:identityToken,terms_version:termsVersion})});
 if(!response.ok)throw Error('Mia could not finish Apple sign-in.');
 return response.json();
}
export default function AppleLogin({disabled,onError}){
 const [available,setAvailable]=useState(false),[busy,setBusy]=useState(false);const lock=useRef(false);
 useEffect(()=>{let active=true;if(ENABLED)Apple.isAvailableAsync().then(v=>{if(active)setAvailable(v);}).catch(()=>{});return()=>{active=false;};},[]);
 if(!ENABLED||!available||!authClient)return null;
 async function start(){
  if(lock.current||disabled)return;lock.current=true;setBusy(true);onError('');
  try{
   const nonce=Crypto.randomUUID(),state=Crypto.randomUUID();
   const hashed=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,nonce);
   const credential=await Apple.signInAsync({requestedScopes:[Apple.AppleAuthenticationScope.EMAIL],nonce:hashed,state});
   await completeAppleSignIn({credential,nonce,state,transient:transientAppleClient(),complete,confirmTerms:consent,termsVersion:SIGNUP_TERMS_VERSION,publish:async s=>{
    await miaGet('/api/me',s.access_token);
    const {error}=await authClient.auth.setSession({access_token:s.access_token,refresh_token:s.refresh_token});
    if(error)throw Error('Mia could not restore your Apple session.');
   }});
  }catch(e){if(e?.code!=='ERR_REQUEST_CANCELED')onError('Could not finish Apple sign-in. Try again or sign in with email.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <View style={{gap:8}} pointerEvents={disabled||busy?'none':'auto'}>
  <Apple.AppleAuthenticationButton buttonType={Apple.AppleAuthenticationButtonType.CONTINUE} buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK} cornerRadius={12} style={{width:'100%',height:50,opacity:disabled||busy?0.6:1}} onPress={start}/>
  <Text style={{fontSize:13,color:'#59675A',textAlign:'center'}} onPress={()=>Linking.openURL('https://miahomeai.com/legal').catch(()=>onError('Could not open legal information.'))}>Terms & privacy</Text>
 </View>;
}
