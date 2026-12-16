import React,{useEffect,useRef,useState} from "react";
import {ActivityIndicator,Modal,ScrollView,Text,TouchableOpacity,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {prepareBulkUpload,uploadBulkLibrary} from "../../src/services/cloud/drive/liveLibrary";
import {DEFAULT_BULK_OPTIONS,safeBulkMessage,makeBulkTasks,type BulkOptions,type BulkPlan,type BulkProgress} from "../../src/services/cloud/bulkUpload";

export default function BulkCloudUploadModal({visible,selected,onClose,onFinished}:{visible:boolean;selected?:readonly string[];onClose:()=>void;onFinished:()=>void}){
 const {colors}=useAppTheme();const insets=useSafeAreaInsets();
 const [options,setOptions]=useState<BulkOptions>({...DEFAULT_BULK_OPTIONS,setlists:selected===undefined});
 const [plan,setPlan]=useState<BulkPlan>();const [progress,setProgress]=useState<BulkProgress>();
 const [stage,setStage]=useState<"choose"|"estimate"|"ready"|"upload"|"result">("choose");
 const [scan,setScan]=useState({done:0,total:0});const [error,setError]=useState<string>();
 const [cancelRequested,setCancelRequested]=useState(false);
 const cancelled=useRef(false);const active=useRef(false);const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancelled.current=true;};},[]);
 useEffect(()=>{if(visible&&!active.current){setOptions({...DEFAULT_BULK_OPTIONS,setlists:selected===undefined});setPlan(undefined);setProgress(undefined);setError(undefined);setStage("choose");setCancelRequested(false);}},[visible]);
 const requestCancel=()=>{cancelled.current=true;setCancelRequested(true);};
 const close=()=>{if(active.current){requestCancel();return;}onClose();};
 const estimate=async()=>{
   if(active.current)return;active.current=true;cancelled.current=false;setCancelRequested(false);setError(undefined);setStage("estimate");setScan({done:0,total:0});
   try{const p=await prepareBulkUpload(options,selected,()=>cancelled.current,(done,total)=>{if(mounted.current)setScan({done,total});});if(mounted.current){setPlan(p);setStage("ready");}}
   catch(e){if(mounted.current){setError(cancelled.current?undefined:safeBulkMessage(e));setStage("choose");}}
   finally{active.current=false;}
 };
 const upload=async()=>{
   if(!plan||active.current)return;active.current=true;cancelled.current=false;setCancelRequested(false);setError(undefined);setProgress(undefined);setStage("upload");
   try{const result=await uploadBulkLibrary(plan,()=>cancelled.current,p=>{if(mounted.current)setProgress(p);});if(mounted.current){setProgress(result);setStage("result");}}
   catch(e){if(mounted.current){setError(safeBulkMessage(e));setStage("result");}}
   finally{active.current=false;if(mounted.current)onFinished();}
 };
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><TouchableOpacity disabled={disabled} accessibilityRole="button" onPress={action} style={{padding:13,borderRadius:10,backgroundColor:primary?colors.accent:colors.surfaceSecondary,opacity:disabled?0.5:1,alignItems:"center"}}><Text style={{color:primary?"white":colors.text,fontWeight:"600"}}>{label}</Text></TouchableOpacity>;
 const formatBytes=(bytes:number)=>bytes>=1e9?(bytes/1e9).toFixed(2)+" GB":bytes>=1e6?(bytes/1e6).toFixed(1)+" MB":(bytes/1000).toFixed(1)+" KB";
 const busy=stage==="estimate"||stage==="upload";
 return <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
   <View style={{flex:1,backgroundColor:"rgba(0,0,0,0.55)",alignItems:"center",justifyContent:"center",padding:16,paddingTop:Math.max(16,insets.top),paddingBottom:Math.max(16,insets.bottom)}}>
    <View style={{width:"100%",maxWidth:540,maxHeight:"92%",borderRadius:18,backgroundColor:colors.elevated,padding:20,gap:12}}>
     <View style={{flexDirection:"row",alignItems:"center",gap:10}}><Ionicons name="cloud-upload-outline" size={25} color={colors.accent}/><Text style={{flex:1,fontSize:20,fontWeight:"700",color:colors.text}}>{selected===undefined?"Sync entire library":"Sync selected scores"}</Text><TouchableOpacity accessibilityLabel="Close" onPress={close} style={{padding:6}}><Ionicons name="close" size={24} color={colors.secondaryText}/></TouchableOpacity></View>
     <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12}}>
     {stage==="choose"&&<>
       <Text style={{color:colors.secondaryText}}>Upload local data to your connected Google Drive. Existing cloud versions are checked before publishing; no remote deletions or automatic downloads.</Text>
       <View style={{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:8}}><Ionicons name="checkmark-circle" size={22} color={colors.accent}/><Text style={{color:colors.text}}>Scores, PDFs, metadata & favourites</Text></View>
       {([{key:"annotations",label:"Annotations & layers"},{key:"bookmarks",label:"Bookmarks"},{key:"labels",label:"Labels"},{key:"setlists",label:"Setlists & folder paths"}] as const).filter(x=>selected===undefined||x.key!=="setlists").map(x=>
        <TouchableOpacity key={x.key} accessibilityRole="checkbox" accessibilityState={{checked:options[x.key]}} onPress={()=>setOptions(p=>({...p,[x.key]:!p[x.key]}))} style={{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:8}}><Ionicons name={options[x.key]?"checkbox-outline":"square-outline"} size={23} color={colors.accent}/><Text style={{color:colors.text}}>{x.label}</Text></TouchableOpacity>)}
       {button("Calculate upload estimate",()=>{void estimate();},true)}
     </>}
     {stage==="estimate"&&<><ActivityIndicator color={colors.accent}/><Text style={{color:colors.text}}>Checking local PDF fingerprints… {scan.done}/{scan.total||"…"}</Text></>}
     {stage==="ready"&&plan&&<>
       <Text style={{color:colors.text,fontSize:17,fontWeight:"600"}}>{plan.scores.length} scores · {plan.setlists.length} setlists</Text>
       <Text style={{color:colors.text}}>Up to {formatBytes(plan.estimatedPdfBytes)} of PDF data across {plan.pdfCandidates} new or changed score references.</Text>
       <Text style={{color:colors.secondaryText,fontSize:13}}>Based on local files and cached cloud baselines; content deduplication may reduce transfer size. Metadata and annotation revisions add a smaller, variable amount. {makeBulkTasks(plan).length} items to check.</Text>
       {plan.unreadable>0&&<Text style={{color:colors.danger}}>{plan.unreadable} local PDF(s) could not be inspected and may be skipped.</Text>}
       {button("Start upload",()=>{void upload();},true,makeBulkTasks(plan).length===0)}
       {button("Change options",()=>setStage("choose"))}
     </>}
     {(stage==="upload"||stage==="result")&&<>
       {stage==="upload"&&!progress&&<><ActivityIndicator color={colors.accent}/><Text style={{color:colors.secondaryText}}>Checking authorization, storage and pending transfers…</Text></>}
       {progress&&<>
        <Text style={{color:colors.text,fontWeight:"600"}}>{progress.current}</Text>
        <View style={{height:8,borderRadius:6,backgroundColor:colors.surfaceSecondary,overflow:"hidden"}}><View style={{height:8,backgroundColor:colors.accent,width:`${progress.total?Math.round(progress.done/progress.total*100):100}%`}}/></View>
        <Text style={{color:colors.secondaryText}}>{progress.done}/{progress.total} checked · {progress.published} published · {progress.unchanged} unchanged · {progress.skipped} skipped</Text>
        {progress.issues.length>0&&<View style={{gap:6}}><Text style={{color:colors.text,fontWeight:"600"}}>Items requiring attention</Text>{progress.issues.slice(0,15).map((issue,i)=><Text key={i} style={{color:colors.secondaryText,fontSize:13}}>{issue}</Text>)}{progress.issues.length>15&&<Text style={{color:colors.secondaryText}}>Additional issues: {progress.issues.length-15}</Text>}</View>}
       </>}
       {stage==="result"&&<><Text style={{color:colors.secondaryText}}>Completed transfers and pending revisions are retained. Run again to retry remaining items; unchanged PDFs and revisions are skipped.</Text>{button("Done",onClose,true)}{button("Recalculate & retry",()=>{void estimate();})}</>}
     </>}
     {error&&<Text accessibilityRole="alert" style={{color:colors.danger}}>{error}</Text>}
     </ScrollView>
     {busy&&button(cancelRequested?"Cancelling after current item…":"Cancel",requestCancel,false,cancelRequested)}
    </View>
   </View>
 </Modal>;
}
