import React, { useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import type { SetlistEntryWithMusic } from "../../types";
import { exportSetlistPdf } from "../../src/services/export/setlistExport";
import { setlistExportFilename } from "../../src/services/export/scoreExportFilename";

export default function SetlistPdfExportModal({title, entries, onClose}: {title:string; entries:SetlistEntryWithMusic[]; onClose:()=>void}) {
  const {colors}=useAppTheme();
  const {width,height}=useWindowDimensions();
  const [annotated,setAnnotated]=useState(false);
  const [container,setContainer]=useState<"pdf"|"zip">("pdf");
  const [stage,setStage]=useState<"format"|"container"|"destination"|"complete">("format");
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState(0);
  const [error,setError]=useState("");
  const lock=useRef(false);
  const close=()=>{if(!lock.current) onClose();};
  const back=()=>{if(lock.current)return;if(stage==="destination")setStage("container");else if(stage==="container")setStage("format");else close();};
  const filename=setlistExportFilename(title,annotated,container);
  const run=async(destination:"save"|"share")=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setProgress(0);
    try {
      const result=await exportSetlistPdf(entries,title,annotated,destination,setProgress,container);
      if(result==="saved")setStage("complete");
      else if(result==="shared")onClose();
    } catch(e){setError(e instanceof Error?e.message:"Export failed.");}
    finally{lock.current=false;setBusy(false);}
  };
  const button=(label:string,icon:keyof typeof Ionicons.glyphMap,onPress:()=>void,primary=false,subtitle?:string)=>(
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={[styles.action,{backgroundColor:primary?colors.accent:colors.surfaceSecondary,opacity:busy?0.5:1}]}>
      <Ionicons name={icon} size={23} color={primary?colors.onAccent:colors.accent}/>
      <View style={{flex:1,gap:3}}><Text style={{color:primary?colors.onAccent:colors.text,fontWeight:"600"}}>{label}</Text>{subtitle&&<Text style={{fontSize:11,color:primary?colors.onAccent:colors.secondaryText}}>{subtitle}</Text>}</View>
      <Ionicons name="chevron-forward" size={16} color={primary?colors.onAccent:colors.tertiaryText}/>
    </Pressable>);
  const summary=<View style={[styles.action,{backgroundColor:colors.surfaceSecondary}]}>
    <Ionicons name="document-text-outline" size={26} color={colors.accent}/>
    <View style={{flex:1,gap:4}}><Text style={{color:colors.text,fontWeight:"600"}}>{filename}</Text><Text style={{color:colors.secondaryText,fontSize:12}}>{container==="zip" ? (annotated?"ZIP · Annotated PDFs":"ZIP · PDFs") : (annotated?"Annotated PDF":"PDF")} · {entries.length} {entries.length===1?"entry":"entries"}</Text></View>
  </View>;
  return <Modal visible transparent animationType="fade" onRequestClose={back} supportedOrientations={["portrait","portrait-upside-down","landscape-left","landscape-right"]}>
    <View style={[styles.backdrop,{backgroundColor:colors.overlay}]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} disabled={busy} accessible={false}/>
      <View accessibilityViewIsModal style={[styles.panel,{backgroundColor:colors.elevated,width:Math.min(420,width-32),maxHeight:height-64}]}>
        <View style={[styles.header,{borderBottomColor:colors.separator}]}>
          {(stage==="destination"||stage==="container")?<Pressable accessibilityRole="button" onPress={back} disabled={busy} style={styles.headerButton} accessibilityLabel="Back"><Ionicons name="chevron-back" size={23} color={colors.accent}/></Pressable>:<View style={styles.headerButton}/>}
          <Text style={{flex:1,textAlign:"center",fontSize:18,fontWeight:"700",color:colors.text}}>{stage==="complete"?"Export Complete":stage==="destination"?(container==="zip"?"Export ZIP":"Export PDF"):stage==="container"?"Output Format":"Export Setlist"}</Text>
          <Pressable accessibilityRole="button" onPress={close} disabled={busy} style={styles.headerButton} accessibilityLabel="Close export"><Ionicons name="close" size={23} color={colors.accent}/></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {stage==="format"?<>
            <Text style={{textAlign:"center",fontSize:17,fontWeight:"700",color:colors.text}}>{title}</Text>
            <Text style={{textAlign:"center",fontSize:12,color:colors.secondaryText}}>{entries.length} {entries.length===1?"entry":"entries"}</Text>
            {button("PDF","document-text-outline",()=>{setAnnotated(false);setError("");setStage("container");},false,"Original scores and excerpts")}
            {button("Annotated PDF","create-outline",()=>{setAnnotated(true);setError("");setStage("container");},false,"Include saved annotations and page links")}
            <Text style={{color:colors.secondaryText,fontSize:12,lineHeight:18}}>Original page dimensions and excerpt boundaries are preserved.</Text>
          </>:stage==="container"?<>
            <Text style={{textAlign:"center",fontSize:17,fontWeight:"700",color:colors.text}}>{annotated?"Annotated PDF":"PDF"}</Text>
            {button("Combined PDF","document-text-outline",()=>{setContainer("pdf");setStage("destination");},false,"All entries in one document")}
            {button("ZIP archive","archive-outline",()=>{setContainer("zip");setStage("destination");},false,"Separate numbered PDFs for each entry")}
          </>:stage==="destination"?<>
            {summary}
            <Text style={{fontSize:10,fontWeight:"700",letterSpacing:0.7,color:colors.secondaryText}}>EXPORT OPTIONS</Text>
            {Platform.OS==="android"&&button("Save to folder","folder-open-outline",()=>void run("save"),true,"Choose a location on your device")}
            {button(container==="zip"?"Share ZIP":"Share PDF","share-outline",()=>void run("share"),Platform.OS!=="android","Send or open in another app")}
            {busy&&<View style={{alignItems:"center",gap:8,padding:8}}><ActivityIndicator color={colors.accent}/><Text style={{color:colors.secondaryText}}>{progress<entries.length?(container==="zip"?"Preparing archive · ":"Preparing PDF · ")+progress+"/"+entries.length+" entries":"Finishing export…"}</Text></View>}
            {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger}}>{error}</Text>}
          </>:<>
            <View style={{alignItems:"center",gap:10,padding:10}}><Ionicons name="checkmark-circle" size={48} color={colors.success}/><Text style={{fontSize:18,fontWeight:"700",color:colors.text}}>Export successful</Text><Text style={{textAlign:"center",color:colors.secondaryText}}>Your setlist {container==="zip"?"ZIP archive":"PDF"} has been saved to the selected folder.</Text></View>
            {summary}
            <Pressable accessibilityRole="button" onPress={close} style={{minHeight:44,borderRadius:8,alignItems:"center",justifyContent:"center",backgroundColor:colors.accent}}><Text style={{fontWeight:"600",color:colors.onAccent}}>Done</Text></Pressable>
          </>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
const styles=StyleSheet.create({
  backdrop:{flex:1,alignItems:"center",justifyContent:"center",padding:16},
  panel:{borderRadius:14,overflow:"hidden",elevation:10},
  header:{flexDirection:"row",alignItems:"center",padding:6,borderBottomWidth:StyleSheet.hairlineWidth},
  headerButton:{width:44,height:44,alignItems:"center",justifyContent:"center"},
  content:{padding:14,gap:12},
  action:{minHeight:54,borderRadius:9,flexDirection:"row",alignItems:"center",padding:12,gap:10},
});
