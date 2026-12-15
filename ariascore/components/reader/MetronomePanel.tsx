import React, { useEffect, useRef, useState } from "react";
import { AppState, Pressable, Text, View, StyleSheet, ScrollView, TextInput } from "react-native";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { audioAvailable, startMetronome, stopMetronome, setMetronomeVolume, metronomeFrame, type MetronomeConfig } from "../../native/AriaScoreAudio";
import { clampTempo, tapTempo, beatAtFrame } from "../../src/services/audio/metronome";

export default function MetronomePanel({visible,focused,onClose}: {visible:boolean;focused:boolean;onClose:()=>void}) {
  const {colors}=useAppTheme();
  const [config,setConfig]=useState<MetronomeConfig>({bpm:96,beats:4,subdivision:1,accent:true,volume:0.7});
  const [running,setRunning]=useState(false);
  const [beat,setBeat]=useState(-1);
  const [error,setError]=useState("");
  const [tempoText,setTempoText]=useState("96");
  const [busy,setBusy]=useState(false);
  const taps=useRef<number[]>([]);
  const generation=useRef(0);
  const current=useRef(config);
  current.current=config;
  const active=useRef(false);
  const halt=()=>{
    generation.current++;active.current=false;setRunning(false);setBusy(false);setBeat(-1);
    void stopMetronome().catch(()=>{});
  };
  useEffect(()=>{
    if(!focused)halt();
  },[focused]);
  useEffect(()=>{
    const sub=AppState.addEventListener("change",state=>{if(state!=="active")halt();});
    return()=>{sub.remove();generation.current++;active.current=false;void stopMetronome().catch(()=>{});};
  },[]);
  useEffect(()=>{
    if(!running)return;
    let cancelled=false, pending=false;
    const timer=setInterval(()=>{
      if(pending)return;
      pending=true;
      void metronomeFrame().then(frame=>{
        if(!cancelled&&active.current&&frame>=0)setBeat(beatAtFrame(frame,current.current.bpm,current.current.beats));
      }).catch(()=>{}).finally(()=>{pending=false;});
    },50);
    return()=>{cancelled=true;clearInterval(timer);};
  },[running]);
  const apply=async(next:MetronomeConfig)=>{
    setConfig(next);current.current=next;setTempoText(String(next.bpm));
    if(!active.current)return;
    const id=++generation.current;
    try{await startMetronome(next);if(id===generation.current)setBeat(0);}
    catch(e){if(id===generation.current){halt();setError(e instanceof Error?e.message:"Audio playback failed.");}}
  };
  const toggle=async()=>{
    if(active.current){halt();return;}
    const id=++generation.current;
    active.current=true;setBusy(true);setError("");
    try{await startMetronome(current.current);if(id===generation.current){setRunning(true);setBeat(0);}}
    catch(e){if(id===generation.current){active.current=false;setError(e instanceof Error?e.message:"Audio playback failed.");}}
    finally{if(id===generation.current)setBusy(false);}
  };
  const tempo=(bpm:number)=>{void apply({...current.current,bpm:clampTempo(bpm)});};
  const tap=()=>{
    const now=Date.now();
    if(now-(taps.current[taps.current.length-1]??0)>3000)taps.current=[];
    taps.current=[...taps.current,now].slice(-5);
    const bpm=tapTempo(taps.current);if(bpm!==null)tempo(bpm);
  };
  const button=(label:string,action:()=>void,selected=false)=><Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={action} style={[styles.button,{backgroundColor:selected?colors.accent:colors.surfaceSecondary}]}><Text style={{color:selected?colors.onAccent:colors.text,fontWeight:"600"}}>{label}</Text></Pressable>;
  if(!visible)return running||busy?<Pressable accessibilityRole="button" accessibilityLabel="Stop metronome" onPress={halt} style={[styles.mini,{backgroundColor:colors.elevated}]}><Ionicons name="stop" size={18} color={colors.accent}/><Text style={{color:colors.text,fontWeight:"600"}}>{config.bpm} BPM</Text></Pressable>:null;
  return <View style={[styles.panel,{backgroundColor:colors.elevated,borderColor:colors.separator}]}>
    <View style={styles.row}><Text style={{flex:1,fontSize:18,fontWeight:"700",color:colors.text}}>Metronome</Text><Pressable accessibilityRole="button" accessibilityLabel="Hide metronome" onPress={onClose} style={styles.button}><Ionicons name="close" size={23} color={colors.accent}/></Pressable></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
      <View style={[styles.row,{justifyContent:"center"}]}>
        {button("−5",()=>tempo(config.bpm-5))}{button("−",()=>tempo(config.bpm-1))}
        <View style={{alignItems:"center",flex:1}}>
          <TextInput accessibilityLabel="Tempo in BPM" keyboardType="number-pad" value={tempoText} onChangeText={setTempoText} onEndEditing={()=>{const n=Number(tempoText);tempo(tempoText.trim().length>0&&Number.isFinite(n)?n:config.bpm);}} selectTextOnFocus style={{color:colors.text,fontSize:34,fontWeight:"700",textAlign:"center",minWidth:70}}/>
          <Text style={{color:colors.secondaryText,fontSize:11}}>BPM</Text>
        </View>
        {button("+",()=>tempo(config.bpm+1))}{button("+5",()=>tempo(config.bpm+5))}
      </View>
      <View style={[styles.row,{justifyContent:"center",flexWrap:"wrap"}]}>
        {Array.from({length:config.beats},(_,i)=><View key={i} style={{width:20,height:20,borderRadius:10,backgroundColor:beat===i?colors.accent:colors.surfaceSecondary,borderWidth:i===0&&config.accent?2:0,borderColor:colors.accent}}/>)}
      </View>
      {button("Tap tempo",tap)}
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>BEATS PER MEASURE</Text>
      <View style={[styles.row,{justifyContent:"space-between"}]}>{button("−",()=>void apply({...config,beats:Math.max(1,config.beats-1)}))}<Text style={{color:colors.text,fontSize:19,fontWeight:"600"}}>{config.beats}</Text>{button("+",()=>void apply({...config,beats:Math.min(12,config.beats+1)}))}{button("Accent",()=>void apply({...config,accent:!config.accent}),config.accent)}</View>
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>SUBDIVISION</Text>
      <View style={[styles.row,{flexWrap:"wrap"}]}>{[["Quarter",1],["Eighth",2],["Triplet",3],["16th",4]].map(([label,n])=><View key={n} style={{flex:1}}>{button(String(label),()=>void apply({...config,subdivision:Number(n)}),config.subdivision===n)}</View>)}</View>
      <View style={styles.row}><Ionicons name="volume-medium-outline" size={22} color={colors.secondaryText}/><Slider style={{flex:1,height:36}} minimumValue={0} maximumValue={1} value={config.volume} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.separator} onValueChange={volume=>{setConfig(prev=>({...prev,volume}));current.current={...current.current,volume};}} onSlidingComplete={volume=>void setMetronomeVolume(volume).catch(()=>{})}/><Text style={{color:colors.secondaryText}}>{Math.round(config.volume*100)}%</Text></View>
      {!audioAvailable&&<Text style={{color:colors.danger}}>A new native developer build is required.</Text>}
      {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger}}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={!audioAvailable||busy} onPress={()=>void toggle()} style={[styles.button,{backgroundColor:colors.accent,opacity:!audioAvailable||busy?0.5:1}]}><Text style={{color:colors.onAccent,fontWeight:"700"}}>{busy?"Starting…":running?"Stop":"Start"}</Text></Pressable>
    </ScrollView>
  </View>;
}
const styles=StyleSheet.create({
  panel:{position:"absolute",right:12,top:80,width:340,maxWidth:"94%",maxHeight:"75%",borderWidth:1,borderRadius:14,padding:12,gap:10,zIndex:2000,elevation:16},
  row:{flexDirection:"row",alignItems:"center",gap:6},
  button:{minHeight:40,borderRadius:8,paddingHorizontal:9,alignItems:"center",justifyContent:"center"},
  mini:{position:"absolute",right:12,top:80,flexDirection:"row",alignItems:"center",gap:8,padding:10,borderRadius:9,zIndex:2000,elevation:8},
});
