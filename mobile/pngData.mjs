// Pure validation and encoding helpers: no device, network or filesystem access.
export const MAX_PNG_BYTES=10*1024*1024;
const prefix='data:image/png;base64,';
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function pngDataAsset(uri){
 if(typeof uri!=='string'||!uri.startsWith(prefix))throw Error('Expected a PNG rendering.');
 const base64=uri.slice(prefix.length);
 if(base64.length>Math.ceil(MAX_PNG_BYTES/3)*4||base64.length%4!==0||!/^iVBORw0KGg[o-r][A-Za-z0-9+/]*={0,2}$/.test(base64))throw Error('Choose a valid PNG under 10 MB.');
 const size=base64.length/4*3-(base64.endsWith('==')?2:base64.endsWith('=')?1:0);
 if(size<8||size>MAX_PNG_BYTES)throw Error('Choose a valid PNG under 10 MB.');
 return {uri,mimeType:'image/png',fileSize:size};
}
export function pngBytesAsset(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>MAX_PNG_BYTES||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw Error('Choose a valid PNG under 10 MB.');
 let chunk='',chunks=[];
 for(let i=0;i<bytes.length;i+=3){
  const a=bytes[i],b=bytes[i+1]||0,c=bytes[i+2]||0;
  chunk+=alphabet[a>>2]+alphabet[((a&3)<<4)|(b>>4)]+(i+1<bytes.length?alphabet[((b&15)<<2)|(c>>6)]:'=')+(i+2<bytes.length?alphabet[c&63]:'=');
  if(chunk.length>=16384){chunks.push(chunk);chunk='';}
 }
 chunks.push(chunk);
 return pngDataAsset(prefix+chunks.join(''));
}
