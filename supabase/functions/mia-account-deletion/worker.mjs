// Adapter-independent worker; no PII or raw upstream errors are logged.
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validEmail=e=>typeof e==='string'&&e.length<=320&&/^[^\s@]+@[^\s@]+$/.test(e);
class Stop extends Error { constructor(code){super(code);this.code=code;} }
const need=(condition,code)=>{if(!condition)throw new Stop(code)};
export async function processOne(api){
  const j=await api.claim();
  if(!j)return {status:'idle'};
  const id=j.user_id, job=j.job_id, token=j.lease_token;
  const preflight=async()=>{
    const p=await api.preflight(job,token);
    need(p,'concurrent_change');
    if(p.blocked)throw new Stop(p.blocked);
    need(Array.isArray(p.paths)&&p.paths.every(path=>typeof path==='string'&&path.startsWith(id+'/')&&path.length>id.length+1),'storage_scope');
    return p;
  };
  async function progress(next,email=null){
    need(await api.progress(job,token,next,email),'concurrent_change');
    j.stage=next;
    if(email)j.recipient=email;
  }
  async function getUser(){
    const u=await api.user(id);
    if(u!==null)need(u.id===id,'identity_unverified');
    return u;
  }
  try{
    need(UUID.test(id)&&UUID.test(job)&&UUID.test(token),'invalid_job');
    need(['pending','prepared','ready','notify'].includes(j.stage),'invalid_job');
    let p=await preflight(), u=await getUser();
    if (j.stage==='pending') {
      need(p.has_request,'missing_request');
      need(u&&u.email_confirmed_at&&validEmail(u.email),'identity_unverified');
      await progress('prepared',u.email);
    }
    need(validEmail(j.recipient),'identity_unverified');
    if(j.stage==='prepared'||j.stage==='ready'){
      if(u){
        need(p.has_request,'missing_request');
        need(u.email===j.recipient&&u.email_confirmed_at,'identity_unverified');
        // Block new sign-ins. Existing app calls must still enforce the DB deletion guard.
        await api.ban(id);
        // Bounded batches: unprocessed paths remain for a later safe retry.
        for(let i=0;i<4;i++){
          p=await preflight();need(p.has_request,'missing_request');
          if(!p.paths.length)break;
          await api.remove(p.paths);
        }
        p=await preflight();need(p.has_request,'missing_request');
        need(p.paths.length===0,'storage_failed');
        if(j.stage==='prepared')await progress('ready');
        p=await preflight();need(p.has_request&&!p.paths.length,'concurrent_change');
        await api.deleteUser(id);
        u=await getUser();
        need(u===null,'auth_failed');
      } else {
        // Only a previous durable ready stage can recover from an ambiguous
        // Auth delete response. Never infer deletion from an arbitrary missing account.
        need(j.stage==='ready','identity_unverified');
      }
      p=await preflight();
      need(!p.has_request&&!p.remaining_data&&p.paths.length===0,'incomplete_removal');
      await progress('notify');
    }
    // Recheck on every notification retry. Never email a completion before
    // the Auth identity, owned storage, and tracked application rows are gone.
    if(j.stage==='notify'){
      p=await preflight();
      need(await getUser()===null&&!p.has_request&&!p.remaining_data&&!p.paths.length,'incomplete_removal');
      await api.notify(j.recipient,job);
      await progress('done');
      return {status:'completed'};
    }
    throw new Stop('invalid_job');
  }catch(e){
    const code=e instanceof Stop?e.code:'runtime_error';
    await api.release(job,token,code);
    return {status:'deferred',reason:code};
  }
}
