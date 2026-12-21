import React,{useEffect,useState,useRef} from 'react';
import {View,Text,TextInput,Button,Image,Alert,Linking} from 'react-native';
import {authClient,sendLink,mobileAuthEnabled,publicAccountsEnabled,registerAccount} from './auth';
import {getTestSession} from './testSession';
import {miaGet,savedImageSource,requestAccountDeletion} from './miaApi';
import {prepareSavedRendering} from './refinement';
const deletionEnabled=publicAccountsEnabled&&process.env.EXPO_PUBLIC_ACCOUNT_DELETION_ENABLED==='true';
export default function Account({accountId,onRefine,designBusy=false,privacyControls=null}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[session,setSession]=useState(null),[status,setStatus]=useState(''),[images,setImages]=useState([]),[busy,setBusy]=useState(false),[credits,setCredits]=useState(null),[newPassword,setNewPassword]=useState(''),[deletion,setDeletion]=useState(null);
 const mounted=useRef(false),opening=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!accountId)return;
  let active=true;
  getTestSession().then(async s=>{
   if(!s||s.user.id!==accountId)throw Error('Sign in again.');
   if(active)setSession(s);
   if(deletionEnabled){try{const d=await miaGet('/api/account/deletion',s.access_token);if(active)setDeletion(d);}catch{if(active)setDeletion(null);}}
   const data=await miaGet('/api/makeovers',s.access_token);
   if(active)setImages(data.makeovers);
   if(publicAccountsEnabled){try{const balance=await miaGet('/api/credits',s.access_token);if(active)setCredits(balance);}catch{if(active)setCredits(null);}}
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
 async function run(fn){if(busy)return;setBusy(true);setStatus('');try{await fn();}catch(e){setStatus(e.message||'Request failed.');}finally{if(mounted.current)setBusy(false);}}
 function confirmDeletion(){
  if(!deletion||deletion.requested_at||!Number.isInteger(deletion.processing_days)||busy)return;
  Alert.alert('Delete your Mia account?',`This requests permanent deletion of your account and saved designs. New generations will be blocked. Processing may take up to ${deletion.processing_days} days. Legally required records may be retained. You will lose unused credits.`,[
   {text:'Cancel',style:'cancel'},
   {text:'Request deletion',style:'destructive',onPress:()=>run(async()=>{const current=await getTestSession();if(!current||current.user.id!==accountId)throw Error('Sign in again.');const d=await requestAccountDeletion(current.access_token);setDeletion(d);setStatus('Account deletion requested.');})}
  ]);
 }
 async function refreshCredits(){const s=await getTestSession();if(!s||s.user.id!==accountId)throw Error('Sign in again.');setCredits(await miaGet('/api/credits',s.access_token));}
 return <View style={{gap:14}}><Text style={{fontSize:25,fontWeight:'600'}}>Your Mia account</Text>{accountId?<><Text>Signed in</Text>{session?.user?.email&&<Text accessibilityLabel="Signed-in email" style={{fontSize:16,fontWeight:"600",color:"#34473A"}}>{session.user.email}</Text>}{privacyControls}{publicAccountsEnabled&&<><Text accessibilityLiveRegion="polite" style={{fontSize:18,fontWeight:'600',color:'#34473A'}}>{credits&&Number.isInteger(credits.free_credits)&&Number.isInteger(credits.paid_credits)?`${credits.free_credits+credits.paid_credits} makeovers remaining (${credits.free_credits} free)`:'Credit balance unavailable'}</Text><Button disabled={busy||!session} title="Refresh credit balance" onPress={()=>run(refreshCredits)}/></>}<TextInput accessibilityLabel="New password" autoCapitalize="none" autoCorrect={false} secureTextEntry textContentType="newPassword" placeholder="New password (at least 12 characters)" value={newPassword} onChangeText={setNewPassword} style={{backgroundColor:'white',padding:14,borderRadius:12}}/><Button disabled={busy||!session||newPassword.length<12} title="Change password" onPress={()=>run(async()=>{const current=await getTestSession();if(!current||current.user.id!==accountId)throw Error('Sign in again.');const {error}=await authClient.auth.updateUser({password:newPassword});setNewPassword('');if(error)throw Error('Unable to change password. Sign in again with a fresh email link and retry.');setStatus('Password updated.');})}/><Button disabled={busy||!session} title="Refresh saved designs" onPress={()=>run(async()=>{const s=await getTestSession();if(!s||s.user.id!==accountId)throw Error('Sign in again.');const data=await miaGet('/api/makeovers',s.access_token);setSession(s);setImages(data.makeovers);})}/>{session&&images.map(item=><View key={item.request_id}><Image source={savedImageSource(item.request_id,session.access_token)} style={{width:'100%',height:230,borderRadius:14}} resizeMode="contain"/><Text>{new Date(item.created_at).toLocaleDateString()}</Text>{onRefine&&<Button title="Refine this design" disabled={busy||designBusy} onPress={()=>refine(item.request_id)}/>}</View>)}{deletionEnabled&&<>{deletion?.requested_at?<Text accessibilityLiveRegion="polite">Account deletion requested. Processing may take up to {deletion.processing_days} days.</Text>:<Button disabled={busy||!session||!deletion} title="Delete account" color="#a42d2d" onPress={confirmDeletion}/>} {!deletion&&<Text>Deletion status is temporarily unavailable. Reopen Account to retry.</Text>}</>}<Button disabled={busy} title="Sign out" onPress={()=>run(async()=>{const {error}=await authClient.auth.signOut({scope:'local'});if(error)throw error;setSession(null);setImages([]);setCredits(null);setNewPassword('');setDeletion(null);})}/></>:<><TextInput autoCapitalize="none" keyboardType="email-address" placeholder="Email address" value={email} onChangeText={setEmail} style={{backgroundColor:'white',padding:14,borderRadius:12}}/><TextInput accessibilityLabel="Password" autoCapitalize="none" autoCorrect={false} secureTextEntry textContentType="password" placeholder="Password" value={password} onChangeText={setPassword} style={{backgroundColor:'white',padding:14,borderRadius:12}}/><Button disabled={busy||!email.trim()||!password||!authClient||!mobileAuthEnabled} title="Sign in" onPress={()=>run(async()=>{setStatus('');const {data,error}=await authClient.auth.signInWithPassword({email:email.trim(),password});setPassword('');if(error||!data.session)throw Error('Could not sign in. Check your email and password.');try{await miaGet('/api/me',data.session.access_token);}catch(e){await authClient.auth.signOut({scope:'local'});throw Error('This account cannot access Mia yet.');}})}/>{publicAccountsEnabled&&<Button disabled={busy||!email.trim()||password.length<12||!authClient||!mobileAuthEnabled} title="Create account" onPress={()=>run(async()=>{await registerAccount(email,password);setPassword('');setStatus('Check your email on this device to verify your account, then sign in.');})}/>}<Text>Forgot your password? Use an email sign-in link, then choose a new password in Account.</Text><Button disabled={busy||!email.trim()||!authClient||!mobileAuthEnabled} title="Send sign-in link" onPress={()=>run(async()=>{await sendLink(email);setStatus('Check your email on this device.');})}/><Text>{mobileAuthEnabled?(publicAccountsEnabled?'Verify your email before using Mia. New passwords must be at least 12 characters.':'Existing private beta accounts only.'):'Native sign-in is disabled for this build.'}</Text></>}{!privacyControls&&<Button title="Privacy policy and support" onPress={()=>Linking.openURL('https://miahomeai.com/legal#privacy').catch(()=>setStatus('Could not open the privacy policy.'))}/>}<Text>{status}</Text></View>;
}

