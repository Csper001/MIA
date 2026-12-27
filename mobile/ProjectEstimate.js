import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,ActivityIndicator,StyleSheet} from 'react-native';
import {BASE} from './miaApi';
import {getTestSession} from './testSession';
import {fetchEstimate,validEstimateZip} from './estimateApi.mjs';

const money=n=>'$'+Number(n).toLocaleString('en-US');
export default function ProjectEstimate({id,accountId,busy}){
 const [data,setData]=useState(null),[zip,setZip]=useState(''),[loading,setLoading]=useState(true),[creating,setCreating]=useState(false),[error,setError]=useState('');
 const active=useRef(false),lock=useRef(false);
 async function session(){
  const value=await getTestSession();
  if(!value||value.user.id!==accountId)throw Error('Sign in again.');
  return value;
 }
 useEffect(()=>{
  active.current=true;
  let current=true;
  (async()=>{try{
   const auth=await session();const result=await fetchEstimate(BASE,id,auth.access_token);
   if(current)setData(result);
  }catch(e){if(current)setError(e.message);}finally{if(current)setLoading(false);}})();
  return()=>{current=false;active.current=false;};
 },[id,accountId]);
 async function create(){
  if(lock.current||busy||!validEstimateZip(zip)||data?.estimate)return;
  lock.current=true;setCreating(true);setError('');
  try{const auth=await session();const result=await fetchEstimate(BASE,id,auth.access_token,zip);
   if(active.current)setData(result);
  }catch(e){if(active.current)setError(e.message);}
  finally{lock.current=false;if(active.current)setCreating(false);}
 }
 if(loading)return <View style={s.card}><ActivityIndicator color="#34473A"/><Text style={s.note}>Checking project budget…</Text></View>;
 if(data?.available===false)return null;
 const estimate=data?.estimate;
 return <View style={s.card}>
  <Text style={s.heading}>Project budget</Text>
  {estimate?.eligible?<><Text style={s.total}>{money(estimate.low)} – {money(estimate.high)}</Text><Text style={s.note}>{estimate.zip_code?'Approximate US costs near ZIP '+estimate.zip_code:'Approximate US national costs'} · USD</Text>
   {estimate.items.map((item,i)=><View key={i} style={s.row}><Text style={[s.ink,{flex:1}]}>{item.label}</Text><Text style={s.ink}>{money(item.low)}–{money(item.high)}</Text></View>)}
   <Text style={s.note}>{estimate.assumptions}</Text><Text style={s.note}>AI planning range based on your design brief, not a contractor quote or verified local pricing. Get professional quotes before starting work.</Text><Text style={s.note}>Saved to this makeover · No additional credit used</Text></>:estimate?<Text style={s.note}>{estimate.message}</Text>:<>
   <Text style={s.note}>Get an approximate renovation range from your design brief. No additional makeover credit is used.</Text>
   <Text style={s.ink}>US ZIP code (optional)</Text><TextInput accessibilityLabel="US ZIP code (optional)" value={zip} onChangeText={v=>setZip(v.replace(/[^0-9]/g,'').slice(0,5))} placeholder="e.g. 06457" placeholderTextColor="#687469" keyboardType="number-pad" maxLength={5} editable={!creating} style={s.input}/>
   <Text style={s.note}>Requesting an estimate sends your saved design brief and optional ZIP to AI. One saved estimate per makeover.</Text>
   <Pressable accessibilityRole="button" disabled={creating||busy||!validEstimateZip(zip)} onPress={create} style={[s.button,(creating||busy||!validEstimateZip(zip))&&{opacity:.45}]}><Text style={s.white}>{creating?'Estimating…':'Estimate project cost · Free'}</Text></Pressable>
  </>}
  {!!error&&<Text accessibilityRole="alert" style={s.note}>{error}</Text>}
 </View>;
}
const s=StyleSheet.create({card:{backgroundColor:'#fff',padding:14,borderRadius:18,gap:8},heading:{fontSize:17,fontWeight:'600',color:'#25382C'},total:{fontSize:25,fontWeight:'700',color:'#34473A'},note:{fontSize:13,lineHeight:19,color:'#59675A'},row:{flexDirection:'row',alignItems:'flex-start',gap:8,paddingVertical:5,borderBottomWidth:1,borderBottomColor:'#E8E3D9'},ink:{fontSize:14,lineHeight:20,color:'#25382C'},input:{backgroundColor:'#F7F3EC',borderRadius:12,padding:12,color:'#25382C'},button:{backgroundColor:'#34473A',borderRadius:16,padding:14,alignItems:'center'},white:{color:'white',fontWeight:'600'}});
