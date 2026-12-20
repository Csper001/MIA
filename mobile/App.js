import React,{useState,useEffect,useRef} from 'react';
import {SafeAreaView,ScrollView,View,Text,Image,Pressable,TextInput,StyleSheet,Alert,ActivityIndicator,Animated,Easing,Keyboard,Linking} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Account from './Account';
import {publicAccountsEnabled} from './auth';
import {prepareRendering} from './refinement';
import {getTestSession,watchTestUser} from './testSession';
import {buildMakeoverRequest,generateMakeover,generationEnabled,miaGet,savedImageSource} from './miaApi';
import {creativePhotoEnabled,scopes,normalizeScope,requiresPhotoConsent} from './designScope';
const mascotUri='https://miahomeai.com/static/8328D9E7-F34F-42CA-B931-F9C9A7C1FEB5.png';
function Mascot({small=false,banner=false}){
 const [failed,setFailed]=useState(false),[ratio,setRatio]=useState(null);
 useEffect(()=>{if(!banner)return;let active=true;Image.getSize(mascotUri,(w,h)=>{if(active&&w>0&&h>0)setRatio(w/h)},()=>{});return()=>{active=false}},[banner]);
 if(failed)return null;
 return <Image accessibilityLabel="Mia Home AI mascot" source={{uri:mascotUri}} onError={()=>setFailed(true)} resizeMode="contain" style={banner?{width:'100%',aspectRatio:ratio||1,alignSelf:'stretch'}:{width:small?110:145,height:small?100:145,alignSelf:'center'}}/>;
}
const loadingMessages=['Putting my thinking cap on…','Imagining the possibilities…','Getting creative with your photo…','Working on your makeover…','Still working my magic!'];
function MiaLoading(){
 const motion=useRef(new Animated.Value(0)).current;
 const [message,setMessage]=useState(0);
 useEffect(()=>{
  const loop=Animated.loop(Animated.sequence([
   Animated.timing(motion,{toValue:1,duration:1200,easing:Easing.inOut(Easing.sin),useNativeDriver:true}),
   Animated.timing(motion,{toValue:0,duration:1200,easing:Easing.inOut(Easing.sin),useNativeDriver:true})
  ]));
  loop.start();const timer=setInterval(()=>setMessage(v=>Math.min(v+1,loadingMessages.length-1)),7500);
  return()=>{loop.stop();clearInterval(timer);};
 },[motion]);
 return <SafeAreaView style={s.root}><View style={s.loading}>
  <Text style={s.brand}>mia.</Text>
  <Text style={s.thought}>• • •</Text>
  <Animated.View style={{transform:[{translateY:motion.interpolate({inputRange:[0,1],outputRange:[0,-12]})}]}}>
   <Image accessibilityLabel="Mia imagining your new design" source={require('./mia-thinking.png')} resizeMode="contain" style={{width:210,height:280,alignSelf:'center'}}/>
  </Animated.View>
  <Animated.Text style={[s.sparkles,{opacity:motion.interpolate({inputRange:[0,1],outputRange:[.35,1]})}]}>✦　✧　✦</Animated.Text>
  <Text accessibilityLiveRegion="polite" style={[s.heading,{fontSize:24,textAlign:'center'}]}>{loadingMessages[message]}</Text>
  <ActivityIndicator color="#34473A"/>
  <View style={s.card}><Text style={[s.ink,{textAlign:'center',fontWeight:'600'}]}>Please keep Mia open</Text><Text style={[s.note,{textAlign:'center'}]}>Avoid switching apps, closing Mia or locking your screen while your makeover is being created. Leaving the app may interrupt generation. If interrupted, check Gallery before retrying.</Text></View>
 </View></SafeAreaView>;
}
export default function App(){
 const [accountId,setAccountId]=useState(null);
 useEffect(()=>watchTestUser(setAccountId),[]);
 return <DesignApp key={accountId||'signed-out'} accountId={accountId}/>;
}
function DesignApp({accountId}){
 const [photo,setPhoto]=useState(null),[asset,setAsset]=useState(null),[refining,setRefining]=useState(false),[error,setError]=useState(''),[category,setCategory]=useState('Kitchen'),[style,setStyle]=useState('Warm modern'),[request,setRequest]=useState(''),[mode,setMode]=useState('custom'),[generating,setGenerating]=useState(false),[saved,setSaved]=useState([]),[tab,setTab]=useState('Design'),[result,setResult]=useState(null),[compare,setCompare]=useState('Before'),[busy,setBusy]=useState(false);
 const [scope,setScope]=useState('home');
 const needsConsent=requiresPhotoConsent(publicAccountsEnabled);
 const currentScope=scopes[scope];
 const {categories,styles}=currentScope;
 function changeScope(next){if(busy||next===scope)return;setScope(next);setAiConsent(false);setCategory(scopes[next].categories[0]);setStyle(scopes[next].styles[0]);setRequest('');setError('');}
 const generationLock=useRef(false);
 const [aiConsent,setAiConsent]=useState(false);
 const [history,setHistory]=useState([]),[historyToken,setHistoryToken]=useState(null),[historyStatus,setHistoryStatus]=useState(''),[historyRefresh,setHistoryRefresh]=useState(0);
 useEffect(()=>{
  if(tab!=='Gallery'||!accountId)return;
  let active=true;
  setHistoryStatus('Loading saved renderings…');setHistoryToken(null);
  (async()=>{try{
   const session=await getTestSession();
   if(!session||session.user.id!==accountId)throw Error('Sign in again.');
   const data=await miaGet('/api/makeovers',session.access_token);
   if(!Array.isArray(data.makeovers))throw Error('Unexpected gallery response.');
   if(active){setHistory(data.makeovers);setHistoryToken(session.access_token);setHistoryStatus('');}
  }catch(e){if(active){setHistory([]);setHistoryToken(null);setHistoryStatus(e.message||'Could not load saved designs.');}}})();
  return()=>{active=false;};
 },[tab,accountId,historyRefresh]);
 async function pick(){try{const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:0.8});if(!p.canceled){const chosen=p.assets[0];if(generationEnabled&&!['image/jpeg','image/png','image/webp'].includes(chosen.mimeType)){setError('Choose a JPEG, PNG or WebP photo.');return;}setAiConsent(false);setPhoto(chosen.uri);setAsset(chosen);setError('');setRefining(false);}}catch{Alert.alert('Photo unavailable','Please try another photo.');}}
 async function preview(){if(!photo||busy||generationLock.current||(mode==='custom'&&!request.trim()))return;if(needsConsent&&generationEnabled&&!aiConsent){setError('Please confirm AI photo sharing before generating.');return;}generationLock.current=true;Keyboard.dismiss();setError('');setBusy(true);setGenerating(true);try{const guided=mode==='guided'&&!refining;const selectedCategory=guided?category:'';const selectedStyle=guided?style:'';const instructions=guided?currentScope.guided:request.trim();const budget='Not specified';const fields=buildMakeoverRequest({category:selectedCategory,style:selectedStyle,request:instructions,budget});const item={id:Date.now(),photo,scope,category:selectedCategory,style:selectedStyle,request:instructions,mode:guided?'guided':'custom',budget:fields.budget,prompt:fields.request,asset};if(generationEnabled){const session=await getTestSession();if(!session||session.user.id!==accountId){setError('Sign in under Account, then return to Design.');return;}if(!asset){setError('Choose the original photo again.');return;}const output=await generateMakeover({asset,token:session.access_token,aiConsent,scope,category:selectedCategory,style:selectedStyle,request:instructions,budget});item.after=output.image;item.id=output.request_id;}setSaved(v=>v.some(x=>x.id===item.id)?v:[item,...v]);setResult(item);setRefining(false);setCompare(item.after?'After':'Before');setTab('Result');}catch(e){setError(e.message||'Makeover failed.');}finally{generationLock.current=false;setGenerating(false);setBusy(false);setAiConsent(false);}}
 async function refine(){if(!result?.after||busy||!accountId)return;setBusy(true);try{const session=await getTestSession();if(!session||session.user.id!==accountId)throw Error('Sign in again.');const prepared=await prepareRendering(result.after);setSaved(v=>v.some(x=>x.id===result.id)?v:[result,...v]);setAiConsent(false);setPhoto(result.after);setAsset(prepared);setScope(creativePhotoEnabled?normalizeScope(result.scope):'home');setCategory('');setStyle('');setMode('custom');setRequest('');setError('');setRefining(true);setTab('Design');}catch(e){setError('Could not prepare this rendering for refinement.');}finally{setBusy(false);}}
 function openSaved(item){if(busy||!accountId)return;setAiConsent(false);setPhoto(item.photo);setAsset(item.asset);setScope(creativePhotoEnabled?normalizeScope(item.scope):'home');setCategory('');setStyle('');setMode('custom');setRequest('');setError('');setResult(null);setRefining(true);setTab('Design');}
 function save(){if(!result)return;setSaved(v=>v.some(x=>x.id===result.id)?v:[result,...v]);setTab('Gallery');}
 function chip(label,selected,onPress){return <Pressable key={label} accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={[s.pill,selected&&s.active]}><Text style={selected?s.white:s.ink}>{label}</Text></Pressable>}
 function button(label,onPress,disabled=false){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button,disabled&&{opacity:.45}]}><Text style={s.white}>{label}</Text></Pressable>}
 if(generating)return <MiaLoading/>;
 return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
 <View style={s.header}><View style={{gap:1}}><Text style={s.brand}>mia.</Text><Text style={s.kicker}>HOME AI</Text></View><Text style={s.badge}>BETA</Text></View>
 
 {tab==='Account'?<Account accountId={accountId} onRefine={openSaved} designBusy={busy}/>:tab==='Design'?<>
 {refining?<View style={s.card}><Text style={s.label}>Refining your existing makeover</Text><Text style={s.note}>Describe only the changes you want. Your earlier version stays in Gallery.</Text>{button(result?'Return to previous result':'Return to saved designs',()=>{setRefining(false);setTab(result?'Result':'Account')},busy)}</View>:<View style={s.banner}><Mascot banner/></View>}
 {creativePhotoEnabled&&<><Text style={s.label}>What would you like to reimagine?</Text><View style={s.row}>{Object.keys(scopes).map(key=>chip(scopes[key].label,scope===key,()=>changeScope(key)))}</View><Text style={s.note}>{scope==='home'?'Redesign rooms, exteriors and landscapes.':scope==='personal'?'Explore outfits, hair, makeup and full-body or portrait styling.':'Transform backgrounds, pets and photos into imaginative scenes.'}</Text></>}
 <Text style={s.label}>Your photo</Text><Pressable accessibilityRole="button" onPress={pick} style={s.photo}>{photo?<Image source={{uri:photo}} style={s.image}/>:<><Text style={s.plus}>＋</Text><Text style={s.label}>Choose a photo</Text><Text style={s.note}>From your photo library</Text></>}</Pressable>{photo&&<Pressable onPress={pick}><Text style={s.link}>Change photo</Text></Pressable>}
 {!refining&&<><Text style={s.label}>How would you like to edit?</Text><View style={s.row}>{chip('Describe your vision',mode==='custom',()=>{setAiConsent(false);setMode('custom')})}{chip('Inspire me',mode==='guided',()=>{setCategory(v=>categories.includes(v)?v:categories[0]);setStyle(v=>styles.includes(v)?v:styles[0]);setAiConsent(false);setMode('guided')})}</View><Text style={s.note}>{mode==='custom'?'Tell Mia exactly what you want to change.':'Choose a category and style, and let Mia do the rest.'}</Text></>}
 {mode==='guided'&&!refining?<><Text style={s.label}>{currentScope.categoryLabel}</Text><View style={s.row}>{categories.map(c=>chip(c,category===c,()=>{setAiConsent(false);setCategory(c)}))}</View><Text style={s.label}>Your style</Text><View style={s.row}>{styles.map(c=>chip(c,style===c,()=>{setAiConsent(false);setStyle(c)}))}</View></>:<><Text style={s.label}>Your vision</Text><TextInput accessibilityLabel="Makeover instructions" multiline maxLength={1400} value={request} onChangeText={value=>{setAiConsent(false);setRequest(value)}} placeholderTextColor="#687469" placeholder={refining?'e.g. Keep everything else, but make the requested change more subtle.':currentScope.example} style={s.input}/><Text style={s.note}>{request.length}/1400</Text></>}
 {needsConsent&&generationEnabled&&<View style={s.card}><Text style={s.label}>AI photo sharing</Text><Text style={s.note}>To create this makeover, Mia sends your selected photo and design instructions to OpenAI, a third-party AI provider, for AI editing and safety screening. Your generated result is saved in your Mia account. Upload only photos you have the right to share and edit, including permission from anyone pictured. AI edits are creative illustrations, not real events or promised appearance outcomes. Do not use Mia to harass, impersonate, deceive, or create non-consensual intimate or exploitative images.</Text><Pressable accessibilityRole="checkbox" accessibilityState={{checked:aiConsent}} onPress={()=>setAiConsent(v=>!v)} style={[s.pill,aiConsent&&s.active]}><Text style={aiConsent?s.white:s.ink}>{aiConsent?'✓ ':'○ '}I have the necessary rights and permission to edit this photo, and agree to send it and my instructions to OpenAI for this edit.</Text></Pressable><Pressable accessibilityRole="link" onPress={()=>Linking.openURL('https://miahomeai.com/legal').catch(()=>Alert.alert('Unable to open policies','Visit miahomeai.com/legal in your browser.'))}><Text style={s.link}>Privacy, terms & support</Text></Pressable></View>}
 {button(generationEnabled?(refining?'Generate refinement':'Generate makeover'):'Preview makeover workflow',preview,!photo||(mode==='custom'&&!request.trim())||busy||(needsConsent&&generationEnabled&&!aiConsent))}{!!error&&<Text accessibilityRole="alert" style={s.note}>{error}</Text>}<Text style={s.note}>{generationEnabled?'Keep Mia open while generating your design.':'Demo only. AI generation and payments are disabled.'}</Text>
 </>:tab==='Result'?<>
 <Text style={s.heading}>Your makeover</Text>{!result?<><Text style={s.sub}>Start a design to see the comparison screen.</Text>{button('Start designing',()=>setTab('Design'))}</>:<>
 <Text style={s.sub}>{[result.category,result.style].filter(Boolean).join(' · ')||'Your custom vision'}</Text><View style={s.row}>{['Before','After'].map(c=>chip(c,compare===c,()=>setCompare(c)))}</View>
 {compare==='Before'?<Image source={{uri:result.photo}} style={s.resultImage} resizeMode="contain"/>:result.after?<Image source={{uri:result.after}} style={s.resultImage} resizeMode="contain"/>:<View style={s.empty}><Mascot small/><Text style={s.label}>Your AI result will appear here</Text><Text style={s.note}>Generation is disabled in this preview. No makeover has been generated.</Text></View>}
 <View style={s.card}><Text style={s.label}>Design brief</Text><Text style={s.ink}>{result.request}</Text></View>
 {button('View gallery',save,busy)}{result.after&&button('Refine this rendering',refine,busy)}{!!error&&<Text accessibilityRole="alert" style={s.note}>{error}</Text>}{button('Edit original instructions',()=>{setRefining(false);setAiConsent(false);setPhoto(result.photo);setAsset(result.asset||null);setScope(creativePhotoEnabled?normalizeScope(result.scope):'home');setCategory(result.category);setStyle(result.style);setRequest(result.request);setMode(result.mode==='guided'?'guided':'custom');setTab('Design')},busy)}</>}
 </>:<>
 <Text style={s.heading}>Your collection</Text><Text style={s.sub}>Preview briefs are temporary. AI renderings are saved to your Mia account.</Text>{!saved.length&&!history.length?<View style={s.card}><Mascot small/><Text style={s.note}>No saved designs yet. Let Mia help you imagine your next project.</Text></View>:saved.map(item=><View key={item.id} style={s.card}><Image source={{uri:item.after||item.photo}} style={s.image}/><Text style={s.label}>{[item.category,item.style].filter(Boolean).join(' · ')||'Your custom vision'}</Text><Text style={s.ink}>{item.request}</Text><View style={s.row}>{chip('View',false,()=>{setResult(item);setCompare(item.after?'After':'Before');setTab('Result')})}{chip('Remove',false,()=>setSaved(v=>v.filter(y=>y.id!==item.id)))}</View></View>)}
 {accountId&&<><Text style={s.label}>Saved to your account</Text>{button('Refresh saved renderings',()=>setHistoryRefresh(v=>v+1),busy)}{!!historyStatus&&<Text style={s.note}>{historyStatus}</Text>}{historyToken&&history.filter(item=>!saved.some(x=>x.id===item.request_id)).map(item=><View key={item.request_id} style={s.card}><Image source={savedImageSource(item.request_id,historyToken)} style={s.resultImage} resizeMode="contain"/><Text style={s.note}>{new Date(item.created_at).toLocaleDateString()}</Text></View>)}{historyToken&&!history.length&&<Text style={s.note}>No saved AI renderings yet.</Text>}</>}
 </>}
 </ScrollView><View style={s.bottomNav}>{['Design','Result','Gallery','Account'].map(t=><Pressable key={t} accessibilityRole="tab" accessibilityState={{selected:tab===t}} disabled={busy} onPress={()=>setTab(t)} style={[s.navItem,tab===t&&s.navActive]}><Text style={[s.navText,tab===t&&s.navSelected]}>{t}</Text></Pressable>)}</View></SafeAreaView>;
}
const s=StyleSheet.create({loading:{flex:1,justifyContent:'center',alignItems:'center',padding:28,gap:18,width:'100%',maxWidth:620,alignSelf:'center'},thought:{fontSize:26,color:'#34473A',backgroundColor:'#fff',borderRadius:24,paddingHorizontal:20,paddingVertical:8,letterSpacing:5},sparkles:{fontSize:27,color:'#9A8050'},root:{flex:1,backgroundColor:'#F7F3EC'},bottomNav:{flexDirection:'row',backgroundColor:'#FFF',borderTopWidth:1,borderTopColor:'#DED9CF',paddingHorizontal:8,paddingVertical:8,width:'100%',maxWidth:620,alignSelf:'center'},navItem:{flex:1,minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:12},navActive:{backgroundColor:'#E8EDE6'},navText:{fontSize:13,fontWeight:'600',color:'#59675A'},navSelected:{color:'#25382C',fontWeight:'700'},body:{paddingHorizontal:20,paddingTop:10,paddingBottom:24,gap:10,width:'100%',maxWidth:620,alignSelf:'center'},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},banner:{marginHorizontal:-20,marginTop:-8,marginBottom:-8},brand:{fontSize:36,lineHeight:39,fontWeight:'700',color:'#34473A'},badge:{fontSize:10,letterSpacing:2,color:'#59675A'},kicker:{fontSize:10,letterSpacing:1.5,color:'#59675A'},heading:{fontSize:32,fontWeight:'600',color:'#25382C'},sub:{fontSize:16,color:'#59675A',lineHeight:23},row:{flexDirection:'row',flexWrap:'wrap',gap:8},pill:{paddingHorizontal:14,paddingVertical:11,borderRadius:24,backgroundColor:'#E8E3D9'},active:{backgroundColor:'#34473A'},white:{color:'#fff',fontWeight:'600'},ink:{color:'#25382C',fontSize:15,lineHeight:22},photo:{height:190,borderRadius:20,backgroundColor:'#E8E3D9',alignItems:'center',justifyContent:'center',overflow:'hidden'},plus:{fontSize:36,color:'#34473A'},image:{width:'100%',height:220,borderRadius:16},resultImage:{width:'100%',height:300,borderRadius:16,backgroundColor:'#E8E3D9'},empty:{height:300,borderRadius:16,backgroundColor:'#E8E3D9',padding:24,justifyContent:'center',alignItems:'center'},label:{fontSize:17,fontWeight:'600',color:'#25382C'},input:{backgroundColor:'#fff',borderRadius:14,padding:16,minHeight:100,textAlignVertical:'top',color:'#25382C'},button:{backgroundColor:'#34473A',borderRadius:16,padding:18,alignItems:'center'},note:{fontSize:13,color:'#59675A',paddingVertical:5,lineHeight:19},link:{color:'#34473A',fontWeight:'600'},card:{backgroundColor:'#fff',padding:12,borderRadius:18,gap:8}});
