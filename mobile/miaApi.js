// Mobile API contract verified against Render deployment 4f5e971.
import {File} from 'expo-file-system';
import {fetch as expoFetch} from 'expo/fetch';
import {materializeUpload} from './refinement';
import {requestScope,consentVersion,requiresPhotoConsent} from './designScope';
export const BASE=process.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP==='true'
  ? 'https://mia-mobile-test-api.onrender.com'
  : 'https://miahomeai.com';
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
// Hard-disabled until an explicitly approved native test release.
export const generationEnabled=process.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP!=='true'&&(typeof document!=='undefined'||(process.env.EXPO_PUBLIC_MOBILE_AUTH_ENABLED==='true'&&process.env.EXPO_PUBLIC_NATIVE_GENERATION_ENABLED==='true'));
let generating=false;
export function buildMakeoverRequest({category,style,request,budget='Not specified'}){
 const prompt=[category,style,request.trim()].filter(Boolean).join(' — ');
 if(!request.trim()||prompt.length>1500||budget.length>100)throw new Error('Design instructions exceed the allowed length.');
 return {request:prompt,budget};
}
export async function generateMakeover({asset,token,category,style,request,budget,aiConsent=false,scope='home'}){
 if(!generationEnabled)throw new Error('Live AI generation is disabled for private testing.');
 const publicMode=process.env.EXPO_PUBLIC_PUBLIC_ACCOUNTS_ENABLED==='true';
 const selectedScope=requestScope(scope);
 if(requiresPhotoConsent(publicMode)&&aiConsent!==true)throw new Error('Please confirm AI photo sharing before generating.');
 if(generating)throw new Error('A makeover is already in progress.');
 if(!token||!asset?.uri)throw new Error('Sign in and choose a photo first.');
 if(!['image/jpeg','image/png','image/webp'].includes(asset.mimeType))throw new Error('Choose a JPEG, PNG or WebP photo.');
 if((typeof document==='undefined'&&(!Number.isFinite(asset.fileSize)||asset.fileSize<=0))||asset.fileSize>10*1024*1024)throw new Error('Choose a photo under 10 MB.');
 const fields=buildMakeoverRequest({category,style,request,budget});
 generating=true;
 let upload;
 try{

 const form=new FormData();
 const name=asset.mimeType==='image/png'?'room.png':asset.mimeType==='image/webp'?'room.webp':'room.jpg';
 if(typeof document!=='undefined'){
  if(!asset.file||asset.file.size>10*1024*1024||asset.file.type!==asset.mimeType)throw new Error('Choose a supported photo under 10 MB.');
  form.append('photo',asset.file,name);
 }else{upload=await materializeUpload(asset);const file=new File(upload.uri);if(!file.exists||file.size<=0||file.size>10*1024*1024)throw new Error('Choose a readable photo under 10 MB.');form.append('photo',file,name);}
 form.append('request',fields.request);form.append('budget',fields.budget);
 if(selectedScope!=='home')form.append('scope',selectedScope);
 const send=typeof document==='undefined'?expoFetch:fetch;
 // Keep installed beta clients on the existing allowance route.
 const route=publicMode?'/api/mobile/makeover':'/api/mobile-test/makeover';
 const response=await send(BASE+route,{method:'POST',headers:{Authorization:'Bearer '+token,...(requiresPhotoConsent(publicMode)?{'X-Mia-AI-Consent':consentVersion(selectedScope)}:{})},body:form,redirect:'error'});
 if(!response.ok){
  const error=await response.json().catch(()=>({}));
  if(response.status===402)throw new Error('You have no makeovers remaining. Your saved gallery is still available.');
  if(response.status===429)throw new Error('Mia is temporarily at capacity. Please try again later.');
  if(response.status===403&&typeof error.detail==='string'&&error.detail.includes('five-attempt'))throw new Error('Your beta generation allowance is unavailable or has been used. Contact Mia support.');
  throw new Error(typeof error.detail==='string'?error.detail:'Makeover failed. Check your saved gallery before retrying.');
 }
 const result=await response.json();
 if(!/^data:image\/png;base64,/.test(result.image)||typeof result.request_id!=='string')throw new Error('Unexpected result. Check your saved gallery before retrying.');
 return result;
 }finally{try{if(upload)await upload.cleanup();}finally{generating=false;}}
}

// Deletion requests only initiate processing; the server returns the recorded timestamp.
export async function requestAccountDeletion(token){
 if(!token)throw new Error('Sign in first.');
 const response=await fetch(BASE+'/api/account/deletion',{method:'POST',headers:{Authorization:'Bearer '+token,'X-Mia-Delete-Confirmation':'delete-account'},redirect:'error'});
 if(!response.ok)throw new Error('Could not confirm the deletion request. Refresh your account before retrying.');
 const data=await response.json();
 if(typeof data.requested_at!=='string'||!Number.isInteger(data.processing_days))throw new Error('Could not confirm the deletion request.');
 return data;
}
