import React,{useEffect,useRef,useState} from "react";
import {AppState,PermissionsAndroid,Platform,Pressable,Text,View} from "react-native";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {tunerAvailable,requestTunerPermission,startTuner,stopTuner,tunerFrequency,subscribeAudioInterruption} from "../../native/AriaScoreAudio";
import {pitchReading} from "../../src/services/audio/tuner";
import Svg,{Line,Circle,Path,Text as SvgText} from "react-native-svg";

export default function TunerPanel({active,a4}:{active:boolean;a4:number}) {
  const {colors}=useAppTheme();
  const [listening,setListening]=useState(false);
  const [frequency,setFrequency]=useState(0);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const generation=useRef(0);
  const stop=()=>{generation.current++;setListening(false);setBusy(false);setFrequency(0);void stopTuner().catch(()=>{});};
  useEffect(()=>subscribeAudioInterruption(stop),[]);
  useEffect(()=>{if(!active)stop();},[active]);
  useEffect(()=>{
    const sub=AppState.addEventListener("change",state=>{if(state!=="active")stop();});
    return()=>{sub.remove();generation.current++;void stopTuner().catch(()=>{});};
  },[]);
  useEffect(()=>{
    if(!listening)return;
    let cancelled=false,pending=false;
    const samples:number[]=[];
    const timer=setInterval(()=>{
      if(pending)return;pending=true;
      void tunerFrequency().then(value=>{
        if(cancelled)return;
        if(!Number.isFinite(value)||value<=0){samples.length=0;setFrequency(0);return;}
        if(samples.length&&Math.abs(1200*Math.log2(value/samples[samples.length-1]))>70)samples.length=0;
        samples.push(value);if(samples.length>3)samples.shift();
        setFrequency([...samples].sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
      }).catch(()=>{if(!cancelled)setFrequency(0);}).finally(()=>{pending=false;});
    },100);
    return()=>{cancelled=true;clearInterval(timer);};
  },[listening]);
  const begin=async()=>{
    const id=++generation.current;setBusy(true);setError("");
    try{
      const granted=Platform.OS==="android"
        ?await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)===PermissionsAndroid.RESULTS.GRANTED
        :await requestTunerPermission();
      if(id!==generation.current)return;
      if(!granted)throw new Error("Allow microphone access to use the tuner.");
      await startTuner();
      if(id!==generation.current){await stopTuner();return;}
      setListening(true);
    }catch(e){if(id===generation.current)setError(e instanceof Error?e.message:String(e));}
    finally{if(id===generation.current)setBusy(false);}
  };
  const reading=pitchReading(frequency,a4);
  const cents=reading?.cents??0;
  const inTune=!!reading&&Math.abs(cents)<=5;
  const needle=reading?Math.max(-50,Math.min(50,cents)):0;
  const angle=needle*Math.PI/150;
  return <View style={{gap:10,alignItems:"center"}}>
    <Text style={{fontSize:40,fontWeight:"700",color:inTune?colors.success:colors.text}}>{reading?.name??"—"}</Text>
    <Text style={{color:colors.secondaryText}}>{reading?frequency.toFixed(2)+" Hz · "+(cents>0?"+":"")+cents.toFixed(1)+" cents":listening?"Listening for a note…":"Chromatic tuner"}</Text>
    <Svg width="100%" height={115} viewBox="0 0 280 115">
      <Path d="M 24 100 A 116 116 0 0 1 256 100" fill="none" stroke={colors.separator} strokeWidth={4}/>
      {[-50,-40,-30,-20,-10,0,10,20,30,40,50].map(v=>{
        const a=v*Math.PI/150;
        return <Line key={v} x1={140+Math.sin(a)*104} y1={112-Math.cos(a)*104} x2={140+Math.sin(a)*115} y2={112-Math.cos(a)*115} stroke={v===0?colors.success:colors.secondaryText} strokeWidth={v===0?3:1.5}/>;
      })}
      <SvgText x={46} y={100} fontSize={11} fill={colors.secondaryText}>Flat</SvgText>
      <SvgText x={213} y={100} fontSize={11} fill={colors.secondaryText}>Sharp</SvgText>
      {reading&&<Line x1={140} y1={112} x2={140+Math.sin(angle)*97} y2={112-Math.cos(angle)*97} stroke={inTune?colors.success:colors.accent} strokeWidth={3} strokeLinecap="round"/>}
      <Circle cx={140} cy={112} r={4} fill={colors.secondaryText}/>
    </Svg>
    <Text style={{color:inTune?colors.success:colors.secondaryText,fontWeight:"600"}}>{reading?inTune?"In tune":cents<0?"Flat":"Sharp":"Play or sing one note"}</Text>
    <Pressable accessibilityRole="button" disabled={!tunerAvailable||busy} onPress={()=>listening?stop():void begin()} style={{alignSelf:"stretch",alignItems:"center",padding:12,borderRadius:8,backgroundColor:colors.accent,opacity:!tunerAvailable||busy?0.5:1}}>
      <Text style={{color:colors.onAccent,fontWeight:"700"}}>{busy?"Starting…":listening?"Stop listening":"Start listening"}</Text>
    </Pressable>
    {!tunerAvailable&&<Text style={{color:colors.secondaryText,textAlign:"center",fontSize:12}}>A new native build is required for microphone pitch detection.</Text>}
    {!!error&&<Text style={{color:colors.danger,textAlign:"center"}}>{error}</Text>}
    <Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>Reference A4 = {a4} Hz · Audio analysed locally, not saved.</Text>
  </View>;
}
