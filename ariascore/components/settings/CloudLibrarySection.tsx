import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Text, TextInput, TouchableOpacity, View } from "react-native";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import SettingsSection from "./SettingsSection";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { googleDriveAuthAvailable } from "../../src/services/cloud/drive/nativeAuth";
import { disconnectCloud, getCloudBinding, publishSetlist, downloadSetlist, refreshCloud, type CloudBinding, type CloudView } from "../../src/services/cloud/drive/liveLibrary";

export default function CloudLibrarySection() {
  const { colors } = useAppTheme();
  const [binding,setBinding] = useState<CloudBinding|null>(null);
  const [data,setData] = useState<CloudView>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string>();
  const [query,setQuery] = useState("");
  const [limit,setLimit] = useState(20);
  const [showSetlists,setShowSetlists] = useState(false);
  useEffect(() => { void getCloudBinding().then(setBinding).catch(() => setError("Cloud connection could not be read.")); }, []);
  if (Constants.expoConfig?.extra?.appVariant !== "preview" || !googleDriveAuthAvailable()) return null;
  const execute = async (action: () => Promise<CloudView>) => {
    setBusy(true); setError(undefined);
    try { const result = await action(); setBinding(result.binding); setData(result); }
    catch (e) {
      const message = e instanceof Error ? e.message : "Cloud operation failed";
      setError(/https?:\/\/|Bearer |access_token|upload_id/i.test(message) ? "Cloud operation failed. Check Google authorization and connectivity." : message);
      void getCloudBinding().then(setBinding).catch(() => {});
    } finally { setBusy(false); }
  };
  const button = (label: string, action: () => void, icon: keyof typeof Ionicons.glyphMap) => (
    <TouchableOpacity disabled={busy} onPress={action} style={{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:12,opacity:busy?0.5:1}}>
      <Ionicons name={icon} size={21} color={colors.accent}/><Text style={{color:colors.accent,fontWeight:"600",flex:1}}>{label}</Text>
    </TouchableOpacity>
  );
  const matches = (title: string) => title.toLowerCase().includes(query.trim().toLowerCase());
  return <SettingsSection title="Cloud & Sync">
    <View style={{padding:16,gap:10}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
        <Ionicons name="cloud-outline" size={26} color={colors.accent}/>
        <View style={{flex:1,gap:3}}>
          <Text style={{fontSize:17,fontWeight:"600",color:colors.text}}>Google Drive</Text>
          <Text style={{color:colors.secondaryText}}>{binding?.enabled ? binding.account : "Not connected"}</Text>
        </View>
      </View>
      <Text style={{color:colors.secondaryText,fontSize:13}}>Manage your Google Drive connection here. Score uploads, downloads and associated data are managed directly in the Library. Synchronisation is manual in this preview.</Text>
      {!binding?.enabled ? button("Connect cloud library",() => Alert.alert("Connect Google Drive","Creates or opens your separate AriaScore cloud library. No existing scores are uploaded automatically.",[{text:"Cancel",style:"cancel"},{text:"Connect",onPress:()=>{void execute(()=>refreshCloud(true));}}]),"log-in-outline")
        : <>{button("Refresh / sync pending changes",()=>{void execute(()=>refreshCloud());},"sync-outline")}
          {button("Disconnect",()=>Alert.alert("Disconnect?","Local scores and cloud files remain. You may reconnect the same account.",[{text:"Cancel",style:"cancel"},{text:"Disconnect",onPress:()=>{setBusy(true);void disconnectCloud().then(()=>{setData(undefined);return getCloudBinding();}).then(setBinding).catch(()=>setError("Disconnect failed")).finally(()=>setBusy(false));}}]),"log-out-outline")}</>}
      {busy && <ActivityIndicator color={colors.accent}/>}
      {error && <Text accessibilityRole="alert" style={{color:colors.text}}>{error}</Text>}
      {data && binding?.enabled && <>
        <Text style={{color:colors.secondaryText}}>Storage: {data.quota.usedBytes===undefined?"Unknown":(data.quota.usedBytes/1e9).toFixed(2)+" GB"} / {data.quota.limitBytes===undefined?"Unknown":(data.quota.limitBytes/1e9).toFixed(2)+" GB"}</Text>
        <TextInput placeholder="Search setlists" placeholderTextColor={colors.secondaryText} value={query} onChangeText={v=>{setQuery(v);setLimit(20);}} style={{color:colors.text,borderWidth:1,borderColor:colors.border,borderRadius:8,padding:10}}/>
        {button("Setlists & folders",()=>setShowSetlists(!showSetlists),showSetlists?"chevron-up":"chevron-down")}
        {showSetlists&&<>
          <Text style={{color:colors.secondaryText,fontSize:13}}>Publish referenced scores first. Cloud setlists can be imported with their nested folder paths, notes and ordered entries once all referenced scores are downloaded.</Text>
          {data.remoteSetlists.filter(x=>matches(x.name)).slice(0,limit).map(item=><View key={item.id} style={{borderTopWidth:1,borderTopColor:colors.separator,paddingVertical:8}}>
            <Text style={{color:colors.text,fontWeight:"500"}}>{item.name}</Text>
            <Text style={{color:colors.secondaryText}}>{item.entryCount} entries · {item.status.replace(/-/g," ")}</Text>
            {item.status==="cloud-only"&&button("Download setlist & folders",()=>{void execute(()=>downloadSetlist(item.id,item.revisionId));},"cloud-download-outline")}
            {item.status==="update-available"&&<Text style={{color:colors.secondaryText}}>Existing setlist update requires reconciliation; local data preserved.</Text>}
          </View>)}
          {data.localSetlists.filter(x=>matches(x.name)).slice(0,limit).map(item=><View key={item.cloudId} style={{borderTopWidth:1,borderTopColor:colors.separator,paddingVertical:8}}>
            <Text style={{color:colors.text}}>{item.name}</Text>
            {button("Publish setlist",()=>Alert.alert("Publish setlist?",item.name+" and its folder paths and entry notes will be uploaded.",[{text:"Cancel",style:"cancel"},{text:"Publish",onPress:()=>{void execute(()=>publishSetlist(item.id,item.cloudId));}}]),"cloud-upload-outline")}
          </View>)}
        </>}
        {(showSetlists&&(data.localSetlists.filter(x=>matches(x.name)).length>limit||data.remoteSetlists.filter(x=>matches(x.name)).length>limit))&&button("Show more",()=>setLimit(n=>n+20),"add-circle-outline")}
      </>}
    </View>
  </SettingsSection>;
}
