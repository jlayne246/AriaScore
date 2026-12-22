import { AppAlert } from "../../utils/appAlert";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Switch, Text, TouchableOpacity, View } from "react-native";
import Constants from "expo-constants";
import { cloudSettingsVisible } from "../../src/services/cloud/featureAvailability";
import { Ionicons } from "@expo/vector-icons";
import SettingsSection from "./SettingsSection";
import BulkCloudUploadModal from "./BulkCloudUploadModal";
import CloudDiagnosticsSection from "./CloudDiagnosticsSection";
import {automaticSyncEnabled,setAutomaticSync,readAutoStatus,discoveryEnabled,type AutoStatus} from "../../src/services/cloud/autoPreferences";
import {readCloudActivity,readInboxHistory,type InboxReceipt,type UploadReceipt,type CachedQuota} from "../../src/services/cloud/cloudActivity";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { googleDriveAuthAvailable, driveDiscoveryAvailable } from "../../src/services/cloud/drive/nativeAuth";
import { configurePdfDiscovery, disconnectCloud, getCloudBinding, refreshCloud, resumeAutomaticSync, getCloudOperation, subscribeCloudOperation, getCloudRefreshStage, subscribeCloudRefreshStage, subscribeCloudChanges, requestAutomaticSync, type CloudBinding, type CloudView } from "../../src/services/cloud/drive/liveLibrary";

