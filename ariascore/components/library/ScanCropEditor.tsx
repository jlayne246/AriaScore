import React,{useEffect,useRef,useState} from "react";
import {ActivityIndicator,PanResponder,StyleSheet,Text,TouchableOpacity,View} from "react-native";
import {Image} from "expo-image";
import Svg,{Path,Polygon} from "react-native-svg";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {fullCrop,isFullCrop,rotatedCropQuad,moveRotatedCropCorner,uprightSize,type CropQuad,type CropPoint} from "../../src/services/scanning/cropGeometry";
import {scanCropImageSize,renderCropPreview} from "../../src/services/scanning/scanCropRenderer";
import {detectCapturedPage} from "../../src/services/scanning/scanPageDetection";
import type {ScanPage} from "../../src/services/scanning/scanPdf";

const HANDLE=44;
const labels=["Top left","Top right","Bottom right","Bottom left"];
function Corner({point,index,width,height,onMove}:{point:CropPoint;index:number;width:number;height:number;onMove:(i:number,p:CropPoint)=>void}) {
  const {colors}=useAppTheme();
  const current=useRef({point,width,height,onMove,index});
  current.current={point,width,height,onMove,index};
  const start=useRef(point);
  const responder=useRef(PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onMoveShouldSetPanResponder:()=>true,
    onPanResponderGrant:()=>{start.current=current.current.point;},
    onPanResponderMove:(_,g)=>{
      const c=current.current;
      c.onMove(c.index,{x:start.current.x+g.dx/c.width,y:start.current.y+g.dy/c.height});
    },
    onPanResponderTerminationRequest:()=>false,
  })).current;
  return <View accessible accessibilityRole="adjustable" accessibilityLabel={labels[index]+" crop corner"}
    accessibilityActions={[{name:"increment",label:"Move right"},{name:"decrement",label:"Move left"},{name:"up",label:"Move up"},{name:"down",label:"Move down"}]}
    onAccessibilityAction={e=>{
      const a=e.nativeEvent.actionName;
      onMove(index,{x:point.x+(a==="increment"?.01:a==="decrement"?-.01:0),y:point.y+(a==="up"?-.01:a==="down"?.01:0)});
    }}
    {...responder.panHandlers} style={{position:"absolute",left:point.x*width-HANDLE/2,top:point.y*height-HANDLE/2,width:HANDLE,height:HANDLE,alignItems:"center",justifyContent:"center"}}>
    <View pointerEvents="none" style={{width:24,height:24,borderWidth:3,borderColor:"#fff",borderRadius:12,backgroundColor:colors.accent,elevation:3}}/>
  </View>;
}

