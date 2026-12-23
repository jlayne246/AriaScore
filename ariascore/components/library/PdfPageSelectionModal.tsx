import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Image, Modal, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { File, Paths } from "expo-file-system";
import * as FS from "expo-file-system/legacy";
import Renderer from "../../native/AriaScorePdfRenderer";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { extractPdfPages, formatPageSelection, parsePageSelection } from "../../src/services/import/pdfPages";
import { importPdfFromUri } from "../../utils/fileUtils";

export type ImportedPdf={uri:string;originalFilename:string};

const Thumbnail=React.memo(function Thumbnail({uri,page,selected,onPress}:{uri:string;page:number;selected:boolean;onPress:()=>void}){
  const {colors}=useAppTheme();
  const [image,setImage]=useState<string>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    Renderer.renderPage({pdfPath:uri,page,width:180,height:240}).then(r=>{if(active)setImage(r.uri);}).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[uri,page]);
  return <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel={"Page "+page} accessibilityState={{checked:selected}} onPress={onPress}
    style={{flex:1,margin:4,borderRadius:10,borderWidth:2,borderColor:selected?colors.accent:colors.border,backgroundColor:selected?colors.selectedBackground:colors.surface,overflow:"hidden"}}>
    <View style={{height:132,justifyContent:"center",alignItems:"center",backgroundColor:colors.surfaceSecondary}}>
      {image?<Image source={{uri:image}} resizeMode="contain" style={{height:"100%",width:"100%"}}/>:failed?<Ionicons name="document-outline" size={36} color={colors.secondaryText}/>:<ActivityIndicator color={colors.accent}/>}
    </View>
    <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",padding:8}}><Text style={{color:colors.text}}>Page {page}</Text>
      <Ionicons name={selected?"checkmark-circle":"ellipse-outline"} color={selected?colors.accent:colors.secondaryText} size={21}/></View>
  </TouchableOpacity>;
});

