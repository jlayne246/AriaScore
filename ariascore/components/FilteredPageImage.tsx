import React, { useEffect, useState } from "react";
import { Image as ExpoImage } from "expo-image";
import { ActivityIndicator, Text, View, StyleSheet } from "react-native";
import { Canvas, ColorMatrix, Image as SkiaImage, Skia, type SkImage } from "@shopify/react-native-skia";
import { File } from "expo-file-system";
import { neutralizeJpegOrientation, pageRotation } from "../src/services/scanning/scanImage";

// Decode once per source, even when switching between original and filters.
export default function FilteredPageImage({ uri, width, height, matrix, scan = false, paper = "#ffffff", scanOriginal = false }: {
  uri: string; width: number; height: number; matrix: number[]; scan?: boolean; paper?: string; scanOriginal?: boolean;
}) {
  const [result,setResult] = useState<{uri:string; image?: SkImage; rotation?: number; error?: string}>();
  useEffect(()=>{
    let cancelled = false;
    void (async()=>{
      let data;
      try {
        const bytes = await new File(uri.startsWith("/")?"file://"+uri:uri).bytes();
        if (cancelled) return;
        const rotation = scan ? pageRotation(neutralizeJpegOrientation(bytes),0) : 0;
        data = Skia.Data.fromBytes(bytes);
        const image = Skia.Image.MakeImageFromEncoded(data);
        if (!image) throw new Error("Unable to decode image");
        if(scan && image.width()*image.height()>20_000_000) { image.dispose(); throw new Error("Image too large to filter. Choose Original."); }
        if(cancelled) image.dispose();
        else setResult({uri,image,rotation});
      } catch(e) {
        if(!cancelled) setResult({uri,error:e instanceof Error?e.message:"Unable to load filter"});
      } finally { data?.dispose(); }
    })();
    return ()=>{cancelled=true;};
  },[uri,scan]);
  const current = result?.uri===uri ? result : undefined;
  const rotated = (current?.rotation ?? 0)%180!==0;
  const w = Math.max(1, rotated?height:width), h = Math.max(1,rotated?width:height);
  return <View style={{width,height,alignItems:"center",justifyContent:"center",backgroundColor:paper,overflow:"hidden"}}>
    {current?.image ? <Canvas style={{width:w,height:h,transform:[{rotate:(current.rotation??0)+"deg"}]}}>
      <SkiaImage image={current.image} x={0} y={0} width={w} height={h} fit={scan?"contain":"fill"}>
        <ColorMatrix matrix={matrix}/>
      </SkiaImage>
    </Canvas> : current?.error && (!scan || scanOriginal) ? <>
      <ExpoImage source={{uri}} contentFit={scan?"contain":"fill"} transition={0} style={StyleSheet.absoluteFill}/>
      {!scan && <Text style={{position:"absolute",bottom:4,right:4,backgroundColor:"#222",color:"white",padding:4,fontSize:11}}>Filter unavailable</Text>}
    </> : <View style={[StyleSheet.absoluteFill,{justifyContent:"center",alignItems:"center",padding:12}]}>
      {current?.error ? <Text style={{color:paper==="#000000"?"white":"#333",textAlign:"center"}}>{current.error}</Text> : <ActivityIndicator color={paper==="#000000"?"white":"#777"}/>}
    </View>}
  </View>;
}
