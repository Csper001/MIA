import React,{useEffect,useState} from 'react';
import {View,Text,Image,Button} from 'react-native';
import {miaGet,savedImageSource} from './miaApi';
function SavedImage({id,token}){
 const [uri,setUri]=useState(null),[error,setError]=useState(false);
 useEffect(()=>{let active=true,url;const controller=new AbortController();setUri(null);setError(false);
 const source=savedImageSource(id,token);
 fetch(source.uri,{headers:source.headers,redirect:'error',cache:'no-store',signal:controller.signal})
 .then(r=>{if(!r.ok)throw Error('Image unavailable');return r.blob();})
 .then(blob=>{if(active){url=URL.createObjectURL(blob);setUri(url);}})
 .catch(()=>{if(active)setError(true);});
 return()=>{active=false;controller.abort();if(url)URL.revokeObjectURL(url);};
 },[id,token]);
 return error?<Text>Saved image unavailable.</Text>:uri?<Image source={{uri}} style={{width:'100%',height:230,borderRadius:14}} resizeMode="contain"/>:<Text>Loading image…</Text>;
}
export default function SavedGallery({session}){
 const [items,setItems]=useState([]),[status,setStatus]=useState('Loading saved designs…'),[refresh,setRefresh]=useState(0);
 const token=session.access_token;
 useEffect(()=>{let active=true;setItems([]);setStatus('Loading saved designs…');
 miaGet('/api/makeovers',token).then(data=>{if(!Array.isArray(data.makeovers))throw Error('Invalid gallery');if(active){setItems(data.makeovers);setStatus(data.makeovers.length?'':'No saved designs yet.');}})
 .catch(()=>{if(active)setStatus('Could not load saved designs. Refresh or sign in again.');});
 return()=>{active=false;};
 },[token,refresh]);
 return <View style={{gap:10}}><Text style={{fontSize:20,fontWeight:'600'}}>Saved designs</Text><Button title="Refresh saved designs" onPress={()=>setRefresh(v=>v+1)}/>{!!status&&<Text>{status}</Text>}{items.map(item=><View key={item.request_id}><SavedImage id={item.request_id} token={token}/><Text>{new Date(item.created_at).toLocaleDateString()}</Text></View>)}</View>;
}
