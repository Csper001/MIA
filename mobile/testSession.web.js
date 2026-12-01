import {client} from './Account.web';
export async function getTestSession(){if(!client)return null;const {data,error}=await client.auth.getSession();if(error)throw new Error('Sign in again.');return data.session;}

export function watchTestUser(onChange){
 if(!client){onChange(null);return ()=>{};}
 const {data}=client.auth.onAuthStateChange((_event,session)=>onChange(session?.user?.id||null));
 return ()=>data.subscription.unsubscribe();
}
