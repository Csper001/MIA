import 'react-native-url-polyfill/auto';
import {createClient} from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import {miaGet} from './miaApi';
import {signupTermsMetadata} from './signupTerms.mjs';
export const callback='com.miahomeai.mobile://login-callback';
const sandbox=process.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP==='true';
const key=sandbox?process.env.EXPO_PUBLIC_APPLE_TEST_SUPABASE_KEY:process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_-GZ2KEdYbUEVPCDGE8bItg_TAKh_JNB";
export const mobileAuthEnabled=process.env.EXPO_PUBLIC_MOBILE_AUTH_ENABLED==='true';
const storage={getItem:k=>SecureStore.getItemAsync(k),setItem:(k,v)=>SecureStore.setItemAsync(k,v),removeItem:k=>SecureStore.deleteItemAsync(k)};
const authUrl=sandbox?'https://wsxclvpvnpnylvkztmvf.supabase.co':'https://tmyuhplzbjxpwkatxrpp.supabase.co';
export function transientAppleClient(){if(!key?.startsWith('sb_publishable_'))throw Error('Apple sign-in is unavailable.');return createClient(authUrl,key,{auth:{storageKey:'mia-apple-transient',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
export const authClient=key?.startsWith('sb_publishable_')?createClient(authUrl,key,{auth:{storage,flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
export async function sendLink(email){
 if(!authClient||!mobileAuthEnabled)throw new Error('Mobile sign-in is not enabled yet.');
 const {error}=await authClient.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:callback,shouldCreateUser:false}});
 if(error)throw new Error('Could not send sign-in link. Check your email and try again.');
}
export async function finishLink(url){
 if(!authClient||!url)return null;
 const u=new URL(url);
 if(u.protocol!=='com.miahomeai.mobile:'||u.hostname!=='login-callback'||(u.pathname!==''&&u.pathname!=='/'))return null;
 const code=u.searchParams.get('code');
 if(!code)throw new Error('Invalid or expired sign-in link.');
 const {data,error}=await authClient.auth.exchangeCodeForSession(code);
 if(error||!data.session)throw new Error('Sign-in failed. Request another link.');
 try{await miaGet('/api/me',data.session.access_token);return data.session;}catch(e){await authClient.auth.signOut({scope:'local'});throw e;}
}

// Release gate: keep off until backend spend controls and email verification are tested.
export const publicAccountsEnabled=process.env.EXPO_PUBLIC_PUBLIC_ACCOUNTS_ENABLED==='true';
export async function registerAccount(email,password,acceptedTerms){
 if(!authClient||!mobileAuthEnabled||!publicAccountsEnabled)throw new Error('Registration is not available yet.');
 if(password.length<12)throw new Error('Choose a password with at least 12 characters.');
 const terms=signupTermsMetadata(acceptedTerms);
 const {data,error}=await authClient.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:callback,data:terms}});
 if(error)throw new Error('Unable to register. Check your details or use an email sign-in link.');
 if(data.session&&!data.user?.email_confirmed_at){await authClient.auth.signOut({scope:'local'});}
}
