// Supabase Edge Function; optional until separately tested and configured.
// No secret or PII is returned from the function. Use a dedicated secret in Vault.
import {createClient} from 'npm:@supabase/supabase-js@2.78.0';
import {processOne} from './worker.mjs';
const enc=new TextEncoder();
async function secureEqual(a:string,b:string){
 const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);
 let diff=0;const xa=new Uint8Array(x),ya=new Uint8Array(y);
 for(let i=0;i<xa.length;i++)diff|=xa[i]^ya[i];
 return diff===0;
}
const reply=(status:number,body:object)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async req=>{
 if(req.method!=='POST')return reply(405,{error:'method_not_allowed'});
 // The actual high-entropy credential remains in Vault. DB control is disabled by default.
 const supplied=req.headers.get('x-mia-worker-secret')||'';
 if(!/^[a-f0-9]{64}$/.test(supplied))return reply(401,{error:'unauthorized'});
 const url=Deno.env.get('SUPABASE_URL');
 let key:string|undefined;
 try{key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}')['default'];}catch{return reply(503,{error:'configuration_incomplete'});}
 key=key||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!key)return reply(503,{error:'configuration_incomplete'});
 const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 try{
  const {data,error}=await db.from('mia_deletion_worker_control').select('token_sha256,enabled').eq('singleton',true).maybeSingle();
  if(error||!data)return reply(503,{error:'configuration_incomplete'});
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(supplied)))).map(x=>x.toString(16).padStart(2,'0')).join('');
  if(!await secureEqual(actual,data.token_sha256))return reply(401,{error:'unauthorized'});
  if(data.enabled!==true||Deno.env.get('MIA_DELETION_WORKER_ENABLED')==='false')return reply(503,{error:'disabled'});
 }catch{return reply(503,{error:'configuration_incomplete'});}
 const mail=Deno.env.get('RESEND_API_KEY');
 if(!mail)return reply(503,{error:'configuration_incomplete'});
 const rpc=async(name:string,args?:Record<string,unknown>)=>{
   const {data,error}=await db.rpc(name,args);
   if(error)throw Error('rpc_failed');return data;
 };
 try{
  const result=await processOne({
   claim:()=>rpc('mia_delete_claim'),
   preflight:(job:string,token:string)=>rpc('mia_delete_preflight',{p_job:job,p_token:token}),
   progress:(job:string,token:string,next:string,email:string|null)=>rpc('mia_delete_progress',{p_job:job,p_token:token,p_next:next,p_recipient:email}),
   release:(job:string,token:string,code:string)=>rpc('mia_delete_release',{p_job:job,p_token:token,p_error:code}),
   user:async(id:string)=>{
    const {data,error}=await db.auth.admin.getUserById(id);
    if(error){if(error.status===404&&error.code==='user_not_found')return null;throw Error('auth_lookup_failed');}
    if(!data.user)throw Error('missing_auth_response');return data.user;
   },
   ban:async(id:string)=>{
    const {error}=await db.auth.admin.updateUserById(id,{ban_duration:'8760h'});
    if(error)throw Error('ban_failed');
   },
   remove:async(paths:string[])=>{
    const {error}=await db.storage.from('mia-makeovers').remove(paths);
    if(error)throw Error('storage_remove_failed');
   },
   deleteUser:async(id:string)=>{
    const {error}=await db.auth.admin.deleteUser(id,false);
    if(error&&!(error.status===404&&error.code==='user_not_found'))throw Error('auth_delete_failed');
   },
   notify:async(email:string,job:string)=>{
    const response=await fetch('https://api.resend.com/emails',{
     method:'POST',headers:{Authorization:'Bearer '+mail,'Content-Type':'application/json','Idempotency-Key':'mia-deletion/'+job},
     body:JSON.stringify({from:'Mia Home AI <noreply@miahomeai.com>',to:[email],reply_to:'support@miahomeai.com',subject:'Your Mia Home AI account has been deleted',text:'Your requested Mia Home AI account deletion is complete. Your account, saved designs and unused credits have been removed. If you have questions, contact support@miahomeai.com.'}),
     signal:AbortSignal.timeout(10000)
    });
    if(!response.ok)throw Error('email_failed');
   }
  });
  return reply(200,result);
 }catch{ return reply(503,{error:'worker_failed'}); }
});
