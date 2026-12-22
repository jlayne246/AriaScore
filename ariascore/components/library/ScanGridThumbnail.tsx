import React,{useEffect,useState} from "react";
import {ActivityIndicator,Text,View} from "react-native";
import {Image} from "expo-image";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {enqueueScanThumbnail,thumbnailFilter,type ScanThumbnailResult} from "../../src/services/scanning/scanThumbnail";
import type {ScanPage} from "../../src/services/scanning/scanPdf";

export type ThumbnailCache=Map<string,ScanThumbnailResult>;
export default function ScanGridThumbnail({page,width,height,cache}:{page:ScanPage;width:number;height:number;cache:ThumbnailCache}) {
  const {colors}=useAppTheme();
  const {filter,strength,processed}=thumbnailFilter(page.filter,page.intensity);
  const key=JSON.stringify([page.uri,filter,strength]);
  const [result,setResult]=useState<{key:string;image?:ScanThumbnailResult;error?:boolean}>();
  const current=result?.key===key?result:undefined;
  const cached=processed?cache.get(key):undefined;
  const preview=cached??current?.image;
  useEffect(()=>{
    if(!processed||cache.has(key))return;
    let cancelled=false;
    enqueueScanThumbnail(page.uri,filter,strength,()=>cancelled).then(image=>{
      if(cancelled||!image)return;
      cache.set(key,image);
      // Bound retained encoded images, even when a user reviews a large batch.
      if(cache.size>48)cache.delete(cache.keys().next().value!);
      setResult({key,image});
    }).catch(()=>{if(!cancelled)setResult({key,error:true});});
    return ()=>{cancelled=true;};
  },[page.uri,filter,strength,key,processed,cache]);
  const uri=processed?preview?.uri:page.uri;
  const rotation=(page.rotation+(processed?preview?.rotation??0:0))%360;
  const rotated=rotation%180!==0;
  if(!uri)return <View style={{width,height,alignItems:"center",justifyContent:"center",padding:6,backgroundColor:colors.surfaceSecondary}}>
    {current?.error?<Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>Preview unavailable</Text>:<ActivityIndicator color={colors.accent}/>}
  </View>;
  return <Image source={{uri}} recyclingKey={key} cachePolicy="none" contentFit="contain" transition={0}
    style={{width:rotated?height:width,height:rotated?width:height,transform:[{rotate:rotation+"deg"}]}} accessibilityLabel={processed?"Filtered page thumbnail":"Original page thumbnail"}/>;
}
