import React,{useEffect,useRef,useState} from "react";
import {AppState,Pressable,Text,View,StyleSheet,useWindowDimensions} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import Slider from "@react-native-community/slider";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {tonesAvailable,playTone,stopTone} from "../../native/AriaScoreAudio";
import {noteFrequency,noteName,octaveKeys} from "../../src/services/audio/pitch";

export default function PitchKeyboardPanel({visible,focused,onClose}:{visible:boolean;focused:boolean;onClose:()=>void}) {
  const {colors}=useAppTheme();
  const {width,height}=useWindowDimensions();
  const insets=useSafeAreaInsets();
  const [mode,setMode]=useState<"pitch"|"keyboard">("pitch");
  const [octave,setOctave]=useState(4);
  const [midi,setMidi]=useState(69);
  const [a4,setA4]=useState(440);
  const [volume,setVolume]=useState(0.6);
  const [playing,setPlaying]=useState<number|null>(null);
  const [error,setError]=useState("");
  const [keyWidth,setKeyWidth]=useState(0);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const generation=useRef(0);
  const stop=()=>{
    generation.current++;
    if(timer.current)clearTimeout(timer.current);
    timer.current=null;
    setPlaying(null);
    void stopTone().catch(()=>{});
  };
  useEffect(()=>{if(!visible||!focused)stop();},[visible,focused]);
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
  const keyHeight=Math.max(88,Math.min(180,height*0.22));
  const keys=octaveKeys(octave);
  const whiteWidth=keyWidth/7;
  const blackWidth=whiteWidth*0.58;
  return <View style={[styles.panel,docked?styles.dock:{right:12,top:80,width:Math.min(380,width-24),borderRadius:14},{backgroundColor:colors.elevated,borderColor:colors.border},docked&&{paddingBottom:Math.max(8,insets.bottom)}]}>
    <View style={styles.row}><Text style={{flex:1,color:colors.text,fontSize:18,fontWeight:"700"}}>{docked?"Keyboard":"Pitch reference"}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close pitch and keyboard" onPress={()=>{stop();onClose();}} style={styles.close}>
        <Ionicons name="close" size={24} color={colors.accent}/>
      </Pressable>
    </View>
    <View style={styles.row}>{button("Pitch reference",()=>{stop();setMode("pitch");},mode==="pitch")}{button("Keyboard",()=>{stop();setMode("keyboard");},mode==="keyboard")}</View>
    <View style={[styles.row,{justifyContent:docked?"center":"space-between"}]}>
      {button("−",()=>{stop();setA4(v=>Math.max(415,v-1));})}
      <Text style={{color:colors.text,fontWeight:"600"}}>A4 = {a4} Hz</Text>
      {button("+",()=>{stop();setA4(v=>Math.min(466,v+1));})}
      {button("440",()=>{stop();setA4(440);})}
    </View>
    {mode==="pitch"?<>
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
    </>:<>
      <View style={[styles.row,{justifyContent:"space-between"}]}>
        {button("− octave",()=>{stop();setOctave(v=>Math.max(1,v-1));},false,octave<=1)}
        <Text style={{color:colors.text,fontWeight:"600"}}>Octave {octave}</Text>
        {button("+ octave",()=>{stop();setOctave(v=>Math.min(6,v+1));},false,octave>=6)}
      </View>
      <View onLayout={e=>setKeyWidth(e.nativeEvent.layout.width)} style={[styles.keyboard,{height:keyHeight}]}>
        <View style={{flexDirection:"row",flex:1}}>
          {keys.white.map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={noteName(n)} disabled={!tonesAvailable}
            onPressIn={()=>void sound(n,true)} style={[styles.white,{backgroundColor:playing===n?"#A9C8FF":"#FFFFFF"}]}>
            <Text style={{color:"#333333",fontSize:12,fontWeight:"600"}}>{noteName(n)}</Text>
          </Pressable>)}
        </View>
        {keyWidth>0&&keys.black.map(k=><Pressable key={k.midi} accessibilityRole="button" accessibilityLabel={noteName(k.midi)} disabled={!tonesAvailable}
          onPressIn={()=>void sound(k.midi,true)} style={[styles.black,{left:(k.after+1)*whiteWidth-blackWidth/2,width:blackWidth,height:keyHeight*0.62,backgroundColor:playing===k.midi?"#3978DB":"#20242B"}]}/>)}
      </View>
      <Text style={{color:colors.secondaryText,textAlign:"center",fontSize:12}}>{playing===null?"Tap a key to hear its pitch":noteName(playing)+" · "+noteFrequency(playing,a4).toFixed(2)+" Hz"}</Text>
    </>}
    <View style={styles.row}><Ionicons name="volume-medium-outline" size={22} color={colors.secondaryText}/>
      <Slider style={{flex:1,height:36}} minimumValue={0} maximumValue={1} value={volume} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.separator} thumbTintColor={colors.accent} onSlidingComplete={v=>{stop();setVolume(v);}}/>
      <Text style={{color:colors.secondaryText}}>{Math.round(volume*100)}%</Text>
    </View>
    {!tonesAvailable&&<Text style={{color:colors.secondaryText,fontSize:12}}>A new native developer build is required for audio playback.</Text>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger}}>{error}</Text>}
  </View>;
}
const styles=StyleSheet.create({
  panel:{position:"absolute",borderWidth:1,padding:12,gap:8,zIndex:2100,elevation:24},
  dock:{left:0,right:0,bottom:0,borderTopLeftRadius:14,borderTopRightRadius:14,paddingHorizontal:12,paddingTop:6},
  row:{flexDirection:"row",alignItems:"center",gap:6,flexWrap:"wrap"},
  button:{minHeight:42,borderWidth:1,borderRadius:8,paddingHorizontal:10,alignItems:"center",justifyContent:"center"},
  close:{width:44,height:44,alignItems:"center",justifyContent:"center"},
  keyboard:{height:140,position:"relative",borderRadius:6,overflow:"hidden",borderWidth:1,borderColor:"#6B7280"},
  white:{flex:1,borderRightWidth:1,borderColor:"#9CA3AF",justifyContent:"flex-end",alignItems:"center",paddingBottom:9},
  black:{position:"absolute",top:0,height:88,borderBottomLeftRadius:5,borderBottomRightRadius:5,zIndex:2,elevation:3},
});
