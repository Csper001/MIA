import {AppState,Linking} from 'react-native';
import {authClient,finishLink,mobileAuthEnabled} from './auth';
import {miaGet} from './miaApi';
export async function getTestSession(){
 if(!authClient||!mobileAuthEnabled)return null;
 const {data,error}=await authClient.auth.getSession();
 if(error||!data.session)return null;
 await miaGet('/api/me',data.session.access_token);
 return data.session;
}
export function watchTestUser(onChange){
 if(!authClient||!mobileAuthEnabled){onChange(null);return ()=>{};}
 let active=true,revision=0,handling=false;
 const apply=async session=>{
  const version=++revision;
  if(!session){if(active)onChange(null);return;}
  try{await miaGet('/api/me',session.access_token);if(active&&version===revision)onChange(session.user.id);}
  catch{if(active&&version===revision)onChange(null);}
 };
 const {data}=authClient.auth.onAuthStateChange((_event,session)=>{
  setTimeout(()=>{if(active)apply(session);},0);
 });
 const handle=async url=>{
  if(!url||handling||!active)return;
  handling=true;
  try{await finishLink(url);}catch{/* Account can request a fresh link. */}finally{handling=false;}
 };
 const links=Linking.addEventListener('url',({url})=>handle(url));
 Linking.getInitialURL().then(handle).catch(()=>{});
 const refresh=state=>{if(state==='active')authClient.auth.startAutoRefresh();else authClient.auth.stopAutoRefresh();};
 const lifecycle=AppState.addEventListener('change',refresh);refresh(AppState.currentState);
 return()=>{active=false;revision++;data.subscription.unsubscribe();links.remove();lifecycle.remove();authClient.auth.stopAutoRefresh();};
}