export default function CloudLibrarySection() {
  const { colors } = useAppTheme();
  const [binding,setBinding] = useState<CloudBinding|null>(null);
  const [upload,setUpload]=useState<UploadReceipt>();
  const [storage,setStorage]=useState<CachedQuota>();
  const [advanced,setAdvanced]=useState(false);
  const [history,setHistory]=useState<InboxReceipt[]>([]);
  const [historyOpen,setHistoryOpen]=useState(false);
  const [automatic,setAutomatic]=useState(false);
  const [discovery,setDiscoveryEnabled]=useState(false);
  const [autoStatus,setAutoStatus]=useState<AutoStatus>();
  const [busy,setBusy] = useState(false);
  const [operation,setOperation]=useState(getCloudOperation);
  const [refreshStage,setRefreshStage]=useState(getCloudRefreshStage);
  const syncing=operation!=="idle";
  const blocked=busy||syncing;
  const [bulkOpen,setBulkOpen]=useState(false);
  const [error,setError] = useState<string>();
  const activityRequest=useRef(0);
  const loadActivity=useCallback(async()=>{
    const request=++activityRequest.current;
    const current=await getCloudBinding();
    if(request!==activityRequest.current)return;
    // Binding is cheap to read; render controls before quota/history/preferences.
    setBinding(current);
    if(current?.enabled){
      const [activity,inbox,auto,discover,status]=await Promise.all([
        readCloudActivity(current),readInboxHistory(current),automaticSyncEnabled(current),
        discoveryEnabled(current),readAutoStatus(current),
      ]);
      if(request!==activityRequest.current)return;
      setUpload(activity.upload);setStorage(activity.storage);setHistory(inbox);
      setAutomatic(auto);setDiscoveryEnabled(discover);setAutoStatus(status);
    }else{
      setHistory([]);setUpload(undefined);setStorage(undefined);setAutomatic(false);
      setDiscoveryEnabled(false);setAutoStatus(undefined);
    }
  },[]);
  useEffect(() => {
    let alive=true;
    const reload=()=>{if(alive)void loadActivity().catch(()=>{});};
    const offOperation=subscribeCloudOperation(next=>{setOperation(next);if(next==="idle")reload();});
    const offStage=subscribeCloudRefreshStage(setRefreshStage);
    const offChanges=subscribeCloudChanges(reload);
    return()=>{alive=false;activityRequest.current++;offOperation();offStage();offChanges();};
  }, [loadActivity]);
  if (!cloudSettingsVisible(Constants.expoConfig?.extra?.appVariant, Platform.OS)) return null;
  if(!googleDriveAuthAvailable())return <CloudDiagnosticsSection/>;
  const execute = async (action: () => Promise<CloudView>) => {
    setBusy(true); setError(undefined);
    try { const result = await action(); setBinding(result.binding); await loadActivity(); }
    catch (e) {
      const message = e instanceof Error ? e.message : "Cloud operation failed";
      setError(/https?:\/\/|Bearer |access_token|upload_id/i.test(message) ? "Cloud operation failed. Check Google authorization and connectivity." : message);
      void getCloudBinding().then(setBinding).catch(() => {});
    } finally { setBusy(false); }
  };
  const row=(label:string,detail:string,icon:keyof typeof Ionicons.glyphMap,action:()=>void,destructive=false)=><TouchableOpacity accessibilityRole="button" disabled={blocked} onPress={action} style={{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:13,opacity:blocked?0.5:1}}>
    <Ionicons name={icon} size={23} color={destructive?colors.danger:colors.accent}/><View style={{flex:1,gap:4}}><Text style={{color:destructive?colors.danger:colors.text,fontSize:15,fontWeight:"600"}}>{label}</Text><Text style={{color:colors.secondaryText,fontSize:13,lineHeight:18}}>{detail}</Text></View><Ionicons name="chevron-forward" size={18} color={colors.tertiaryText}/>
  </TouchableOpacity>;
  const divider=<View style={{height:1,backgroundColor:colors.separator}}/>;
  const enabled=binding?.enabled===true;
  const toggleAuto=(value:boolean)=>{if(!binding?.enabled)return;const apply=async()=>{try{await setAutomaticSync(binding,value);setAutomatic(value);if(value){resumeAutomaticSync();requestAutomaticSync();}}catch{setError("Could not save sync preference.");}};if(value)AppAlert.alert("Enable automatic sync?","AriaScore will periodically upload new scores and supported changes and download cloud scores and safe updates while the app is open outside the reader. Cloud-only PDFs are downloaded to this device. Google may ask you to authorize again. Competing changes are preserved.",[{text:"Cancel",style:"cancel"},{text:"Enable",onPress:()=>{void apply();}}],{icon:"sync"});else void apply();};
  const quota=storage?.quota;
  const ratio=quota?.usedBytes!==undefined&&quota.limitBytes&&quota.limitBytes>0?Math.max(0,Math.min(100,quota.usedBytes/quota.limitBytes*100)):undefined;
  const gb=(value?:number)=>value===undefined?"Unknown":(value/1e9).toFixed(2)+" GB";
  const uploadTitle=upload?.outcome==="success"?"Upload complete":upload?.outcome==="attention"?"Items need review":upload?.outcome==="cancelled"?"Upload cancelled":"Upload interrupted";
  return <SettingsSection title="Cloud & Sync">
    <View style={{padding:16,gap:14}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
        <View style={{width:48,height:48,borderRadius:12,backgroundColor:colors.selectedBackground,alignItems:"center",justifyContent:"center"}}><Ionicons name="cloud-outline" size={28} color={colors.accent}/></View>
        <View style={{flex:1,gap:4}}>
          <Text style={{fontSize:17,fontWeight:"600",color:colors.text}}>Google Drive</Text>
          <Text selectable style={{color:colors.secondaryText,fontSize:13}}>{enabled?binding?.account:blocked?"Connecting to Google Drive…":"Not connected"}</Text>
        </View>
        <View accessibilityLiveRegion="polite" style={{flexDirection:"row",alignItems:"center",gap:5}}>{blocked?<ActivityIndicator size="small" color={colors.accent}/>:<Ionicons name={enabled?"checkmark-circle":"ellipse-outline"} size={16} color={enabled?colors.success:colors.tertiaryText}/>}<Text style={{color:enabled&&syncing?colors.accent:enabled?colors.success:colors.secondaryText,fontSize:12,fontWeight:"600"}}>{enabled?(blocked?"Syncing":"Connected"):blocked?"Connecting":"Offline"}</Text></View>
      </View>
      {enabled?<>
        <View style={{backgroundColor:colors.surfaceSecondary,borderRadius:12,padding:14,gap:10}}>
          <View style={{flexDirection:"row",alignItems:"center",gap:8}}><Ionicons name="server-outline" size={18} color={colors.secondaryText}/><Text style={{flex:1,color:colors.text,fontWeight:"600"}}>Google Drive storage</Text>{busy&&<ActivityIndicator size="small" color={colors.accent}/>}</View>
          {quota?<><Text style={{color:colors.text,fontWeight:"700",fontSize:18,fontVariant:["tabular-nums"]}}>{gb(quota.usedBytes)}<Text style={{fontSize:13,fontWeight:"400",color:colors.secondaryText}}> / {gb(quota.limitBytes)}</Text></Text>
            {ratio!==undefined&&<View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:Math.round(ratio)}} style={{height:7,borderRadius:6,backgroundColor:colors.trackInactive,overflow:"hidden"}}><View style={{height:7,borderRadius:6,backgroundColor:ratio>=90?colors.warning:colors.accent,width:`${ratio}%`}}/></View>}
            <Text style={{color:colors.secondaryText,fontSize:12}}>Account-wide usage · checked {new Date(storage!.at).toLocaleString()}</Text></>:<Text style={{color:colors.secondaryText,fontSize:13}}>Refresh to check available storage.</Text>}
        </View>
        <View style={{gap:5}}>
          <Text style={{fontSize:12,fontWeight:"600",color:colors.secondaryText}}>SYNCHRONISATION</Text>
          <View style={{flexDirection:"row",alignItems:"center",gap:10}}><Ionicons name="sync-outline" size={21} color={colors.accent}/><View style={{flex:1,gap:4}}><Text style={{color:colors.text,fontWeight:"600"}}>Automatic sync</Text><Text style={{color:colors.secondaryText,fontSize:13,lineHeight:18}}>{automatic?"Checks at startup and every minute while browsing, including Settings. Downloads cloud-only PDFs automatically.":"Off · use Sync Library to transfer changes."}</Text></View><Switch accessibilityLabel="Automatic sync" value={automatic} disabled={blocked} onValueChange={toggleAuto} trackColor={{true:colors.trackActive,false:colors.trackInactive}} thumbColor={automatic?colors.accent:colors.thumbInactive}/></View>
          <View style={{flexDirection:"row",alignItems:"center",gap:10}}><Ionicons name="folder-open-outline" size={21} color={colors.accent}/><View style={{flex:1,gap:4}}><Text style={{color:colors.text,fontWeight:"600"}}>Discover new PDFs</Text><Text style={{color:colors.secondaryText,fontSize:13,lineHeight:18}}>Import PDFs placed in AriaScore/Inbox on Google Drive. Requires full Google Drive permission to clear processed PDFs.{!driveDiscoveryAvailable()?" Available after the next native build.":""}</Text></View><Switch accessibilityLabel="Discover new PDFs" value={discovery} disabled={blocked||!driveDiscoveryAvailable()} onValueChange={value=>{if(value)AppAlert.alert("Enable PDF discovery?","Google grants full Drive access. AriaScore only scans its own Inbox and moves processed PDFs to Trash after verifying the managed copy and published score entry. Failed imports remain in the Inbox.",[{text:"Cancel",style:"cancel"},{text:"Enable",onPress:()=>{void execute(()=>configurePdfDiscovery(true));}}]);else void execute(()=>configurePdfDiscovery(false));}} trackColor={{true:colors.trackActive,false:colors.trackInactive}} thumbColor={discovery?colors.accent:colors.thumbInactive}/></View>
          <View accessibilityLiveRegion="polite" style={{flexDirection:"row",alignItems:"center",gap:9,backgroundColor:colors.surfaceSecondary,borderRadius:10,padding:10}}>
            {syncing?<ActivityIndicator size="small" color={colors.accent}/>:<Ionicons name="time-outline" size={19} color={colors.secondaryText}/>}
            <View style={{flex:1,gap:3}}><Text style={{fontSize:13,fontWeight:"600",color:syncing?colors.accent:colors.text}}>{operation==="automatic"?"Automatic sync in progress":operation==="manual"?"Cloud operation in progress":automatic?"Automatic sync idle":"Automatic sync off"}</Text>
            <Text style={{color:colors.secondaryText,fontSize:12}}>{refreshStage??(syncing?"Checking and transferring library changes.":automatic&&autoStatus?autoStatus.message+" · "+new Date(autoStatus.at).toLocaleString():automatic?"Waiting for the next eligible sync check.":"Use Sync Library to synchronize manually.")}</Text></View>
          </View>
          <Text style={{color:colors.secondaryText,fontSize:13,lineHeight:18}}>Manual bidirectional synchronization remains available. Existing setlist updates and ambiguous copies may need review.</Text>
        </View>
        {history.length>0&&<View style={{borderWidth:1,borderColor:colors.border,borderRadius:12,padding:12,gap:8}}>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:historyOpen}} onPress={()=>setHistoryOpen(v=>!v)} style={{flexDirection:"row",alignItems:"center",gap:8}}><Ionicons name="time-outline" size={20} color={colors.accent}/><Text style={{flex:1,color:colors.text,fontWeight:"600"}}>Inbox history</Text><Ionicons name={historyOpen?"chevron-up":"chevron-down"} size={18} color={colors.secondaryText}/></TouchableOpacity>
          <Text style={{color:colors.secondaryText,fontSize:12}}>{history.filter(x=>x.status==="processed").length} processed · {history.filter(x=>x.status==="failed").length} unsuccessful attempts (last {history.length})</Text>
          {historyOpen&&history.map((entry,i)=><View key={i} style={{borderTopWidth:1,borderTopColor:colors.separator,paddingTop:8,gap:3}}><Text style={{color:colors.text}}>{entry.fileName}</Text><Text style={{color:entry.status==="processed"?colors.success:colors.warning,fontSize:12}}>{entry.status==="processed"?"Processed":"Needs review"} · {new Date(entry.at).toLocaleString()}</Text>{entry.detail&&<Text style={{color:colors.secondaryText,fontSize:12}}>{entry.detail}</Text>}</View>)}
        </View>}
        {upload&&<View style={{borderWidth:1,borderColor:colors.border,borderRadius:12,padding:12,gap:6}}>
          <View style={{flexDirection:"row",alignItems:"center",gap:8}}><Ionicons name={upload.outcome==="success"?"checkmark-circle-outline":"alert-circle-outline"} size={20} color={upload.outcome==="success"?colors.success:colors.warning}/><Text style={{flex:1,color:colors.text,fontWeight:"600"}}>{uploadTitle}</Text></View>
          <Text style={{color:colors.secondaryText,fontSize:13}}>{upload.scope==="entire"?"Entire library":"Selected scores"} · {new Date(upload.at).toLocaleString()}</Text>
          <Text style={{color:colors.secondaryText,fontSize:13}}>{upload.done}/{upload.total} checked · {upload.published} published · {upload.skipped} skipped</Text>
        </View>}
        <TouchableOpacity accessibilityRole="button" disabled={blocked} onPress={()=>setBulkOpen(true)} style={{minHeight:48,flexDirection:"row",justifyContent:"center",alignItems:"center",gap:10,backgroundColor:colors.accent,borderRadius:10,padding:12,opacity:blocked?0.5:1}}><Ionicons name="sync-outline" size={22} color={colors.onAccent}/><Text style={{color:colors.onAccent,fontSize:15,fontWeight:"700"}}>Sync Library</Text></TouchableOpacity>
        {row("Refresh cloud library","Check for remote revisions and send queued changes.","sync-outline",()=>{void execute(()=>refreshCloud());})}
      </>:blocked?<View accessibilityLiveRegion="polite" style={{backgroundColor:colors.surfaceSecondary,borderRadius:10,padding:14,gap:6}}><Text style={{color:colors.text,fontWeight:"600"}}>Connecting Google Drive</Text><Text style={{color:colors.secondaryText}}>{refreshStage??"Waiting for Google authorization…"}</Text></View>:<>{row("Connect Google Drive","Use your own cloud storage. No automatic library upload.", "log-in-outline",()=>AppAlert.alert("Connect Google Drive","Creates or opens your separate AriaScore cloud library. No existing scores are uploaded automatically.",[{text:"Cancel",style:"cancel"},{text:"Connect",onPress:()=>{void execute(()=>refreshCloud(true));}}],{icon:"cloud"}))}</>}
      {divider}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:advanced}} onPress={()=>setAdvanced(v=>!v)} style={{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:5}}>
        <Ionicons name="settings-outline" size={22} color={colors.secondaryText}/><View style={{flex:1,gap:4}}><Text style={{color:colors.text,fontWeight:"600",fontSize:15}}>Advanced</Text><Text style={{color:colors.secondaryText,fontSize:13}}>Diagnostics and connection management</Text></View><Ionicons name={advanced?"chevron-up":"chevron-down"} size={20} color={colors.secondaryText}/>
      </TouchableOpacity>
      {advanced&&<View style={{backgroundColor:colors.surfaceSecondary,borderRadius:12,padding:12,gap:8}}>
        <CloudDiagnosticsSection embedded/>
        {enabled&&<>{divider}{row("Disconnect","Keep local scores and cloud files; stop using this connection.","log-out-outline",()=>AppAlert.alert("Disconnect?","Local scores and cloud files remain. You may reconnect the same account.",[{text:"Cancel",style:"cancel"},{text:"Disconnect",onPress:()=>{setBusy(true);void disconnectCloud().then(loadActivity).catch(()=>setError("Disconnect failed")).finally(()=>setBusy(false));}}],{icon:"logout"}),true)}</>}
      </View>}
      {error&&<Text accessibilityRole="alert" style={{color:colors.danger}}>{error}</Text>}
      <BulkCloudUploadModal visible={bulkOpen} onClose={()=>setBulkOpen(false)} onFinished={()=>{void loadActivity().catch(()=>{});}}/>
    </View>
  </SettingsSection>;
}
