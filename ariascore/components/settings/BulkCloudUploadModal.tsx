import React,{useEffect,useRef,useState} from "react";
import {ActivityIndicator,Modal,ScrollView,Text,TouchableOpacity,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {prepareBulkUpload,uploadBulkLibrary,syncEntireLibrary} from "../../src/services/cloud/drive/liveLibrary";
import {DEFAULT_BULK_OPTIONS,safeBulkMessage,makeBulkTasks,bulkOutcome,type BulkOptions,type BulkPlan,type BulkProgress} from "../../src/services/cloud/bulkUpload";

import {rememberUpload} from "../../src/services/cloud/cloudActivity";

export default function BulkCloudUploadModal({visible,selected,onClose,onFinished}:{visible:boolean;selected?:readonly string[];onClose:()=>void;onFinished:()=>void}){
 const {colors}=useAppTheme();const insets=useSafeAreaInsets();
 const [options,setOptions]=useState<BulkOptions>({...DEFAULT_BULK_OPTIONS,setlists:selected===undefined});
 const [plan,setPlan]=useState<BulkPlan>();const [progress,setProgress]=useState<BulkProgress>();
 const [stage,setStage]=useState<"choose"|"estimate"|"ready"|"upload"|"result">("choose");
 const [scan,setScan]=useState({done:0,total:0});const [error,setError]=useState<string>();
 const [cancelRequested,setCancelRequested]=useState(false);
 const cancelled=useRef(false);const active=useRef(false);const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancelled.current=true;};},[]);
 useEffect(()=>{if(visible&&!active.current){setOptions({...DEFAULT_BULK_OPTIONS,setlists:selected===undefined});setPlan(undefined);setProgress(undefined);setError(undefined);setStage(selected===undefined?"upload":"choose");setCancelRequested(false);if(selected===undefined)void upload();}},[visible]);
 const requestCancel=()=>{cancelled.current=true;setCancelRequested(true);};
 const close=()=>{if(active.current){requestCancel();return;}onClose();};
 const estimate=async()=>{
   if(active.current)return;active.current=true;cancelled.current=false;setCancelRequested(false);setError(undefined);setStage("estimate");setScan({done:0,total:0});
   try{const p=await prepareBulkUpload(options,selected,()=>cancelled.current,(done,total)=>{if(mounted.current)setScan({done,total});});if(mounted.current){setPlan(p);setStage("ready");}}
   catch(e){if(mounted.current){setError(cancelled.current?undefined:safeBulkMessage(e));setStage("choose");}}
   finally{active.current=false;}
 };
 const upload=async()=>{
   if((!plan&&selected!==undefined)||active.current)return;active.current=true;cancelled.current=false;setCancelRequested(false);setError(undefined);setProgress(undefined);setStage("upload");
   try{const report=(p:BulkProgress)=>{if(mounted.current)setProgress(p);};const result=selected===undefined?await syncEntireLibrary(()=>cancelled.current,report):await uploadBulkLibrary(plan!,()=>cancelled.current,report);if(plan&&selected!==undefined)await rememberUpload(plan,"selected",result).catch(()=>{});if(mounted.current){setProgress(result);setStage("result");}}
   catch(e){if(mounted.current){setError(safeBulkMessage(e));setStage("result");}}
   finally{active.current=false;if(mounted.current)onFinished();}
 };
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><TouchableOpacity disabled={disabled} accessibilityRole="button" onPress={action} style={{minHeight:48,justifyContent:"center",paddingHorizontal:16,paddingVertical:12,borderRadius:10,backgroundColor:primary?colors.accent:colors.surfaceSecondary,opacity:disabled?0.5:1,alignItems:"center"}}><Text style={{color:primary?colors.onAccent:colors.text,fontWeight:"600",fontSize:15}}>{label}</Text></TouchableOpacity>;
 const formatBytes=(bytes:number)=>bytes>=1e9?(bytes/1e9).toFixed(2)+" GB":bytes>=1e6?(bytes/1e6).toFixed(1)+" MB":bytes===0?"0 B":(bytes/1000).toFixed(1)+" KB";
 const entire=selected===undefined;
 const busy=stage==="estimate"||stage==="upload";
 const outcome=stage==="result"&&progress&&!error?bulkOutcome(progress):undefined;
 const success=outcome==="success";
 const tone=success?colors.success:stage==="result"?(error||outcome==="stopped"?colors.danger:colors.warning):colors.accent;
 const heading=stage==="result"?(success?(entire?"Sync complete":"Upload complete"):outcome==="cancelled"?(entire?"Sync cancelled":"Upload cancelled"):outcome==="attention"?"Completed with items to review":entire?"Sync interrupted":"Upload interrupted"):stage==="upload"?(entire?"Synchronizing library":"Uploading to Google Drive"):stage==="estimate"?"Preparing upload":stage==="ready"?"Review upload":"Choose what to upload";
 const pct=stage==="estimate"?(scan.total?Math.round(scan.done/scan.total*100):0):progress?(progress.total?Math.round(progress.done/progress.total*100):100):0;
 const meter=(value:number)=><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:value}} style={{height:9,borderRadius:8,backgroundColor:colors.trackInactive,overflow:"hidden"}}><View style={{height:9,backgroundColor:tone,width:`${value}%`,borderRadius:8}}/></View>;
 const stat=(label:string,value:string|number,color=colors.text)=><View style={{flexGrow:1,flexBasis:100,minWidth:92,backgroundColor:colors.surfaceSecondary,borderRadius:10,padding:12,gap:4}}><Text style={{fontSize:22,fontWeight:"700",color,fontVariant:["tabular-nums"]}}>{value}</Text><Text style={{fontSize:12,color:colors.secondaryText}}>{label}</Text></View>;
 return <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
   <View style={{flex:1,backgroundColor:colors.overlay,alignItems:"center",justifyContent:"center",paddingHorizontal:20,paddingTop:Math.max(20,insets.top),paddingBottom:Math.max(20,insets.bottom)}}>
    <View style={{width:"100%",maxWidth:580,maxHeight:"94%",borderRadius:20,backgroundColor:colors.elevated,borderWidth:1,borderColor:colors.border,padding:20,gap:16}}>
     <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
       <View style={{width:44,height:44,borderRadius:12,backgroundColor:colors.surfaceSecondary,alignItems:"center",justifyContent:"center"}}><Ionicons name={entire?"sync-outline":"cloud-upload-outline"} size={25} color={colors.accent}/></View>
       <View style={{flex:1,gap:3}}><Text style={{fontSize:19,fontWeight:"700",color:colors.text}}>{selected===undefined?"Sync Library":"Sync selected scores"}</Text><Text style={{fontSize:13,color:colors.secondaryText}}>{entire?"Google Drive · Bidirectional sync":"Google Drive · Manual upload"}</Text></View>
       {!busy&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{padding:8}}><Ionicons name="close" size={24} color={colors.secondaryText}/></TouchableOpacity>}
     </View>
     <View style={{height:1,backgroundColor:colors.separator}}/>
     <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:16}}>
      {stage==="choose"&&<>
       <Text style={{fontSize:17,fontWeight:"600",color:colors.text}}>{heading}</Text>
       <Text style={{color:colors.secondaryText,lineHeight:20}}>Publish local data to your Google Drive. Competing changes are preserved; no remote files are deleted.</Text>
       <View style={{backgroundColor:colors.surface,borderRadius:12,paddingHorizontal:12}}>
        <View style={{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:14}}><Ionicons name="checkmark-circle" size={23} color={colors.accent}/><View style={{flex:1,gap:3}}><Text style={{color:colors.text,fontWeight:"500"}}>Scores, PDFs, metadata & favourites</Text><Text style={{color:colors.secondaryText,fontSize:12}}>Always included</Text></View></View>
        {([{key:"annotations",label:"Annotations & layers",icon:"create-outline"},{key:"bookmarks",label:"Bookmarks",icon:"bookmark-outline"},{key:"labels",label:"Labels",icon:"pricetags-outline"},{key:"setlists",label:"Setlists & folder paths",icon:"list-outline"}] as const).filter(x=>selected===undefined||x.key!=="setlists").map(x=>
         <TouchableOpacity key={x.key} accessibilityRole="checkbox" accessibilityState={{checked:options[x.key]}} onPress={()=>setOptions(p=>({...p,[x.key]:!p[x.key]}))} style={{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:14,borderTopWidth:1,borderTopColor:colors.separator}}><Ionicons name={x.icon} size={21} color={colors.secondaryText}/><Text style={{flex:1,color:colors.text}}>{x.label}</Text><Ionicons name={options[x.key]?"checkbox-outline":"square-outline"} size={23} color={options[x.key]?colors.accent:colors.secondaryText}/></TouchableOpacity>)}
       </View>
      </>}
      {stage==="estimate"&&<>
        <View style={{flexDirection:"row",alignItems:"center",gap:10}}><ActivityIndicator color={colors.accent}/><Text style={{flex:1,fontSize:17,fontWeight:"600",color:colors.text}}>{heading}</Text><Text style={{fontWeight:"600",color:colors.accent,fontVariant:["tabular-nums"]}}>{pct}%</Text></View>
        {meter(pct)}<Text style={{color:colors.secondaryText}}>Checking local PDF fingerprints · {scan.done}/{scan.total||"…"}</Text>
      </>}
      {stage==="ready"&&plan&&<>
       <Text style={{fontSize:17,fontWeight:"600",color:colors.text}}>{heading}</Text>
       <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{stat("Scores",plan.scores.length)}{stat("Setlists",plan.setlists.length)}{stat("Items to check",makeBulkTasks(plan).length)}</View>
       <View style={{backgroundColor:colors.surfaceSecondary,borderRadius:12,padding:14,gap:5}}>
        <Text style={{color:colors.secondaryText,fontSize:13}}>Estimated PDF upload</Text><Text style={{fontSize:26,fontWeight:"700",color:colors.text}}>Up to {formatBytes(plan.estimatedPdfBytes)}</Text><Text style={{color:colors.secondaryText}}>{plan.pdfCandidates} new or changed score references</Text>
       </View>
       <Text style={{color:colors.secondaryText,fontSize:13,lineHeight:19}}>Based on local files and cached revisions. Shared PDF content may reduce actual transfer size. Metadata and annotations add variable data.</Text>
       {plan.unreadable>0&&<Text style={{color:colors.warning}}>{plan.unreadable} local PDF(s) could not be inspected and may require attention.</Text>}
      </>}
      {(stage==="upload"||stage==="result")&&<>
       <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
        {stage==="upload"?<ActivityIndicator color={colors.accent}/>:<Ionicons name={success?"checkmark-circle":outcome==="cancelled"?"pause-circle-outline":"alert-circle-outline"} size={36} color={tone}/>}
        <View style={{flex:1,gap:4}}><Text accessibilityRole="header" style={{fontSize:19,fontWeight:"700",color:colors.text}}>{heading}</Text><Text style={{color:colors.secondaryText,fontSize:13}}>{stage==="upload"?"Keep AriaScore open until the transfer finishes.":success?"All requested items were checked successfully.":outcome==="attention"?"Some items need review before they can be synchronized.":"Completed transfers are retained."}</Text></View>
       </View>
       {progress?<><View style={{flexDirection:"row",alignItems:"baseline",justifyContent:"space-between",gap:12}}><Text style={{fontSize:30,fontWeight:"700",color:tone,fontVariant:["tabular-nums"]}}>{pct}%</Text><Text style={{color:colors.secondaryText,fontVariant:["tabular-nums"]}}>{progress.done} of {progress.total} checked</Text></View>{meter(pct)}
        {stage==="upload"&&<View style={{backgroundColor:colors.surfaceSecondary,borderRadius:10,padding:12,gap:5}}><Text style={{color:colors.secondaryText,fontSize:12}}>Current item</Text><Text numberOfLines={2} style={{color:colors.text,fontWeight:"500"}}>{progress.current}</Text></View>}
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{stat(entire?"Changed":"Published",progress.published,colors.success)}{stat(entire?"Unchanged":"No upload needed",progress.unchanged)}{stat("Skipped",progress.skipped,progress.skipped?colors.warning:colors.text)}</View>
        {progress.issues.length>0&&<View style={{backgroundColor:colors.surfaceSecondary,borderRadius:10,padding:12,gap:8}}><Text style={{color:colors.warning,fontWeight:"600"}}>Items requiring attention</Text>{progress.issues.slice(0,15).map((issue,i)=><Text key={i} style={{color:colors.secondaryText,fontSize:13,lineHeight:18}}>{issue}</Text>)}{progress.issues.length>15&&<Text style={{color:colors.secondaryText}}>Additional issues: {progress.issues.length-15}</Text>}</View>}
       </>:stage==="upload"?<Text style={{color:colors.secondaryText}}>Checking authorization, storage and pending transfers…</Text>:null}
       {stage==="result"&&!success&&<Text style={{color:colors.secondaryText,fontSize:13,lineHeight:19}}>Retry after reviewing any issues. Completed transfers and queued revisions are retained.</Text>}
      </>}
      {error&&<View style={{backgroundColor:colors.dangerBackground,borderRadius:10,padding:12}}><Text accessibilityRole="alert" style={{color:colors.danger}}>{error}</Text></View>}
     </ScrollView>
     <View style={{gap:8}}>
       {stage==="choose"&&button("Calculate upload estimate",()=>{void estimate();},true)}
       {stage==="ready"&&plan&&<>{button("Start upload",()=>{void upload();},true,makeBulkTasks(plan).length===0)}{button("Change options",()=>setStage("choose"))}</>}
       {stage==="result"&&<>{button("Done",onClose,true)}{!success&&button("Retry",()=>{void (entire?upload():estimate());})}</>}
       {busy&&button(cancelRequested?"Cancelling after current item…":stage==="estimate"?"Cancel estimate":entire?"Cancel sync":"Cancel upload",requestCancel,false,cancelRequested)}
     </View>
    </View>
   </View>
 </Modal>;
}
