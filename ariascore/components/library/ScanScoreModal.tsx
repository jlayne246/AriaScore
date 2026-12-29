import { selectedReviewIndex, selectionAfterRemoval, replaceReviewPage } from "../../src/services/scanning/reviewSelection";
import { isDocumentScannerAvailable, scanDocuments, cancelDocumentScannerOpening } from "../../native/AriaScoreDocumentScanner";
import Slider from "@react-native-community/slider";
import PagerView from "react-native-pager-view";
import {preserveScanCapture} from "../../src/services/scanning/scanCaptureStorage";
import Svg,{Polygon} from "react-native-svg";
import {renderCropPreview} from "../../src/services/scanning/scanCropRenderer";
import {detectPreviewPage,analyzeCapturedPage} from "../../src/services/scanning/scanPageDetection";
import {updateLiveOutline,LIVE_OUTLINE_HOLD_MS,type LiveOutline,type CaptureLighting} from "../../src/services/scanning/pageDetection";
import {emptyAutoCapture,observeAutoCapture,recordCapture,type PageSignature} from "../../src/services/scanning/autoCapture";
import {emptyFocusState,observeFocus} from "../../src/services/scanning/captureQuality";
import type {PreviewEvidence} from "../../src/services/scanning/captureRegistration";
import type {CropQuad} from "../../src/services/scanning/cropGeometry";
import ScanCropEditor from "./ScanCropEditor";
import ScanGridThumbnail, { type ThumbnailCache } from "./ScanGridThumbnail";
import { Image as ExpoImage } from "expo-image";
import { scanFilters, visibleScanFilters, defaultScanFilterStrength, type ScanFilter } from "../../src/services/images/colorFilters";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Animated, AppState, Dimensions, FlatList, Image, Modal, Platform, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as FS from "expo-file-system/legacy";
import { Camera, type CameraRef, useCameraDevice, useCameraPermission, usePhotoOutput } from "react-native-vision-camera";
import { isCameraTransitionError, nextCameraZoom, fitScannerPreview, type PreviewSize } from "../../src/services/scanning/cameraControls";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { createScannedScore, inspectScanPage, validateScanBatch, MAX_SCAN_BYTES, MAX_SCAN_PAGES, type ScanPage } from "../../src/services/scanning/scanPdf";

type Result = { uri: string; originalFilename: string };
type Props = { initialMode: "camera" | "photos"; onClose: () => void; onComplete: (result: Result) => void };
type ReviewPage = ScanPage & { id: string; source: "camera" | "native" | "photos"; cropNeeded?:boolean; focusSoft?:boolean };
type IconName = React.ComponentProps<typeof Ionicons>["name"];
const removeTemp = (uri: string) => FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
const report = (e: unknown) => Alert.alert("Scan music", e instanceof Error ? e.message : "Unable to complete this action.");
const formatSize = (bytes: number) => bytes >= 1024 * 1024
  ? (bytes / (1024 * 1024)).toFixed(1) + " MB"
  : Math.max(1, Math.round(bytes / 1024)) + " KB";

function IconAction({ icon, label, onPress, disabled = false, destructive = false }: {
  icon: IconName; label: string; onPress: () => void; disabled?: boolean; destructive?: boolean;
}) {
  const { colors } = useAppTheme();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[styles.iconAction, { opacity: disabled ? 0.32 : 1 }]}>
    <Ionicons name={icon} size={21} color={destructive ? colors.danger : colors.accent} />
  </TouchableOpacity>;
}

