import React, { useEffect, useRef, useState } from "react";
import { AppState, Pressable, Text, View, StyleSheet, ScrollView, TextInput, Animated } from "react-native";
import Slider from "@react-native-community/slider";
import Svg, { Ellipse, Line, Path, Circle, Text as SvgText } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../utils/theme/useAppTheme";
import { audioAvailable, customAccentsAvailable, startMetronome, stopMetronome, setMetronomeVolume, metronomeFrame, subscribeAudioInterruption, type MetronomeConfig } from "../../native/AriaScoreAudio";
import { clampTempo, tapTempo, beatUnits, trimAccentMask, toggleAccent, isAccented, pulseAtFrame, subdivisionNotation } from "../../src/services/audio/metronome";

import {readMusicPreferences,saveMusicPreferences} from "../../src/services/audio/preferences";

// Draw notation rather than relying on inconsistent system music fonts.
function BeatNote({unit,color,size=26,notation}: {unit:number;color:string;size?:number;notation?:ReturnType<typeof subdivisionNotation>}) {
  const denominator=notation?.denominator??Math.floor(unit);
  const hollow=denominator===2;
  const dotted=notation?.dotted??(unit===2.5||unit===4.5);
  const flags=Math.max(0,Math.log2(denominator)-2);
  return <Svg width={size} height={size} viewBox="0 0 32 36">
    <Ellipse cx={12} cy={27} rx={6.4} ry={4.2} rotation={-20} originX={12} originY={27}
      fill={hollow?"none":color} stroke={color} strokeWidth={hollow?2:1}/>
    <Line x1={17.8} y1={26} x2={17.8} y2={5} stroke={color} strokeWidth={2}/>
    {Array.from({length:flags},(_,i)=><Path key={i} d={`M18 ${5+i*5} C19 ${9+i*5} 27 ${10+i*5} 25 ${16+i*5}`} stroke={color} strokeWidth={1.9} fill="none" strokeLinecap="round"/>)}
    {dotted&&<Circle cx={25} cy={27} r={1.8} fill={color}/>}
    {notation?.tuplet&&<SvgText x={8} y={9} fill={color} fontSize={10} fontWeight="bold" textAnchor="middle">{notation.tuplet}</SvgText>}
  </Svg>;
}

