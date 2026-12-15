import React, { useEffect, useRef, useState } from "react";
import { AppState, Pressable, Text, View, StyleSheet, ScrollView, TextInput, Animated } from "react-native";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { audioAvailable, customAccentsAvailable, startMetronome, stopMetronome, setMetronomeVolume, metronomeFrame, type MetronomeConfig } from "../../native/AriaScoreAudio";
import { clampTempo, tapTempo, beatUnits, trimAccentMask, toggleAccent, isAccented, pulseAtFrame } from "../../src/services/audio/metronome";

export default function MetronomePanel({visible,focused,onClose}: {visible:boolean;focused:boolean;onClose:()=>void}) {
  const {colors}=useAppTheme();
  const [config,setConfig]=useState<MetronomeConfig>({bpm:96,beats:4,subdivision:1,accentMask:1,volume:0.7});
  const [running,setRunning]=useState(false);
  const [beat,setBeat]=useState(-1);
  const [unit,setUnit]=useState<number>(4);
  const [flash,setFlash]=useState(false);
  const opacity=useRef(new Animated.Value(0)).current;
  const flashRef=useRef(false);
  flashRef.current=flash;
  useEffect(()=>{if(!flash)opacity.setValue(0);},[flash,opacity]);
  const [error,setError]=useState("");
  const [tempoText,setTempoText]=useState("96");
  const [busy,setBusy]=useState(false);
  const taps=useRef<number[]>([]);
  const generation=useRef(0);
  const current=useRef(config);
  current.current=config;
  const active=useRef(false);
  const halt=()=>{
    generation.current++;active.current=false;setRunning(false);setBusy(false);setBeat(-1);opacity.setValue(0);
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
        if(!cancelled&&active.current&&frame>=0){
          const c=current.current;
          const position=pulseAtFrame(frame,c.bpm,c.beats);
          setBeat(position.beat);
          // Soft, short border pulse only. At high tempos skip the visual pulse to avoid rapid flashing.
          const elapsed=position.phase*60000/c.bpm;
          opacity.setValue(flashRef.current&&c.bpm<=180 ? Math.max(0,1-elapsed/160)*(isAccented(c.accentMask,position.beat)?0.85:0.40):0);
        }
      }).catch(()=>{}).finally(()=>{pending=false;});
    },50);
    return()=>{cancelled=true;clearInterval(timer);};
  },[running]);
  const apply=async(next:MetronomeConfig)=>{
    setConfig(next);current.current=next;setTempoText(String(next.bpm));
    if(!active.current)return;
    const id=++generation.current;
    setBusy(true);
    try{await startMetronome(next);if(id===generation.current){setRunning(true);setBeat(0);}}
    
    catch(e){if(id===generation.current){halt();setError(e instanceof Error?e.message:"Audio playback failed.");}}
    finally{if(id===generation.current)setBusy(false);}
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
  const button=(label:string,action:()=>void,selected=false)=><Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={action} style={[styles.button,{backgroundColor:selected?colors.accent:colors.surfaceSecondary,borderWidth:1,borderColor:selected?colors.accent:colors.border}]}><Text style={{color:selected?colors.onAccent:colors.text,fontWeight:"600"}}>{label}</Text></Pressable>;
  const perimeter=flash&&running?<View
    collapsable={false}
    pointerEvents="none"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={styles.perimeter}
  >
    {([styles.pulseTop,styles.pulseBottom,styles.pulseLeft,styles.pulseRight]).map((edge,index)=><Animated.View
      key={index}
      pointerEvents="none"
      style={[styles.pulseStrip,edge,{opacity}]}
    />)}
  </View>:null;
  if(!visible)return <>{perimeter}{running||busy?<Pressable accessibilityRole="button" accessibilityLabel="Stop metronome" onPress={halt} style={[styles.mini,{backgroundColor:colors.elevated,borderWidth:1,borderColor:colors.border}]}><Ionicons name="stop" size={18} color={colors.accent}/><Text style={{color:colors.text,fontWeight:"600"}}>{beatUnits.find(u=>u.value===unit)?.symbol} = {config.bpm}</Text></Pressable>:null}</>;
  return <>{perimeter}<View style={[styles.panel,{backgroundColor:colors.elevated,borderColor:colors.border}]}>
    <View style={styles.row}><Text style={{flex:1,fontSize:18,fontWeight:"700",color:colors.text}}>Metronome</Text><Pressable accessibilityRole="button" accessibilityLabel="Hide metronome" onPress={onClose} style={styles.button}><Ionicons name="close" size={23} color={colors.accent}/></Pressable></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
      <View style={[styles.row,{justifyContent:"center"}]}>
        {button("−5",()=>tempo(config.bpm-5))}{button("−",()=>tempo(config.bpm-1))}
        <View style={{alignItems:"center",flex:1}}>
          <TextInput accessibilityLabel="Tempo in BPM" keyboardType="number-pad" value={tempoText} onChangeText={setTempoText} onEndEditing={()=>{const n=Number(tempoText);tempo(tempoText.trim().length>0&&Number.isFinite(n)?n:config.bpm);}} selectTextOnFocus style={{color:colors.text,fontSize:34,fontWeight:"700",textAlign:"center",minWidth:70}}/>
          <Text style={{color:colors.secondaryText,fontSize:11}}>{beatUnits.find(u=>u.value===unit)?.symbol} = BPM</Text>
        </View>
        {button("+",()=>tempo(config.bpm+1))}{button("+5",()=>tempo(config.bpm+5))}
      </View>
      <View style={[styles.row,{justifyContent:"center",flexWrap:"wrap"}]}>
        {Array.from({length:config.beats},(_,i)=>{const accented=isAccented(config.accentMask,i);return <Pressable key={i} disabled={!customAccentsAvailable&&i!==0} accessibilityRole="button" accessibilityLabel={`Accent beat ${i+1}`} accessibilityState={{selected:accented,disabled:!customAccentsAvailable&&i!==0}} onPress={()=>void apply({...current.current,accentMask:toggleAccent(current.current.accentMask,i)})} style={{width:36,height:36,borderRadius:18,alignItems:"center",justifyContent:"center",backgroundColor:beat===i?colors.accent:colors.surfaceSecondary,borderWidth:accented?2:1,borderColor:accented?colors.accent:colors.border}}><Text style={{color:beat===i?colors.onAccent:colors.text,fontWeight:accented?"700":"400"}}>{i+1}</Text></Pressable>;})}
      </View>
      <Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>{customAccentsAvailable?"Tap beats to toggle accents":"Tap beat 1 to toggle accent; other accents need a new build."}</Text>
      {button("Tap tempo",tap)}
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>BEAT UNIT</Text>
      <View style={[styles.row,{flexWrap:"wrap"}]}>{beatUnits.map(u=><View key={u.value}>{button(u.symbol+" "+u.label,()=>setUnit(u.value),unit===u.value)}</View>)}</View>
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>BEATS PER MEASURE</Text>
      <View style={[styles.row,{justifyContent:"space-between"}]}>{button("−",()=>{const beats=Math.max(1,current.current.beats-1);void apply({...current.current,beats,accentMask:trimAccentMask(current.current.accentMask,beats)});})}<Text style={{color:colors.text,fontSize:19,fontWeight:"600"}}>{config.beats}</Text>{button("+",()=>void apply({...config,beats:Math.min(12,config.beats+1)}))}</View>
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>SUBDIVISION</Text>
      <View style={[styles.row,{flexWrap:"wrap"}]}>{[["None",1],["2",2],["3",3],["4",4]].map(([label,n])=><View key={n} style={{flex:1}}>{button(String(label),()=>void apply({...config,subdivision:Number(n)}),config.subdivision===n)}</View>)}</View>
      {button(flash?"Screen pulse: On":"Screen pulse: Off",()=>setFlash(v=>!v),flash)}
      {flash&&config.bpm>180&&<Text style={{color:colors.secondaryText,fontSize:11}}>Screen pulse disabled above 180 BPM.</Text>}
      <View style={styles.row}><Ionicons name="volume-medium-outline" size={22} color={colors.secondaryText}/><Slider style={{flex:1,height:36}} minimumValue={0} maximumValue={1} value={config.volume} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.separator} onValueChange={volume=>{setConfig(prev=>({...prev,volume}));current.current={...current.current,volume};}} onSlidingComplete={volume=>void setMetronomeVolume(volume).catch(()=>{})}/><Text style={{color:colors.secondaryText}}>{Math.round(config.volume*100)}%</Text></View>
      {!audioAvailable&&<Text style={{color:colors.danger}}>A new native developer build is required.</Text>}
      {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger}}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={!audioAvailable||busy} onPress={()=>void toggle()} style={[styles.button,{backgroundColor:colors.accent,opacity:!audioAvailable||busy?0.5:1}]}><Text style={{color:colors.onAccent,fontWeight:"700"}}>{busy?"Starting…":running?"Stop":"Start"}</Text></Pressable>
    </ScrollView>
  </View></>;
}
const styles=StyleSheet.create({
  // Android draws elevated native siblings above views with only a zIndex.
  // Use real filled strips in an elevated, non-interactive Reader overlay.
  perimeter:{...StyleSheet.absoluteFillObject,zIndex:10000,elevation:1600,shadowColor:"transparent",backgroundColor:"transparent"},
  pulseStrip:{position:"absolute",backgroundColor:"#225BD9"},
  pulseTop:{top:0,left:0,right:0,height:10},
  pulseBottom:{bottom:0,left:0,right:0,height:10},
  pulseLeft:{left:0,top:10,bottom:10,width:10},
  pulseRight:{right:0,top:10,bottom:10,width:10},
  panel:{position:"absolute",right:12,top:80,width:340,maxWidth:"94%",maxHeight:"75%",borderWidth:1,borderRadius:14,padding:12,gap:10,zIndex:2000,elevation:16},
  row:{flexDirection:"row",alignItems:"center",gap:6},
  button:{minHeight:40,borderRadius:8,paddingHorizontal:9,alignItems:"center",justifyContent:"center"},
  mini:{position:"absolute",right:12,top:80,flexDirection:"row",alignItems:"center",gap:8,padding:10,borderRadius:9,zIndex:2000,elevation:8},
});