function Capture({ onPhoto, onDone, enabled, count, onBusy, mode, onMode, retaking, latest, onUndo, onImport, onNative, busyExternal, error, autoDetect, onAutoDetect }: {
  onPhoto: (uri: string,autoDetect:boolean,evidence?:PreviewEvidence) => Promise<void>; autoDetect:boolean; onAutoDetect:(enabled:boolean)=>void; onDone: () => void; enabled: boolean; count: number; onBusy: (busy: boolean) => void;
  mode: "single" | "batch"; onMode: (mode: "single" | "batch") => void; retaking: boolean;
  latest?: ReviewPage; onUndo: () => void; onImport: () => void; onNative?: () => void; busyExternal: boolean; error: string;
}) {
  const { colors } = useAppTheme();
  const {width,height} = useWindowDimensions();
  const landscape = width > height && height < 650 && width >= 600;
  const compact = height < 700 || landscape;
  const narrow = width < 365;
  const shutterSize = compact ? 64 : 76;
  const device = useCameraDevice("back");
  const permission = useCameraPermission();
  const photoOutput = usePhotoOutput({ containerFormat: "jpeg", quality: 0.9, qualityPrioritization: "quality" });
  const [active, setActive] = useState(AppState.currentState === "active");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const [uiRotation,setUiRotation]=useState(0);
  const orientedIcon={transform:[{rotate:uiRotation+"deg"}]};
  const [zoom, setZoom] = useState(1);
  const [zooming,setZooming] = useState(false);
  const [cameraError,setCameraError] = useState("");
  const cameraRef = useRef<CameraRef>(null);
  const readyRef = useRef(false);
  const zoomLock = useRef(false);
  const lock = useRef(false);
  const outputs = useMemo(()=>[photoOutput],[photoOutput]);
  const zoomValue = device ? Math.max(device.minZoom, Math.min(device.maxZoom, zoom)) : 1;
  const blocked = busy || busyExternal || zooming;
  const [cameraBounds,setCameraBounds]=useState({width:0,height:0});
  const [previewResolution,setPreviewResolution]=useState<PreviewSize>();
  const screen=Dimensions.get("screen");
  const fitted=fitScannerPreview(cameraBounds,previewResolution,screen.width>screen.height);
  const [viewport,setViewport]=useState({width:0,height:0});
  // PreviewView draws contain-mode margins black internally. Read the real
  // stream resolution after it starts and give the native view that aspect
  // ratio instead. All overlays remain inside the same measured view.
  useEffect(()=>{
    if(!ready||!active)return;
    let timer:ReturnType<typeof setTimeout>|undefined,stopped=false,attempts=0;
    const read=()=>{
      if(stopped)return;
      try{
        const resolution=cameraRef.current?.preview?.previewOutput?.currentResolution;
        if(resolution&&Number.isFinite(resolution.width)&&Number.isFinite(resolution.height)&&resolution.width>0&&resolution.height>0){
          setPreviewResolution(old=>old?.width===resolution.width&&old?.height===resolution.height?old:{width:resolution.width,height:resolution.height});
          return;
        }
      }catch{/* Native preview has not resolved its output yet. */}
      if(++attempts<12)timer=setTimeout(read,150);
    };
    read();
    return ()=>{stopped=true;if(timer)clearTimeout(timer);};
  },[ready,active,device?.id,screen.width,screen.height]);
  const viewportRatio=viewport.height?viewport.width/viewport.height:0;
  const [outline,setOutline]=useState<{quad:CropQuad;stable:boolean}>();
  const [lighting,setLighting]=useState<CaptureLighting>("normal");
  const [snapshotUnavailable,setSnapshotUnavailable]=useState(false);
  const inFlight=useRef(false);
  const [autoCapture,setAutoCapture]=useState(false);
  const [autoStatus,setAutoStatus]=useState<"waiting"|"turn"|"new"|"focus">("waiting");
  const autoCaptureRef=useRef(false);
  const autoState=useRef(emptyAutoCapture());
  const latestSignature=useRef<PageSignature|undefined>(undefined);
  const latestEvidence=useRef<{evidence:PreviewEvidence;at:number}|undefined>(undefined);
  const focusState=useRef(emptyFocusState());
  const captureRef=useRef<(automatic?:boolean)=>Promise<void>>(async()=>{});
  const toggleAutoCapture=()=>{
    const next=!autoCaptureRef.current;
    autoCaptureRef.current=next;
    autoState.current=emptyAutoCapture();
    focusState.current=emptyFocusState();
    setAutoStatus("waiting");
    setAutoCapture(next);
  };
  const stopAutoCapture=()=>{autoCaptureRef.current=false;setAutoCapture(false);setAutoStatus("waiting");};
  useEffect(()=>{
    setOutline(undefined);setLighting("normal");latestSignature.current=undefined;latestEvidence.current=undefined;focusState.current=emptyFocusState();
    if(!autoDetect||Platform.OS!=="android"||!ready||!active||blocked||!viewportRatio||snapshotUnavailable)return;
    let stopped=false,timer:ReturnType<typeof setTimeout>|undefined,expiry:ReturnType<typeof setTimeout>|undefined,tracked:LiveOutline|undefined,failures=0;
    let previousLighting:CaptureLighting="normal";
    const publish=(found:CropQuad|undefined)=>{
      tracked=updateLiveOutline(tracked,found,Date.now());
      setOutline(tracked);
      if(expiry)clearTimeout(expiry);
      if(tracked)expiry=setTimeout(()=>{
        if(!stopped){tracked=undefined;setOutline(undefined);}
      },Math.max(0,LIVE_OUTLINE_HOLD_MS-(Date.now()-tracked.lastSeen)));
    };
    const tick=async()=>{
      const camera=cameraRef.current;
      if(stopped)return;
      if(camera&&readyRef.current&&!lock.current&&!zoomLock.current&&!inFlight.current){
        inFlight.current=true;
        let shouldCapture=false;
        try{
          const found=await detectPreviewPage(camera,viewportRatio,autoCaptureRef.current);
          if(stopped)return;
          failures=0;
          if(found.lighting===previousLighting)setLighting(found.lighting);
          previousLighting=found.lighting;
          publish(found.quad);
          latestSignature.current=found.signature;
          const stable=!!found.quad&&!!tracked?.stable;
          if(stable&&found.evidence)latestEvidence.current={evidence:found.evidence,at:Date.now()};
          else latestEvidence.current=undefined;
          if(autoCaptureRef.current&&enabled&&!retaking){
            const focus=observeFocus(focusState.current,stable,found.focus,Date.now());
            focusState.current=focus.state;
            if(stable&&!focus.ready){
              setAutoStatus("focus");
            }else{
            const decision=observeAutoCapture(autoState.current,stable,found.signature);
            // Do not mark a page captured before the shutter actually
            // accepts the request (the camera can become busy meanwhile).
            if(!decision.capture)autoState.current=decision.state;
            shouldCapture=decision.capture;
            setAutoStatus(decision.capture?"turn":decision.state.pending?"new":found.quad&&tracked?.stable&&decision.state.last?"turn":"waiting");
            }
          }
        }catch{
          if(!stopped){
            publish(undefined);latestSignature.current=undefined;latestEvidence.current=undefined;focusState.current=emptyFocusState();
            autoState.current=observeAutoCapture(autoState.current,false).state;
            setAutoStatus("waiting");
            if(++failures>=3){setSnapshotUnavailable(true);stopAutoCapture();}
          }
        }finally{inFlight.current=false;}
        // Never overlap a still capture with the snapshot used to detect it.
        if(shouldCapture&&!stopped&&autoCaptureRef.current&&readyRef.current&&!lock.current&&!zoomLock.current)
          void captureRef.current(true);
      }
      // Wait after each completed analysis to avoid overlapping snapshots.
      if(!stopped)timer=setTimeout(()=>void tick(),180);
    };
    timer=setTimeout(()=>void tick(),80);
    return ()=>{stopped=true;if(timer)clearTimeout(timer);if(expiry)clearTimeout(expiry);};
  },[autoDetect,ready,active,blocked,viewportRatio,snapshotUnavailable,zoom,enabled,retaking]);
  const liveDetection=autoDetect&&Platform.OS==="android"&&!snapshotUnavailable;
  const shutterFlash=useRef(new Animated.Value(0)).current;
  const reviewPulse=useRef(new Animated.Value(1)).current;
  const [captureNotice,setCaptureNotice]=useState(false);
  const noticeTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const captureMounted=useRef(true);
  useEffect(()=>{
    captureMounted.current=true;
    return ()=>{
      captureMounted.current=false;
      if(noticeTimer.current)clearTimeout(noticeTimer.current);
      shutterFlash.stopAnimation();
      reviewPulse.stopAnimation();
    };
  },[shutterFlash,reviewPulse]);
  const flashCapturedPhoto=()=>{
    shutterFlash.stopAnimation();
    shutterFlash.setValue(.28);
    Animated.timing(shutterFlash,{toValue:0,duration:200,useNativeDriver:true}).start();
  };
  const confirmCapturedPage=()=>{
    if(!captureMounted.current)return;
    setCaptureNotice(true);
    if(noticeTimer.current)clearTimeout(noticeTimer.current);
    noticeTimer.current=setTimeout(()=>setCaptureNotice(false),1100);
    reviewPulse.stopAnimation();
    reviewPulse.setValue(1);
    Animated.sequence([
      Animated.timing(reviewPulse,{toValue:1.14,duration:120,useNativeDriver:true}),
      Animated.timing(reviewPulse,{toValue:1,duration:180,useNativeDriver:true}),
    ]).start();
  };

  const markStopped = () => { readyRef.current=false; setReady(false); };
  const markPreviewStarted = () => {
    readyRef.current=true; setReady(true); setCameraError("");
    // Read the actual zoom only; applying a zoom here races CameraX startup.
    try { const controller=cameraRef.current?.controller; if(controller) setZoom(controller.zoom); } catch {}
  };
  const handleCameraError = (e:unknown) => {
    if (isCameraTransitionError(e)) return;
    console.warn("Scanner camera:",e);
    setCameraError("The camera encountered a problem. Close and reopen the scanner, or use Native scanner.");
  };
  useEffect(() => {
    const s = AppState.addEventListener("change", state => { setActive(state === "active"); if (state !== "active") markStopped(); });
    return () => { readyRef.current=false; s.remove(); };
  }, []);
  useEffect(()=>{ if(busyExternal) markStopped(); },[busyExternal]);
  async function changeZoom(direction:-1|1) {
    const controller=cameraRef.current?.controller;
    if (!controller || !device || !active || !readyRef.current || blocked || zoomLock.current || lock.current) return;
    zoomLock.current=true; setZooming(true);
    try {
      const target=nextCameraZoom(controller.zoom,controller.minZoom,controller.maxZoom,direction);
      await controller.setZoom(target);
      if (readyRef.current && cameraRef.current?.controller===controller) setZoom(controller.zoom);
    } catch(e) {
      if (!isCameraTransitionError(e)) handleCameraError(e);
    } finally { zoomLock.current=false; setZooming(false); }
  }
  async function capture(automatic=false) {
    if (lock.current || zoomLock.current || !enabled || !active || !readyRef.current || busyExternal) return;
    if(automatic&&(!autoCaptureRef.current||inFlight.current||retaking||!latestSignature.current))return;
    const evidence=autoDetect&&latestEvidence.current&&Date.now()-latestEvidence.current.at<=1200?latestEvidence.current.evidence:undefined;
    const previousAutoState=autoState.current;
    if(autoCaptureRef.current){
      autoState.current=recordCapture(latestSignature.current);
      setAutoStatus("turn");
      if(!latestSignature.current)stopAutoCapture();
    }
    lock.current = true; setBusy(true); onBusy(true); setCameraError("");
    if(noticeTimer.current)clearTimeout(noticeTimer.current);
    setCaptureNotice(false);
    try {
      let uri: string;
      try {
        const photo = await photoOutput.capturePhotoToFile({ flashMode: flash && device?.hasFlash ? "on" : "off", enableShutterSound: false }, {});
        uri = photo.filePath.startsWith("file://") ? photo.filePath : "file://" + photo.filePath;
        if(captureMounted.current)flashCapturedPhoto();
      } catch(e) {
        autoState.current=previousAutoState;
        if(automatic)stopAutoCapture();
        if(isCameraTransitionError(e)) setCameraError("Camera is not ready. Wait for the preview and try again.");
        else handleCameraError(e);
        return;
      }
      try {
        await onPhoto(uri,autoDetect,evidence);
        // Only show the saved-page confirmation once validation and insertion succeed.
        if(mode==="batch"&&!retaking)confirmCapturedPage();
      } catch (e) { autoState.current=previousAutoState; if(automatic)stopAutoCapture(); await removeTemp(uri); report(e); }
    } finally { lock.current = false; setBusy(false); onBusy(false); }
  }
  useEffect(()=>{captureRef.current=capture;});
  const tool = (icon: IconName, label: string, action: () => void, disabled = false, selected = false, soon = false, shortLabel?: string) =>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={soon?label+", coming soon":label} accessibilityState={{disabled,selected}} disabled={disabled} onPress={action}
      style={[styles.captureTool,{opacity:disabled&&!soon?0.42:1,backgroundColor:selected?colors.selectedBackground:"transparent"}]}>
      <Ionicons style={orientedIcon} name={icon} size={23} color={soon?colors.disabledText:selected?colors.accent:colors.text}/>
      <Text numberOfLines={1} style={{color:soon?colors.disabledText:selected?colors.accent:colors.secondaryText,fontSize:11,fontWeight:selected?"600":"400"}}>{shortLabel??label}</Text>
      {soon&&<Text style={{color:colors.disabledText,fontSize:9}}>Coming soon</Text>}
    </TouchableOpacity>;
  const zoomAction = (direction:-1|1) => {
    const disabled=blocked||!active||!ready||!device||(direction<0?zoomValue<=device.minZoom:zoomValue>=Math.min(device.maxZoom,3));
    return <TouchableOpacity accessibilityRole="button" accessibilityLabel={direction<0?"Zoom out":"Zoom in"} accessibilityState={{disabled}} disabled={disabled} onPress={()=>void changeZoom(direction)}
      style={[styles.zoomAction,{opacity:disabled?0.35:1}]}>
      <Ionicons style={orientedIcon} name={direction<0?"remove":"add"} size={22} color={colors.accent}/>
    </TouchableOpacity>;
  };
  const shutterDisabled=blocked||!enabled||!device||!permission.hasPermission||!active||!ready;
  const reviewDisabled=blocked||(!retaking&&!count);
  return <View style={[styles.capture,{backgroundColor:colors.background}]}>
    <View style={[styles.captureToolbar,{backgroundColor:colors.background,borderColor:colors.separator}]}>
      <View style={{flexDirection:"row",alignItems:"center",gap:5}}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={flash?"Turn flash off":"Turn flash on"} accessibilityState={{disabled:blocked||!ready||!device?.hasFlash,selected:flash}}
          disabled={blocked||!ready||!device?.hasFlash} onPress={()=>setFlash(v=>!v)}
          style={[styles.flashButton,{backgroundColor:flash?colors.selectedBackground:colors.surfaceSecondary,opacity:blocked||!ready||!device?.hasFlash?0.45:1}]}>
          <Ionicons style={orientedIcon} name={flash?"flash":"flash-off-outline"} size={20} color={flash?colors.accent:colors.secondaryText}/>
          {!narrow&&<Text style={{color:flash?colors.accent:colors.secondaryText,fontWeight:"600",fontSize:12}}>Flash</Text>}
        </TouchableOpacity>
      </View>
      <View style={[styles.zoomStepper,{backgroundColor:colors.surfaceSecondary,borderColor:colors.border}]}>
        {zoomAction(-1)}
        <Text style={{color:colors.text,fontVariant:["tabular-nums"],fontWeight:"600",fontSize:13,minWidth:39,textAlign:"center"}}>{ready?zoomValue.toFixed(1)+"×":"—"}</Text>
        {zoomAction(1)}
      </View>
      <TouchableOpacity accessibilityRole="switch" accessibilityLabel="Automatic page detection" accessibilityState={{checked:autoDetect,disabled:blocked}}
        disabled={blocked} onPress={()=>{setSnapshotUnavailable(false);if(autoDetect)stopAutoCapture();onAutoDetect(!autoDetect);}}
        style={{flexDirection:"row",alignItems:"center",gap:5,minHeight:42,paddingHorizontal:8,borderRadius:10,backgroundColor:autoDetect?colors.selectedBackground:colors.surfaceSecondary}}>
        <Ionicons style={orientedIcon} name="scan-outline" size={20} color={autoDetect?colors.accent:colors.secondaryText}/>
        <View>
          <Text style={{color:autoDetect?colors.accent:colors.secondaryText,fontSize:11,fontWeight:"600"}}>Auto detect</Text>
          <Text style={{color:autoDetect?colors.accent:colors.secondaryText,fontSize:10}}>{autoDetect?(liveDetection?"On":"On · after shot"):"Off"}</Text>
        </View>
      </TouchableOpacity>
    </View>
    <View style={{flex:1,minHeight:0,flexDirection:landscape?"row":"column"}}>
      {permission.hasPermission && device ? <View onLayout={e=>setCameraBounds(e.nativeEvent.layout)} style={[styles.cameraViewport,{backgroundColor:colors.background,alignItems:"center",justifyContent:"center"}]}>
        <View onLayout={e=>setViewport(e.nativeEvent.layout)} style={{position:"relative",overflow:"hidden",width:fitted.width||"100%",height:fitted.height||"100%",backgroundColor:colors.background}}>
        <Camera ref={cameraRef} style={[StyleSheet.absoluteFill,{backgroundColor:colors.background}]} device={device} isActive={active&&!busyExternal} outputs={outputs}
          implementationMode="compatible" resizeMode="contain" onUIRotationChanged={setUiRotation}
          enableNativeTapToFocusGesture={!!device.supportsFocusMetering&&ready&&!blocked} onPreviewStarted={markPreviewStarted} onPreviewStopped={markStopped}
          onStopped={markStopped} onInterruptionStarted={markStopped} onError={handleCameraError} />
        {ready&&liveDetection&&outline&&!blocked&&<Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
          <Polygon points={outline.quad.map(p=>`${p.x*1000},${p.y*1000}`).join(" ")} fill={outline.stable?"rgba(43,194,120,0.12)":"rgba(255,209,102,0.07)"} stroke={outline.stable?"#38da8d":"#ffd166"} strokeWidth={3} strokeDasharray={outline.stable?undefined:"9 5"}/>
        </Svg>}
        {ready&&(!liveDetection||!outline||blocked)&&<View pointerEvents="none" style={styles.frame}>
          {(["tl","tr","bl","br"] as const).map(corner=><View key={corner} style={[styles.frameCorner,
            corner[0]==="t"?{top:0,borderTopWidth:2}:{bottom:0,borderBottomWidth:2},
            corner[1]==="l"?{left:0,borderLeftWidth:2}:{right:0,borderRightWidth:2}]}/>)}
        </View>}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:"#fff",opacity:shutterFlash}]}/>
        {captureNotice&&<View pointerEvents="none" style={styles.captureNotice} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle" size={20} color="#8deab4"/>
          <Text style={{color:"#fff",fontSize:13,fontWeight:"600"}}>Page captured</Text>
        </View>}
        {!ready&&active&&!busyExternal&&!cameraError&&<View pointerEvents="none" style={styles.cameraLoading}>
          <ActivityIndicator color="white"/><Text style={{color:"white",fontSize:12}}>Starting camera…</Text>
        </View>}
        </View>
      </View> : <View style={[styles.cameraMessage,{backgroundColor:colors.surfaceSecondary}]}>
        <Ionicons name="camera-outline" size={42} color={colors.secondaryText}/>
        <Text style={[styles.cameraText,{color:colors.text}]}>{!permission.hasPermission ? "Allow camera access to photograph music." : "Rear camera unavailable."}</Text>
        {!permission.hasPermission&&<Text style={{color:colors.secondaryText,textAlign:"center",fontSize:12}}>If previously denied, enable Camera in device settings.</Text>}
        {permission.canRequestPermission && <TouchableOpacity accessibilityRole="button" onPress={() => void permission.requestPermission().catch(report)}
          style={{backgroundColor:colors.accent,borderRadius:10,paddingVertical:10,paddingHorizontal:18}}>
          <Text style={{color:colors.onAccent,fontWeight:"600"}}>Allow camera</Text>
        </TouchableOpacity>}
      </View>}
      <View style={[styles.capturePanel,{backgroundColor:colors.background,borderColor:colors.separator},
        landscape?{width:Math.min(300,Math.max(240,width*.31)),borderLeftWidth:StyleSheet.hairlineWidth,justifyContent:"center"}:{borderTopWidth:StyleSheet.hairlineWidth}]}>
        <View style={[styles.capturePanelInner,{gap:compact?6:10,paddingVertical:compact?8:12}]}>
          {!!(error||cameraError) && <Text accessibilityRole="alert" style={{color:colors.warning,textAlign:"center",fontSize:12}}>{error||cameraError}</Text>}
          <Text style={{color:colors.secondaryText,textAlign:"center",fontSize:12}}>{!enabled?"Page limit reached. Review your pages.":busy?"Preparing page…":autoCapture&&liveDetection?(outline?.stable&&autoStatus==="turn"?"Same page detected · turn page or tap shutter":autoStatus==="focus"?"Checking focus · hold steady…":autoStatus==="new"?"New page detected · hold steady…":"Hold steady · waiting for page…"):liveDetection?(outline?(outline.stable?(lighting==="normal"?"Page detected · tap shutter":"Page detected · improve lighting if possible"):"Hold steady · checking edges…"):(lighting==="dim"?"Low light · try lighting from the side.":lighting==="uneven"?"Uneven light · move the device shadow.":device?.supportsFocusMetering?"Keep edges visible · tap page to focus.":"Keep all four page edges visible.")):autoDetect?"Edges checked after capture.":retaking?"Retake this page":"Keep the whole page in frame."}</Text>
          {!retaking && <View style={[styles.captureModes,{backgroundColor:colors.surfaceSecondary,borderColor:colors.border}]}>
            {(["single","batch"] as const).map(value=><TouchableOpacity key={value} accessibilityRole="radio" accessibilityState={{checked:mode===value,disabled:blocked}} disabled={blocked} onPress={()=>onMode(value)}
              style={[styles.captureMode,{backgroundColor:mode===value?colors.selectedBackground:"transparent"}]}>
              <Text style={{color:mode===value?colors.accent:colors.secondaryText,fontWeight:mode===value?"600":"400",fontSize:13}}>{value==="single"?"Single":"Batch"}</Text>
            </TouchableOpacity>)}
          </View>}
          <View style={styles.captureControls}>
            <View style={styles.captureSide}>
              {!retaking&&tool("arrow-undo-outline","Undo",onUndo,blocked||!latest)}
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Capture page" accessibilityState={{disabled:shutterDisabled}} disabled={shutterDisabled} onPress={()=>void capture()}
              style={[styles.shutter,{width:shutterSize,height:shutterSize,borderRadius:shutterSize/2,borderColor:colors.accent,opacity:shutterDisabled?0.5:1}]}>
              {busy?<ActivityIndicator color={colors.accent}/>:<View style={{width:shutterSize-13,height:shutterSize-13,borderRadius:(shutterSize-13)/2,backgroundColor:colors.accent,alignItems:"center",justifyContent:"center"}}><Ionicons style={orientedIcon} name="camera-outline" size={27} color={colors.onAccent}/></View>}
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={retaking?"Cancel retake":`Review ${count} pages`} accessibilityState={{disabled:reviewDisabled}} disabled={reviewDisabled} onPress={()=>{stopAutoCapture();onDone();}}
              style={[styles.captureSide,{gap:4,opacity:reviewDisabled?0.45:1}]}>
              <Animated.View style={[styles.reviewThumb,{backgroundColor:retaking?colors.surfaceSecondary:colors.selectedBackground,borderColor:colors.border,transform:[{scale:reviewPulse}]}]}>
                {latest&&!retaking?<Image source={{uri:latest.uri}} resizeMode="contain" resizeMethod="resize" style={{width:36,height:43,borderRadius:4}}/>:
                  <Ionicons style={orientedIcon} name={retaking?"close-outline":"documents-outline"} size={23} color={colors.accent}/>}
                {!retaking&&<View style={[styles.captureCount,{backgroundColor:colors.accent,borderColor:colors.background}]}><Text style={{color:colors.onAccent,fontSize:10,fontWeight:"700",fontVariant:["tabular-nums"]}}>{count}</Text></View>}
              </Animated.View>
              <Text style={{color:retaking?colors.secondaryText:colors.accent,fontSize:12,fontWeight:"600"}}>{retaking?"Cancel":"Review"}</Text>
            </TouchableOpacity>
          </View>
          {!retaking && <View style={[styles.captureSources,{borderColor:colors.separator}]}>
            {tool("images-outline","Import photos",()=>{stopAutoCapture();onImport();},blocked||!enabled,false,false,landscape?"Import":undefined)}
            {!!onNative&&tool("scan-outline","Native scanner",()=>{stopAutoCapture();onNative();},blocked||!enabled,false,false,landscape?"Native":undefined)}
            {tool("timer-outline",autoCapture?"Auto capture on":"Auto capture",toggleAutoCapture,blocked||!enabled||!liveDetection,autoCapture,false,autoCapture?"Auto · On":landscape?"Auto":"Auto capture")}
          </View>}
        </View>
      </View>
    </View>
  </View>;
}

