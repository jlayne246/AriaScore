import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Image, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as FS from "expo-file-system/legacy";
import { Camera, useCameraDevice, useCameraPermission, usePhotoOutput } from "react-native-vision-camera";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { createScannedScore, inspectScanPage, MAX_SCAN_BYTES, MAX_SCAN_PAGES, type ScanPage } from "../../src/services/scanning/scanPdf";

type Result = {uri:string; originalFilename:string};
type Props = {initialMode:"camera"|"photos"; onClose:()=>void; onComplete:(result:Result)=>void};
const removeTemp=(uri:string)=>FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});
const report=(e:unknown)=>Alert.alert("Scan music",e instanceof Error?e.message:"Unable to complete this action.");

function Capture({onPhoto,onDone,enabled}:{onPhoto:(uri:string)=>Promise<void>;onDone:()=>void;enabled:boolean}) {
  const device=useCameraDevice("back");
  const permission=useCameraPermission();
  const photoOutput=usePhotoOutput({containerFormat:"jpeg",quality:0.9,qualityPrioritization:"quality"});
  const [active,setActive]=useState(AppState.currentState==="active");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  useEffect(()=>{const s=AppState.addEventListener("change",state=>setActive(state==="active"));return ()=>s.remove();},[]);
  async function capture() {
    if(lock.current || !enabled || !active) return;
    lock.current=true;setBusy(true);
    try {
      const photo=await photoOutput.capturePhotoToFile({flashMode:"off"},{});
      const uri=photo.filePath.startsWith("file://")?photo.filePath:"file://"+photo.filePath;
      try {await onPhoto(uri);} catch(e){await removeTemp(uri);throw e;}
    } catch(e){report(e);} finally{lock.current=false;setBusy(false);}
  }
  return <View style={{flex:1,backgroundColor:"#111"}}>
    {permission.hasPermission&&device?<View style={{flex:1}}>
      <Camera style={StyleSheet.absoluteFill} device={device} isActive={active} outputs={[photoOutput]} onError={report}/>
      <View pointerEvents="none" style={{position:"absolute",top:"8%",bottom:"8%",left:"8%",right:"8%",borderWidth:2,borderColor:"#fff",borderRadius:8}}/>
    </View>:<View style={{flex:1,justifyContent:"center",padding:24,gap:12}}>
      <Text style={{color:"white",textAlign:"center"}}>{!permission.hasPermission?"Allow camera access to photograph music. If previously denied, enable Camera in Android settings.":"Rear camera unavailable."}</Text>
      {permission.canRequestPermission&&<TouchableOpacity onPress={()=>void permission.requestPermission().catch(report)}><Text style={{color:"#8acbff",textAlign:"center"}}>Allow camera</Text></TouchableOpacity>}
    </View>}
    <Text style={{color:"white",textAlign:"center",padding:8}}>Keep the page flat and fully visible.</Text>
    <View style={{flexDirection:"row",justifyContent:"space-around",alignItems:"center",padding:20}}>
      <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={onDone}><Text style={{color:"white",fontSize:16}}>Review pages</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Capture page" disabled={busy||!enabled||!device||!permission.hasPermission||!active} onPress={()=>void capture()} style={{backgroundColor:"white",borderRadius:38,width:76,height:76,justifyContent:"center",alignItems:"center",opacity:busy||!enabled?0.5:1}}>
        {busy?<ActivityIndicator color="#111"/>:<Ionicons name="camera" size={32} color="#111"/>}
      </TouchableOpacity>
    </View>
  </View>;
}

