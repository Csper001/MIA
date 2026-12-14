import React,{useEffect,useState,useRef} from 'react';
import {View,Text,TextInput,Button,Image} from 'react-native';
import {authClient,sendLink,mobileAuthEnabled} from './auth';
import {getTestSession} from './testSession';
import {miaGet,savedImageSource} from './miaApi';
import {prepareSavedRendering} from './refinement';
export default function Account({accountId,onRefine,designBusy=false}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[session,setSession]=useState(null),[status,setStatus]=useState(''),[images,setImages]=useState([]),[busy,setBusy]=useState(false);
 const mounted=useRef(false),opening=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!accountId)return;
  let active=true;
  getTestSession().then(async s=>{
   if(!s||s.user.id!==accountId)throw Error('Sign in again.');
   if(active)setSession(s);
   const data=await miaGet('/api/makeovers',s.access_token);
   if(active)setImages(data.makeovers);
  }).catch(()=>{if(active)setStatus('Could not restore account or gallery. Try signing in again.');});
  return()=>{active=false;};
 },[accountId]);
 async function refine(id){
  if(opening.current||busy||designBusy||!onRefine)return;
  opening.current=true;setBusy(true);setStatus('Opening saved design…');
  try{const s=await getTestSession();if(!s||s.user.id!==accountId)throw Error('Sign in again.');const asset=await prepareSavedRendering(savedImageSource(id,s.access_token));const current=await getTestSession();if(!current||current.user.id!==accountId)throw Error('Sign in again.');if(mounted.current)onRefine({id,photo:asset.uri,asset});}
  catch(e){if(mounted.current)setStatus(e.message||'Could not open saved design.');}
  finally{opening.current=false;if(mounted.current)setBusy(false);}
 }
 async function run(fn){setBusy(true);try{await fn();}catch(e){setStatus(e.message||'Request failed.');}finally{setBusy(false);}}
 return <View style={{gap:14}}><Text style={{fontSize:25,fontWeight:'600'}}>Your Mia account</Text>{accountId?<><Text>Signed in</Text>{session?.user?.email&&<Text accessibilityLabel="Signed-in email" style={{fontSize:16,fontWeight:"600",color:"#34473A"}}>{session.user.email}</Text>}<Button disabled={busy||!session} title="Refresh saved designs" onPress={()=>run(async()=>{const s=await getTestSession();if(!s||s.user.id!==accountId)throw Error('Sign in again.');const data=await miaGet('/api/makeovers',s.access_token);setSession(s);setImages(data.makeovers);})}/>{session&&images.map(item=><View key={item.request_id}><Image source={savedImageSource(item.request_id,session.access_token)} style={{width:'100%',height:230,borderRadius:14}} resizeMode="contain"/><Text>{new Date(item.created_at).toLocaleDateString()}</Text>{onRefine&&<Button title="Refine this design" disabled={busy||designBusy} onPress={()=>refine(item.request_id)}/>}</View>)}<Button disabled={busy} title="Sign out" onPress={()=>run(async()=>{const {error}=await authClient.auth.signOut({scope:'local'});if(error)throw error;setSession(null);setImages([]);})}/></>:<><TextInput autoCapitalize="none" keyboardType="email-address" placeholder="Email address" value={email} onChangeText={setEmail} style={{backgroundColor:'white',padding:14,borderRadius:12}}/><TextInput accessibilityLabel="Password" autoCapitalize="none" autoCorrect={false} secureTextEntry textContentType="password" placeholder="Password" value={password} onChangeText={setPassword} style={{backgroundColor:'white',padding:14,borderRadius:12}}/><Button disabled={busy||!email.trim()||!password||!authClient||!mobileAuthEnabled} title="Sign in" onPress={()=>run(async()=>{setStatus('');const {data,error}=await authClient.auth.signInWithPassword({email:email.trim(),password});setPassword('');if(error||!data.session)throw Error('Could not sign in. Check your email and password.');try{await miaGet('/api/me',data.session.access_token);}catch(e){await authClient.auth.signOut({scope:'local'});throw Error('This account cannot access Mia yet.');}})}/><Text>Or sign in without a password:</Text><Button disabled={busy||!email.trim()||!authClient||!mobileAuthEnabled} title="Send sign-in link" onPress={()=>run(async()=>{await sendLink(email);setStatus('Check your email on this device.');})}/><Text>{mobileAuthEnabled?'Existing private beta accounts only.':'Native sign-in is disabled for this build.'}</Text></>}<Text>{status}</Text></View>;
}