export default function MetronomePanel({visible,focused,onClose,onOpen,pulseOpacity,practiceTempo}: {visible:boolean;focused:boolean;onClose:()=>void;onOpen:()=>void;pulseOpacity:Animated.Value;practiceTempo?:{bpm:number;request:number}}) {
  const {colors}=useAppTheme();
  const [config,setConfig]=useState<MetronomeConfig>({bpm:96,beats:4,subdivision:1,accentMask:1,volume:0.7});
  const [running,setRunning]=useState(false);
  const [beat,setBeat]=useState(-1);
  const [unit,setUnit]=useState<number>(4);
  const [flash,setFlash]=useState(false);
  const opacity=pulseOpacity;
  const pulseAnimation=useRef<Animated.CompositeAnimation|null>(null);
  const clearPulse=()=>{pulseAnimation.current?.stop();pulseAnimation.current=null;opacity.stopAnimation();opacity.setValue(0);};
  const flashRef=useRef(false);
  flashRef.current=flash;
  useEffect(()=>{if(!flash){clearPulse();}},[flash,opacity]);
  const [error,setError]=useState("");
  const [tempoText,setTempoText]=useState("96");
  const [busy,setBusy]=useState(false);
  const taps=useRef<number[]>([]);
  const generation=useRef(0);
  const current=useRef(config);
  current.current=config;
  const active=useRef(false);
  const [prefsReady,setPrefsReady]=useState(false);
  useEffect(()=>{let live=true;void readMusicPreferences().then(({metronome:m})=>{if(!live)return;const next={bpm:m.bpm,beats:m.beats,subdivision:m.subdivision,accentMask:customAccentsAvailable?m.accentMask:m.accentMask&1,volume:m.volume};setConfig(next);current.current=next;setTempoText(String(m.bpm));setUnit(m.unit);setFlash(m.flash);setPrefsReady(true);});return()=>{live=false;};},[]);
  useEffect(()=>{if(prefsReady)void saveMusicPreferences("metronome",{...config,unit,flash}).catch(()=>{});},[prefsReady,config,unit,flash]);
  const halt=()=>{
    generation.current++;active.current=false;setRunning(false);setBusy(false);setBeat(-1);clearPulse();
    void stopMetronome().catch(()=>{});
  };
  useEffect(()=>subscribeAudioInterruption(()=>{if(active.current)halt();}),[]);
  useEffect(()=>{
    if(!focused)halt();
  },[focused]);
  useEffect(()=>{
    const sub=AppState.addEventListener("change",state=>{if(state!=="active")halt();});
    return()=>{sub.remove();generation.current++;active.current=false;clearPulse();void stopMetronome().catch(()=>{});};
  },[]);
  useEffect(()=>{
    if(!running)return;
    let cancelled=false, pending=false;
    let lastPulse=-1, lastFrame=-1, lastGeneration=-1;
    const poll=()=>{
      if(pending)return;
      pending=true;
      const sampledGeneration=generation.current;
      void metronomeFrame().then(frame=>{
        if(!cancelled&&active.current&&sampledGeneration===generation.current&&frame<0){halt();return;}
        if(!cancelled&&active.current&&sampledGeneration===generation.current&&frame>=0){
          const c=current.current;
          const position=pulseAtFrame(frame,c.bpm,c.beats);
          setBeat(position.beat);
          const barFrames=Math.round(48000*60*c.beats/c.bpm);
          const pulse=Math.floor(frame/barFrames)*c.beats+position.beat;
          // Native playback positions may restart after a configuration change.
          if(lastGeneration!==sampledGeneration || frame<lastFrame)lastPulse=-1;
          lastGeneration=sampledGeneration;
          lastFrame=frame;
          if(pulse!==lastPulse){
            lastPulse=pulse;
            if(flashRef.current&&c.bpm<=180){
              clearPulse();
              opacity.setValue(isAccented(c.accentMask,position.beat)?0.85:0.45);
              const animation=Animated.sequence([
                Animated.delay(40),
                Animated.timing(opacity,{toValue:0,duration:120,useNativeDriver:true}),
              ]);
              pulseAnimation.current=animation;
              animation.start(()=>{if(pulseAnimation.current===animation)pulseAnimation.current=null;});
            }
          }
        }
      }).catch(()=>{}).finally(()=>{pending=false;});
    };
    poll();
    const timer=setInterval(poll,25);
    return()=>{cancelled=true;clearInterval(timer);clearPulse();};
  },[running]);
  const apply=async(next:MetronomeConfig)=>{
    setConfig(next);current.current=next;setTempoText(String(next.bpm));
    if(!active.current)return;
    const id=++generation.current;
    clearPulse();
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
  useEffect(()=>{if(prefsReady&&practiceTempo)tempo(practiceTempo.bpm);},[prefsReady,practiceTempo]);
  const tap=()=>{
    const now=Date.now();
    if(now-(taps.current[taps.current.length-1]??0)>3000)taps.current=[];
    taps.current=[...taps.current,now].slice(-5);
    const bpm=tapTempo(taps.current);if(bpm!==null)tempo(bpm);
  };
  const button=(label:string,action:()=>void,selected=false)=><Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={action} style={[styles.button,{backgroundColor:selected?colors.accent:colors.surfaceSecondary,borderWidth:1,borderColor:selected?colors.accent:colors.border}]}><Text style={{color:selected?colors.onAccent:colors.text,fontWeight:"600"}}>{label}</Text></Pressable>;
  if(!prefsReady)return null;
  if(!visible)return running||busy?(
    <View style={[styles.mini,{backgroundColor:colors.elevated,borderColor:colors.border}]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open metronome controls"
        onPress={onOpen} style={styles.miniOpen}>
        <BeatNote unit={unit} color={colors.accent} size={23}/>
        <Text style={{color:colors.text,fontSize:14,fontWeight:"700"}}>{config.bpm} BPM</Text>
        <Ionicons name="chevron-down" size={16} color={colors.secondaryText}/>
      </Pressable>
      <View style={{width:StyleSheet.hairlineWidth,height:26,backgroundColor:colors.separator}}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Stop metronome"
        onPress={halt} style={styles.miniStop}>
        <Ionicons name="stop" size={19} color={colors.danger}/>
      </Pressable>
    </View>
  ):null;
  return <><View style={[styles.panel,{backgroundColor:colors.elevated,borderColor:colors.border}]}>
    <View style={styles.row}><Text style={{flex:1,fontSize:18,fontWeight:"700",color:colors.text}}>Metronome</Text><Pressable accessibilityRole="button" accessibilityLabel="Hide metronome" onPress={onClose} style={styles.button}><Ionicons name="close" size={23} color={colors.accent}/></Pressable></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
      <View style={[styles.row,{justifyContent:"center"}]}>
        {button("−5",()=>tempo(config.bpm-5))}{button("−",()=>tempo(config.bpm-1))}
        <View style={{alignItems:"center",flex:1}}>
          <TextInput accessibilityLabel="Tempo in BPM" keyboardType="number-pad" value={tempoText} onChangeText={setTempoText} onEndEditing={()=>{const n=Number(tempoText);tempo(tempoText.trim().length>0&&Number.isFinite(n)?n:config.bpm);}} selectTextOnFocus style={{color:colors.text,fontSize:34,fontWeight:"700",textAlign:"center",minWidth:70}}/>
          <View style={{flexDirection:"row",alignItems:"center",gap:3}}>
            <BeatNote unit={unit} color={colors.secondaryText} size={19}/>
            <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"500"}}>= BPM</Text>
          </View>
        </View>
        {button("+",()=>tempo(config.bpm+1))}{button("+5",()=>tempo(config.bpm+5))}
      </View>
      <View style={[styles.row,{justifyContent:"center",flexWrap:"wrap"}]}>
        {Array.from({length:config.beats},(_,i)=>{const accented=isAccented(config.accentMask,i);return <Pressable key={i} disabled={!customAccentsAvailable&&i!==0} accessibilityRole="button" accessibilityLabel={`Accent beat ${i+1}`} accessibilityState={{selected:accented,disabled:!customAccentsAvailable&&i!==0}} onPress={()=>void apply({...current.current,accentMask:toggleAccent(current.current.accentMask,i)})} style={{width:36,height:36,borderRadius:18,alignItems:"center",justifyContent:"center",backgroundColor:beat===i?colors.accent:colors.surfaceSecondary,borderWidth:accented?2:1,borderColor:accented?colors.accent:colors.border}}><Text style={{color:beat===i?colors.onAccent:colors.text,fontWeight:accented?"700":"400"}}>{i+1}</Text></Pressable>;})}
      </View>
      <Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>{customAccentsAvailable?"Tap beats to toggle accents":"Tap beat 1 to toggle accent; other accents need a new build."}</Text>
      {button("Tap tempo",tap)}
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>BEAT UNIT</Text>
      <View style={styles.unitGrid}>
        {[[2,4,8],[2.5,4.5]].map((row,index)=><View key={index} style={styles.unitRow}>
          {row.map(value=>{
            const u=beatUnits.find(item=>item.value===value)!;
            const selected=unit===value;
            const color=selected?colors.onAccent:colors.text;
            return <Pressable key={value} accessibilityRole="button" accessibilityLabel={u.label}
              accessibilityState={{selected}} onPress={()=>setUnit(value)}
              style={[styles.unitTile,{backgroundColor:selected?colors.accent:colors.surfaceSecondary,borderColor:selected?colors.accent:colors.border}]}>
              <BeatNote unit={value} color={color} size={27}/>
              <Text style={[styles.unitLabel,{color}]}>{u.label}</Text>
            </Pressable>;
          })}
        </View>)}
      </View>
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>BEATS PER MEASURE</Text>
      <View style={[styles.row,{justifyContent:"space-between"}]}>{button("−",()=>{const beats=Math.max(1,current.current.beats-1);void apply({...current.current,beats,accentMask:trimAccentMask(current.current.accentMask,beats)});})}<Text style={{color:colors.text,fontSize:19,fontWeight:"600"}}>{config.beats}</Text>{button("+",()=>void apply({...config,beats:Math.min(12,config.beats+1)}))}</View>
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>SUBDIVISION</Text>
      <View style={styles.unitRow}>
        {[1,2,3,4].map(n=>{
          const notation=subdivisionNotation(unit,n);
          const selected=config.subdivision===n;
          const color=selected?colors.onAccent:colors.text;
          return <Pressable key={n} accessibilityRole="button" accessibilityLabel={notation.label}
            accessibilityState={{selected}} onPress={()=>void apply({...current.current,subdivision:n})}
            style={[styles.unitTile,{backgroundColor:selected?colors.accent:colors.surfaceSecondary,borderColor:selected?colors.accent:colors.border}]}>
            <BeatNote unit={unit} notation={notation} color={color} size={29}/>
            <Text style={[styles.unitLabel,{color}]}>{n===1?"None":n+" per beat"}</Text>
          </Pressable>;
        })}
      </View>
      <Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>{subdivisionNotation(unit,config.subdivision).label}</Text>
      {button(flash?"Screen pulse: On":"Screen pulse: Off",()=>setFlash(v=>!v),flash)}
      {flash&&config.bpm>180&&<Text style={{color:colors.secondaryText,fontSize:11}}>Screen pulse disabled above 180 BPM.</Text>}
      <View style={styles.row}><Ionicons name="volume-medium-outline" size={22} color={colors.secondaryText}/><Slider style={{flex:1,height:36}} minimumValue={0} maximumValue={1} value={config.volume} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.trackInactive} thumbTintColor={colors.accent} onValueChange={volume=>{setConfig(prev=>({...prev,volume}));current.current={...current.current,volume};}} onSlidingComplete={volume=>void setMetronomeVolume(volume).catch(()=>{})}/><Text style={{color:colors.secondaryText}}>{Math.round(config.volume*100)}%</Text></View>
      {!audioAvailable&&<Text style={{color:colors.danger}}>A new native developer build is required.</Text>}
      {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger}}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={!audioAvailable||busy} onPress={()=>void toggle()} style={[styles.button,{backgroundColor:colors.accent,opacity:!audioAvailable||busy?0.5:1}]}><Text style={{color:colors.onAccent,fontWeight:"700"}}>{busy?"Starting…":running?"Stop":"Start"}</Text></Pressable>
    </ScrollView>
  </View></>;
}
const styles=StyleSheet.create({
  panel:{position:"absolute",right:12,top:80,width:340,maxWidth:"94%",maxHeight:"75%",borderWidth:1,borderRadius:14,padding:12,gap:10,zIndex:2000,elevation:16},
  unitGrid:{gap:6},
  unitRow:{flexDirection:"row",gap:6},
  unitTile:{flex:1,minWidth:0,minHeight:62,borderWidth:1,borderRadius:9,paddingVertical:5,paddingHorizontal:3,alignItems:"center",justifyContent:"center",gap:2},
  unitLabel:{fontSize:12,fontWeight:"600",textAlign:"center"},
  row:{flexDirection:"row",alignItems:"center",gap:6},
  button:{minHeight:40,borderRadius:8,paddingHorizontal:9,alignItems:"center",justifyContent:"center"},
  mini:{position:"absolute",right:12,top:80,flexDirection:"row",alignItems:"center",borderWidth:1,borderRadius:12,zIndex:2000,elevation:8},
  miniOpen:{minHeight:44,flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:10},
  miniStop:{width:44,height:44,alignItems:"center",justifyContent:"center"},
});