export default function ScanScoreModal({initialMode,onClose,onComplete}:Props) {
  const {colors}=useAppTheme();
  const [camera,setCamera]=useState(initialMode==="camera");
  const [pages,setPages]=useState<ScanPage[]>([]);
  const pagesRef=useRef<ScanPage[]>([]);
  const owned=useRef(new Set<string>());
  const [title,setTitle]=useState("Scanned score");
  const [busy,setBusy]=useState("");
  const lock=useRef(false);
  const [preview,setPreview]=useState<ScanPage|null>(null);
  const update=(next:ScanPage[])=>{pagesRef.current=next;setPages(next);};
  useEffect(()=>()=>{for(const uri of owned.current)void removeTemp(uri);},[]);
  const add=async(uri:string)=>{
    const page=await inspectScanPage(uri);
    const next=[...pagesRef.current,page];
    if(next.length>MAX_SCAN_PAGES||next.reduce((n,p)=>n+p.size,0)>MAX_SCAN_BYTES)throw new Error("This experiment supports up to 15 pages and 45 MB per score.");
    update(next);
  };
  const capture=async(uri:string)=>{owned.current.add(uri);try{await add(uri);}catch(e){owned.current.delete(uri);throw e;}};
  const choose=async()=>{
    if(lock.current)return;lock.current=true;setBusy("Selecting photos…");
    try {
      const result=await DocumentPicker.getDocumentAsync({type:["image/jpeg","image/png"],multiple:true,copyToCacheDirectory:true});
      if(!result.canceled) {
        for(const asset of result.assets) {
          if(FS.cacheDirectory&&asset.uri.startsWith(FS.cacheDirectory))owned.current.add(asset.uri);
        }
        const candidates=await Promise.all(result.assets.map(asset=>inspectScanPage(asset.uri)));
        const next=[...pagesRef.current,...candidates];
        if(next.length>MAX_SCAN_PAGES||next.reduce((n,p)=>n+p.size,0)>MAX_SCAN_BYTES)throw new Error("Choose up to 15 pages and 45 MB per score.");
        update(next);
      }
    }catch(e){report(e);}finally{lock.current=false;setBusy("");}
  };

  const move=(i:number,delta:number)=>{
    const next=[...pagesRef.current];if(i+delta<0||i+delta>=next.length)return;
    [next[i],next[i+delta]]=[next[i+delta],next[i]];update(next);
  };
  const close=()=>{
    if(lock.current||camera)return;
    if(!pages.length){onClose();return;}
    Alert.alert("Discard scan?","Unsaved pages will be removed.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:onClose}]);
  };
  async function save(){
    if(lock.current||!pages.length)return;lock.current=true;setBusy("Preparing score…");
    try{const result=await createScannedScore(pages,title,setBusy);onComplete(result);}
    catch(e){report(e);}finally{lock.current=false;setBusy("");}
  }
  const action=(label:string,fn:()=>void,disabled=false)=><TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={fn} style={{padding:12,opacity:disabled?0.4:1,backgroundColor:colors.surfaceSecondary,borderRadius:9}}>
    <Text style={{color:colors.accent,fontWeight:"600",textAlign:"center"}}>{label}</Text>
  </TouchableOpacity>;
  return <Modal visible animationType="slide" onShow={()=>{if(initialMode==="photos"&&!pagesRef.current.length)void choose();}} onRequestClose={()=>{if(preview){setPreview(null);return;}if(camera)return;close();}}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:16,paddingVertical:10}}>
        <Text style={{color:colors.text,fontSize:22,fontWeight:"600"}}>Scan music</Text>
        <Text style={{color:colors.text}}>{pages.length}/{MAX_SCAN_PAGES} pages</Text>
        {!camera&&action("Cancel",close,!!busy)}
      </View>
      {camera?<Capture onPhoto={capture} onDone={()=>setCamera(false)} enabled={pages.length<MAX_SCAN_PAGES}/>:<>
        <ScrollView contentContainerStyle={{padding:16,gap:12}}>
          <Text style={{color:colors.text}}>Experimental • photograph or import pages to create a PDF. No automatic crop or perspective correction yet.</Text>
          <TextInput accessibilityLabel="Score title" editable={!busy} value={title} onChangeText={setTitle} placeholder="Score title" placeholderTextColor={colors.text} style={{backgroundColor:colors.surfaceSecondary,color:colors.text,borderRadius:10,padding:12,fontSize:17}}/>
          <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
            {action("Take photos",()=>setCamera(true),!!busy||pages.length>=MAX_SCAN_PAGES)}
            {action("Import photos",()=>void choose(),!!busy||pages.length>=MAX_SCAN_PAGES)}
          </View>
          {!pages.length&&<Text style={{color:colors.text,paddingVertical:20}}>Add your first page to begin.</Text>}
          {pages.map((page,i)=><View key={page.uri+"-"+i} style={{flexDirection:"row",alignItems:"center",gap:12,padding:10,backgroundColor:colors.surfaceSecondary,borderRadius:12}}>
            <TouchableOpacity accessibilityLabel={"Preview page "+(i+1)} disabled={!!busy} onPress={()=>setPreview(page)}>
              <View style={{width:100,height:130,backgroundColor:"white",overflow:"hidden",justifyContent:"center",alignItems:"center"}}>
                <Image source={{uri:page.uri}} resizeMode="contain" style={{width:92,height:120,transform:[{rotate:page.rotation+"deg"}]}}/>
              </View>
            </TouchableOpacity>
            <View style={{flex:1,gap:4}}><Text style={{color:colors.text,fontWeight:"600"}}>Page {i+1}</Text>
              <View style={{flexDirection:"row",flexWrap:"wrap"}}>
                {action("↑",()=>move(i,-1),!!busy||i===0)}
                {action("↓",()=>move(i,1),!!busy||i===pages.length-1)}
                {action("Rotate",()=>update(pagesRef.current.map((p,j)=>i===j?{...p,rotation:(p.rotation+90)%360}:p)),!!busy)}
                {action("Remove",()=>update(pagesRef.current.filter((_,j)=>j!==i)),!!busy)}
              </View>
            </View>
          </View>)}
        </ScrollView>
        <View style={{padding:16,gap:8}}>
          {!!busy&&<View style={{flexDirection:"row",gap:10,alignItems:"center"}}><ActivityIndicator color={colors.accent}/><Text style={{color:colors.text}}>{busy}</Text></View>}
          {action("Create PDF",()=>void save(),!!busy||!pages.length)}
        </View>
      </>}
      {preview&&<View style={[StyleSheet.absoluteFill,{backgroundColor:colors.background,padding:16,justifyContent:"center",gap:12}]}>
        <Image source={{uri:preview.uri}} resizeMode="contain" style={{flex:1,width:"100%",transform:[{rotate:preview.rotation+"deg"}]}}/>
        {action("Close preview",()=>setPreview(null))}
      </View>}
    </SafeAreaView>
  </Modal>;
}
