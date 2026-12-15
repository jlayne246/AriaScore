import React,{useEffect,useRef,useState} from "react";
import {AppState,PermissionsAndroid,Platform,Pressable,Text,View} from "react-native";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {tunerAvailable,requestTunerPermission,startTuner,stopTuner,tunerFrequency,subscribeAudioInterruption,tunerLevel,tunerSensitivityAvailable,setTunerSensitivity} from "../../native/AriaScoreAudio";
import {pitchReading} from "../../src/services/audio/tuner";
import Svg,{Line,Circle,Path,Text as SvgText} from "react-native-svg";

export default function TunerPanel({active,a4}:{active:boolean;a4:number}) {
  const {colors}=useAppTheme();
  const [listening,setListening]=useState(false);
  const [frequency,setFrequency]=useState(0);
  const [sensitivity,setSensitivity]=useState(1);
  const [level,setLevel]=useState(-100);
  useEffect(()=>{void setTunerSensitivity(sensitivity).catch(()=>{});},[sensitivity]);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const generation=useRef(0);
  const stop=()=>{generation.current++;setListening(false);setBusy(false);setFrequency(0);setLevel(-100);void stopTuner().catch(()=>{});};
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
    let lastValid=0;
    const timer=setInterval(()=>{
      if(pending)return;pending=true;
      void Promise.all([tunerFrequency(),tunerLevel()]).then(([value,db])=>{
        if(cancelled)return;
        setLevel(db);
        if(!Number.isFinite(value)||value<=0){if(Date.now()-lastValid>180){samples.length=0;setFrequency(0);}return;}
        lastValid=Date.now();
        if(samples.length&&Math.abs(1200*Math.log2(value/samples[samples.length-1]))>70)samples.length=0;
        samples.push(value);if(samples.length>3)samples.shift();
        setFrequency([...samples].sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
      }).catch(()=>{if(!cancelled)setFrequency(0);}).finally(()=>{pending=false;});
    },65);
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
      await setTunerSensitivity(sensitivity);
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
    <Svg width="100%" height={128} viewBox="0 0 280 128">
      <Path d="M 40.4 62.5 A 115 115 0 0 1 239.6 62.5" fill="none" stroke={colors.separator} strokeWidth={4}/>
      {[-50,-40,-30,-20,-10,0,10,20,30,40,50].map(v=>{
        const a=v*Math.PI/150;
        return <Line key={v} x1={140+Math.sin(a)*104} y1={120-Math.cos(a)*104} x2={140+Math.sin(a)*115} y2={120-Math.cos(a)*115} stroke={v===0?colors.success:colors.secondaryText} strokeWidth={v===0?3:1.5}/>;
      })}
      <SvgText x={46} y={100} fontSize={11} fill={colors.secondaryText}>Flat</SvgText>
      <SvgText x={213} y={100} fontSize={11} fill={colors.secondaryText}>Sharp</SvgText>
      {reading&&<Line x1={140} y1={120} x2={140+Math.sin(angle)*97} y2={120-Math.cos(angle)*97} stroke={inTune?colors.success:colors.accent} strokeWidth={3} strokeLinecap="round"/>}
      <Circle cx={140} cy={120} r={4} fill={colors.secondaryText}/>
    </Svg>
    <Text style={{color:inTune?colors.success:colors.secondaryText,fontWeight:"600"}}>{reading?inTune?"In tune":cents<0?"Flat":"Sharp":"Play or sing one note"}</Text>
    {tunerSensitivityAvailable&&<View style={{alignSelf:"stretch",gap:5}}>
      <Text style={{color:colors.secondaryText,fontSize:12,textAlign:"center"}}>Sensitivity</Text>
      <View style={{flexDirection:"row",borderRadius:10,padding:3,backgroundColor:colors.surfaceSecondary}}>
        {["Low","Normal","High"].map((label,i)=><Pressable key={label} accessibilityRole="button" accessibilityState={{selected:sensitivity===i}} onPress={()=>setSensitivity(i)} style={{flex:1,alignItems:"center",paddingVertical:8,borderRadius:8,backgroundColor:sensitivity===i?colors.selectedBackground:colors.surfaceSecondary}}><Text style={{color:sensitivity===i?colors.accent:colors.secondaryText,fontWeight:"600"}}>{label}</Text></Pressable>)}
      </View>
      {listening&&<><View style={{height:5,borderRadius:3,backgroundColor:colors.separator,overflow:"hidden"}}><View style={{height:5,backgroundColor:colors.accent,width:`${Math.max(0,Math.min(100,(level+85)/85*100))}%`}}/></View><Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>{level<=-99?"No input":`Input: ${Math.round(level)} dBFS`}{!reading&&level>-75?" · No stable pitch":""}</Text></>}
    </View>}
    <Pressable accessibilityRole="button" disabled={!tunerAvailable||busy} onPress={()=>listening?stop():void begin()} style={{alignSelf:"stretch",alignItems:"center",padding:12,borderRadius:8,backgroundColor:colors.accent,opacity:!tunerAvailable||busy?0.5:1}}>
      <Text style={{color:colors.onAccent,fontWeight:"700"}}>{busy?"Starting…":listening?"Stop listening":"Start listening"}</Text>
    </Pressable>
    {!tunerAvailable&&<Text style={{color:colors.secondaryText,textAlign:"center",fontSize:12}}>A new native build is required for microphone pitch detection.</Text>}
    {!!error&&<Text style={{color:colors.danger,textAlign:"center"}}>{error}</Text>}
    <Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>Reference A4 = {a4} Hz · Audio analysed locally, not saved.</Text>
  </View>;
}
