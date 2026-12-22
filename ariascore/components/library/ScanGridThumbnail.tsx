import React,{useEffect,useState} from "react";
import {ActivityIndicator,Text,View} from "react-native";
import {Image} from "expo-image";
import * as FS from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {enqueueScanThumbnail,thumbnailFilter,type ScanThumbnailResult} from "../../src/services/scanning/scanThumbnail";
import type {ScanPage} from "../../src/services/scanning/scanPdf";

// Native image loaders get a unique, immutable file for every processed image,
// rather than a reusable data-URI view. Delete it when that image unmounts.
function ProcessedPreview({data,identity,width,height,rotation,label}:{data:string;identity:string;width:number;height:number;rotation:number;label:string}) {
  const {colors}=useAppTheme();
  const [loaded,setLoaded]=useState<{identity:string;uri?:string;error?:boolean}>();
  useEffect(()=>{
    let cancelled=false;
    if(!FS.cacheDirectory){setLoaded({identity,error:true});return;}
    const uri=FS.cacheDirectory+"scan-preview-"+Crypto.randomUUID()+".jpg";
    const cleanup=()=>FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});
    void FS.writeAsStringAsync(uri,data.substring(data.indexOf(",")+1),{encoding:FS.EncodingType.Base64})
      .then(()=>{if(cancelled)void cleanup();else setLoaded({identity,uri});})
      .catch(()=>{if(!cancelled)setLoaded({identity,error:true});void cleanup();});
    return ()=>{cancelled=true;void cleanup();};
  },[data,identity]);
  const current=loaded?.identity===identity?loaded:undefined;
  if(!current?.uri)return <View style={{width,height,justifyContent:"center",alignItems:"center"}}>
    {current?.error?<Text style={{color:colors.secondaryText}}>Preview unavailable</Text>:<ActivityIndicator color={colors.accent}/>}
  </View>;
  const rotated=rotation%180!==0;
  return <Image key={current.uri} source={{uri:current.uri,cacheKey:current.uri}} recyclingKey={current.uri} cachePolicy="none" contentFit="contain" transition={0}
    style={{width:rotated?height:width,height:rotated?width:height,transform:[{rotate:rotation+"deg"}]}} accessibilityLabel={label}/>;
}
export type ThumbnailCache=Map<string,ScanThumbnailResult>;
export default function ScanGridThumbnail({page,width,height,cache,maxEdge=480}:{page:ScanPage;width:number;height:number;cache:ThumbnailCache;maxEdge?:number}) {
  const {colors}=useAppTheme();
  const {filter,strength,processed:filtered}=thumbnailFilter(page.filter,page.intensity);
  const processed=filtered||!!page.crop;
  const key=JSON.stringify([page.uri,filter,strength,page.crop,maxEdge]);
  const [result,setResult]=useState<{key:string;image?:ScanThumbnailResult;error?:boolean}>();
  const current=result?.key===key?result:undefined;
  const cached=processed?cache.get(key):undefined;
  const preview=cached??current?.image;
  useEffect(()=>{
    if(!processed||cache.has(key))return;
    let cancelled=false;
    const timer=setTimeout(()=>{enqueueScanThumbnail(page.uri,filter,strength,()=>cancelled,page.crop,maxEdge).then(image=>{
      if(cancelled||!image)return;
      cache.set(key,image);
      // Bound retained encoded images, even when a user reviews a large batch.
      if(cache.size>(maxEdge>480?3:48))cache.delete(cache.keys().next().value!);
      setResult({key,image});
    }).catch(()=>{if(!cancelled)setResult({key,error:true});});
    },maxEdge>480?130:0);
    return ()=>{cancelled=true;clearTimeout(timer);};
  },[page.uri,filter,strength,key,processed,cache,maxEdge]);
  const uri=processed?preview?.uri:page.uri;
  const rotation=(page.rotation+(processed?preview?.rotation??0:0))%360;
  const rotated=rotation%180!==0;
  if(!uri)return <View style={{width,height,alignItems:"center",justifyContent:"center",padding:6,backgroundColor:colors.surfaceSecondary}}>
    {current?.error?<Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>Preview unavailable</Text>:<ActivityIndicator color={colors.accent}/>}
  </View>;
  if(processed)return <ProcessedPreview key={key} data={uri} identity={key} width={width} height={height} rotation={rotation} label={page.crop?"Cropped page preview":"Filtered page preview"}/>;
  return <Image key={key} source={{uri,cacheKey:uri}} recyclingKey={key} cachePolicy="none" contentFit="contain" transition={0}
    style={{width:rotated?height:width,height:rotated?width:height,transform:[{rotate:rotation+"deg"}]}} accessibilityLabel={page.crop?"Cropped page preview":processed?"Filtered page thumbnail":"Original page thumbnail"}/>;
}
