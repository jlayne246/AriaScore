import type { AudioLibraryStore } from "./AudioLibraryContent";
import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import {Alert,AppState,PanResponder,PermissionsAndroid,Platform,Pressable,ScrollView,Text,TextInput,View,useWindowDimensions} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Slider from "@react-native-community/slider";
import {Ionicons} from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {allocateAudio,audioUri,importScoreAudio,readScoreAudio,removeScoreAudio,renameScoreAudio,saveRecording,type ScoreAudio} from "../../src/services/audio/scoreAudio";
import {audioCloseAction,audioPlayerPresentation,shouldLoadAudioTrack,clampPlayer,playerPoint,snapPlayer,DEFAULT_PLAYER_ANCHOR,MINI_HEIGHT,MINI_WIDTH,type PlayerAnchor,type PlayerPoint,type PlayerViewport} from "../../src/services/audio/floatingPlayer";
import {mediaAvailable,loadMedia,playMedia,pauseMedia,seekMedia,mediaSpeed,mediaStatus,closeMedia,startRecording,stopRecording,requestTunerPermission,subscribeAudioInterruption} from "../../native/AriaScoreAudio";

const time=(seconds:number)=>{const s=Math.max(0,Math.floor(seconds));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");};
const empty={position:0,duration:0,playing:false};
const miniSize={width:MINI_WIDTH,height:MINI_HEIGHT};
const anchorKey="ariascore.audioPlayer.anchor.v1";
type Props={musicId:number;mode:"playback"|"recording";focused:boolean;expanded:boolean;viewport:PlayerViewport;managementStore:AudioLibraryStore;managementOpen:boolean;onTrackSelected:()=>void;onExpand:()=>void;onCollapse:()=>void;onClose:()=>void};

// The panel is mounted for the lifetime of the Reader audio session, even when
// the controls are collapsed. Only session termination releases native media.
export default function ScoreAudioPanel({musicId,mode,focused,expanded,viewport,managementStore,managementOpen,onTrackSelected,onExpand,onCollapse,onClose}:Props){
 const {colors}=useAppTheme();
 const window=useWindowDimensions();
 const bounds={width:viewport.width||window.width,height:viewport.height||window.height};
 const [items,setItems]=useState<ScoreAudio[]>([]),[selected,setSelected]=useState<ScoreAudio|null>(null),[status,setStatus]=useState(empty),[speed,setSpeed]=useState(1),[a,setA]=useState<number|null>(null),[b,setB]=useState<number|null>(null),[loop,setLoop]=useState(false),[recording,setRecording]=useState(false),[elapsed,setElapsed]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[rename,setRename]=useState<ScoreAudio|null>(null),[name,setName]=useState("");
 const [anchor,setAnchor]=useState<PlayerAnchor>(DEFAULT_PLAYER_ANCHOR),[drag,setDrag]=useState<PlayerPoint|null>(null),[panelHeight,setPanelHeight]=useState(0);
 const moved=useRef(false);
 const dragStart=useRef<PlayerPoint>({x:0,y:0});
 const dragContext=useRef({bounds,anchor});dragContext.current={bounds,anchor};
 const responder=useRef(PanResponder.create({
   onMoveShouldSetPanResponderCapture:(_,g)=>Math.abs(g.dx)>7||Math.abs(g.dy)>7,
   onPanResponderGrant:()=>{const ctx=dragContext.current;dragStart.current=playerPoint(ctx.anchor,ctx.bounds,miniSize);moved.current=true;},
   onPanResponderMove:(_,g)=>setDrag(clampPlayer({x:dragStart.current.x+g.dx,y:dragStart.current.y+g.dy},dragContext.current.bounds,miniSize)),
   onPanResponderRelease:(_,g)=>{const next=snapPlayer({x:dragStart.current.x+g.dx,y:dragStart.current.y+g.dy},dragContext.current.bounds,miniSize);setAnchor(next);setDrag(null);void AsyncStorage.setItem(anchorKey,JSON.stringify(next)).catch(()=>{});},
   onPanResponderTerminate:()=>setDrag(null),
 })).current;
 useEffect(()=>{let active=true;void AsyncStorage.getItem(anchorKey).then(raw=>{if(!active||moved.current||!raw)return;const value=JSON.parse(raw);if((value.side==="left"||value.side==="right")&&typeof value.vertical==="number"&&Number.isFinite(value.vertical))setAnchor({side:value.side,vertical:Math.max(0,Math.min(1,value.vertical))});}).catch(()=>{});return()=>{active=false;};},[]);
 useEffect(()=>{setDrag(null);},[bounds.width,bounds.height,expanded]);
 const current=useRef<ScoreAudio|null>(null),started=useRef(0),alive=useRef(true),epoch=useRef(0),working=useRef(false);
 const report=(e:unknown)=>{if(alive.current)setError(e instanceof Error?e.message:String(e));};
 const resetTrack=()=>{setSelected(null);setStatus(empty);setLoop(false);setA(null);setB(null);setSpeed(1);};
 const finish=async()=>{const item=current.current;if(!item)return;current.current=null;try{await stopRecording();const list=await saveRecording(musicId,item);if(alive.current)setItems(list);}catch(e){report(e);}finally{if(alive.current)setRecording(false);}};
 const cleanup=()=>{epoch.current++;void finish();void closeMedia().catch(()=>{});if(alive.current)resetTrack();};
 useEffect(()=>{alive.current=true;void readScoreAudio(musicId).then(x=>{if(alive.current)setItems(x);}).catch(report);const sub=AppState.addEventListener("change",s=>{if(s!=="active")cleanup();});return()=>{alive.current=false;sub.remove();cleanup();};},[musicId]);
 useEffect(()=>subscribeAudioInterruption(cleanup),[musicId]);
 useEffect(()=>{if(!focused)cleanup();},[focused]);
 useEffect(()=>{if(mode==="playback")void finish();},[mode]);
 useEffect(()=>{if(!recording)return;const t=setInterval(()=>setElapsed((Date.now()-started.current)/1000),250);return()=>clearInterval(t);},[recording]);
 useEffect(()=>{if(!selected)return;let cancelled=false,pending=false;const generation=epoch.current;const tick=async()=>{if(pending||working.current||generation!==epoch.current)return;pending=true;try{const next=await mediaStatus();if(cancelled||generation!==epoch.current||working.current)return;if(loop&&a!==null&&b!==null&&b>a&&next.playing&&next.position>=b){await seekMedia(a);if(!cancelled&&generation===epoch.current)setStatus({...next,position:a});}else setStatus(next);}catch(e){if(!cancelled)report(e);}finally{pending=false;}};void tick();const t=setInterval(()=>void tick(),100);return()=>{cancelled=true;clearInterval(t);};},[selected,loop,a,b]);
 const run=async(fn:()=>Promise<void>)=>{if(working.current)return;working.current=true;setBusy(true);setError("");try{await fn();}catch(e){report(e);}finally{working.current=false;if(alive.current)setBusy(false);}};
 const choose=async(item:ScoreAudio)=>{if(!shouldLoadAudioTrack(selected?.id,item.id)){if(mode==="playback")onTrackSelected();return;}const id=++epoch.current;resetTrack();await loadMedia(audioUri(item));if(id!==epoch.current||!alive.current)return;const next=await mediaStatus();if(id!==epoch.current||!alive.current)return;setSelected(item);setStatus(next);if(mode==="playback")onTrackSelected();};
 const add=()=>void run(async()=>{const result=await DocumentPicker.getDocumentAsync({type:"audio/*",copyToCacheDirectory:true,multiple:false});if(result.canceled)return;const f=result.assets[0];const list=await importScoreAudio(musicId,f.name,f.uri);if(alive.current)setItems(list);});
 const begin=()=>void run(async()=>{const id=epoch.current;const allowed=Platform.OS==="android"?await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)===PermissionsAndroid.RESULTS.GRANTED:await requestTunerPermission();if(!allowed)throw new Error("Microphone permission is required.");if(id!==epoch.current||!alive.current)return;const item=await allocateAudio("Rehearsal "+new Date().toLocaleString(),"recording");if(id!==epoch.current||!alive.current)return;await startRecording(audioUri(item));current.current=item;if(id!==epoch.current||!alive.current){await finish();return;}resetTrack();started.current=Date.now();setElapsed(0);setRecording(true);});
 const toggle=()=>void run(async()=>{if(status.playing)await pauseMedia();else await playMedia();setStatus(await mediaStatus());});
 const seek=(value:number)=>void run(async()=>{await seekMedia(Math.max(0,Math.min(status.duration,value)));setStatus(await mediaStatus());});
 const dismiss=()=>{if(audioCloseAction(mode,!!selected)==="collapse"){onCollapse();}else onClose();};
 const trackName=items.find(x=>x.id===selected?.id)?.name??selected?.name;
 const button=(label:string,fn:()=>void,disabled=false,active=false)=><Pressable accessibilityRole="button" disabled={disabled||busy} onPress={fn} style={{minHeight:44,justifyContent:"center",paddingHorizontal:10,paddingVertical:8,borderRadius:8,backgroundColor:active?colors.selectedBackground:colors.surfaceSecondary,opacity:disabled||busy?0.45:1}}><Text style={{color:active?colors.accent:colors.text,fontWeight:"600"}}>{label}</Text></Pressable>;
 const icon=(name:React.ComponentProps<typeof Ionicons>["name"],label:string,fn:()=>void,disabled=false,active=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={fn} disabled={disabled||busy} style={{minHeight:44,minWidth:44,alignItems:"center",justifyContent:"center",borderRadius:9,backgroundColor:active?colors.selectedBackground:undefined,opacity:disabled||busy?0.45:1}}><Ionicons name={name} size={active?26:22} color={colors.accent}/></Pressable>;

 const library=<View style={{gap:10}}>
 {mode==="playback"&&button("Import audio file",add,recording||!mediaAvailable)}
 {mode==="recording"&&<Text style={{color:colors.secondaryText,fontWeight:"700"}}>Rehearsal recordings</Text>}
 {items.filter(x=>mode==="playback"||x.kind==="recording").map(item=><View key={item.id} style={{gap:5,padding:10,borderRadius:8,borderWidth:1,borderColor:selected?.id===item.id?colors.accent:colors.border}}>
 <Pressable accessibilityRole="button" accessibilityLabel={"Select "+item.name} disabled={busy||recording||!mediaAvailable} onPress={()=>void run(()=>choose(item))} style={{flexDirection:"row",alignItems:"center",gap:8,minHeight:44}}>
   <Ionicons name={selected?.id===item.id?"checkmark-circle":"musical-note-outline"} size={20} color={colors.accent}/>
   <View style={{flex:1}}><Text style={{color:colors.text,fontWeight:"600"}}>{item.name}</Text><Text style={{color:colors.secondaryText,fontSize:12}}>{item.kind==="recording"?"Recording":"Imported audio"}</Text></View>
 </Pressable>
 {rename?.id===item.id?<><TextInput value={name} onChangeText={setName} style={{color:colors.text,borderWidth:1,borderColor:colors.border,padding:8}}/>{button("Save name",()=>void run(async()=>{if(!name.trim())return;setItems(await renameScoreAudio(musicId,item.id,name.trim()));setRename(null);}),!name.trim())}</>:<View style={{flexDirection:"row",gap:5,flexWrap:"wrap"}}>{button("Rename",()=>{setRename(item);setName(item.name);},recording)}{button("Share",()=>void run(async()=>{if(await Sharing.isAvailableAsync())await Sharing.shareAsync(audioUri(item));else throw new Error("Sharing unavailable.");}),recording)}{button("Delete",()=>Alert.alert("Delete audio?",item.name,[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>void run(async()=>{if(selected?.id===item.id){epoch.current++;await closeMedia();resetTrack();}setItems(await removeScoreAudio(musicId,item));})}]),recording)}</View>}
 </View>)}
 {!items.some(x=>mode==="playback"||x.kind==="recording")&&<Text style={{color:colors.secondaryText}}>No audio associated with this score yet.</Text>}
 </View>;
 const manager=mode==="playback"&&managementOpen&&focused?
   <View style={{gap:8}}>
     {!mediaAvailable&&<Text style={{color:colors.secondaryText}}>Install the new native build to use audio playback.</Text>}
     {library}
     {!!error&&<Text style={{color:colors.danger}}>{error}</Text>}
   </View>
 :null;
 useLayoutEffect(()=>{managementStore.setContent(manager);},[managementStore,manager]);
 useLayoutEffect(()=>()=>managementStore.setContent(null),[managementStore]);
 const presentation=audioPlayerPresentation(mode,!!selected,expanded,focused);
 if(presentation==="hidden")return null;
 if(presentation==="collapsed"){
   const point=drag?clampPlayer(drag,bounds,miniSize):playerPoint(anchor,bounds,miniSize);
   return <View {...responder.panHandlers} style={{position:"absolute",left:point.x,top:point.y,width:MINI_WIDTH,height:MINI_HEIGHT,borderRadius:24,borderWidth:1,borderColor:colors.border,backgroundColor:colors.elevated,flexDirection:"row",alignItems:"center",justifyContent:"center",zIndex:2100,elevation:12}}>
     {icon("musical-notes-outline","Expand audio player",onExpand)}
     {icon(status.playing?"pause":"play",status.playing?"Pause audio":"Play audio",toggle,false,true)}
   </View>;
 }
 const panelWidth=Math.min(380,Math.max(1,bounds.width-24));
 const maxHeight=Math.max(1,bounds.height-24);
 const point=playerPoint(anchor,bounds,{width:panelWidth,height:Math.min(panelHeight||maxHeight,maxHeight)});
 return <View onLayout={e=>setPanelHeight(old=>old===e.nativeEvent.layout.height?old:e.nativeEvent.layout.height)} style={{position:"absolute",left:point.x,top:point.y,width:panelWidth,maxHeight,backgroundColor:colors.elevated,borderColor:colors.border,borderWidth:1,borderRadius:14,padding:12,gap:8,zIndex:2100,elevation:24}}>
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:4}}>
   <Text style={{flex:1,fontSize:17,fontWeight:"700",color:colors.text}}>{mode==="recording"?"Audio Recording":"Audio Playback"}</Text>
   {mode==="playback"&&selected&&icon("stop-circle-outline","Stop and dismiss audio",onClose)}
   {icon(mode==="playback"&&selected?"chevron-down":"close",mode==="playback"&&selected?"Collapse audio player":"Close audio panel",dismiss)}
 </View>
 <ScrollView keyboardShouldPersistTaps="handled" style={{flexShrink:1}} contentContainerStyle={{gap:10}}>
 {!mediaAvailable&&<Text style={{color:colors.secondaryText}}>Install the new native build to use audio playback and recording.</Text>}
 {mode==="recording"&&<><Text style={{textAlign:"center",fontSize:32,fontWeight:"700",color:recording?colors.danger:colors.text}}>{time(elapsed)}</Text>{button(recording?"Stop & save":"Start recording",recording?()=>void run(finish):begin,!mediaAvailable,recording)}</>}
 {selected&&<View style={{gap:8}}>
 <Text numberOfLines={2} style={{color:colors.text,fontWeight:"700",fontSize:15}}>{trackName}</Text>
 <Slider accessibilityLabel="Playback position" minimumValue={0} maximumValue={Math.max(1,status.duration)} value={status.position} disabled={!status.duration||busy} minimumTrackTintColor={colors.accent} onSlidingComplete={seek}/>
 <View style={{flexDirection:"row",justifyContent:"space-between"}}><Text style={{color:colors.secondaryText}}>{time(status.position)}</Text><Text style={{color:colors.secondaryText}}>{time(status.duration)}</Text></View>
 <View style={{flexDirection:"row",justifyContent:"center",alignItems:"center",gap:12}}>{button("−10s",()=>seek(status.position-10))}{icon(status.playing?"pause":"play",status.playing?"Pause audio":"Play audio",toggle,false,true)}{button("+10s",()=>seek(status.position+10))}</View>
 <Text style={{color:colors.secondaryText,fontWeight:"600"}}>Playback speed</Text>
 <View style={{flexDirection:"row",gap:4,flexWrap:"wrap"}}>{[0.5,0.75,1,1.25,1.5,2].map(v=><React.Fragment key={v}>{button(v+"×",()=>void run(async()=>{await mediaSpeed(v);setSpeed(v);}),false,speed===v)}</React.Fragment>)}</View>
 <Text style={{color:colors.secondaryText,fontWeight:"600"}}>A–B loop</Text>
 <View style={{flexDirection:"row",gap:4,flexWrap:"wrap"}}>{button(a===null?"Set A":"A "+time(a),()=>{setA(status.position);setB(null);setLoop(false);})}{button(b===null?"Set B":"B "+time(b),()=>setB(status.position),a===null||status.position<=a)}{button(loop?"On":"Off",()=>void run(async()=>{if(!loop&&a!==null)await seekMedia(a);setLoop(v=>!v);}),a===null||b===null,loop)}{button("Clear",()=>{setA(null);setB(null);setLoop(false);})}</View>
 </View>}
 {mode==="recording"&&library}
 {!!error&&<Text style={{color:colors.danger}}>{error}</Text>}
 </ScrollView></View>;
}
