import {pngDataAsset} from './pngData.mjs';
export async function prepareRendering(uri){
 const asset=pngDataAsset(uri);
 const response=await fetch(uri);
 const blob=await response.blob();
 if(blob.type!=='image/png'||blob.size!==asset.fileSize)throw Error('Invalid PNG.');
 return {...asset,file:new File([blob],'makeover.png',{type:'image/png'})};
}
export async function materializeUpload(){throw Error('Native upload only.');}
