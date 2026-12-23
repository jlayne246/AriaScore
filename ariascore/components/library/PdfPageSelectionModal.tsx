import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Image, Modal, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Renderer from "../../native/AriaScorePdfRenderer";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { formatPageSelection, parsePageSelection } from "../../src/services/import/pdfPages";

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
    style={{borderRadius:10,borderWidth:2,borderColor:selected?colors.accent:colors.border,backgroundColor:selected?colors.selectedBackground:colors.surface,overflow:"hidden"}}>
    <View style={{height:132,justifyContent:"center",alignItems:"center",backgroundColor:colors.surfaceSecondary}}>
      {image?<Image source={{uri:image}} resizeMode="contain" style={{height:"100%",width:"100%"}}/>:failed?<Ionicons name="document-outline" size={36} color={colors.secondaryText}/>:<ActivityIndicator color={colors.accent}/>}
    </View>
    <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",paddingHorizontal:8,height:40,gap:4}}><Text numberOfLines={1} style={{color:colors.text,flexShrink:1}}>Page {page}</Text>
      <Ionicons name={selected?"checkmark-circle":"ellipse-outline"} color={selected?colors.accent:colors.secondaryText} size={21}/></View>
  </TouchableOpacity>;
});

// The modal edits a page selection only. It never copies or deletes a PDF.
export default function PdfPageSelectionModal({file,initialSelection,onClose,onApply,rangeOnly=false}:{file:ImportedPdf;initialSelection:number[]|null;onClose:()=>void;onApply:(pages:number[]|null)=>void;rangeOnly?:boolean}){
  const {colors}=useAppTheme();
  const {width}=useWindowDimensions();
  const columns=width>=900?6:width>=600?4:3;
  const [total,setTotal]=useState<number|null>(null);
  const [all,setAll]=useState(!rangeOnly&&initialSelection===null);
  const [anchor,setAnchor]=useState<number|null>(null);
  const [range,setRange]=useState(()=>formatPageSelection(initialSelection??[]));
  const [failure,setFailure]=useState("");
  useEffect(()=>{
    let active=true;
    Renderer.getPageCount(file.uri).then(n=>{if(active)setTotal(n);}).catch(()=>{if(active){setTotal(0);setFailure(rangeOnly?"Preview unavailable. Return to enter the page numbers manually.":"Preview unavailable. You can still import the entire PDF.");}});
    return ()=>{active=false;};
  },[file.uri,rangeOnly]);
  const selection=useMemo(()=>{
    try{const pages=parsePageSelection(range,total??0);if(rangeOnly&&pages.length&&pages[pages.length-1]-pages[0]+1!==pages.length)return {pages,error:"Select a single continuous page range."};return {pages,error:""};}
    catch(e){return {pages:[],error:(e as Error).message};}
  },[range,total,rangeOnly]);
  const selected=useMemo(()=>new Set(selection.pages),[selection.pages]);
  const pageList=useMemo(()=>Array.from({length:total??0},(_,i)=>i+1),[total]);
  const toggle=(page:number)=>{
    if(rangeOnly){if(anchor===null){setRange(String(page));setAnchor(page);}else{setRange(String(Math.min(anchor,page))+(anchor===page?'':'–'+Math.max(anchor,page)));setAnchor(null);}return;}
    if(all){setAll(false);setRange(formatPageSelection(pageList.filter(p=>p!==page)));return;}
    const next=new Set(selection.pages);
    if(next.has(page))next.delete(page);else next.add(page);
    if(next.size===total){
      setAll(true);
      setRange("");
    }else{
      setRange(formatPageSelection([...next]));
    }
  };
  const confirm=()=>{
    if(total===null||(!all&&(!selected.size||selection.error)))return;
    if(rangeOnly){onApply(selection.pages);return;}
    onApply(all||selected.size===total?null:selection.pages);
  };
  const count=all?total:selected.size;
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:12,padding:16}}>
        <TouchableOpacity accessibilityLabel="Cancel page selection" onPress={onClose}><Ionicons name="close" size={26} color={colors.text}/></TouchableOpacity>
        <View style={{flex:1}}><Text style={{color:colors.text,fontWeight:"700",fontSize:21}}>{rangeOnly?"Select section pages":"Select pages"}</Text><Text numberOfLines={1} style={{color:colors.secondaryText}}>{file.originalFilename}{total? " · "+total+" pages":""}</Text></View>
      </View>
      <View style={{paddingHorizontal:16,gap:10,paddingBottom:8}}>
        {!rangeOnly&&<TouchableOpacity
          disabled={!total}
          accessibilityRole="checkbox"
          accessibilityState={{checked:all,disabled:!total}}
          accessibilityLabel="All pages"
          onPress={()=>{
            setAll(value=>!value);
            setRange("");
          }}
          style={{alignSelf:"flex-start",flexDirection:"row",alignItems:"center",gap:8,paddingVertical:10,paddingHorizontal:14,borderWidth:1,borderRadius:10,borderColor:all?colors.accent:colors.border,backgroundColor:all?colors.selectedBackground:colors.surface,opacity:total?1:0.6}}>
          <Ionicons name={all?"checkmark-circle":"ellipse-outline"} size={21} color={all?colors.accent:colors.secondaryText}/>
          <Text style={{color:all?colors.accent:colors.text,fontWeight:"600"}}>All pages</Text>
        </TouchableOpacity>}
        {!all&&<><TextInput value={range} onChangeText={v=>{setRange(v);setAnchor(null);}} placeholder={rangeOnly?'e.g. 5–7':'e.g. 2, 5–8, 12'} placeholderTextColor={colors.tertiaryText} style={{borderWidth:1,borderRadius:10,borderColor:selection.error?colors.warning:colors.border,color:colors.text,padding:12,fontSize:16}}/>
        <Text style={{color:selection.error?colors.warning:colors.secondaryText}}>{selection.error||(rangeOnly?(anchor===null?"Tap the first page, then the last page. For a single page, tap it and confirm.":"Now tap the final page."):"Tap thumbnails or enter numbers and ranges.")}</Text></>}
        {!!failure&&<Text accessibilityRole="alert" style={{color:colors.warning}}>{failure}</Text>}
      </View>
      {total===null?<View style={{flex:1,justifyContent:"center"}}><ActivityIndicator color={colors.accent}/></View>:
      <FlatList key={columns} data={pageList} numColumns={columns} keyExtractor={String} extraData={{all,range}} keyboardShouldPersistTaps="handled" initialNumToRender={columns*2} maxToRenderPerBatch={columns*2} windowSize={5} contentContainerStyle={{padding:12}} columnWrapperStyle={{justifyContent:"flex-start"}} renderItem={({item})=><View style={{width:`${100/columns}%`,flexGrow:0,flexShrink:0,padding:4}}><Thumbnail uri={file.uri} page={item} selected={all||selected.has(item)} onPress={()=>toggle(item)}/></View>}/>}
      <View style={{padding:16,borderTopWidth:1,borderColor:colors.border}}>
        <TouchableOpacity disabled={total===null||(!all&&(!selected.size||!!selection.error))} onPress={confirm} style={{backgroundColor:colors.accent,borderRadius:12,padding:14,alignItems:"center",opacity:total===null||(!all&&(!selected.size||!!selection.error))?0.5:1}}>
          <Text style={{color:colors.onAccent,fontWeight:"700",fontSize:16}}>{all?"Use all pages":"Use "+count+(count===1?" page":" pages")}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  </Modal>;
}
