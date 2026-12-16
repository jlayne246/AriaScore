import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Text, TextInput, TouchableOpacity, View } from "react-native";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import SettingsSection from "./SettingsSection";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { googleDriveAuthAvailable } from "../../src/services/cloud/drive/nativeAuth";
import { chooseScoreVersion, disconnectCloud, downloadCloudScore, downloadScoreExtra, getCloudBinding, publishLocalScore, publishScoreExtra, publishSetlist, downloadSetlist, refreshCloud, type CloudBinding, type CloudView } from "../../src/services/cloud/drive/liveLibrary";

export default function CloudLibrarySection() {
  const { colors } = useAppTheme();
  const [binding,setBinding] = useState<CloudBinding|null>(null);
  const [data,setData] = useState<CloudView>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string>();
  const [query,setQuery] = useState("");
  const [showLocal,setShowLocal] = useState(false);
  const [showRemote,setShowRemote] = useState(false);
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
  const local = data?.local.filter(x => matches(x.title)) ?? [];
  const remote = data?.remote.filter(x => matches(x.title)) ?? [];
  return <SettingsSection title="Cloud & Sync">
    <View style={{padding:16,gap:10}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
        <Ionicons name="cloud-outline" size={26} color={colors.accent}/>
        <View style={{flex:1,gap:3}}>
          <Text style={{fontSize:17,fontWeight:"600",color:colors.text}}>Google Drive</Text>
          <Text style={{color:colors.secondaryText}}>{binding?.enabled ? binding.account : "Not connected"}</Text>
        </View>
      </View>
      <Text style={{color:colors.secondaryText,fontSize:13}}>Preview: manually publish individual scores and retrieve cloud copies. No automatic uploads or deletions. Annotations, bookmarks and labels are transferred only on request.</Text>
      {!binding?.enabled ? button("Connect cloud library",() => Alert.alert("Connect Google Drive","Creates or opens your separate AriaScore cloud library. No existing scores are uploaded automatically.",[{text:"Cancel",style:"cancel"},{text:"Connect",onPress:()=>{void execute(()=>refreshCloud(true));}}]),"log-in-outline")
        : <>{button("Refresh / sync pending changes",()=>{void execute(()=>refreshCloud());},"sync-outline")}
          {button("Disconnect",()=>Alert.alert("Disconnect?","Local scores and cloud files remain. You may reconnect the same account.",[{text:"Cancel",style:"cancel"},{text:"Disconnect",onPress:()=>{setBusy(true);void disconnectCloud().then(()=>{setData(undefined);return getCloudBinding();}).then(setBinding).catch(()=>setError("Disconnect failed")).finally(()=>setBusy(false));}}]),"log-out-outline")}</>}
      {busy && <ActivityIndicator color={colors.accent}/>}
      {error && <Text accessibilityRole="alert" style={{color:colors.text}}>{error}</Text>}
      {data && binding?.enabled && <>
        <Text style={{color:colors.secondaryText}}>Storage: {data.quota.usedBytes===undefined?"Unknown":(data.quota.usedBytes/1e9).toFixed(2)+" GB"} / {data.quota.limitBytes===undefined?"Unknown":(data.quota.limitBytes/1e9).toFixed(2)+" GB"}</Text>
        <TextInput placeholder="Search scores" placeholderTextColor={colors.secondaryText} value={query} onChangeText={v=>{setQuery(v);setLimit(20);}} style={{color:colors.text,borderWidth:1,borderColor:colors.border,borderRadius:8,padding:10}}/>
        {button("Cloud library ("+data.remote.length+")",()=>setShowRemote(!showRemote),showRemote?"chevron-up":"chevron-down")}
        {showRemote && remote.slice(0,limit).map(item=><View key={item.id} style={{borderTopWidth:1,borderTopColor:colors.separator,paddingVertical:10,gap:4}}>
          <Text style={{color:colors.text,fontWeight:"500"}}>{item.title}</Text>
          <Text style={{color:colors.secondaryText,fontSize:13}}>{item.status.replace(/-/g," ")}</Text>
          {item.versions && <Text style={{color:colors.secondaryText}}>Competing versions: {item.versions.join(" · ")}</Text>}
          {item.choices?.map(choice=><View key={choice.revisionId}>
            {button("Choose "+choice.label,()=>Alert.alert("Resolve cloud score conflict?","This selects the specified cloud version. Both previous versions remain in history; local scores are not overwritten.",[{text:"Cancel",style:"cancel"},{text:"Choose version",onPress:()=>{void execute(()=>chooseScoreVersion(item.id,choice.revisionId,item.headIds??[]));}}]),"git-merge-outline")}
          </View>)}
          {(item.status==="cloud-only"||item.status==="update-available")&&button(item.status==="cloud-only"?"Download to library":"Apply safe metadata update",()=>{void execute(()=>downloadCloudScore(item.id,item.revisionId));},"cloud-download-outline")}
          {item.status==="on-device"&&item.extras?.map(extra=><View key={extra.kind}>
            <Text style={{color:colors.secondaryText,fontSize:13}}>{extra.kind==="annotation-document"?"Annotations & layers":extra.kind==="score-labels"?"Labels":"Bookmarks"}: {extra.status}</Text>
            {extra.status==="available"&&button(extra.kind==="annotation-document"?"Retrieve annotations & layers":extra.kind==="score-labels"?"Retrieve labels":"Retrieve bookmarks",()=>Alert.alert("Retrieve cloud data?","Unchanged local data can be updated; competing edits are preserved.",[{text:"Cancel",style:"cancel"},{text:"Retrieve",onPress:()=>{void execute(()=>downloadScoreExtra(item.id,extra.kind,extra.revisionId));}}]),"cloud-download-outline")}
          </View>)}
        </View>)}
        {button("Publish local scores ("+data.local.length+")",()=>setShowLocal(!showLocal),showLocal?"chevron-up":"chevron-down")}
        {showLocal && local.slice(0,limit).map(item=><View key={item.cloudId} style={{borderTopWidth:1,borderTopColor:colors.separator,paddingVertical:8}}>
          <Text style={{color:colors.text}}>{item.title}</Text>
          {button("Publish / update",()=>Alert.alert("Publish score?",item.title+" and its metadata will be uploaded to your Google Drive.",[{text:"Cancel",style:"cancel"},{text:"Publish",onPress:()=>{void execute(()=>publishLocalScore(item.id,item.cloudId));}}]),"cloud-upload-outline")}
          {data.remote.some(r=>r.id===item.cloudId&&r.status==="on-device")&&<>
            {button("Publish annotations & layers",()=>Alert.alert("Publish annotations?",item.title+" vector annotations and layers will be uploaded.",[{text:"Cancel",style:"cancel"},{text:"Publish",onPress:()=>{void execute(()=>publishScoreExtra(item.cloudId,"annotation-document"));}}]),"cloud-upload-outline")}
            {button("Publish bookmarks",()=>Alert.alert("Publish bookmarks?",item.title+" bookmarks will be uploaded.",[{text:"Cancel",style:"cancel"},{text:"Publish",onPress:()=>{void execute(()=>publishScoreExtra(item.cloudId,"score-bookmarks"));}}]),"cloud-upload-outline")}
            {button("Publish labels",()=>Alert.alert("Publish labels?",item.title+" labels will be uploaded.",[{text:"Cancel",style:"cancel"},{text:"Publish",onPress:()=>{void execute(()=>publishScoreExtra(item.cloudId,"score-labels"));}}]),"cloud-upload-outline")}
          </>}
        </View>)}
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
        {((showLocal&&local.length>limit)||(showRemote&&remote.length>limit)||(showSetlists&&(data.localSetlists.filter(x=>matches(x.name)).length>limit||data.remoteSetlists.filter(x=>matches(x.name)).length>limit)))&&button("Show more",()=>setLimit(n=>n+20),"add-circle-outline")}
      </>}
    </View>
  </SettingsSection>;
}