export default function ScanCropEditor({page,onCancel,onApply}:{page:ScanPage;onCancel:()=>void;onApply:(crop?:CropQuad)=>void}) {
  const {colors}=useAppTheme();
  const [quad,setQuad]=useState<CropQuad>(page.crop??fullCrop());
  const [viewport,setViewport]=useState({width:0,height:0});
  const [size,setSize]=useState<{width:number;height:number}>();
  const [error,setError]=useState("");
  const [checking,setChecking]=useState(false);
  const [detecting,setDetecting]=useState(false);
  const busy=checking||detecting;
  const [loaded,setLoaded]=useState(false);
  const active=useRef(true);
  useEffect(()=>{
    active.current=true;
    scanCropImageSize(page.uri).then(s=>{if(active.current)setSize(s);}).catch(e=>{if(active.current)setError(e instanceof Error?e.message:"Unable to open photograph.");});
    return ()=>{active.current=false;};
  },[page.uri]);
  const rotation=page.rotation;
  const displaySize=size?uprightSize(size.width,size.height,rotation):undefined;
  const ratio=displaySize?Math.min(Math.max(0,viewport.width-HANDLE-8)/displaySize.width,Math.max(0,viewport.height-HANDLE-8)/displaySize.height):0;
  const width=displaySize?displaySize.width*ratio:0,height=displaySize?displaySize.height*ratio:0;
  const imageWidth=size?size.width*ratio:0,imageHeight=size?size.height*ratio:0;
  const displayQuad=rotatedCropQuad(quad,rotation);
  const polygon=displayQuad.map(p=>`${p.x*width},${p.y*height}`).join(" ");
  const cutout=`M0 0 H${width} V${height} H0 Z M${polygon.replace(/ /g," L")} Z`;
  const move=(i:number,p:CropPoint)=>setQuad(q=>moveRotatedCropCorner(q,rotation,i,p));
  const autoCrop=async()=>{
    if(busy||!loaded)return;
    setDetecting(true);setError("");
    try{
      const found=await detectCapturedPage(page.uri);
      if(!active.current)return;
      if(found)setQuad(found);
      else setError("Could not find all four edges. Adjust the corners manually.");
    }catch{if(active.current)setError("Unable to detect edges. Adjust the corners manually.");}
    finally{if(active.current)setDetecting(false);}
  };
  const apply=async()=>{
    if(busy||!loaded)return;
    if(isFullCrop(quad)){onApply(undefined);return;}
    setChecking(true);setError("");
    try{
      // Verify the actual renderer before committing edits on this device.
      await renderCropPreview(page.uri,quad,"original",1,480);
      if(active.current)onApply(quad);
    }catch(e){if(active.current)setError(e instanceof Error?e.message:"Unable to correct perspective.");}
    finally{if(active.current)setChecking(false);}
  };
  return <View style={{flex:1,minHeight:0,backgroundColor:colors.background}}>
    <Text style={{color:colors.secondaryText,padding:12,textAlign:"center"}}>Drag the four corners to the edges of the sheet.</Text>
    <View onLayout={e=>setViewport(e.nativeEvent.layout)} style={{flex:1,minHeight:0,backgroundColor:colors.surfaceSecondary,alignItems:"center",justifyContent:"center"}}>
      {size&&width>0&&height>0?<View style={{width,height}}>
        <Image source={{uri:page.uri}} style={{position:"absolute",width:imageWidth,height:imageHeight,left:(width-imageWidth)/2,top:(height-imageHeight)/2,transform:[{rotate:rotation+"deg"}]}} contentFit="contain" cachePolicy="none" transition={0}
          onLoad={()=>setLoaded(true)} onError={()=>{setLoaded(false);setError("Unable to display this photograph.");}}/>
        {loaded&&<>
          <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}>
            <Path d={cutout} fill="rgba(0,0,0,0.55)" fillRule="evenodd"/>
            <Polygon points={polygon} fill="transparent" stroke="#fff" strokeWidth={3}/>
            <Polygon points={polygon} fill="transparent" stroke={colors.accent} strokeWidth={1.5}/>
          </Svg>
          {!busy&&displayQuad.map((point,index)=><Corner key={index} point={point} index={index} width={width} height={height} onMove={move}/>)}
        </>}
      </View>:!error&&<ActivityIndicator color={colors.accent}/>}
      {!!error&&<View style={{position:"absolute",bottom:8,left:12,right:12,padding:12,borderRadius:10,backgroundColor:colors.background}}>
        <Text accessibilityRole="alert" style={{color:colors.danger,textAlign:"center"}}>{error}</Text>
      </View>}
    </View>
    <View style={{padding:12,gap:8,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Auto crop" onPress={()=>void autoCrop()} disabled={!loaded||busy} style={{minHeight:44,flexDirection:"row",gap:8,alignItems:"center",justifyContent:"center",backgroundColor:colors.selectedBackground,borderRadius:10,opacity:(!loaded||busy)?.5:1}}>
        {detecting&&<ActivityIndicator color={colors.accent}/>}
        <Text style={{fontWeight:"600",color:colors.accent}}>{detecting?"Detecting edges…":"Auto crop"}</Text>
      </TouchableOpacity>
      <View style={{flexDirection:"row",gap:8}}>
        <TouchableOpacity onPress={onCancel} disabled={busy} style={{flex:1,minHeight:46,alignItems:"center",justifyContent:"center",backgroundColor:colors.surface,borderRadius:10}}>
          <Text style={{fontWeight:"600",color:colors.text}}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={()=>{setQuad(fullCrop());setError("");}} disabled={!loaded||busy} style={{flex:1,minHeight:46,alignItems:"center",justifyContent:"center",backgroundColor:colors.surface,borderRadius:10,opacity:(!loaded||busy)?0.5:1}}>
          <Text style={{fontWeight:"600",color:colors.accent}}>Reset</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={()=>void apply()} disabled={!loaded||busy} accessibilityRole="button" style={{flex:2,minHeight:46,flexDirection:"row",gap:8,alignItems:"center",justifyContent:"center",backgroundColor:colors.accent,borderRadius:10,opacity:(!loaded||busy)?0.5:1}}>
          {checking&&<ActivityIndicator color={colors.onAccent}/>}
          <Text style={{fontWeight:"600",color:colors.onAccent}}>{checking?"Applying…":"Apply crop"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  </View>;
}
