import React,{useEffect,useRef,useState} from "react";
import {AppState,Pressable,Text,View,StyleSheet,useWindowDimensions,ScrollView} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import Slider from "@react-native-community/slider";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {tonesAvailable,playTone,stopTone} from "../../native/AriaScoreAudio";
import {noteFrequency,noteName,octaveKeys} from "../../src/services/audio/pitch";
import TunerPanel from "./TunerPanel";

export default function PitchKeyboardPanel({visible,focused,onClose,mode,onDockHeight}:{visible:boolean;focused:boolean;onClose:()=>void;mode:"pitch"|"keyboard";onDockHeight:(height:number)=>void}) {
  const {colors}=useAppTheme();
  const {width,height}=useWindowDimensions();
  const insets=useSafeAreaInsets();
  const [pitchTab,setPitchTab]=useState<"reference"|"tuner">("reference");
  const [keySize,setKeySize]=useState<"small"|"medium"|"large">("medium");
  const scrollRef=useRef<ScrollView>(null);
  const scrollX=useRef(0);
  const keyWidth=keySize==="small"?36:keySize==="medium"?52:72;
  const previousWidth=useRef(keyWidth);
  const initialized=useRef(false);
  const [midi,setMidi]=useState(69);
  const [a4,setA4]=useState(440);
  const [volume,setVolume]=useState(0.6);
  const [playing,setPlaying]=useState<number|null>(null);
  const [error,setError]=useState("");
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const generation=useRef(0);
  const stop=()=>{
    generation.current++;
    if(timer.current)clearTimeout(timer.current);
    timer.current=null;
    setPlaying(null);
    void stopTone().catch(()=>{});
  };
  useEffect(()=>{stop();},[visible,focused,mode,pitchTab]);
  useEffect(()=>{if(!visible||mode!=="keyboard"){onDockHeight(0);initialized.current=false;}},[visible,mode,onDockHeight]);
  useEffect(()=>{
    const subscription=AppState.addEventListener("change",s=>{if(s!=="active")stop();});
    return()=>{subscription.remove();generation.current++;if(timer.current)clearTimeout(timer.current);void stopTone().catch(()=>{});};
  },[]);
  const sound=async(note:number,piano:boolean)=>{
    if(!tonesAvailable)return;
    const id=++generation.current;
    if(timer.current)clearTimeout(timer.current);
    setPlaying(note);setError("");
    const duration=piano?0.65:10;
    try {
      await playTone(noteFrequency(note,a4),duration,volume,piano);
      if(id!==generation.current)return;
      timer.current=setTimeout(()=>{if(id===generation.current){setPlaying(null);void stopTone().catch(()=>{});}},duration*1000);
    } catch(e) {if(id===generation.current){setPlaying(null);setError(e instanceof Error?e.message:"Unable to play tone.");}}
  };
  const button=(label:string,onPress:()=>void,selected=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress}
    style={[styles.button,{backgroundColor:selected?colors.accent:colors.surfaceSecondary,borderColor:colors.border,opacity:disabled?0.5:1}]}>
    <Text style={{color:selected?colors.onAccent:colors.text,fontWeight:"600"}}>{label}</Text>
  </Pressable>;
  if(!visible)return null;
  const docked=mode==="keyboard";
  const keyHeight=Math.max(72,Math.min(keySize==="small"?100:keySize==="medium"?145:200,height*0.24));
  const octaves=Array.from({length:7},(_,i)=>octaveKeys(i));
  const whiteWidth=keyWidth;
  const blackWidth=whiteWidth*0.58;
  const changeSize=(size:typeof keySize)=>{stop();previousWidth.current=keyWidth;setKeySize(size);};
  return <View onLayout={docked?e=>onDockHeight(e.nativeEvent.layout.height):undefined} style={[styles.panel,docked?styles.dock:{position:"absolute",right:12,top:80,width:Math.min(380,width-24),borderRadius:14},{backgroundColor:colors.elevated,borderColor:colors.border},docked&&{paddingBottom:Math.max(8,insets.bottom)}]}>
    <View style={styles.row}><Text style={{flex:1,color:colors.text,fontSize:18,fontWeight:"700"}}>{docked?"Keyboard":"Pitch & Tuner"}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close pitch and keyboard" onPress={()=>{stop();onClose();}} style={styles.close}>
        <Ionicons name="close" size={24} color={colors.accent}/>
      </Pressable>
    </View>
    {!docked&&<View style={styles.row}>{button("Pitch reference",()=>setPitchTab("reference"),pitchTab==="reference")}{button("Tuner",()=>setPitchTab("tuner"),pitchTab==="tuner")}</View>}
    <View style={[styles.row,{justifyContent:docked?"center":"space-between"}]}>
      {button("−",()=>{stop();setA4(v=>Math.max(415,v-1));})}
      <Text style={{color:colors.text,fontWeight:"600"}}>A4 = {a4} Hz</Text>
      {button("+",()=>{stop();setA4(v=>Math.min(466,v+1));})}
      {button("440",()=>{stop();setA4(440);})}
    </View>
    {mode==="pitch"?(pitchTab==="tuner"?<TunerPanel active={visible&&focused} a4={a4}/>:<>
      <Text style={{fontSize:38,color:colors.text,fontWeight:"700",textAlign:"center"}}>{noteName(midi)}</Text>
      <Text style={{color:colors.secondaryText,textAlign:"center"}}>{noteFrequency(midi,a4).toFixed(2)} Hz · Equal temperament</Text>
      <View style={[styles.row,{justifyContent:"center"}]}>
        {button("− octave",()=>{stop();setMidi(v=>Math.max(24,v-12));},false,midi<=24)}
        {button("−",()=>{stop();setMidi(v=>Math.max(24,v-1));},false,midi<=24)}
        {button("+",()=>{stop();setMidi(v=>Math.min(95,v+1));},false,midi>=95)}
        {button("+ octave",()=>{stop();setMidi(v=>Math.min(95,v+12));},false,midi>=95)}
      </View>
      <View style={[styles.row,{justifyContent:"center"}]}>
        {button("A4",()=>{stop();setMidi(69);})}
        {button(playing!==null?"Stop tone":"Play tone",()=>playing!==null?stop():void sound(midi,false),playing!==null,!tonesAvailable)}
      </View>
      <Text style={{color:colors.secondaryText,fontSize:11,textAlign:"center"}}>Pure tone · 10 seconds</Text>
    </>):<>
      <View style={[styles.row,{justifyContent:"space-between"}]}>
        <View style={styles.row}><Text style={{color:colors.secondaryText,fontSize:12}}>Key size</Text>
          {(["small","medium","large"] as const).map(size=><View key={size}>{button(size==="small"?"S":size==="medium"?"M":"L",()=>changeSize(size),size===keySize)}</View>)}
        </View>
        {button("Middle C",()=>scrollRef.current?.scrollTo({x:28*keyWidth,animated:true}))}
      </View>
      <ScrollView horizontal ref={scrollRef} showsHorizontalScrollIndicator nestedScrollEnabled
        onScroll={e=>{scrollX.current=e.nativeEvent.contentOffset.x;}} scrollEventThrottle={16}
        onContentSizeChange={()=>{
          const x=initialized.current?scrollX.current*keyWidth/previousWidth.current:28*keyWidth;
          initialized.current=true;previousWidth.current=keyWidth;
          scrollRef.current?.scrollTo({x,animated:false});
        }}>
        <View style={[styles.keyboard,{height:keyHeight,width:49*keyWidth}]}>
          <View style={{flexDirection:"row",flex:1}}>
            {octaves.flatMap(o=>o.white).map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={noteName(n)} disabled={!tonesAvailable}
              onPress={()=>void sound(n,true)} style={[styles.white,{width:whiteWidth,backgroundColor:playing===n?"#A9C8FF":"#FFFFFF"}]}>
              <Text style={{color:"#333333",fontSize:11,fontWeight:"600"}}>{noteName(n)}</Text>
            </Pressable>)}
          </View>
          {octaves.flatMap((o,i)=>o.black.map(k=>({...k,after:k.after+7*i}))).map(k=><Pressable key={k.midi} accessibilityRole="button" accessibilityLabel={noteName(k.midi)} disabled={!tonesAvailable}
            onPress={()=>void sound(k.midi,true)} style={[styles.black,{left:(k.after+1)*whiteWidth-blackWidth/2,width:blackWidth,height:keyHeight*0.62,backgroundColor:playing===k.midi?"#3978DB":"#20242B"}]}/>)}
        </View>
      </ScrollView>
      <Text style={{color:colors.secondaryText,textAlign:"center",fontSize:12}}>{playing===null?"Tap a key to hear its pitch":noteName(playing)+" · "+noteFrequency(playing,a4).toFixed(2)+" Hz"}</Text>
    </>}
    {(docked||pitchTab==="reference")&&<View style={styles.row}><Ionicons name="volume-medium-outline" size={22} color={colors.secondaryText}/>
      <Slider style={{flex:1,height:36}} minimumValue={0} maximumValue={1} value={volume} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.separator} thumbTintColor={colors.accent} onSlidingComplete={v=>{stop();setVolume(v);}}/>
      <Text style={{color:colors.secondaryText}}>{Math.round(volume*100)}%</Text>
    </View>}
    {!tonesAvailable&&(docked||pitchTab==="reference")&&<Text style={{color:colors.secondaryText,fontSize:12}}>A new native developer build is required for audio playback.</Text>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger}}>{error}</Text>}
  </View>;
}
const styles=StyleSheet.create({
  panel:{borderWidth:1,padding:12,gap:8,zIndex:2100,elevation:24},
  dock:{flexShrink:0,borderTopLeftRadius:14,borderTopRightRadius:14,paddingHorizontal:12,paddingTop:6},
  row:{flexDirection:"row",alignItems:"center",gap:6,flexWrap:"wrap"},
  button:{minHeight:42,borderWidth:1,borderRadius:8,paddingHorizontal:10,alignItems:"center",justifyContent:"center"},
  close:{width:44,height:44,alignItems:"center",justifyContent:"center"},
  keyboard:{height:140,position:"relative",borderRadius:6,overflow:"hidden",borderWidth:1,borderColor:"#6B7280"},
  white:{borderRightWidth:1,borderColor:"#9CA3AF",justifyContent:"flex-end",alignItems:"center",paddingBottom:9},
  black:{position:"absolute",top:0,height:88,borderBottomLeftRadius:5,borderBottomRightRadius:5,zIndex:2,elevation:3},
});
