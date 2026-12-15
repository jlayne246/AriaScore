import React,{useEffect,useRef,useState} from "react";
import {Alert,AppState,PermissionsAndroid,Platform,Pressable,ScrollView,Text,TextInput,View,useWindowDimensions} from "react-native";
import Slider from "@react-native-community/slider";
import {Ionicons} from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {allocateAudio,audioUri,importScoreAudio,readScoreAudio,removeScoreAudio,renameScoreAudio,saveRecording,type ScoreAudio} from "../../src/services/audio/scoreAudio";
import {mediaAvailable,loadMedia,playMedia,pauseMedia,seekMedia,mediaSpeed,mediaStatus,closeMedia,startRecording,stopRecording,requestTunerPermission,subscribeAudioInterruption} from "../../native/AriaScoreAudio";
const time=(seconds:number)=>{const s=Math.max(0,Math.floor(seconds));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");};
const empty={position:0,duration:0,playing:false};
export default function ScoreAudioPanel({musicId,mode,focused,onClose}:{musicId:number;mode:"playback"|"recording";focused:boolean;onClose:()=>void}){
 const {colors}=useAppTheme();const {width,height}=useWindowDimensions();
 const [items,setItems]=useState<ScoreAudio[]>([]),[selected,setSelected]=useState<ScoreAudio|null>(null),[status,setStatus]=useState(empty),[speed,setSpeed]=useState(1),[a,setA]=useState<number|null>(null),[b,setB]=useState<number|null>(null),[loop,setLoop]=useState(false),[recording,setRecording]=useState(false),[elapsed,setElapsed]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[rename,setRename]=useState<ScoreAudio|null>(null),[name,setName]=useState("");
 const current=useRef<ScoreAudio|null>(null),started=useRef(0),alive=useRef(true),epoch=useRef(0),working=useRef(false);
 const report=(e:unknown)=>{if(alive.current)setError(e instanceof Error?e.message:String(e));};
 const finish=async()=>{const item=current.current;if(!item)return;current.current=null;try{await stopRecording();const list=await saveRecording(musicId,item);if(alive.current)setItems(list);}catch(e){report(e);}finally{if(alive.current)setRecording(false);}};
 const cleanup=()=>{epoch.current++;void finish();void closeMedia().catch(()=>{});if(alive.current){setSelected(null);setStatus(empty);setLoop(false);setA(null);setB(null);}};
 useEffect(()=>{alive.current=true;void readScoreAudio(musicId).then(x=>{if(alive.current)setItems(x);}).catch(report);const sub=AppState.addEventListener("change",s=>{if(s!=="active")cleanup();});return()=>{alive.current=false;sub.remove();cleanup();};},[musicId]);
 useEffect(()=>subscribeAudioInterruption(cleanup),[musicId]);
 useEffect(()=>{if(!focused)cleanup();},[focused]);
 useEffect(()=>{if(mode==="playback")void finish();},[mode]);
 useEffect(()=>{if(!recording)return;const t=setInterval(()=>setElapsed((Date.now()-started.current)/1000),250);return()=>clearInterval(t);},[recording]);
 useEffect(()=>{if(!selected)return;let cancelled=false,pending=false;const tick=async()=>{if(pending)return;pending=true;try{const next=await mediaStatus();if(cancelled)return;if(loop&&a!==null&&b!==null&&b>a&&next.playing&&next.position>=b){await seekMedia(a);if(!cancelled)setStatus({...next,position:a});}else setStatus(next);}catch(e){if(!cancelled)report(e);}finally{pending=false;}};void tick();const t=setInterval(()=>void tick(),100);return()=>{cancelled=true;clearInterval(t);};},[selected,loop,a,b]);
 const run=async(fn:()=>Promise<void>)=>{if(working.current)return;working.current=true;setBusy(true);setError("");try{await fn();}catch(e){report(e);}finally{working.current=false;if(alive.current)setBusy(false);}};
 const choose=async(item:ScoreAudio)=>{const id=epoch.current;await loadMedia(audioUri(item));if(id!==epoch.current||!alive.current){await closeMedia();return;}setSelected(item);setA(null);setB(null);setLoop(false);setSpeed(1);setStatus(await mediaStatus());};
 const add=()=>void run(async()=>{const result=await DocumentPicker.getDocumentAsync({type:"audio/*",copyToCacheDirectory:true,multiple:false});if(result.canceled)return;const f=result.assets[0];const list=await importScoreAudio(musicId,f.name,f.uri);if(alive.current)setItems(list);});
 const begin=()=>void run(async()=>{const id=epoch.current;const allowed=Platform.OS==="android"?await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)===PermissionsAndroid.RESULTS.GRANTED:await requestTunerPermission();if(!allowed)throw new Error("Microphone permission is required.");if(id!==epoch.current||!alive.current)return;const item=await allocateAudio("Rehearsal "+new Date().toLocaleString(),"recording");if(id!==epoch.current||!alive.current)return;await startRecording(audioUri(item));current.current=item;if(id!==epoch.current||!alive.current){await finish();return;}setSelected(null);setStatus(empty);started.current=Date.now();setElapsed(0);setRecording(true);});
 const button=(label:string,fn:()=>void,disabled=false,active=false)=><Pressable accessibilityRole="button" disabled={disabled||busy} onPress={fn} style={{paddingHorizontal:12,paddingVertical:10,borderRadius:8,backgroundColor:active?colors.selectedBackground:colors.surfaceSecondary,opacity:disabled||busy?0.45:1}}><Text style={{color:active?colors.accent:colors.text,fontWeight:"600"}}>{label}</Text></Pressable>;
 return <View style={{position:"absolute",right:12,top:80,width:Math.min(420,width-24),maxHeight:Math.max(200,height-120),backgroundColor:colors.elevated,borderColor:colors.border,borderWidth:1,borderRadius:14,padding:12,gap:10,zIndex:2100,elevation:24}}>
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{fontSize:18,fontWeight:"700",color:colors.text}}>{mode==="recording"?"Audio Recording":"Audio Playback"}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close audio panel" onPress={()=>{cleanup();onClose();}}><Ionicons name="close" size={26} color={colors.accent}/></Pressable></View>
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
 {!mediaAvailable&&<Text style={{color:colors.secondaryText}}>Install the new native build to use audio playback and recording.</Text>}
 {mode==="recording"?<><Text style={{textAlign:"center",fontSize:32,fontWeight:"700",color:recording?colors.danger:colors.text}}>{time(elapsed)}</Text>{button(recording?"Stop & save":"Start recording",recording?()=>void run(finish):begin,!mediaAvailable,recording)}</>:button("Import audio file",add,recording||!mediaAvailable)}
 {selected&&<View style={{gap:8,padding:10,borderRadius:10,backgroundColor:colors.surfaceSecondary}}>
 <Text numberOfLines={2} style={{color:colors.text,fontWeight:"700"}}>{selected.name}</Text>
 <Slider minimumValue={0} maximumValue={Math.max(1,status.duration)} value={status.position} disabled={!status.duration} minimumTrackTintColor={colors.accent} onSlidingComplete={v=>void run(async()=>{await seekMedia(v);setStatus(await mediaStatus());})}/>
 <View style={{flexDirection:"row",justifyContent:"space-between"}}><Text style={{color:colors.secondaryText}}>{time(status.position)}</Text><Text style={{color:colors.secondaryText}}>{time(status.duration)}</Text></View>
 <View style={{flexDirection:"row",justifyContent:"center",gap:6,flexWrap:"wrap"}}>{button("−10s",()=>void run(()=>seekMedia(Math.max(0,status.position-10))))}{button(status.playing?"Pause":"Play",()=>void run(async()=>{if(status.playing)await pauseMedia();else await playMedia();setStatus(await mediaStatus());}),false,true)}{button("+10s",()=>void run(()=>seekMedia(status.position+10)))}</View>
 <Text style={{color:colors.secondaryText,textAlign:"center"}}>Playback speed</Text>
 <View style={{flexDirection:"row",justifyContent:"center",gap:5,flexWrap:"wrap"}}>{[0.5,0.75,1,1.25,1.5,2].map(v=><React.Fragment key={v}>{button(v+"×",()=>void run(async()=>{await mediaSpeed(v);setSpeed(v);}),false,speed===v)}</React.Fragment>)}</View>
 <View style={{flexDirection:"row",justifyContent:"center",gap:5,flexWrap:"wrap"}}>{button(a===null?"Set A":"A "+time(a),()=>{setA(status.position);setB(null);setLoop(false);})}{button(b===null?"Set B":"B "+time(b),()=>setB(status.position),a===null||status.position<=a)}{button(loop?"Loop on":"Loop off",()=>{if(!loop&&a!==null)void seekMedia(a);setLoop(v=>!v);},a===null||b===null,loop)}{button("Clear",()=>{setA(null);setB(null);setLoop(false);})}</View>
 </View>}
 <Text style={{color:colors.secondaryText,fontWeight:"700"}}>{mode==="recording"?"Rehearsal recordings":"Associated audio"}</Text>
 {items.filter(x=>mode==="playback"||x.kind==="recording").map(item=><View key={item.id} style={{gap:5,padding:10,borderRadius:8,borderWidth:1,borderColor:colors.border}}>
 <Pressable disabled={busy||recording||!mediaAvailable} onPress={()=>void run(()=>choose(item))}><Text style={{color:colors.text,fontWeight:"600"}}>{item.name}</Text><Text style={{color:colors.secondaryText,fontSize:12}}>{item.kind==="recording"?"Recording":"Imported audio"}</Text></Pressable>
 {rename?.id===item.id?<><TextInput value={name} onChangeText={setName} style={{color:colors.text,borderWidth:1,borderColor:colors.border,padding:8}}/>{button("Save name",()=>void run(async()=>{if(!name.trim())return;setItems(await renameScoreAudio(musicId,item.id,name.trim()));setRename(null);}),!name.trim())}</>:<View style={{flexDirection:"row",gap:5,flexWrap:"wrap"}}>{button("Rename",()=>{setRename(item);setName(item.name);},recording)}{button("Share",()=>void run(async()=>{if(await Sharing.isAvailableAsync())await Sharing.shareAsync(audioUri(item));else throw new Error("Sharing unavailable.");}),recording)}{button("Delete",()=>Alert.alert("Delete audio?",item.name,[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>void run(async()=>{if(selected?.id===item.id){await closeMedia();setSelected(null);}setItems(await removeScoreAudio(musicId,item));})}]),recording)}</View>}
 </View>)}
 {!items.some(x=>mode==="playback"||x.kind==="recording")&&<Text style={{color:colors.secondaryText}}>No audio associated with this score yet.</Text>}
 {!!error&&<Text style={{color:colors.danger}}>{error}</Text>}
 </ScrollView></View>;
}
