import React, {useState} from 'react';
import {SafeAreaView,ScrollView,View,Text,Image,Pressable,TextInput,StyleSheet,Alert} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Account from './Account';
const categories=['Kitchen','Living room','Bedroom','Bathroom','Exterior','Landscaping'];
export default function App(){
 const [photo,setPhoto]=useState(null),[category,setCategory]=useState('Kitchen'),[request,setRequest]=useState(''),[saved,setSaved]=useState([]),[tab,setTab]=useState('Design');
 async function pick(){try{const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:0.8});if(!result.canceled)setPhoto(result.assets[0].uri);}catch(e){Alert.alert('Photo unavailable','Please try selecting another photo.');}}
 function preview(){if(!photo||!request.trim())return;setSaved(s=>[{id:Date.now(),photo,category,request:request.trim()},...s]);setTab('Gallery');}
 return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.body}>
 <Text style={s.brand}>mia.</Text><Text style={s.kicker}>HOME AI  /  PRIVATE PROTOTYPE</Text>
 <View style={s.row}>{['Design','Gallery','Account'].map(t=><Pressable key={t} onPress={()=>setTab(t)} style={[s.pill,tab===t&&s.active]}><Text style={tab===t?s.white:s.ink}>{t}</Text></Pressable>)}</View>
 {tab==='Account'?<Account/>:tab==='Design'?<><Text style={s.heading}>Imagine your home differently.</Text><Text style={s.sub}>Start with a photo of your space.</Text>
 <Pressable accessibilityRole="button" onPress={pick} style={s.photo}>{photo?<Image source={{uri:photo}} style={s.image}/>:<Text style={s.ink}>＋ Choose a photo</Text>}</Pressable>
 <Text style={s.label}>What are we transforming?</Text><View style={s.row}>{categories.map(c=><Pressable key={c} onPress={()=>setCategory(c)} style={[s.pill,category===c&&s.active]}><Text style={category===c?s.white:s.ink}>{c}</Text></Pressable>)}</View>
 <Text style={s.label}>Your vision</Text><TextInput accessibilityLabel="Makeover instructions" multiline maxLength={1500} value={request} onChangeText={setRequest} placeholder="Warm oak cabinets, natural stone, soft neutral colors…" style={s.input}/>
 <Pressable accessibilityRole="button" disabled={!photo||!request.trim()} onPress={preview} style={[s.button,(!photo||!request.trim())&&{opacity:0.45}]}><Text style={s.white}>Save design brief</Text></Pressable>
 <Text style={s.note}>Preview only. Photos stay on this device during this session. AI generation and payments are disabled.</Text></>:<><Text style={s.heading}>Your design briefs</Text><Text style={s.sub}>Session-only drafts, not AI-generated results.</Text>{saved.length===0?<Text style={s.note}>No drafts yet.</Text>:saved.map(x=><View key={x.id} style={s.card}><Image source={{uri:x.photo}} style={s.image}/><Text style={s.label}>{x.category}</Text><Text style={s.ink}>{x.request}</Text><Pressable onPress={()=>setSaved(v=>v.filter(y=>y.id!==x.id))}><Text style={s.note}>Remove draft</Text></Pressable></View>)}</>}
 </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#F7F3EC'},body:{padding:24,gap:15},brand:{fontSize:48,fontWeight:'700',color:'#34473A'},kicker:{fontSize:11,letterSpacing:2,color:'#59675A'},heading:{fontSize:32,fontWeight:'600',color:'#25382C'},sub:{fontSize:16,color:'#59675A'},row:{flexDirection:'row',flexWrap:'wrap',gap:8},pill:{paddingHorizontal:14,paddingVertical:11,borderRadius:24,backgroundColor:'#E8E3D9'},active:{backgroundColor:'#34473A'},white:{color:'#fff',fontWeight:'600'},ink:{color:'#25382C',fontSize:15},photo:{height:220,borderRadius:20,backgroundColor:'#E8E3D9',alignItems:'center',justifyContent:'center',overflow:'hidden'},image:{width:'100%',height:220,borderRadius:16},label:{fontSize:17,fontWeight:'600',color:'#25382C'},input:{backgroundColor:'#fff',borderRadius:14,padding:16,minHeight:100,textAlignVertical:'top',color:'#25382C'},button:{backgroundColor:'#34473A',borderRadius:16,padding:18,alignItems:'center'},note:{fontSize:13,color:'#59675A',paddingVertical:5},card:{backgroundColor:'#fff',padding:12,borderRadius:18,gap:8}});
