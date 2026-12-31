import React,{useEffect,useRef,useState} from "react";
import {ActivityIndicator,Text,TextInput,TouchableOpacity,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import SettingsSection from "./SettingsSection";
import {createEmailImportClient,type EmailInbox,type EmailImportItem} from "../../src/services/emailImport/client";
import {importEmailPdf} from "../../src/services/emailImport/localImport";
import {ENABLE_INTERNAL_FEATURES} from "../../config/build";

const endpoint=process.env.EXPO_PUBLIC_EMAIL_IMPORT_API_URL;
export const emailImportAvailable=Boolean(ENABLE_INTERNAL_FEATURES&&endpoint);
// Only hold authenticated keys in process memory until secure native storage is available.
let connectedKey="";
export function EmailImportPanel({onImported,onBusyChange}:{onImported?:()=>void;onBusyChange?:(busy:boolean)=>void}){
 const {colors}=useAppTheme();
 const [token,setToken]=useState(connectedKey);
 const [inbox,setInbox]=useState<EmailInbox>();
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
 const disconnect=()=>{connectedKey="";setToken("");setInbox(undefined);setStatus("");};
 return <View style={{gap:14,padding:16}}>
   <Text style={{color:colors.secondaryText,lineHeight:19}}>Send PDFs from your configured email account. Files are removed from the server after import or expire after seven days.</Text>
   {!inbox&&<>
    <Text style={{color:colors.text,fontWeight:"600"}}>Test mailbox access key</Text>
    <TextInput value={token} onChangeText={v=>{setToken(v);setStatus("");}} editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Enter your private access key" placeholderTextColor={colors.secondaryText} style={{borderWidth:1,borderColor:colors.border,borderRadius:10,padding:12,color:colors.text}}/>
    <Text style={{color:colors.secondaryText,fontSize:12}}>The key is held in memory for this app session only.</Text>
   </>}
   {inbox&&<View style={{padding:14,gap:8,backgroundColor:colors.surfaceSecondary,borderRadius:12}}>
     <Text style={{color:colors.secondaryText,fontSize:12}}>Send attachments to</Text>
     <Text selectable style={{color:colors.text,fontWeight:"700"}}>{inbox.address}</Text>
     {inbox.subjectCode&&<><Text style={{color:colors.secondaryText,fontSize:12}}>Required email subject (copy exactly)</Text><Text selectable style={{color:colors.text,fontWeight:"600"}}>{inbox.subjectCode}</Text></>}
     <TouchableOpacity disabled={busy} onPress={disconnect} accessibilityRole="button" style={{alignSelf:"flex-start",paddingVertical:6}}><Text style={{color:colors.accent}}>Forget mailbox on this device</Text></TouchableOpacity>
   </View>}
   <TouchableOpacity accessibilityRole="button" disabled={busy||!token.trim()} onPress={()=>void run()} style={{flexDirection:"row",gap:8,alignItems:"center",justifyContent:"center",padding:12,backgroundColor:colors.accent,borderRadius:10,opacity:busy||!token.trim()?0.5:1}}>
    {busy?<ActivityIndicator color={colors.onAccent}/>:<Ionicons name={inbox?"refresh":"mail-outline"} size={20} color={colors.onAccent}/>}
    <Text style={{color:colors.onAccent,fontWeight:"600"}}>{inbox?"Refresh inbox":"Connect test mailbox"}</Text>
   </TouchableOpacity>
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
