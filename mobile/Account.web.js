import React,{useEffect,useState} from 'react';
import {View,Text,TextInput,Button} from 'react-native';
import {createClient} from '@supabase/supabase-js';
import SavedGallery from './SavedGallery.web';
const origin='https://mia-mobile-preview.onrender.com';
export const client=typeof window!=='undefined'&&window.location.origin===origin?createClient('https://tmyuhplzbjxpwkatxrpp.supabase.co',"sb_publishable_-GZ2KEdYbUEVPCDGE8bItg_TAKh_JNB",{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}}):null;
export default function Account({onRefine,designBusy=false}){
 const [email,setEmail]=useState(''),[session,setSession]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!client)return;let active=true;client.auth.getSession().then(({data,error})=>{if(active){setSession(data.session);if(error)setStatus('Sign-in could not be restored.');}});const {data}=client.auth.onAuthStateChange((_event,s)=>{if(active)setSession(s)});return()=>{active=false;data.subscription.unsubscribe()};},[]);
 async function run(fn){setBusy(true);try{await fn()}catch{setStatus('Request failed. Please try again.')}finally{setBusy(false)}}
 return <View style={{gap:14}}><Text style={{fontSize:25,fontWeight:'600'}}>Your Mia account</Text>{session?<><Text>Signed in to Supabase. You can return to Design to try the private makeover test once your account is approved.</Text><SavedGallery key={session.user.id} session={session} onRefine={onRefine} designBusy={designBusy}/><Button disabled={busy} title="Sign out" onPress={()=>run(async()=>{const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;setSession(null);setStatus('Signed out.');})}/></>:<><Text>Use your existing Mia test account.</Text><TextInput autoCapitalize="none" keyboardType="email-address" placeholder="Email address" value={email} onChangeText={setEmail} style={{backgroundColor:'white',padding:14,borderRadius:12}}/><Button disabled={busy||!client||!email.trim()} title="Send sign-in link" onPress={()=>run(async()=>{const {error}=await client.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:origin,shouldCreateUser:false}});if(error)throw error;setStatus('Check your email and open the link in this same browser.');})}/></>}<Text>{status}</Text></View>;
}
