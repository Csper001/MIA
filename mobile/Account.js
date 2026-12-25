import React,{useEffect,useState,useRef} from 'react';
import {View,Text,TextInput,StyleSheet,Alert,Linking,Pressable} from 'react-native';
import {authClient,sendLink,mobileAuthEnabled,publicAccountsEnabled,registerAccount} from './auth';
import {getTestSession} from './testSession';
import {miaGet,requestAccountDeletion} from './miaApi';
import CreditPack from './CreditPack';
const deletionEnabled=publicAccountsEnabled&&process.env.EXPO_PUBLIC_ACCOUNT_DELETION_ENABLED==='true';
export default function Account({accountId,onOpenGallery,designBusy=false,privacyControls=null}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[session,setSession]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[credits,setCredits]=useState(null),[newPassword,setNewPassword]=useState(''),[deletion,setDeletion]=useState(null);
 const [acceptedTerms,setAcceptedTerms]=useState(false);
 const [mode,setMode]=useState('signin'),[showPassword,setShowPassword]=useState(false),[passwordSettings,setPasswordSettings]=useState(false),[settingsOpen,setSettingsOpen]=useState(false);
 const mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!accountId)return;
  let active=true;
  getTestSession().then(async s=>{
   if(!s||s.user.id!==accountId)throw Error('Sign in again.');
   if(active)setSession(s);
   if(deletionEnabled){try{const d=await miaGet('/api/account/deletion',s.access_token);if(active)setDeletion(d);}catch{if(active)setDeletion(null);}}
   if(publicAccountsEnabled){try{const balance=await miaGet('/api/credits',s.access_token);if(active)setCredits(balance);}catch{if(active)setCredits(null);}}
  }).catch(()=>{if(active)setStatus('Could not restore account. Try signing in again.');});
  return()=>{active=false;};
 },[accountId]);
 async function run(fn){if(busy)return;setBusy(true);setStatus('');try{await fn();}catch(e){setStatus(e.message||'Request failed.');}finally{if(mounted.current)setBusy(false);}}
 function confirmDeletion(){
  if(!deletion||deletion.requested_at||!Number.isInteger(deletion.processing_days)||busy)return;
  Alert.alert('Delete your Mia account?',`This requests permanent deletion of your account and saved designs. New generations will be blocked. Processing may take up to ${deletion.processing_days} days. Legally required records may be retained. You will lose unused credits.`,[
   {text:'Cancel',style:'cancel'},
   {text:'Request deletion',style:'destructive',onPress:()=>run(async()=>{const current=await getTestSession();if(!current||current.user.id!==accountId)throw Error('Sign in again.');const d=await requestAccountDeletion(current.access_token);setDeletion(d);setStatus('Account deletion requested.');})}
  ]);
 }
 async function refreshCredits(){const s=await getTestSession();if(!s||s.user.id!==accountId)throw Error('Sign in again.');setCredits(await miaGet('/api/credits',s.access_token));}

 const sandbox=process.env.EXPO_PUBLIC_APPLE_SANDBOX_IAP==='true';
 const authReady=Boolean(authClient&&mobileAuthEnabled);
 const emailValid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
 const signingUp=mode==='signup'&&publicAccountsEnabled;
 const recovering=mode==='recovery';
 const canSubmit=authReady&&emailValid&&(recovering||(signingUp?password.length>=12&&acceptedTerms:password.length>0));
 function switchMode(next,keepStatus=false){
  setMode(next);setPassword('');setShowPassword(false);setAcceptedTerms(false);
  if(!keepStatus)setStatus('');
 }
 function openLegal(section){
  Linking.openURL('https://miahomeai.com/legal#'+section).catch(()=>setStatus('Could not open the policy. Please try again.'));
 }
 async function submit(){
  if(!canSubmit)return;
  await run(async()=>{
   if(recovering){
    await sendLink(email);
    setStatus('Check your email on this device for your sign-in link.');
   }else if(signingUp){
    await registerAccount(email,password,acceptedTerms);
    switchMode('signin',true);
    setStatus('Check your email to verify your account, then sign in.');
   }else{
    const {data,error}=await authClient.auth.signInWithPassword({email:email.trim(),password});
    setPassword('');setShowPassword(false);
    if(error||!data.session)throw Error('Could not sign in. Check your email and password.');
    try{await miaGet('/api/me',data.session.access_token);}
    catch(e){await authClient.auth.signOut({scope:'local'});throw Error('This account cannot access Mia yet.');}
   }
  });
 }
 return <View style={styles.page}>
  {sandbox&&<View style={styles.testNotice}><Text style={styles.testText}>Payment test · No real charges or image generation. Use a separate test account.</Text></View>}
  {accountId?<>
   <View style={styles.intro}>
    <Text style={styles.heading}>Your account</Text>
    {session?.user?.email&&<Text accessibilityLabel="Signed-in email" style={styles.muted}>{session.user.email}</Text>}
   </View>
   {publicAccountsEnabled&&<View style={styles.card}>
    <View style={styles.balanceHeader}>
     <Text style={styles.sectionTitle}>Makeover credits</Text>
     <Pressable accessibilityRole="button" accessibilityLabel="Refresh credit balance" disabled={busy||!session} onPress={()=>run(refreshCredits)} style={styles.inlineAction}><Text style={styles.link}>Refresh</Text></Pressable>
    </View>
    {credits&&Number.isInteger(credits.free_credits)&&Number.isInteger(credits.paid_credits)?<View>
     <Text accessibilityLiveRegion="polite" style={styles.balance}>{credits.free_credits+credits.paid_credits}</Text>
     <Text style={styles.muted}>Makeovers available · {credits.free_credits} free</Text>
    </View>:<Text accessibilityLiveRegion="polite" style={styles.muted}>Credit balance unavailable</Text>}
    <CreditPack accountId={accountId} onCreditsChanged={refreshCredits} disabled={busy||designBusy||!session||(deletionEnabled&&!deletion)||Boolean(deletion?.requested_at)}/>
   </View>}
   {!!status&&<Text accessibilityLiveRegion="polite" style={styles.message}>{status}</Text>}
   <View style={styles.card}>
    <Pressable accessibilityRole="button" onPress={onOpenGallery} disabled={busy||designBusy} style={styles.settingRow}>
     <Text style={styles.sectionTitle}>Image library</Text><Text style={styles.link}>Open →</Text>
    </Pressable>
   </View>
   <View style={styles.card}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:settingsOpen}} disabled={busy} onPress={()=>setSettingsOpen(v=>!v)} style={styles.settingRow}>
     <Text style={styles.sectionTitle}>Account settings</Text><Text style={styles.link}>{settingsOpen?'−':'+'}</Text>
    </Pressable>
    {settingsOpen&&<>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:passwordSettings}} disabled={busy} onPress={()=>{setPasswordSettings(v=>!v);setNewPassword('');}} style={styles.settingRow}>
     <Text style={styles.link}>Change password</Text><Text style={styles.link}>{passwordSettings?'−':'+'}</Text>
    </Pressable>
    {passwordSettings&&<>
     <Text style={styles.label}>New password</Text>
     <TextInput accessibilityLabel="New password" autoCapitalize="none" autoCorrect={false} secureTextEntry textContentType="newPassword" placeholder="At least 12 characters" placeholderTextColor="#69766C" value={newPassword} onChangeText={setNewPassword} style={styles.input}/>
     <Action disabled={busy||!session||newPassword.length<12} title="Save password" onPress={()=>run(async()=>{const current=await getTestSession();if(!current||current.user.id!==accountId)throw Error('Sign in again.');const {error}=await authClient.auth.updateUser({password:newPassword});setNewPassword('');if(error)throw Error('Unable to change password. Sign in again with a fresh email link and retry.');setPasswordSettings(false);setStatus('Password updated.');})}/>
    </>}
    <Action quiet disabled={busy} title="Sign out" onPress={()=>run(async()=>{const {error}=await authClient.auth.signOut({scope:'local'});if(error)throw error;setSession(null);setCredits(null);setNewPassword('');setDeletion(null);setPasswordSettings(false);setSettingsOpen(false);switchMode('signin');})}/>
    {deletionEnabled&&<>
     {deletion?.requested_at?<Text accessibilityLiveRegion="polite" style={styles.muted}>Account deletion requested. Processing may take up to {deletion.processing_days} days.</Text>:<Action quiet danger disabled={busy||!session||!deletion} title="Delete account" onPress={confirmDeletion}/>}
     {!deletion&&<Text style={styles.muted}>Deletion status is temporarily unavailable. Reopen Account to retry.</Text>}
    </>}
    {privacyControls}
    </>}
   </View>
  </>:<>
   <View style={styles.intro}>
    <Text style={styles.heading}>{recovering?'Reset your password':signingUp?'Make yourself at home.':'Welcome back.'}</Text>
    <Text style={styles.muted}>{recovering?'Get a secure sign-in link by email. After signing in, change your password in Account.':signingUp?'Create your Mia account.':'Sign in to your Mia account.'}</Text>
   </View>
   {!recovering&&publicAccountsEnabled&&<View style={styles.tabs}>
    {['signin','signup'].map(m=><Pressable key={m} accessibilityRole="tab" accessibilityState={{selected:mode===m,disabled:busy}} disabled={busy} onPress={()=>{if(mode!==m)switchMode(m);}} style={[styles.tab,mode===m&&styles.tabActive]}><Text style={[styles.tabText,mode===m&&styles.tabTextActive]}>{m==='signin'?'Sign in':'Create account'}</Text></Pressable>)}
   </View>}
   <View style={styles.card}>
    <Text style={styles.label}>Email address</Text>
    <TextInput accessibilityLabel="Email address" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" placeholder="you@example.com" placeholderTextColor="#69766C" value={email} onChangeText={setEmail} editable={!busy} style={styles.input}/>
    {!recovering&&<>
     <Text style={styles.label}>Password</Text>
     <View style={styles.passwordRow}>
      <TextInput accessibilityLabel="Password" autoCapitalize="none" autoCorrect={false} secureTextEntry={!showPassword} textContentType={signingUp?'newPassword':'password'} placeholder={signingUp?'Create a password':'Enter your password'} placeholderTextColor="#69766C" value={password} onChangeText={setPassword} editable={!busy} style={[styles.input,styles.passwordInput]}/>
      <Pressable accessibilityRole="button" accessibilityLabel={showPassword?'Hide password':'Show password'} onPress={()=>setShowPassword(v=>!v)} style={styles.show}><Text style={styles.link}>{showPassword?'Hide':'Show'}</Text></Pressable>
     </View>
     {signingUp&&<Text accessibilityLiveRegion="polite" style={styles.muted}>{password.length>=12?'✓ Password length met':'Use at least 12 characters.'}</Text>}
    </>}
    {signingUp&&<View style={styles.terms}>
     <Pressable accessibilityRole="checkbox" accessibilityState={{checked:acceptedTerms,disabled:busy}} disabled={busy} onPress={()=>setAcceptedTerms(v=>!v)} style={styles.checkRow}>
      <Text style={styles.check}>{acceptedTerms?'☑':'☐'}</Text><Text style={styles.checkCopy}>I agree to the Terms of Service and acknowledge the Privacy Policy.</Text>
     </Pressable>
     <View style={styles.legalRow}>
      <Pressable accessibilityRole="link" onPress={()=>openLegal('terms')}><Text style={styles.legalLink}>Terms of Service</Text></Pressable>
      <Pressable accessibilityRole="link" onPress={()=>openLegal('privacy')}><Text style={styles.legalLink}>Privacy Policy</Text></Pressable>
     </View>
    </View>}
    <Action disabled={busy||!canSubmit} title={busy?'Please wait…':recovering?'Send sign-in link':signingUp?'Create account':'Sign in'} onPress={submit}/>
    {!authReady&&<Text style={styles.muted}>Sign-in is unavailable in this build.</Text>}
    {signingUp&&authReady&&!canSubmit&&<Text accessibilityLiveRegion="polite" style={styles.hint}>{!emailValid?'Enter a valid email address.':password.length<12?'Add '+(12-password.length)+' more password character'+(12-password.length===1?'':'s')+'.':'Accept the terms to continue.'}</Text>}
    {signingUp&&<Text style={styles.muted}>You'll need to verify your email before using Mia.</Text>}
    {!!status&&<Text accessibilityLiveRegion="polite" style={styles.message}>{status}</Text>}
    {!signingUp&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>switchMode(recovering?'signin':'recovery')} style={styles.centerLink}><Text style={styles.link}>{recovering?'Back to sign in':'Forgot password?'}</Text></Pressable>}
   </View>
   {!publicAccountsEnabled&&!recovering&&authReady&&<Text style={styles.muted}>Existing private beta accounts only.</Text>}
  </>}
  {(!privacyControls||!settingsOpen)&&<Pressable accessibilityRole="link" style={styles.centerLink} onPress={()=>openLegal('privacy')}><Text style={styles.legalLink}>Privacy & support</Text></Pressable>}
 </View>;
}
function Action({title,onPress,disabled=false,secondary=false,danger=false,quiet=false}){
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.action,secondary&&styles.secondary,danger&&styles.danger,quiet&&styles.quiet,disabled&&styles.disabled]}><Text style={[styles.actionText,(secondary||quiet)&&styles.secondaryText,danger&&styles.dangerText,disabled&&styles.disabledText]}>{title}</Text></Pressable>;
}
const styles=StyleSheet.create({
 page:{gap:14,paddingTop:4,paddingBottom:8},
 intro:{gap:6,paddingVertical:4},
 heading:{fontSize:29,lineHeight:35,fontWeight:'700',color:'#25382C'},
 sectionTitle:{fontSize:19,fontWeight:'700',color:'#25382C'},
 muted:{fontSize:14,lineHeight:20,color:'#59675A'},
 email:{fontSize:16,fontWeight:'600',color:'#34473A'},
 card:{backgroundColor:'#FFF',borderWidth:1,borderColor:'#E4E5DD',borderRadius:18,padding:16,gap:10},
 tabs:{flexDirection:'row',backgroundColor:'#E8EDE6',padding:4,borderRadius:14,gap:4},
 tab:{flex:1,alignItems:'center',justifyContent:'center',minHeight:46,borderRadius:11,padding:8},
 tabActive:{backgroundColor:'#34473A'},
 tabText:{color:'#34473A',fontSize:15,fontWeight:'600',textAlign:'center'},
 tabTextActive:{color:'#FFF'},
 label:{color:'#25382C',fontWeight:'600',fontSize:15},
 input:{borderWidth:1,borderColor:'#D6DDD4',backgroundColor:'#FAFBF9',borderRadius:12,paddingHorizontal:14,paddingVertical:13,minHeight:50,fontSize:16,color:'#25382C'},
 passwordRow:{flexDirection:'row',alignItems:'center',gap:8},
 passwordInput:{flex:1,minWidth:0},
 show:{minHeight:48,justifyContent:'center',paddingHorizontal:8},
 action:{backgroundColor:'#34473A',minHeight:50,borderRadius:14,paddingHorizontal:14,paddingVertical:14,justifyContent:'center',alignItems:'center'},
 actionText:{fontSize:16,fontWeight:'600',color:'#FFF',textAlign:'center'},
 secondary:{backgroundColor:'#E8EDE6'},
 secondaryText:{color:'#34473A'},
 danger:{backgroundColor:'#F9EDEA'},
 quiet:{backgroundColor:'transparent',alignItems:'flex-start',paddingHorizontal:0,minHeight:44,paddingVertical:8},
 dangerText:{color:'#A42D2D'},
 disabled:{backgroundColor:'#E5E9E3'},
 disabledText:{color:'#68756A'},
 link:{fontSize:15,fontWeight:'600',color:'#34473A'},
 centerLink:{alignItems:'center',justifyContent:'center',minHeight:44},
 legalLink:{fontSize:13,lineHeight:18,color:'#34473A',textDecorationLine:'underline'},
 legalRow:{flexDirection:'row',flexWrap:'wrap',gap:16,paddingLeft:34},
 terms:{gap:8},
 checkRow:{flexDirection:'row',alignItems:'center',gap:10,minHeight:48},
 check:{fontSize:24,color:'#34473A'},
 checkCopy:{flex:1,fontSize:14,lineHeight:20,color:'#34473A'},
 hint:{fontSize:13,lineHeight:19,color:'#59675A',textAlign:'center'},
 message:{backgroundColor:'#E8EDE6',padding:12,borderRadius:10,fontSize:14,lineHeight:20,color:'#25382C'},
 testNotice:{backgroundColor:'#F5EADB',borderRadius:12,padding:12},
 testText:{fontSize:13,lineHeight:19,color:'#834711'},
 settingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:44},
 balanceHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap'},
 balance:{fontSize:46,lineHeight:54,fontWeight:'700',color:'#25382C',letterSpacing:-2},
 inlineAction:{minHeight:44,justifyContent:'center',paddingHorizontal:6}
});