// Original photographs do not need a Skia surface. In particular, the
// identity-matrix canvas can fail to paint until the first filter change.
function OriginalScanPreview({ uri }: { uri:string }) {
  const {colors}=useAppTheme();
  const [status,setStatus]=useState<"loading"|"ready"|"error">("loading");
  return <View style={StyleSheet.absoluteFill}>
    <ExpoImage key={uri} source={{uri,cacheKey:uri}} recyclingKey={uri} cachePolicy="none" contentFit="contain" transition={0}
      style={StyleSheet.absoluteFill} onLoadStart={()=>setStatus("loading")} onLoad={()=>setStatus("ready")} onError={()=>setStatus("error")}
      accessibilityLabel="Original scanned page"/>
    {status!=="ready"&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:"center",justifyContent:"center",backgroundColor:colors.surfaceSecondary,padding:16}]}>
      {status==="loading"?<ActivityIndicator color={colors.accent}/>:<Text accessibilityRole="alert" style={{color:colors.secondaryText,textAlign:"center"}}>Unable to display this photograph. Try retaking the page.</Text>}
    </View>}
  </View>;
}

function PagePreview({ page, pages, index, onRotate, onSelect, onRemove, onRetake, onFilter, onApplyAll, onCrop, onManage, disabled }: {
  page: ReviewPage; pages:ReviewPage[]; index: number; disabled: boolean; onRemove:()=>void; onRetake:()=>void; onRotate: () => void; onSelect: (id:string) => void; onFilter: (filter: ScanFilter, intensity: number) => void; onApplyAll: () => void; onCrop:()=>void; onManage:()=>void;
}) {
  const { colors } = useAppTheme();
  const {width:screenWidth,height:screenHeight}=useWindowDimensions();
  const compactLandscape=screenWidth>650 && screenHeight<650;
  const [zoom, setZoom] = useState(1);
  const [before, setBefore] = useState(false);
  const previewCache=useRef<ThumbnailCache>(new Map());
  const filterCache=useRef<ThumbnailCache>(new Map());
  // Give the full page preview first access to the serial image render queue.
  const tileKey=JSON.stringify([page.uri,page.crop,page.rotation]);
  const [readyTiles,setReadyTiles]=useState("");
  useEffect(()=>{
    const timer=setTimeout(()=>setReadyTiles(tileKey),280);
    return ()=>clearTimeout(timer);
  },[tileKey]);
  const filter = page.filter ?? "original";
  const intensity = page.intensity ?? defaultScanFilterStrength(filter);
  const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const count=pages.length;
  const pager=useRef<PagerView>(null);
  const initialIndex=useRef(index);
  useEffect(()=>{setZoom(1);setBefore(false);},[page.id,page.uri]);
  const onMove=(delta:number)=>{
    if(disabled)return;
    const next=index+delta;
    if(next>=0&&next<count)pager.current?.setPage(next);
  };
  const renderImage=(item:ReviewPage,selected:boolean)=>{
    const itemZoom=selected?zoom:1;
    const w=viewport.width*itemZoom,h=viewport.height*itemZoom;
    const landscape=item.rotation%180!==0;
    const itemFilter=item.filter??"original";
    const comparing=selected&&before;
    const original=itemFilter==="original"||(itemFilter==="enhanced"&&(item.intensity??1)===0)||comparing;
    const image=viewport.width>1&&viewport.height>1?<View style={{width:w,height:h,alignItems:"center",justifyContent:"center"}}>
      <View style={{width:landscape?h:w,height:landscape?w:h,transform:[{rotate:item.rotation+"deg"}]}}>
        {!comparing&&(item.crop||!original)?<ScanGridThumbnail key={item.id+":"+item.uri} page={{...item,rotation:0,filter:original?"original":itemFilter}}
          width={landscape?h:w} height={landscape?w:h} cache={previewCache.current} maxEdge={1800}/>:
          <OriginalScanPreview key={item.id+":"+item.uri} uri={item.uri}/>}
      </View>
    </View>:null;
    return selected&&zoom>1?<ScrollView horizontal contentContainerStyle={{minWidth:viewport.width}} showsHorizontalScrollIndicator>
      <ScrollView style={{width:w}} contentContainerStyle={{minHeight:viewport.height}} showsVerticalScrollIndicator>{image}</ScrollView>
    </ScrollView>:image;
  };
  const hasEdits=filter!=="original"||!!page.crop;
  const editTool=(icon:IconName,label:string,action:()=>void,destructive=false)=>
    <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={()=>{setBefore(false);action();}} style={[styles.reviewTool,{opacity:disabled?.45:1}]}>
      <Ionicons name={icon} size={23} color={destructive?colors.danger:colors.accent}/>
      <Text numberOfLines={1} style={{fontSize:11,color:destructive?colors.danger:colors.text,fontWeight:"500"}}>{label}</Text>
    </TouchableOpacity>;
  return <View style={{flex:1,minHeight:0,backgroundColor:colors.background,flexDirection:compactLandscape?"row":"column"}}>
    <View style={{flex:1,minHeight:0,backgroundColor:colors.surfaceSecondary,overflow:"hidden"}} onLayout={e=>setViewport(e.nativeEvent.layout)}>
      <PagerView ref={pager} style={{flex:1}} initialPage={initialIndex.current} offscreenPageLimit={1}
        scrollEnabled={!disabled&&zoom===1} overScrollMode="never"
        onPageSelected={e=>{const next=pages[e.nativeEvent.position];if(next&&next.id!==page.id){setZoom(1);setBefore(false);onSelect(next.id);}}}>
        {pages.map((item,i)=><View key={item.id+":"+item.uri} collapsable={false} style={{width:"100%",height:"100%",overflow:"hidden",backgroundColor:colors.surfaceSecondary}}>
          {Math.abs(i-index)<=1?renderImage(item,i===index):<ActivityIndicator color={colors.accent} style={{flex:1}}/>}
        </View>)}
      </PagerView>
    </View>
    <View style={{flexShrink:0,width:compactLandscape?290:undefined,maxHeight:compactLandscape?undefined:Math.min(282,screenHeight*.48),borderTopWidth:StyleSheet.hairlineWidth,borderLeftWidth:compactLandscape?StyleSheet.hairlineWidth:0,borderColor:colors.separator}}>
      <ScrollView style={{flexGrow:0}} contentContainerStyle={{paddingVertical:5,gap:4}} keyboardShouldPersistTaps="handled">
        {(page.cropNeeded||page.focusSoft)&&<View accessibilityRole="alert" style={{flexDirection:"row",gap:6,alignItems:"center",paddingHorizontal:12,paddingVertical:5}}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.danger}/>
          <Text style={{flex:1,color:colors.danger,fontSize:12}}>{[page.cropNeeded?"Automatic crop unavailable · tap Crop to adjust.":null,page.focusSoft?"Photo may be out of focus · consider retaking.":null].filter(Boolean).join(" ")}</Text>
        </View>}
        <View style={[styles.reviewNavigation,{borderColor:colors.separator}]}>
          <View style={[styles.reviewStepper,{backgroundColor:colors.surfaceSecondary}]}>
            <IconAction icon="chevron-back" label="Previous page" disabled={disabled||index===0} onPress={()=>onMove(-1)}/>
            <Text accessibilityLabel={`Page ${index+1} of ${count}`} style={{color:colors.text,fontSize:13,fontWeight:"600",fontVariant:["tabular-nums"]}}>{index+1}/{count}</Text>
            <IconAction icon="chevron-forward" label="Next page" disabled={disabled||index===count-1} onPress={()=>onMove(1)}/>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={before?"Show edited page":"Compare with original"} accessibilityState={{selected:before,disabled:disabled||!hasEdits}} disabled={disabled||!hasEdits} onPress={()=>setBefore(v=>!v)}
            style={[styles.compareButton,{backgroundColor:before?colors.selectedBackground:colors.surfaceSecondary,opacity:hasEdits?1:.45}]}>
            <Ionicons name="contrast-outline" size={19} color={colors.accent}/><Text style={{color:colors.text,fontSize:12,fontWeight:"600"}}>{before?"Edited":"Compare"}</Text>
          </TouchableOpacity>
          <View style={{flexDirection:"row",alignItems:"center"}}>
            <IconAction icon="remove-circle-outline" label="Zoom out" disabled={zoom<=1} onPress={()=>setZoom(z=>Math.max(1,z-.5))}/>
            <TouchableOpacity accessibilityLabel="Reset zoom" onPress={()=>setZoom(1)}><Text style={{color:colors.text,fontSize:12,fontVariant:["tabular-nums"]}}>{Math.round(zoom*100)}%</Text></TouchableOpacity>
            <IconAction icon="add-circle-outline" label="Zoom in" disabled={zoom>=3} onPress={()=>setZoom(z=>Math.min(3,z+.5))}/>
          </View>
        </View>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:12}}>
          <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>Filters</Text>
          {count>1&&<TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onApplyAll} style={{paddingVertical:6}}><Text style={{color:colors.accent,fontSize:12,fontWeight:"600"}}>Apply to all</Text></TouchableOpacity>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal:12,gap:8,flexGrow:1,justifyContent:!compactLandscape&&screenWidth>=460?"center":"flex-start"}} keyboardShouldPersistTaps="handled">
          {visibleScanFilters(filter).map(option=>{
            const selected=filter===option.value;
            return <TouchableOpacity key={option.value} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{checked:selected}} disabled={disabled}
              onPress={()=>{setBefore(false);if(!selected)onFilter(option.value,defaultScanFilterStrength(option.value));}}
              style={[styles.filterTile,{borderColor:selected?colors.accent:colors.border,backgroundColor:selected?colors.selectedBackground:colors.surface}]}>
              <View pointerEvents="none" style={{width:64,height:66,backgroundColor:colors.surfaceSecondary,borderRadius:5,overflow:"hidden"}}>
                {readyTiles===tileKey?<ScanGridThumbnail page={{...page,filter:option.value,intensity:defaultScanFilterStrength(option.value)}} width={64} height={66} maxEdge={144} cache={filterCache.current}/>:<ActivityIndicator size="small" color={colors.secondaryText} style={{flex:1}}/>}
              </View>
              <Text numberOfLines={1} style={{color:selected?colors.accent:colors.text,fontSize:11,fontWeight:selected?"700":"500",textAlign:"center"}}>{option.label==="Black & white"?"B&W":option.label}</Text>
            </TouchableOpacity>;
          })}
        </ScrollView>
        {filter!=="original"&&<View style={{flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:12}}>
          <Text style={{color:colors.secondaryText,fontSize:12}}>Strength</Text>
          <Slider style={{flex:1,height:34}} minimumValue={0} maximumValue={1} step={.05} value={intensity} disabled={disabled} minimumTrackTintColor={colors.accent} thumbTintColor={colors.accent} onValueChange={v=>{setBefore(false);onFilter(filter,v);}} accessibilityLabel="Filter strength"/>
          <Text style={{color:colors.text,fontSize:12,width:34,textAlign:"right"}}>{Math.round(intensity*100)}%</Text>
        </View>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal:10,gap:6,flexGrow:1,justifyContent:"space-between"}} style={{borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}>
          {editTool("camera-outline","Retake",onRetake)}
          {editTool("refresh-outline","Rotate",onRotate)}
          {editTool("crop-outline","Crop",onCrop)}
          {editTool("grid-outline","Pages",onManage)}
          {editTool("trash-outline","Delete",onRemove,true)}
        </ScrollView>
      </ScrollView>
    </View>
  </View>;

}

