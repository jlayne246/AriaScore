import React,{useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,Linking,Text,TextInput,TouchableOpacity,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import SettingsSection from "./SettingsSection";
import {createEmailImportClient,enrollEmailMailbox,type EmailEnrollment,type EmailInbox,type EmailImportItem} from "../../src/services/emailImport/client";
import {importEmailPdf} from "../../src/services/emailImport/localImport";
import {ENABLE_INTERNAL_FEATURES} from "../../config/build";

const endpoint=process.env.EXPO_PUBLIC_EMAIL_IMPORT_API_URL;
export const emailImportAvailable=Boolean(ENABLE_INTERNAL_FEATURES&&endpoint);
// Only hold authenticated keys in process memory until secure native storage is available.
let connectedKey="";
let pendingEnrollment:EmailEnrollment|undefined;
export function EmailImportPanel({onImported,onBusyChange}:{onImported?:()=>void;onBusyChange?:(busy:boolean)=>void}){
 const {colors}=useAppTheme();
 const [token,setToken]=useState(connectedKey);
 const [inbox,setInbox]=useState<EmailInbox>();
 const [enrollment,setEnrollment]=useState(pendingEnrollment);
 const [sender,setSender]=useState("");
 const [invite,setInvite]=useState("");
 const [manual,setManual]=useState(false);
 const [reveal,setReveal]=useState(false);
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState("");
 const locked=useRef(false);
 const alive=useRef(true);
 const run=async(item?:EmailImportItem,key=token)=>{
  if(!endpoint||locked.current||!key.trim())return;
  locked.current=true;setBusy(true);onBusyChange?.(true);setStatus("");
  try{
   const client=createEmailImportClient(endpoint,key.trim());
   if(item){
    try{await importEmailPdf(client,item);if(alive.current)setStatus("PDF saved to your local library.");}
    finally{onImported?.();}
   }
   const mailbox=await client.mailbox();
   if(!mailbox.verified){if(alive.current)setStatus("Verification pending. Send the verification email, then check again.");return;}
   pendingEnrollment=undefined;
   if(alive.current){setEnrollment(undefined);setManual(true);}
   const next=await client.list();
   connectedKey=key.trim();
   if(alive.current)setInbox(next);
  }catch(e){if(alive.current)setStatus(e instanceof Error?e.message:"Email import failed.");}
  finally{locked.current=false;if(alive.current)setBusy(false);onBusyChange?.(false);}
 };
 useEffect(()=>{
  alive.current=true;
  if(connectedKey)void run(undefined,connectedKey);
  return()=>{alive.current=false;};
 },[]);
 if(!emailImportAvailable)return null;
 const disconnect=()=>{connectedKey="";pendingEnrollment=undefined;setEnrollment(undefined);setToken("");setInbox(undefined);setStatus("");setReveal(false);setManual(false);};
 const create=async()=>{
  if(!endpoint||locked.current||!sender.trim()||!invite.trim())return;
  locked.current=true;setBusy(true);onBusyChange?.(true);setStatus("");
  try{
   const result=await enrollEmailMailbox(endpoint,sender,invite);
   pendingEnrollment=result;connectedKey=result.token;
   if(alive.current){setEnrollment(result);setToken(result.token);setInvite("");setManual(false);}
  }catch(e){if(alive.current)setStatus(e instanceof Error?e.message:"Could not create mailbox.");}
  finally{locked.current=false;if(alive.current)setBusy(false);onBusyChange?.(false);}
 };
 const openVerification=async()=>{
  if(!enrollment)return;
  try{await Linking.openURL("mailto:"+enrollment.verificationAddress+"?subject="+encodeURIComponent("Verify AriaScore email imports"));}
  catch{setStatus("Open your email app and send a blank message to the verification address shown.");}
 };
 const revoke=()=>Alert.alert("Delete mailbox?","Pending PDFs and the access key will be removed. Local scores will remain.",[
   {text:"Cancel",style:"cancel"},
   {text:"Delete",style:"destructive",onPress:()=>{void (async()=>{
    if(!endpoint||locked.current||!token.trim())return;
    locked.current=true;setBusy(true);onBusyChange?.(true);setStatus("");
    try{await createEmailImportClient(endpoint,token.trim()).revoke();if(alive.current)disconnect();}
    catch(e){if(alive.current)setStatus(e instanceof Error?e.message:"Could not delete mailbox.");}
    finally{locked.current=false;if(alive.current)setBusy(false);onBusyChange?.(false);}
   })();}}
 ]);
 const fieldStyle={borderWidth:1,borderColor:colors.border,borderRadius:10,padding:12,color:colors.text};
 const primaryStyle={flexDirection:"row" as const,gap:8,alignItems:"center" as const,justifyContent:"center" as const,padding:12,backgroundColor:colors.accent,borderRadius:10};
 const dynamic=!!enrollment||!!inbox?.address.match(/^import\+[a-f0-9]{32}@/);
 return <View style={{gap:14,padding:16}}>
   <Text style={{color:colors.secondaryText,lineHeight:19}}>Send PDFs from your configured email account. Files are removed from the server after import or expire after seven days.</Text>
   {!inbox&&!enrollment&&!manual&&<>
    <Text style={{color:colors.text,fontWeight:"700",fontSize:16}}>Create your import inbox</Text>
    <TextInput value={sender} onChangeText={setSender} editable={!busy} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="Your sending email address" placeholderTextColor={colors.secondaryText} style={fieldStyle}/>
    <TextInput value={invite} onChangeText={setInvite} editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Private beta invitation" placeholderTextColor={colors.secondaryText} style={fieldStyle}/>
    <TouchableOpacity accessibilityRole="button" disabled={busy||!sender.trim()||!invite.trim()} onPress={()=>void create()} style={{...primaryStyle,opacity:busy||!sender.trim()||!invite.trim()?0.5:1}}>
     {busy&&<ActivityIndicator color={colors.onAccent}/>}<Text style={{color:colors.onAccent,fontWeight:"600"}}>Create mailbox</Text>
    </TouchableOpacity>
    <TouchableOpacity disabled={busy} onPress={()=>setManual(true)}><Text style={{color:colors.accent}}>Connect an existing mailbox</Text></TouchableOpacity>
   </>}
   {enrollment&&!inbox&&<View style={{gap:10,padding:14,backgroundColor:colors.surfaceSecondary,borderRadius:12}}>
    <Text style={{color:colors.text,fontWeight:"700"}}>Verify your sending address</Text>
    <Text style={{color:colors.secondaryText}}>Send a blank email from the address you entered to this one-time address. Any subject is accepted. Expires in 30 minutes.</Text>
    <Text selectable style={{color:colors.text,fontWeight:"600"}}>{enrollment.verificationAddress}</Text>
    <TouchableOpacity disabled={busy} onPress={()=>void openVerification()} style={primaryStyle}><Text style={{color:colors.onAccent,fontWeight:"600"}}>Open verification email</Text></TouchableOpacity>
    <TouchableOpacity disabled={busy} onPress={revoke}><Text style={{color:colors.accent}}>Cancel and delete mailbox</Text></TouchableOpacity>
   </View>}
   {!inbox&&!enrollment&&manual&&<>
    <Text style={{color:colors.text,fontWeight:"600"}}>Existing mailbox access key</Text>
    <TextInput value={token} onChangeText={v=>{setToken(v);setStatus("");}} editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Enter your private access key" placeholderTextColor={colors.secondaryText} style={{borderWidth:1,borderColor:colors.border,borderRadius:10,padding:12,color:colors.text}}/>
    <Text style={{color:colors.secondaryText,fontSize:12}}>The key is held in memory for this app session only.</Text>
    <TouchableOpacity disabled={busy} onPress={()=>setManual(false)}><Text style={{color:colors.accent}}>Create a new mailbox instead</Text></TouchableOpacity>
   </>}
   {inbox&&<View style={{padding:14,gap:8,backgroundColor:colors.surfaceSecondary,borderRadius:12}}>
     <Text style={{color:colors.secondaryText,fontSize:12}}>Send attachments to</Text>
     <Text selectable style={{color:colors.text,fontWeight:"700"}}>{inbox.address}</Text>
     {!inbox.subjectCode&&<Text style={{color:colors.secondaryText}}>Any email subject is accepted from your verified sender.</Text>}
     {inbox.subjectCode&&<><Text style={{color:colors.secondaryText,fontSize:12}}>Required email subject (copy exactly)</Text><Text selectable style={{color:colors.text,fontWeight:"600"}}>{inbox.subjectCode}</Text></>}
     <TouchableOpacity disabled={busy} onPress={disconnect} accessibilityRole="button" style={{alignSelf:"flex-start",paddingVertical:6}}><Text style={{color:colors.accent}}>Forget mailbox on this device</Text></TouchableOpacity>
   </View>}
   {(inbox||enrollment||manual)&&<TouchableOpacity accessibilityRole="button" disabled={busy||!token.trim()} onPress={()=>void run()} style={{flexDirection:"row",gap:8,alignItems:"center",justifyContent:"center",padding:12,backgroundColor:colors.accent,borderRadius:10,opacity:busy||!token.trim()?0.5:1}}>
    {busy?<ActivityIndicator color={colors.onAccent}/>:<Ionicons name={inbox?"refresh":"mail-outline"} size={20} color={colors.onAccent}/>}
    <Text style={{color:colors.onAccent,fontWeight:"600"}}>{inbox?"Refresh inbox":enrollment?"Check verification":"Connect mailbox"}</Text>
   </TouchableOpacity>}
   {dynamic&&<View style={{gap:7}}><Text style={{color:colors.secondaryText,fontSize:12}}>Diagnostic only: your mailbox key is held in memory. Save it privately in your password manager before closing the app. Never send it by email.</Text><TouchableOpacity disabled={busy} onPress={()=>setReveal(!reveal)}><Text style={{color:colors.accent}}>{reveal?"Hide private access key":"Show private access key"}</Text></TouchableOpacity>{reveal&&<Text selectable style={{color:colors.text}}>{token}</Text>}{inbox&&<TouchableOpacity disabled={busy} onPress={revoke}><Text style={{color:colors.accent}}>Delete mailbox</Text></TouchableOpacity>}</View>}
   {inbox&&<>
    <Text style={{color:colors.text,fontWeight:"700",fontSize:16}}>Pending imports ({inbox.files.length})</Text>
    {inbox.files.length===0&&<Text style={{color:colors.secondaryText}}>No pending PDFs. Send an attachment and refresh.</Text>}
    {inbox.files.map(file=><View key={file.id} style={{flexDirection:"row",alignItems:"center",gap:10,borderTopWidth:1,borderTopColor:colors.separator,paddingVertical:10}}>
     <Ionicons name="document-text-outline" color={colors.accent} size={24}/>
     <View style={{flex:1,gap:4}}><Text style={{color:colors.text}}>{file.name}</Text><Text style={{color:colors.secondaryText,fontSize:12}}>{(file.bytes/1048576).toFixed(2)} MB · {new Date(file.receivedAt).toLocaleDateString()}</Text></View>
     <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={()=>void run(file)}><Text style={{color:colors.accent,fontWeight:"600",padding:10}}>Import</Text></TouchableOpacity>
    </View>)}
   </>}
   {!!status&&<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{status}</Text>}
 </View>;
}
export default function EmailImportLabSection(){
 if(!emailImportAvailable)return null;
 return <SettingsSection title="Email imports (Diagnostic)"><EmailImportPanel/></SettingsSection>;
}
