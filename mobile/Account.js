import React,{useEffect,useState} from 'react';
import {View,Text,TextInput,Button,Linking,AppState,Image} from 'react-native';
import {authClient,sendLink,finishLink,mobileAuthEnabled} from './auth';
import {miaGet,savedImageSource} from './miaApi';
export default function Account(){
 const [email,setEmail]=useState(''),[session,setSession]=useState(null),[status,setStatus]=useState(''),[count,setCount]=useState(null),[images,setImages]=useState([]),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!authClient)return;let active=true;
 const apply=async s=>{try{if(s)await miaGet('/api/me',s.access_token);if(active){setSession(s);setCount(null);setImages([]);}}catch{if(active){setSession(null);setCount(null);setImages([]);setStatus('Sign in again.');}}};
 const handle=url=>finishLink(url).then(s=>{if(s&&active){setSession(s);setStatus('Signed in.');}}).catch(()=>{if(active)setStatus('Sign-in link failed.');});
 authClient.auth.getSession().then(({data})=>apply(data.session));
 const sub=authClient.auth.onAuthStateChange((_event,s)=>{if(active){setSession(null);setCount(null);setImages([]);setTimeout(()=>{if(active)apply(s);},0);}});
 const links=Linking.addEventListener('url',({url})=>handle(url));Linking.getInitialURL().then(handle);
 const lifecycle=AppState.addEventListener('change',s=>s==='active'?authClient.auth.startAutoRefresh():authClient.auth.stopAutoRefresh());
 return()=>{active=false;sub.data.subscription.unsubscribe();links.remove();lifecycle.remove();authClient.auth.stopAutoRefresh();};
 },[]);
 async function run(fn){setBusy(true);try{await fn();}catch(e){setStatus(e.message);}finally{setBusy(false);}}
 return <View style={{gap:14}}><Text style={{fontSize:25,fontWeight:'600'}}>Your Mia account</Text>{session?<><Text>Signed in</Text><Button disabled={busy} title="Load saved makeovers" onPress={()=>run(async()=>{const data=await miaGet('/api/makeovers',session.access_token);setCount(data.makeovers.length);setImages(data.makeovers);})}/>{count!==null&&<Text>{count} saved makeovers (up to 20 shown by server)</Text>}{images.map(item=><View key={item.request_id}><Image source={savedImageSource(item.request_id,session.access_token)} style={{width:'100%',height:230,borderRadius:14}} resizeMode="contain"/><Text>{new Date(item.created_at).toLocaleDateString()}</Text></View>)}<Button disabled={busy} title="Sign out" onPress={()=>run(async()=>{setSession(null);setCount(null);setImages([]);const {error}=await authClient.auth.signOut({scope:'local'});if(error)throw error;setStatus('Signed out.');})}/></>:<><TextInput autoCapitalize="none" keyboardType="email-address" placeholder="Email address" value={email} onChangeText={setEmail} style={{backgroundColor:'white',padding:14,borderRadius:12}}/><Button disabled={busy||!email.trim()||!authClient||!mobileAuthEnabled} title="Send sign-in link" onPress={()=>run(async()=>{await sendLink(email);setStatus('Check your email on this device.');})}/><Text>Private beta: sign-in requires configuration before testing.</Text></>}<Text>{status}</Text></View>;
}