export default function ScanScoreModal({ initialMode, onClose, onComplete }: Props) {
  const { colors } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const compactLandscape=width>650 && height<650;
  const columns = width < 352 ? 1 : Math.max(2, Math.min(5, Math.floor((width - 32 + 12) / 196)));
  const cardWidth = (width - 32 - (columns - 1) * 12) / columns;
  const [camera, setCamera] = useState(initialMode === "camera");
  const [scannerOpening, setScannerOpening] = useState(false);
  const [scannerError, setScannerError] = useState("");
  const scanning = useRef(false);
  const mounted = useRef(true);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [discardPrompt,setDiscardPrompt]=useState(false);
  const [autoDetect,setAutoDetect]=useState(true);
  const [captureMode,setCaptureMode] = useState<"single"|"batch">("batch");
  const [retakeId,setRetakeId] = useState<string|null>(null);
  const [capturedIds,setCapturedIds] = useState<string[]>([]);
  const [pages, setPages] = useState<ReviewPage[]>([]);
  const pagesRef = useRef<ReviewPage[]>([]);
  const thumbnailCache=useRef<ThumbnailCache>(new Map());
  const owned = useRef(new Set<string>());
  const sequence = useRef(0);
  const pickerShown = useRef(false);
  const [startingPicker, setStartingPicker] = useState(initialMode === "photos");
  const [title, setTitle] = useState("");
  const [addMenu,setAddMenu]=useState(false);
  const [busy, setBusy] = useState("");
  const lock = useRef(false);
  const [viewMode,setViewMode] = useState<"page"|"grid">("page");
  const [cropId,setCropId]=useState<string|null>(null);
  const cropPage=pages.find(p=>p.id===cropId);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewIndex = selectedReviewIndex(pages, previewId);
  const selectedPage = pages[previewIndex];
  const selectedId = selectedPage?.id;
  const totalBytes = pages.reduce((n, p) => n + p.size, 0);
  const limitReached = pages.length >= MAX_SCAN_PAGES || totalBytes >= MAX_SCAN_BYTES;
  const update = (next: ReviewPage[]) => { pagesRef.current = next; setPages(next); };
  const makePage = async (uri: string, source: ReviewPage["source"]): Promise<ReviewPage> => ({ ...await inspectScanPage(uri), id: String(++sequence.current), source });
  const openCamera = (id: string|null = null) => { setAddMenu(false); setScannerError(""); setRetakeId(id); setCapturedIds([]); setCamera(true); };
  const finishCamera = () => { setRetakeId(null); setCamera(false); setViewMode("page"); };
  const releasePage = (page:ReviewPage,next:ReviewPage[]) => {
    if(!next.some(p=>p.uri===page.uri)) {
      if(owned.current.delete(page.uri)) void removeTemp(page.uri);
      for(const key of thumbnailCache.current.keys()) if(JSON.parse(key)[0]===page.uri)thumbnailCache.current.delete(key);
    }
  };
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; for (const uri of owned.current) void removeTemp(uri); };
  }, []);
  const scan = async (initial = false) => {
    if (lock.current) return;
    if (!isDocumentScannerAvailable) { openCamera(); return; }
    const current = pagesRef.current;
    const remainingPages = MAX_SCAN_PAGES - current.length;
    const remainingBytes = MAX_SCAN_BYTES - current.reduce((n,p)=>n+p.size,0);
    if (remainingPages <= 0 || remainingBytes <= 0) return;
    setAddMenu(false); lock.current = true; scanning.current = true;
    setScannerOpening(true); setScannerError(""); setBusy("Opening document scanner…");
    let cancelSession = false;
    const newOwned: string[] = [];
    try {
      const uris = await scanDocuments(remainingPages, remainingBytes);
      if (!uris?.length) {
        cancelSession = initial && pagesRef.current.length === 0;
      } else if (!mounted.current) {
        await Promise.all(uris.map(removeTemp));
      } else {
        for (const uri of uris) { owned.current.add(uri); newOwned.push(uri); }
        setBusy("Preparing scanned pages…");
        const candidates = await Promise.all(uris.map(uri=>makePage(uri,"native")));
        if (!mounted.current) return;
        const next = [...pagesRef.current, ...candidates];
        validateScanBatch(next); update(next); setPreviewId(candidates[0]?.id ?? null); finishCamera();
      }
    } catch (e) {
      for (const uri of newOwned) { owned.current.delete(uri); void removeTemp(uri); }
      if (mounted.current) setScannerError(e instanceof Error ? e.message : "Unable to open or import from document scanner.");
    } finally {
      lock.current = false; scanning.current = false;
      if (mounted.current) {
        setBusy(""); setScannerOpening(false);
        if (cancelSession) onClose();
      }
    }
  };
  const capture = async (sourceUri: string,detect:boolean,evidence?:PreviewEvidence) => {
    const uri=await preserveScanCapture(sourceUri);
    owned.current.add(uri);
    try {
      await removeTemp(sourceUri);
      const page = await makePage(uri,"camera");
      if(detect){
        // A failed or uncertain detection must never prevent capture or lose the original.
        try {
          page.cropNeeded=true;
          const {crop,focus}=await analyzeCapturedPage(uri,evidence);
          page.focusSoft=focus==="soft";
          if(crop){
            // As in the manual editor, verify the renderer before committing a crop.
            await renderCropPreview(uri,crop,"original",1,480);
            page.crop=crop;
            page.cropNeeded=false;
          }
        } catch { /* manual crop remains available */ }
      }
      if (!mounted.current) { owned.current.delete(uri); await removeTemp(uri); return; }
      const current = pagesRef.current;
      if (retakeId) {
        const previous = current.find(p=>p.id===retakeId);
        if(!previous) throw new Error("Page is no longer available.");
        const replacement = {...page,id:previous.id,filter:previous.filter,intensity:previous.intensity};
        const next = replaceReviewPage(current,retakeId,replacement);
        validateScanBatch(next); update(next); releasePage(previous,next);
        setPreviewId(previous.id); finishCamera();
      } else {
        const next = [...current,page]; validateScanBatch(next); update(next);
        setPreviewId(page.id); setCapturedIds(ids=>[...ids,page.id]);
        if(captureMode==="single") finishCamera();
      }
    } catch (e) { owned.current.delete(uri); await removeTemp(uri); throw e; }
  };
  const choose = async (initial = false) => {
    if (lock.current) return;
    setAddMenu(false); lock.current = true; setBusy("Selecting photos…");
    const newOwned: string[] = [];
    let cancelSession = false;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ["image/jpeg", "image/png"], multiple: true, copyToCacheDirectory: true });
      if (result.canceled) {
        cancelSession = initial && pagesRef.current.length === 0;
      } else {
        for (const asset of result.assets) {
          if (FS.cacheDirectory && asset.uri.startsWith(FS.cacheDirectory) && !owned.current.has(asset.uri)) {
            owned.current.add(asset.uri); newOwned.push(asset.uri);
          }
        }
        const candidates = await Promise.all(result.assets.map(asset => makePage(asset.uri,"photos")));
        const next = [...pagesRef.current, ...candidates];
        validateScanBatch(next); update(next); setPreviewId(candidates[0]?.id ?? null);
      }
    } catch (e) {
      for (const uri of newOwned) { owned.current.delete(uri); void removeTemp(uri); }
      report(e);
    } finally {
      lock.current = false; setBusy("");
      if (cancelSession) onClose();
      else if (initial) setStartingPicker(false);
    }
  };
  const move = (i: number, delta: number) => {
    const next = [...pagesRef.current];
    if (i + delta < 0 || i + delta >= next.length) return;
    [next[i], next[i + delta]] = [next[i + delta], next[i]]; update(next);
  };
  const rotate = (id: string) => update(pagesRef.current.map(p => p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p));
  const remove = (page: ReviewPage) => {
    const current = pagesRef.current;
    setPreviewId(selectionAfterRemoval(current,selectedId??null,page.id));
    const next = current.filter(p => p.id !== page.id); update(next);
    releasePage(page,next);
    setCapturedIds(ids=>ids.filter(id=>id!==page.id));
    if(!next.length && page.source!=="photos" && !camera) openCamera();
  };
  const close = () => {
    if(cropId){setCropId(null);return;}
    if(discardPrompt) { setDiscardPrompt(false); return; }
    if (scanning.current) {
      void cancelDocumentScannerOpening().catch(report);
      return;
    }
    if (cameraBusy || lock.current) return;
    if (camera && retakeId) { finishCamera(); return; }
    if (!pages.length) { onClose(); return; }
    setDiscardPrompt(true);
  };
  const save = async () => {
    if (lock.current || !pages.length) return;
    lock.current = true; setBusy("Preparing score…");
    try { const result = await createScannedScore(pagesRef.current, title, setBusy); onComplete(result); }
    catch (e) { report(e); }
    finally { lock.current = false; setBusy(""); }
  };
  const addAction = (label: string, icon: IconName, fn: () => void) => <TouchableOpacity
    accessibilityRole="button" disabled={!!busy || limitReached} onPress={fn}
    style={[styles.addAction, { backgroundColor: colors.surface, borderColor: colors.border, opacity: busy || limitReached ? 0.45 : 1 }]}>
    <Ionicons name={icon} size={22} color={colors.accent} />
    <Text style={{ color: colors.text, fontWeight: "600", fontSize: width<400?12:15 }}>{label}</Text>
  </TouchableOpacity>;
  const reviewing=!!pages.length&&!cropPage&&!camera&&!scannerOpening&&!startingPicker;
  const reviewHeader = <View style={{paddingHorizontal:12,gap:8}}>
    {!reviewing&&<TextInput accessibilityLabel="Score title" editable={!busy} value={title} onChangeText={setTitle}
      placeholder="Score title (optional)" placeholderTextColor={colors.tertiaryText}
      style={[styles.input,{backgroundColor:colors.surface,color:colors.text,borderColor:colors.border}]}/>}
    {(!reviewing||addMenu)&&<View style={{flexDirection:"row",gap:8,alignItems:"center",paddingVertical:6}}>
      {addAction("Scan pages","camera-outline",()=>openCamera())}
      {addAction("Import photos","images-outline",()=>void choose())}
      {isDocumentScannerAvailable&&<IconAction icon="scan-outline" label="Use native document scanner" disabled={!!busy||limitReached} onPress={()=>void scan()}/>}
    </View>}
    {!!scannerError&&<View style={{flexDirection:"row",alignItems:"center",gap:6,paddingVertical:6}}><Text accessibilityRole="alert" style={{color:colors.warning,flex:1}}>{scannerError}</Text><IconAction icon="close" label="Dismiss message" onPress={()=>setScannerError("")}/></View>}
    {limitReached&&<Text style={{color:colors.warning,paddingVertical:4}}>Import limit reached. Create the PDF or remove pages.</Text>}
  </View>;
  const layoutButton = (mode:"page"|"grid",icon:IconName,label:string)=><TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{disabled:!!busy}} disabled={!!busy} onPress={()=>setViewMode(mode)}
    style={{height:40,width:42,alignItems:"center",justifyContent:"center",borderRadius:8,backgroundColor:viewMode===mode?colors.selectedBackground:colors.surface}}>
    <Ionicons name={icon} size={20} color={viewMode===mode?colors.accent:colors.secondaryText}/>
  </TouchableOpacity>;
  return <Modal visible animationType="slide" onShow={() => {
    if (pickerShown.current) return;
    pickerShown.current = true;
    if (initialMode === "photos") void choose(true);

  }} onRequestClose={close}>
    <SafeAreaProvider>
    <SafeAreaView edges={["top","bottom","left","right"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{flex:1,minHeight:0}} accessibilityElementsHidden={discardPrompt} importantForAccessibility={discardPrompt?"no-hide-descendants":"auto"}>
      <View style={[styles.header, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.separator }]}>
        <IconAction icon="close" label={cropPage?"Cancel crop":"Close scanner"} disabled={(!!busy && !scannerOpening) || cameraBusy} onPress={close} />
        {reviewing?<TextInput accessibilityLabel="Score title" editable={!busy} value={title} onChangeText={setTitle}
          placeholder="Scanned score" placeholderTextColor={colors.secondaryText} selectTextOnFocus
          style={{flex:1,minWidth:0,color:colors.text,fontSize:18,fontWeight:"600",paddingHorizontal:5,paddingVertical:8}}/>:
          <Text style={[styles.headerTitle,{color:colors.text}]}>{cropPage?"Crop page":camera&&retakeId?"Retake page":"Scan music"}</Text>}
        {reviewing&&<View style={{flexDirection:"row",alignItems:"center",gap:3}}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add pages" accessibilityState={{expanded:addMenu,disabled:!!busy||limitReached}} disabled={!!busy||limitReached} onPress={()=>setAddMenu(v=>!v)} style={[styles.headerAdd,{backgroundColor:colors.selectedBackground,opacity:busy||limitReached?.45:1}]}>
            <Ionicons name="add" size={22} color={colors.accent}/><Text style={{color:colors.accent,fontWeight:"600",fontSize:13}}>Add</Text>
          </TouchableOpacity>
          {layoutButton(viewMode==="page"?"grid":"page",viewMode==="page"?"grid-outline":"document-outline",viewMode==="page"?"Grid review":"Single-page review")}
        </View>}
      </View>
      {cropPage ? <ScanCropEditor key={cropPage.id+":"+cropPage.uri} page={cropPage} onCancel={()=>setCropId(null)} onApply={crop=>{update(pagesRef.current.map(p=>p.id===cropPage.id?{...p,crop,cropNeeded:false}:p));setCropId(null);}}/> : scannerOpening ? <View style={{ flex:1,justifyContent:"center",alignItems:"center",gap:12,padding:24 }}>
        <ActivityIndicator color={colors.accent}/>
        <Text style={{color:colors.text,fontWeight:"600"}}>{busy || "Opening document scanner…"}</Text>
        <Text style={{color:colors.secondaryText,textAlign:"center"}}>{Platform.OS === "ios" ? "Opening the document camera. Allow camera access if requested." : "The first scan may take a little longer while the native scanner prepares."}</Text>
      </View> : startingPicker ? <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 12 }}><ActivityIndicator color={colors.accent} /><Text style={{ color: colors.secondaryText }}>Opening photo picker…</Text></View> : camera ? <Capture onPhoto={capture} autoDetect={autoDetect} onAutoDetect={setAutoDetect} onDone={finishCamera} enabled={!!retakeId||!limitReached} count={pages.length} onBusy={setCameraBusy}
        mode={captureMode} onMode={setCaptureMode} retaking={!!retakeId} latest={pages.find(p=>p.id===capturedIds[capturedIds.length-1])}
        onUndo={()=>{const page=pagesRef.current.find(p=>p.id===capturedIds[capturedIds.length-1]);if(page)remove(page);}}
        onImport={()=>void choose()} onNative={isDocumentScannerAvailable?()=>void scan():undefined} busyExternal={!!busy||discardPrompt} error={scannerError}/> : <>
        {reviewHeader}
        {!pages.length ? <View style={{flex:1,alignItems:"center",justifyContent:"center",padding:24,gap:10}}>
          <Ionicons name="document-outline" size={38} color={colors.tertiaryText}/>
          <Text style={{color:colors.text,fontSize:16,fontWeight:"600"}}>No pages yet</Text>
          <Text style={{color:colors.secondaryText,textAlign:"center"}}>Scan a score or import photos to get started.</Text>
        </View> : viewMode==="page" && selectedPage ?
          <PagePreview key={JSON.stringify(pages.map(p=>[p.id,p.uri]))} page={selectedPage} pages={pages} index={previewIndex} disabled={!!busy}
            onRotate={()=>rotate(selectedPage.id)}
            onSelect={id=>{setScannerError("");setPreviewId(id);}}
            onCrop={()=>{setScannerError("");setCropId(selectedPage.id);}} onManage={()=>setViewMode("grid")} onRemove={()=>remove(selectedPage)} onRetake={()=>openCamera(selectedPage.id)}
            onFilter={(filter,intensity)=>update(pagesRef.current.map(p=>p.id===selectedPage.id?{...p,filter,intensity}:p))}
            onApplyAll={()=>{const current=pagesRef.current.find(p=>p.id===selectedPage.id);if(current)update(pagesRef.current.map(p=>({...p,filter:current.filter,intensity:current.intensity})));}}/>
        : <FlatList key={columns} data={pages} numColumns={columns} keyExtractor={p => p.id}
          keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
          columnWrapperStyle={columns > 1 ? { gap: 12 } : undefined}
          ListHeaderComponent={<View style={{flexDirection:"row",justifyContent:"space-between",paddingBottom:12}}>
            <Text style={{color:colors.text,fontWeight:"600"}}>{pages.length} {pages.length===1?"page":"pages"}</Text>
            <Text style={{color:colors.secondaryText}}>{formatSize(totalBytes)}</Text>
          </View>}
          initialNumToRender={Math.max(6, columns * 2)} maxToRenderPerBatch={columns * 2} windowSize={5}
          renderItem={({ item: page, index }) => {
            const photoWidth = cardWidth - 18, photoHeight = photoWidth * 1.28;
            return <View style={[styles.card, { width: cardWidth, backgroundColor: colors.surface, borderColor: colors.border }]}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Preview page " + (index + 1)} disabled={!!busy} onPress={() => {setPreviewId(page.id);setViewMode("page");}}
                style={[styles.thumbnail, { width: photoWidth, height: photoHeight }]}>
                <ScanGridThumbnail page={page} width={photoWidth} height={photoHeight} cache={thumbnailCache.current}/>
              </TouchableOpacity>
              <Text style={{ color: colors.text, fontWeight: "600", paddingTop: 9, textAlign: "center" }}>Page {index + 1}</Text>
              <Text numberOfLines={1} style={{color:page.filter&&page.filter!=="original"?colors.accent:colors.secondaryText,textAlign:"center",fontSize:12,minHeight:18}}>{scanFilters.find(f=>f.value===(page.filter??"original"))?.label??"Original"}{page.crop?" · Cropped":""}</Text>
              <View style={styles.cardActions}>
                <IconAction icon="chevron-back-outline" label={"Move page " + (index + 1) + " earlier"} disabled={!!busy || index === 0} onPress={() => move(index, -1)} />
                <IconAction icon="chevron-forward-outline" label={"Move page " + (index + 1) + " later"} disabled={!!busy || index === pages.length - 1} onPress={() => move(index, 1)} />
                <IconAction icon="refresh-outline" label={"Rotate page " + (index + 1)} disabled={!!busy} onPress={() => rotate(page.id)} />
                <IconAction icon="trash-outline" label={"Remove page " + (index + 1)} destructive disabled={!!busy} onPress={() => remove(page)} />
              </View>
            </View>;
          }} />}
        <View style={[styles.footer, { borderColor: colors.separator, backgroundColor: colors.background,flexDirection:"row",alignItems:"center" }]}>
          {!busy && !!pages.length && <Text style={{color:colors.secondaryText,fontSize:12,textAlign:"center",flexShrink:1}}>{pages.length} {pages.length===1?"page":"pages"} · {formatSize(totalBytes)}</Text>}
          {!!busy && <View style={styles.progress}><ActivityIndicator color={colors.accent}/><Text style={{ color: colors.text, flex: 1 }}>{busy}</Text></View>}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Create PDF" disabled={!!busy || !pages.length} onPress={() => void save()}
            style={[styles.primary, { flex:1,backgroundColor: colors.accent, opacity: busy || !pages.length ? 0.45 : 1 }]}>
            <Ionicons name="document-text-outline" size={21} color={colors.onAccent} />
            <Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: "600" }}>Create PDF</Text>
          </TouchableOpacity>
        </View>
      </>}
      </View>
      {discardPrompt&&<View style={[styles.discardOverlay,{backgroundColor:colors.overlay}]}>
        <View accessibilityViewIsModal style={[styles.discardDialog,{backgroundColor:colors.elevated,borderColor:colors.border}]}>
          <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
            <View style={{width:44,height:44,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:colors.dangerBackground}}>
              <Ionicons name="trash-outline" size={25} color={colors.danger}/>
            </View>
            <Text accessibilityRole="header" style={{flex:1,color:colors.text,fontSize:20,fontWeight:"700"}}>Discard scan?</Text>
          </View>
          <Text style={{fontSize:15,lineHeight:22,color:colors.secondaryText}}>Unsaved pages will be removed.</Text>
          <View style={{flexDirection:width<360?"column":"row",gap:10}}>
            <TouchableOpacity accessibilityRole="button" onPress={()=>setDiscardPrompt(false)} style={[styles.discardAction,{backgroundColor:colors.surfaceSecondary,flex:width<360?undefined:1}]}>
              <Text style={{color:colors.text,fontSize:15,fontWeight:"600"}}>Keep editing</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={()=>{setDiscardPrompt(false);onClose();}} style={[styles.discardAction,{backgroundColor:colors.danger,flex:width<360?undefined:1}]}>
              <Text style={{color:colors.onDanger,fontSize:15,fontWeight:"600"}}>Discard</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>}
    </SafeAreaView>
    </SafeAreaProvider>
  </Modal>;
}
const styles = StyleSheet.create({
  discardOverlay: { position:"absolute",top:0,right:0,bottom:0,left:0, alignItems:"center",justifyContent:"center",paddingHorizontal:20,zIndex:20 },
  discardDialog: {width:"100%",maxWidth:480,borderRadius:18,borderWidth:1,padding:22,gap:16,elevation:8},
  discardAction: {minHeight:46,paddingHorizontal:12,borderRadius:10,alignItems:"center",justifyContent:"center"},
  header: { minHeight: 56, flexShrink:0, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  headerTitle: { flex: 1, marginLeft: 4, fontSize: 22, fontWeight: "600" },
  headerAdd: {flexDirection:"row",gap:3,minHeight:40,paddingHorizontal:8,borderRadius:10,alignItems:"center"},
  reviewNavigation:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",paddingHorizontal:10,gap:4},
  reviewStepper:{flexDirection:"row",alignItems:"center",borderRadius:10},
  compareButton:{flexDirection:"row",alignItems:"center",gap:5,paddingHorizontal:8,minHeight:38,borderRadius:10},
  filterTile:{width:80,padding:5,gap:5,borderWidth:1.5,borderRadius:10,alignItems:"center"},
  reviewTool:{minWidth:56,minHeight:54,alignItems:"center",justifyContent:"center",gap:4,paddingHorizontal:4},
  iconAction: { flexGrow: 1, minWidth: 32, maxWidth: 46, height: 44, justifyContent: "center", alignItems: "center" },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 12, fontSize: 16 },
  addAction: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, paddingHorizontal: 10, minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  empty: { padding: 24, alignItems: "center", gap: 10, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  card: { marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 8 },
  thumbnail: { backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: 5 },
  cardActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 3 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, padding: 10, gap: 6 },
  progress: { flex:1,flexDirection: "row", gap: 10, alignItems: "center" },
  primary: { minHeight: 50, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  capture: { flex: 1, minHeight:0 },
  captureToolbar: { flexDirection:"row", alignItems:"center", justifyContent:"space-between", gap:6, paddingHorizontal:12, paddingVertical:7, flexShrink:0, borderBottomWidth:StyleSheet.hairlineWidth },
  flashButton: { flexDirection:"row", alignItems:"center", gap:5, minHeight:42, paddingHorizontal:10, borderRadius:10 },
  zoomStepper: { flexDirection:"row", alignItems:"center", borderWidth:StyleSheet.hairlineWidth, borderRadius:12 },
  zoomAction: { width:39, height:42, alignItems:"center", justifyContent:"center" },
  cameraViewport: { flex:1, minHeight:0, overflow:"hidden", position:"relative" },
  frame: { position:"absolute", top:"10%", bottom:"10%", left:"10%", right:"10%" },
  frameCorner: { position:"absolute", width:23, height:23, borderColor:"rgba(255,255,255,0.85)" },
  cameraLoading: { position:"absolute", top:12, alignSelf:"center", backgroundColor:"rgba(0,0,0,0.60)", flexDirection:"row", alignItems:"center", gap:8, paddingHorizontal:12, paddingVertical:8, borderRadius:12 },
  captureNotice: { position:"absolute", top:12, alignSelf:"center", backgroundColor:"rgba(0,0,0,0.76)", flexDirection:"row", alignItems:"center", gap:6, paddingHorizontal:14, paddingVertical:9, borderRadius:18 },
  cameraMessage: { flex:1, justifyContent:"center", alignItems:"center", padding:20, gap:10 },
  cameraText: { textAlign:"center", fontSize:15, fontWeight:"500" },
  capturePanel: { flexShrink:0, alignItems:"center" },
  capturePanelInner: { width:"100%", maxWidth:500, paddingHorizontal:14 },
  captureModes: { flexDirection:"row", alignSelf:"center", width:"100%", maxWidth:230, padding:3, borderWidth:StyleSheet.hairlineWidth, borderRadius:12 },
  captureMode: { flex:1, minHeight:36, alignItems:"center", justifyContent:"center", borderRadius:9 },
  captureControls: { flexDirection:"row", justifyContent:"space-between", alignItems:"center", gap:10 },
  captureSide: { flex:1, minWidth:0, alignItems:"center", justifyContent:"center" },
  captureTool: { flex:1, minHeight:48, minWidth:0, borderRadius:10, paddingHorizontal:3, paddingVertical:4, alignItems:"center", justifyContent:"center", gap:3 },
  captureSources: { flexDirection:"row", alignItems:"center", gap:4, borderTopWidth:StyleSheet.hairlineWidth, paddingTop:5 },
  reviewThumb: { width:47, height:47, borderRadius:9, borderWidth:StyleSheet.hairlineWidth, alignItems:"center", justifyContent:"center" },
  captureCount: { position:"absolute", top:-5, right:-9, minWidth:23, height:20, borderRadius:10, paddingHorizontal:4, borderWidth:1.5, alignItems:"center", justifyContent:"center" },
  shutter: { borderWidth:2, justifyContent:"center", alignItems:"center" },
});





