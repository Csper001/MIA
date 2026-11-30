import React,{useState,useEffect} from 'react';
import {SafeAreaView,ScrollView,View,Text,Image,Pressable,TextInput,StyleSheet,Alert,ActivityIndicator} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Account from './Account';
import {buildMakeoverRequest} from './miaApi';
const categories=['Kitchen','Living room','Bedroom','Bathroom','Exterior','Landscaping'];
const styles=['Warm modern','Coastal','Traditional','Scandinavian','Farmhouse','Custom'];
const mascotUri='https://miahomeai.com/static/8328D9E7-F34F-42CA-B931-F9C9A7C1FEB5.png';
function Mascot({small=false,banner=false}){
 const [failed,setFailed]=useState(false),[ratio,setRatio]=useState(null);
 useEffect(()=>{if(!banner)return;let active=true;Image.getSize(mascotUri,(w,h)=>{if(active&&w>0&&h>0)setRatio(w/h)},()=>{});return()=>{active=false}},[banner]);
 if(failed)return null;
 return <Image accessibilityLabel="Mia Home AI mascot" source={{uri:mascotUri}} onError={()=>setFailed(true)} resizeMode="contain" style={banner?{width:'100%',aspectRatio:ratio||1,alignSelf:'stretch'}:{width:small?110:145,height:small?100:145,alignSelf:'center'}}/>;
}
export default function App(){
 const [photo,setPhoto]=useState(null),[category,setCategory]=useState('Kitchen'),[style,setStyle]=useState('Warm modern'),[request,setRequest]=useState(''),[budget,setBudget]=useState('Not specified'),[saved,setSaved]=useState([]),[tab,setTab]=useState('Design'),[result,setResult]=useState(null),[compare,setCompare]=useState('Before'),[busy,setBusy]=useState(false);
 async function pick(){try{const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:0.8});if(!p.canceled){setPhoto(p.assets[0].uri);setResult(null);}}catch{Alert.alert('Photo unavailable','Please try another photo.');}}
 function preview(){if(!photo||!request.trim())return;setBusy(true);try{const fields=buildMakeoverRequest({category,style,request,budget});const item={id:Date.now(),photo,category,style,request:request.trim(),budget:fields.budget,prompt:fields.request};setResult(item);setCompare('Before');setTab('Result');}catch(e){Alert.alert('Check your design',e.message);}finally{setBusy(false);}}
 function save(){if(!result)return;setSaved(v=>v.some(x=>x.id===result.id)?v:[result,...v]);setTab('Gallery');}
 function chip(label,selected,onPress){return <Pressable key={label} accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={[s.pill,selected&&s.active]}><Text style={selected?s.white:s.ink}>{label}</Text></Pressable>}
 function button(label,onPress,disabled=false){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button,disabled&&{opacity:.45}]}><Text style={s.white}>{label}</Text></Pressable>}
 return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
 <View style={s.header}><View style={{gap:1}}><Text style={s.brand}>mia.</Text><Text style={s.kicker}>HOME AI</Text></View><Text style={s.badge}>BETA</Text></View>
 <View style={s.row}>{['Design','Result','Gallery','Account'].map(t=>chip(t,tab===t,()=>setTab(t)))}</View>
 {tab==='Account'?<Account/>:tab==='Design'?<>
 <View style={s.banner}><Mascot banner/></View>
 <Text style={s.label}>01  Your photo</Text><Pressable accessibilityRole="button" onPress={pick} style={s.photo}>{photo?<Image source={{uri:photo}} style={s.image}/>:<><Text style={s.plus}>＋</Text><Text style={s.label}>Choose a photo</Text><Text style={s.note}>From your photo library</Text></>}</Pressable>{photo&&<Pressable onPress={pick}><Text style={s.link}>Change photo</Text></Pressable>}
 <Text style={s.label}>02  Your space</Text><View style={s.row}>{categories.map(c=>chip(c,category===c,()=>setCategory(c)))}</View>
 <Text style={s.label}>03  Your style</Text><View style={s.row}>{styles.map(c=>chip(c,style===c,()=>setStyle(c)))}</View>
 <Text style={s.label}>04  Your vision</Text><TextInput accessibilityLabel="Makeover instructions" multiline maxLength={1400} value={request} onChangeText={setRequest} placeholder="Warm oak cabinets, natural stone, soft neutral colors…" style={s.input}/><Text style={s.note}>{request.length}/1400</Text>
 <Text style={s.label}>05  Budget (optional)</Text><TextInput accessibilityLabel="Optional renovation budget" value={budget==='Not specified'?'':budget} onChangeText={v=>setBudget(v||'Not specified')} maxLength={100} placeholder="e.g. $5,000, or leave blank" style={[s.input,{minHeight:48}]}/>
 {button('Preview makeover workflow',preview,!photo||!request.trim()||busy)}{busy&&<ActivityIndicator/>}<Text style={s.note}>Demo only. No photo is uploaded. AI generation and payments are disabled.</Text>
 </>:tab==='Result'?<>
 <Text style={s.heading}>Your makeover</Text>{!result?<><Text style={s.sub}>Start a design to see the comparison screen.</Text>{button('Start designing',()=>setTab('Design'))}</>:<>
 <Text style={s.sub}>{result.category} · {result.style}</Text><View style={s.row}>{['Before','After'].map(c=>chip(c,compare===c,()=>setCompare(c)))}</View>
 {compare==='Before'?<Image source={{uri:result.photo}} style={s.resultImage} resizeMode="contain"/>:<View style={s.empty}><Mascot small/><Text style={s.label}>Your AI result will appear here</Text><Text style={s.note}>Generation is disabled in this preview. No makeover has been generated.</Text></View>}
 <View style={s.card}><Text style={s.label}>Design brief</Text><Text style={s.ink}>{result.request}</Text><Text style={s.note}>Budget: {result.budget}</Text></View>
 {button('Save design brief',save)}{button('Edit design',()=>{setPhoto(result.photo);setCategory(result.category);setStyle(result.style);setRequest(result.request);setBudget(result.budget||'Not specified');setTab('Design')})}</>}
 </>:<>
 <Text style={s.heading}>Your collection</Text><Text style={s.sub}>Session-only design briefs. No generated images yet.</Text>{!saved.length?<View style={s.card}><Mascot small/><Text style={s.note}>No saved designs yet. Let Mia help you imagine your next project.</Text></View>:saved.map(item=><View key={item.id} style={s.card}><Image source={{uri:item.photo}} style={s.image}/><Text style={s.label}>{item.category} · {item.style}</Text><Text style={s.ink}>{item.request}</Text><View style={s.row}>{chip('View',false,()=>{setResult(item);setCompare('Before');setTab('Result')})}{chip('Remove',false,()=>setSaved(v=>v.filter(y=>y.id!==item.id)))}</View></View>)}</>}
 </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#F7F3EC'},body:{paddingHorizontal:20,paddingTop:10,paddingBottom:24,gap:10,width:'100%',maxWidth:620,alignSelf:'center'},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},banner:{marginHorizontal:-20,marginTop:-8,marginBottom:-8},brand:{fontSize:36,lineHeight:39,fontWeight:'700',color:'#34473A'},badge:{fontSize:10,letterSpacing:2,color:'#59675A'},kicker:{fontSize:10,letterSpacing:1.5,color:'#59675A'},heading:{fontSize:32,fontWeight:'600',color:'#25382C'},sub:{fontSize:16,color:'#59675A',lineHeight:23},row:{flexDirection:'row',flexWrap:'wrap',gap:8},pill:{paddingHorizontal:14,paddingVertical:11,borderRadius:24,backgroundColor:'#E8E3D9'},active:{backgroundColor:'#34473A'},white:{color:'#fff',fontWeight:'600'},ink:{color:'#25382C',fontSize:15,lineHeight:22},photo:{height:190,borderRadius:20,backgroundColor:'#E8E3D9',alignItems:'center',justifyContent:'center',overflow:'hidden'},plus:{fontSize:36,color:'#34473A'},image:{width:'100%',height:220,borderRadius:16},resultImage:{width:'100%',height:300,borderRadius:16,backgroundColor:'#E8E3D9'},empty:{height:300,borderRadius:16,backgroundColor:'#E8E3D9',padding:24,justifyContent:'center',alignItems:'center'},label:{fontSize:17,fontWeight:'600',color:'#25382C'},input:{backgroundColor:'#fff',borderRadius:14,padding:16,minHeight:100,textAlignVertical:'top',color:'#25382C'},button:{backgroundColor:'#34473A',borderRadius:16,padding:18,alignItems:'center'},note:{fontSize:13,color:'#59675A',paddingVertical:5,lineHeight:19},link:{color:'#34473A',fontWeight:'600'},card:{backgroundColor:'#fff',padding:12,borderRadius:18,gap:8}});
