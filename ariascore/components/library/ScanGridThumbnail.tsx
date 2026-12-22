import React,{useEffect,useState} from "react";
import {ActivityIndicator,Text,View} from "react-native";
import {Image} from "expo-image";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {enqueueScanThumbnail,thumbnailFilter,type ScanThumbnailResult} from "../../src/services/scanning/scanThumbnail";
import type {ScanPage} from "../../src/services/scanning/scanPdf";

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
      if(cache.size>(maxEdge>480?2:48))cache.delete(cache.keys().next().value!);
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
  return <Image source={{uri}} recyclingKey={key} cachePolicy="none" contentFit="contain" transition={0}
    style={{width:rotated?height:width,height:rotated?width:height,transform:[{rotate:rotation+"deg"}]}} accessibilityLabel={page.crop?"Cropped page preview":processed?"Filtered page thumbnail":"Original page thumbnail"}/>;
}
