import {fetch as expoFetch} from 'expo/fetch';
import * as FS from 'expo-file-system/legacy';
import {pngDataAsset,pngBytesAsset,MAX_PNG_BYTES} from './pngData.mjs';
let sequence=0;
export async function prepareRendering(uri){return pngDataAsset(uri);}
export async function prepareSavedRendering(source){
 const response=await expoFetch(source.uri,{headers:{...source.headers,'Cache-Control':'no-store'},redirect:'error'});
 if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim()!=='image/png')throw Error('Saved PNG unavailable.');
 const length=Number(response.headers.get('content-length'));
 if(length>MAX_PNG_BYTES)throw Error('Choose a PNG under 10 MB.');
 // Bound the received bytes even if the server omits Content-Length.
 const reader=response.body?.getReader();
 if(!reader)throw Error('Image stream unavailable.');
 const chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_PNG_BYTES)throw Error('Choose a PNG under 10 MB.');chunks.push(value);}}
 finally{try{await reader.cancel();}catch{} reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return pngBytesAsset(bytes);
}
export async function materializeUpload(asset){
 if(!asset.uri.startsWith('data:'))return {uri:asset.uri,cleanup:async()=>{}};
 const validated=pngDataAsset(asset.uri);
 if(!FS.cacheDirectory)throw Error('Private image cache unavailable.');
 const uri=FS.cacheDirectory+'mia-refine-'+Date.now()+'-'+(++sequence)+'.png';
 const cleanup=async()=>{try{await FS.deleteAsync(uri,{idempotent:true});}catch{}};
 try{
  await FS.writeAsStringAsync(uri,validated.uri.split(',')[1],{encoding:FS.EncodingType.Base64});
  return {uri,cleanup};
 }catch(e){await cleanup();throw e;}
}