export default function PdfPageSelectionModal({file,onClose,onComplete}:{file:ImportedPdf;onClose:()=>void;onComplete:(f:ImportedPdf)=>void}){
  const {colors}=useAppTheme();
  const {width}=useWindowDimensions();
  const columns=width>=900?6:width>=600?4:3;
  const [total,setTotal]=useState<number|null>(null);
  const [all,setAll]=useState(true);
  const [range,setRange]=useState("");
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState("");
  const lock=useRef(false);
  useEffect(()=>{
    let active=true;
    Renderer.getPageCount(file.uri).then(n=>{if(active)setTotal(n);}).catch(()=>{if(active){setTotal(0);setFailure("Preview unavailable. You can still import the entire PDF.");}});
    return ()=>{active=false;};
  },[file.uri]);
  const selection=useMemo(()=>{
    try{return {pages:parsePageSelection(range,total??0),error:""};}
    catch(e){return {pages:[],error:(e as Error).message};}
  },[range,total]);
  const selected=useMemo(()=>new Set(selection.pages),[selection.pages]);
  const pageList=useMemo(()=>Array.from({length:total??0},(_,i)=>i+1),[total]);
  const toggle=(page:number)=>{
    if(all){setAll(false);setRange(String(page));return;}
    const next=new Set(selection.pages);
    if(next.has(page))next.delete(page);else next.add(page);
    setRange(formatPageSelection([...next]));
  };
  const release=async(remove:boolean)=>{
    await Renderer.clearDocumentCache(file.uri).catch(()=>{});
    if(remove)await FS.deleteAsync(file.uri,{idempotent:true}).catch(()=>{});
  };
  const cancel=async()=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);await release(true);onClose();
  };
  const confirm=async()=>{
    if(lock.current||(!all&&(!selected.size||selection.error)))return;
    lock.current=true;setBusy(true);setFailure("");
    let temporary:File|undefined;
    try{
      if(all||selected.size===total){await release(false);onComplete(file);return;}
      const source=await new File(file.uri).bytes();
      const result=await extractPdfPages(source,selection.pages);
      temporary=new File(Paths.cache,"excerpt-"+Date.now()+"-"+Math.random().toString(36).slice(2)+".pdf");
      temporary.create();temporary.write(result);
      const imported=await importPdfFromUri(temporary.uri,file.originalFilename);
      await release(true);
      onComplete(imported);
    }catch(e){setFailure("Unable to extract pages. "+(e instanceof Error?e.message:"Try again."));}
    finally{if(temporary)await FS.deleteAsync(temporary.uri,{idempotent:true}).catch(()=>{});lock.current=false;setBusy(false);}
  };
  const count=all?total:selected.size;
  return <Modal visible animationType="slide" onRequestClose={()=>void cancel()}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:12,padding:16}}>
        <TouchableOpacity disabled={busy} accessibilityLabel="Cancel import" onPress={()=>void cancel()}><Ionicons name="close" size={26} color={colors.text}/></TouchableOpacity>
        <View style={{flex:1}}><Text style={{color:colors.text,fontWeight:"700",fontSize:21}}>Select pages</Text><Text numberOfLines={1} style={{color:colors.secondaryText}}>{file.originalFilename}{total? " · "+total+" pages":""}</Text></View>
      </View>
      <View style={{paddingHorizontal:16,gap:10,paddingBottom:8}}>
        <View style={{flexDirection:"row",gap:8}}>
          {[true,false].map(option=><TouchableOpacity key={String(option)} disabled={busy||(!option&&!total)} accessibilityRole="radio" accessibilityState={{checked:all===option}} onPress={()=>setAll(option)} style={{flex:1,padding:12,borderWidth:1,borderRadius:10,borderColor:all===option?colors.accent:colors.border,backgroundColor:all===option?colors.selectedBackground:colors.surface}}><Text style={{textAlign:"center",color:all===option?colors.accent:colors.text,fontWeight:"600"}}>{option?"All pages":"Selected pages"}</Text></TouchableOpacity>)}
        </View>
        {!all&&<><TextInput editable={!busy} value={range} onChangeText={setRange} placeholder="e.g. 2, 5–8, 12" placeholderTextColor={colors.tertiaryText} style={{borderWidth:1,borderRadius:10,borderColor:selection.error?colors.warning:colors.border,color:colors.text,padding:12,fontSize:16}}/>
        <Text style={{color:selection.error?colors.warning:colors.secondaryText}}>{selection.error||"Tap thumbnails or enter numbers and ranges."}</Text></>}
        {!!failure&&<Text accessibilityRole="alert" style={{color:colors.warning}}>{failure}</Text>}
      </View>
      {total===null?<View style={{flex:1,justifyContent:"center"}}><ActivityIndicator color={colors.accent}/></View>:
      <FlatList key={columns} data={pageList} numColumns={columns} keyExtractor={String} extraData={{all,range}} keyboardShouldPersistTaps="handled" initialNumToRender={columns*2} maxToRenderPerBatch={columns*2} windowSize={5} contentContainerStyle={{padding:12}} renderItem={({item})=><Thumbnail uri={file.uri} page={item} selected={all||selected.has(item)} onPress={()=>{if(!busy)toggle(item);}}/>}/>}
      <View style={{padding:16,borderTopWidth:1,borderColor:colors.border}}>
        <TouchableOpacity disabled={busy||total===null||(!all&&(!selected.size||!!selection.error))} onPress={()=>void confirm()} style={{backgroundColor:colors.accent,borderRadius:12,padding:14,alignItems:"center",opacity:busy||total===null||(!all&&(!selected.size||!!selection.error))?0.5:1}}>
          {busy?<ActivityIndicator color={colors.onAccent}/>:<Text style={{color:colors.onAccent,fontWeight:"700",fontSize:16}}>{count?"Import "+count+(count===1?" page":" pages"):"Import PDF"}</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  </Modal>;
}
