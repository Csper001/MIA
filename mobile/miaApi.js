// Mobile API contract verified against Render deployment 4f5e971.
const BASE='https://miahomeai.com';
export async function miaGet(path,token){
 if(!token)throw new Error('Sign in first.');
 const response=await fetch(BASE+path,{headers:{Authorization:'Bearer '+token},redirect:'error'});
 if(!response.ok)throw new Error(response.status===401?'Session expired. Sign in again.':'Mia request failed ('+response.status+').');
 return response.json();
}
export function savedImageSource(id,token){
 if(!token||!/^[0-9a-f-]{36}$/i.test(id))throw new Error('Invalid saved makeover.');
 return {uri:BASE+'/api/makeovers/'+encodeURIComponent(id),headers:{Authorization:'Bearer '+token},cache:'reload'};
}
// Deliberately fail closed: no upload or charge in this prototype.
export async function generateMakeover(){throw new Error('Live AI generation is disabled for private testing.');}
