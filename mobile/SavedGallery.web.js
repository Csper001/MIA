import React,{useEffect,useState,useRef} from 'react';
import {View,Text,Image,Button} from 'react-native';
import {miaGet,savedImageSource} from './miaApi';
function SavedImage({id,token,onRefine,designBusy}){
 const [uri,setUri]=useState(null),[error,setError]=useState(false),[preparing,setPreparing]=useState(false),[message,setMessage]=useState('');
 const blobRef=useRef(null),readerRef=useRef(null);
 useEffect(()=>{let active=true,url;const controller=new AbortController();setUri(null);setError(false);setMessage('');setPreparing(false);blobRef.current=null;
 const source=savedImageSource(id,token);
 fetch(source.uri,{headers:source.headers,redirect:'error',cache:'no-store',signal:controller.signal})
 .then(r=>{if(!r.ok)throw Error('Image unavailable');return r.blob();})
 .then(blob=>{if(active){blobRef.current=blob;url=URL.createObjectURL(blob);setUri(url);}})
 .catch(()=>{if(active)setError(true);});
 return()=>{active=false;controller.abort();if(readerRef.current){readerRef.current.onload=null;readerRef.current.onerror=null;if(readerRef.current.readyState===1)readerRef.current.abort();readerRef.current=null;}blobRef.current=null;if(url)URL.revokeObjectURL(url);};
 },[id,token]);
 function prepare(){
  const blob=blobRef.current;if(!blob||preparing||designBusy||!onRefine)return;
  if(blob.type!=='image/png'||blob.size>10*1024*1024){setMessage('This saved image is not a supported PNG under 10 MB.');return;}
  setPreparing(true);setMessage('');
  const reader=new FileReader();readerRef.current=reader;
  reader.onerror=()=>{setPreparing(false);setMessage('Could not open this design. Try again.');};
  reader.onload=()=>{setPreparing(false);if(typeof reader.result!=='string'||!reader.result.startsWith('data:image/png;base64,')){setMessage('Could not open this design.');return;}const file=new File([blob],'makeover.png',{type:'image/png'});onRefine({id,photo:reader.result,asset:{uri:reader.result,mimeType:'image/png',fileSize:file.size,file}});};
  reader.readAsDataURL(blob);
 }
 return error?<Text>Saved image unavailable.</Text>:uri?<View style={{gap:6}}><Image source={{uri}} style={{width:'100%',height:230,borderRadius:14}} resizeMode="contain"/>{onRefine&&<Button title={preparing?'Opening…':'Refine this design'} disabled={preparing||designBusy} onPress={prepare}/>} {!!message&&<Text>{message}</Text>}</View>:<Text>Loading image…</Text>;
}
export default function SavedGallery({session,onRefine,designBusy}){
 const [items,setItems]=useState([]),[status,setStatus]=useState('Loading saved designs…'),[refresh,setRefresh]=useState(0);
 const token=session.access_token;
 useEffect(()=>{let active=true;setItems([]);setStatus('Loading saved designs…');
 miaGet('/api/makeovers',token).then(data=>{if(!Array.isArray(data.makeovers))throw Error('Invalid gallery');if(active){setItems(data.makeovers);setStatus(data.makeovers.length?'':'No saved designs yet.');}})
 .catch(()=>{if(active)setStatus('Could not load saved designs. Refresh or sign in again.');});
 return()=>{active=false;};
 },[token,refresh]);
 return <View style={{gap:10}}><Text style={{fontSize:20,fontWeight:'600'}}>Saved designs</Text><Button title="Refresh saved designs" onPress={()=>setRefresh(v=>v+1)}/>{!!status&&<Text>{status}</Text>}{items.map(item=><View key={item.request_id}><SavedImage id={item.request_id} token={token} onRefine={onRefine} designBusy={designBusy}/><Text>{new Date(item.created_at).toLocaleDateString()}</Text></View>)}</View>;
}
