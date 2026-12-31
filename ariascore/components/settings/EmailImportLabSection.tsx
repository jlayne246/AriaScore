import React,{useState} from "react";
import {Text,TextInput,TouchableOpacity,View,ActivityIndicator} from "react-native";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import SettingsSection from "./SettingsSection";
import {createEmailImportClient,type EmailInbox,type EmailImportItem} from "../../src/services/emailImport/client";
import {importEmailPdf} from "../../src/services/emailImport/localImport";
import {ENABLE_INTERNAL_FEATURES} from "../../config/build";

// No configured endpoint means this experiment is invisible, including in normal preview builds.
const endpoint=process.env.EXPO_PUBLIC_EMAIL_IMPORT_API_URL;
export default function EmailImportLabSection(){
 const {colors}=useAppTheme();
 const [token,setToken]=useState("");
 const [inbox,setInbox]=useState<EmailInbox>();
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState("");
 if(!ENABLE_INTERNAL_FEATURES||!endpoint)return null;
 const run=async(item?:EmailImportItem)=>{
  setBusy(true);setStatus("");
  try{
   const client=createEmailImportClient(endpoint,token.trim());
   if(item){await importEmailPdf(client,item);setStatus("PDF saved to your local library.");}
   setInbox(await client.list());
  }catch(e){setStatus(e instanceof Error?e.message:"Email import failed.");}
  finally{setBusy(false);}
 };
 return <SettingsSection title="Email imports (Lab)">
  <View style={{gap:12,padding:16}}>
   <Text style={{color:colors.secondaryText}}>Temporary test mailbox. Use disposable PDFs only. Pending files expire after seven days. The access key is held in memory and not saved.</Text>
   <TextInput value={token} onChangeText={v=>{setToken(v);setInbox(undefined);setStatus("");}} editable={!busy} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Private mailbox access key" placeholderTextColor={colors.secondaryText} style={{borderWidth:1,borderColor:colors.border,borderRadius:8,padding:12,color:colors.text}}/>
   <TouchableOpacity disabled={busy||!token.trim()} onPress={()=>void run()} style={{padding:12,backgroundColor:colors.accent,borderRadius:8,opacity:busy||!token.trim()?0.5:1}}><Text style={{color:colors.onAccent,textAlign:"center",fontWeight:"600"}}>{inbox?"Refresh inbox":"Connect test mailbox"}</Text></TouchableOpacity>
   {inbox&&<><Text selectable style={{color:colors.text,fontWeight:"600"}}>{inbox.address}</Text><Text style={{color:colors.secondaryText}}>Email a PDF to this address from your configured test sender, then refresh. Do not share this address publicly.</Text>{inbox.subjectCode&&<><Text style={{color:colors.secondaryText}}>Required email subject (copy exactly)</Text><Text selectable style={{color:colors.text,fontWeight:"600"}}>{inbox.subjectCode}</Text></>}
   {inbox.files.length===0&&<Text style={{color:colors.secondaryText}}>No pending PDFs.</Text>}
   {inbox.files.map(file=><View key={file.id} style={{flexDirection:"row",alignItems:"center",gap:10,borderTopWidth:1,borderTopColor:colors.separator,paddingVertical:10}}><View style={{flex:1}}><Text style={{color:colors.text}}>{file.name}</Text><Text style={{color:colors.secondaryText}}>{(file.bytes/1048576).toFixed(2)} MB</Text></View><TouchableOpacity accessibilityRole="button" disabled={busy} onPress={()=>void run(file)}><Text style={{color:colors.accent,fontWeight:"600",padding:10}}>Import</Text></TouchableOpacity></View>)}
   </>}
   {busy&&<ActivityIndicator color={colors.accent}/>}
   {!!status&&<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{status}</Text>}
  </View>
 </SettingsSection>;
}
