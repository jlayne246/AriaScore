import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from "react-native";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import SettingsSection from "./SettingsSection";
import BulkCloudUploadModal from "./BulkCloudUploadModal";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { googleDriveAuthAvailable } from "../../src/services/cloud/drive/nativeAuth";
import { disconnectCloud, getCloudBinding, refreshCloud, type CloudBinding, type CloudView } from "../../src/services/cloud/drive/liveLibrary";

export default function CloudLibrarySection() {
  const { colors } = useAppTheme();
  const [binding,setBinding] = useState<CloudBinding|null>(null);
  const [data,setData] = useState<CloudView>();
  const [busy,setBusy] = useState(false);
  const [bulkOpen,setBulkOpen]=useState(false);
  const [error,setError] = useState<string>();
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
  return <SettingsSection title="Cloud & Sync">
    <View style={{padding:16,gap:10}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
        <Ionicons name="cloud-outline" size={26} color={colors.accent}/>
        <View style={{flex:1,gap:3}}>
          <Text style={{fontSize:17,fontWeight:"600",color:colors.text}}>Google Drive</Text>
          <Text style={{color:colors.secondaryText}}>{binding?.enabled ? binding.account : "Not connected"}</Text>
        </View>
      </View>
      <Text style={{color:colors.secondaryText,fontSize:13}}>Manage your Google Drive connection here. Score and setlist transfers are managed in Library and Setlists. Synchronisation is manual in this preview; upload the whole library or select individual scores.</Text>
      {!binding?.enabled ? button("Connect cloud library",() => Alert.alert("Connect Google Drive","Creates or opens your separate AriaScore cloud library. No existing scores are uploaded automatically.",[{text:"Cancel",style:"cancel"},{text:"Connect",onPress:()=>{void execute(()=>refreshCloud(true));}}]),"log-in-outline")
        : <>{button("Sync entire library",()=>setBulkOpen(true),"cloud-upload-outline")}{button("Refresh / sync pending changes",()=>{void execute(()=>refreshCloud());},"sync-outline")}
          {button("Disconnect",()=>Alert.alert("Disconnect?","Local scores and cloud files remain. You may reconnect the same account.",[{text:"Cancel",style:"cancel"},{text:"Disconnect",onPress:()=>{setBusy(true);void disconnectCloud().then(()=>{setData(undefined);return getCloudBinding();}).then(setBinding).catch(()=>setError("Disconnect failed")).finally(()=>setBusy(false));}}]),"log-out-outline")}</>}
      <BulkCloudUploadModal visible={bulkOpen} onClose={()=>setBulkOpen(false)} onFinished={()=>{void getCloudBinding().then(setBinding).catch(()=>{});}}/>
      {busy && <ActivityIndicator color={colors.accent}/>}
      {error && <Text accessibilityRole="alert" style={{color:colors.text}}>{error}</Text>}
      {data && binding?.enabled && <>
        <Text style={{color:colors.secondaryText}}>Storage: {data.quota.usedBytes===undefined?"Unknown":(data.quota.usedBytes/1e9).toFixed(2)+" GB"} / {data.quota.limitBytes===undefined?"Unknown":(data.quota.limitBytes/1e9).toFixed(2)+" GB"}</Text>
      </>}
    </View>
  </SettingsSection>;
}
