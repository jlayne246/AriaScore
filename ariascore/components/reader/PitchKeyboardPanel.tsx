import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import {AppState,Pressable,Text,View,StyleSheet,useWindowDimensions,ScrollView,PanResponder,Animated,type GestureResponderEvent} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import Slider from "@react-native-community/slider";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {tonesAvailable,playTone,stopTone,polyphonyAvailable,noteOn,noteOff,allNotesOff,strikeAvailable,strikeNote,subscribeAudioInterruption,noteReleaseAvailable,releaseNote} from "../../native/AriaScoreAudio";
import {noteFrequency,noteName,octaveKeys,keyboardNoteAt,keyboardNoteChanges} from "../../src/services/audio/pitch";
import TunerPanel from "./TunerPanel";
import Svg,{Rect} from "react-native-svg";
import {readMusicPreferences,saveMusicPreferences} from "../../src/services/audio/preferences";
import type {KeyboardSessionPreferences} from "../../types";

export default function PitchKeyboardPanel({visible,focused,onClose,mode,onDockHeight,dockHeight,dockInteractive,dockAnchored,initialKeyboardPreferences,onKeyboardPreferences}:{visible:boolean;focused:boolean;onClose:()=>void;mode:"pitch"|"keyboard";onDockHeight:(height:number)=>void;dockHeight:Animated.Value;dockInteractive:boolean;dockAnchored:boolean;initialKeyboardPreferences?:KeyboardSessionPreferences;onKeyboardPreferences?:(preferences:KeyboardSessionPreferences)=>void}) {
  const {colors}=useAppTheme();
  const {width,height}=useWindowDimensions();
  const insets=useSafeAreaInsets();
  const [measuredDock,setMeasuredDock]=useState(0);
  useEffect(()=>{if(!visible||mode!=="keyboard")setMeasuredDock(0);},[visible,mode]);
  // The visible portion is exactly the space reserved by the score.
  const dockTranslation=React.useMemo(()=>Animated.subtract(measuredDock,dockHeight),[measuredDock,dockHeight]);
  const [pitchTab,setPitchTab]=useState<"reference"|"tuner">("reference");
  const [keyWidth,setKeyWidth]=useState(52);
  const [keyHeightPreference,setKeyHeightPreference]=useState(130);
  const resizeStart=useRef(130);
  const heightRef=useRef(130);
  const maxHeightRef=useRef(300);
  const resizeResponder=useRef(PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onMoveShouldSetPanResponder:()=>true,
    onPanResponderGrant:()=>{resizeStart.current=heightRef.current;},
    onPanResponderMove:(_,gesture)=>setKeyHeightPreference(Math.max(72,Math.min(maxHeightRef.current,resizeStart.current-gesture.dy))),
    onPanResponderTerminationRequest:()=>false,
  })).current;
  const [locked,setLocked]=useState(false);
  const [viewportWidth,setViewportWidth]=useState(0);
  const [overviewWidth,setOverviewWidth]=useState(0);
  const [offset,setOffset]=useState(0);
  const drag=useRef({pageX:0,start:0});
  const pendingOffset=useRef<number|null>(null);
  const contentWidthRef=useRef(0);
  const viewportWidthRef=useRef(0);
  const scrollRef=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollX=useRef(0);
  const initialized=useRef(false);
  const [midi,setMidi]=useState(69);
  const [a4,setA4]=useState(440);
  const [volume,setVolume]=useState(0.6);
  const [playing,setPlaying]=useState<number|null>(null);
  const [held,setHeld]=useState<number[]>([]);
  const [sustain,setSustain]=useState(true);
  const [prefsReady,setPrefsReady]=useState(false);
  const savedCenter=useRef(28.5);
  const initialPreferences=useRef(initialKeyboardPreferences);
  useEffect(()=>{let live=true;void readMusicPreferences().then(({keyboard})=>{if(!live)return;const k=initialPreferences.current??keyboard;setA4(k.a4);setVolume(k.volume);setKeyWidth(k.keyWidth);setKeyHeightPreference(k.keyHeight);setLocked(k.locked);setSustain(k.sustain);savedCenter.current=k.center;setPrefsReady(true);});return()=>{live=false;};},[]);
  useEffect(()=>{if(prefsReady)void saveMusicPreferences("keyboard",{a4,volume,keyWidth,keyHeight:keyHeightPreference,locked,sustain}).catch(()=>{});},[prefsReady,a4,volume,keyWidth,keyHeightPreference,locked,sustain]);
  useEffect(()=>{if(!prefsReady||!visible||mode!=="keyboard"||!viewportWidth||!initialized.current)return;const center=(offset+viewportWidth/2)/keyWidth;savedCenter.current=center;const timer=setTimeout(()=>{void saveMusicPreferences("keyboard",{center}).catch(()=>{});},250);return()=>clearTimeout(timer);},[prefsReady,offset,viewportWidth,keyWidth,visible,mode]);
  // Capture the current center immediately for route replacement, even if the
  // debounced durable preference write has not happened yet.
  useLayoutEffect(()=>{
    if(!prefsReady||!visible||mode!=="keyboard")return;
    const center=initialized.current&&viewportWidth>0
      ? Math.max(0,Math.min(49,((pendingOffset.current??scrollX.current)+viewportWidth/2)/keyWidth))
      : savedCenter.current;
    onKeyboardPreferences?.({a4,volume,keyWidth,keyHeight:keyHeightPreference,center,locked,sustain});
  },[prefsReady,visible,mode,a4,volume,keyWidth,keyHeightPreference,offset,viewportWidth,locked,sustain,onKeyboardPreferences]);
  const heldRef=useRef(new Set<number>());
  const fingers=useRef(new Map<number,number>());
  const sustainReleases=useRef(new Map<number,ReturnType<typeof setTimeout>>());
  const clearSustainReleases=()=>{for(const timer of sustainReleases.current.values())clearTimeout(timer);sustainReleases.current.clear();};
  const keyboardOrigin=useRef<{x:number;y:number}|null>(null);
  const [error,setError]=useState("");
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const generation=useRef(0);
  const stop=()=>{
    generation.current++;
    if(timer.current)clearTimeout(timer.current);
    timer.current=null;
    setPlaying(null);
    clearSustainReleases();heldRef.current.clear();fingers.current.clear();keyboardOrigin.current=null;setHeld([]);
    void allNotesOff().catch(()=>{});
    void stopTone().catch(()=>{});
  };
  useEffect(()=>{stop();},[visible,focused,mode,pitchTab]);
  useEffect(()=>subscribeAudioInterruption(stop),[]);
  useEffect(()=>{if(!visible||mode!=="keyboard"){onDockHeight(0);initialized.current=false;pendingOffset.current=null;contentWidthRef.current=0;viewportWidthRef.current=0;setViewportWidth(0);}},[visible,mode,onDockHeight]);
  useEffect(()=>{
    const subscription=AppState.addEventListener("change",s=>{if(s!=="active")stop();});
    return()=>{subscription.remove();clearSustainReleases();generation.current++;if(timer.current)clearTimeout(timer.current);void allNotesOff().catch(()=>{});void stopTone().catch(()=>{});};
  },[]);
  const syncFingers=()=>{
    const next=new Set(fingers.current.values());
    const changes=keyboardNoteChanges(heldRef.current,next);
    if(!changes.off.length&&!changes.on.length)return;
    heldRef.current=next;setHeld([...next]);
    if(sustain&&polyphonyAvailable){for(const note of changes.off){
      if(noteReleaseAvailable){void releaseNote(note,volume).catch(()=>{});continue;}
      const pending=sustainReleases.current.get(note);if(pending)clearTimeout(pending);
      sustainReleases.current.set(note,setTimeout(()=>{
        sustainReleases.current.delete(note);
        if(!heldRef.current.has(note))void noteOff(note).catch(()=>{});
      },2200));
    }}
    for(const note of changes.on){
      const pending=sustainReleases.current.get(note);if(pending)clearTimeout(pending);sustainReleases.current.delete(note);
      if(polyphonyAvailable&&(sustain||strikeAvailable)){
        void (sustain?noteOn(note,noteFrequency(note,a4),volume):strikeNote(note,noteFrequency(note,a4),volume)).catch(e=>setError(String(e)));
      }else void sound(note,true);
    }
  };
  // Every finger owns a note; two fingers on one key do not release one another.
  const updateTouches=(event:GestureResponderEvent,ending=false)=>{
    const native=event.nativeEvent;
    if(!keyboardOrigin.current){
      keyboardOrigin.current={x:native.pageX-native.locationX,y:native.pageY-native.locationY};
    }
    const origin=keyboardOrigin.current;
    for(const touch of native.changedTouches){
      const id=touch.identifier;
      if(ending){fingers.current.delete(id);continue;}
      const note=keyboardNoteAt(touch.pageX-origin.x,touch.pageY-origin.y,keyWidth,heightRef.current);
      if(note===null)fingers.current.delete(id);else fingers.current.set(id,note);
    }
    syncFingers();
    if(ending&&native.touches.length===0){fingers.current.clear();syncFingers();keyboardOrigin.current=null;}
  };
  const cancelTouches=()=>{stop();};
  const accessibilityPlay=(note:number)=>{void sound(note,true);};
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
  useLayoutEffect(()=>{
    if(!prefsReady||!visible||mode!=="keyboard"||viewportWidth<=0)return;
    if(!initialized.current||pendingOffset.current!==null){
      const next=Math.max(0,Math.min(49*keyWidth-viewportWidth,pendingOffset.current??(savedCenter.current*keyWidth-viewportWidth/2)));
      scrollX.current=next;setOffset(next);
      // Apply the new position with the new geometry; content-size callback retries after native layout.
      pendingOffset.current=next;
      scrollRef.current?.scrollTo({x:next,animated:false});
      if(contentWidthRef.current===49*keyWidth){initialized.current=true;pendingOffset.current=null;}
    }
  },[keyWidth,viewportWidth,visible,mode,prefsReady]);
  const button=(label:string,onPress:()=>void,selected=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress}
    style={[styles.button,{backgroundColor:selected?colors.accent:colors.surfaceSecondary,borderColor:colors.border,opacity:disabled?0.5:1}]}>
    <Text style={{color:selected?colors.onAccent:colors.text,fontWeight:"600"}}>{label}</Text>
  </Pressable>;
  if(!visible||!prefsReady)return null;
  const docked=mode==="keyboard";
  const maxKeyHeight=Math.max(72,Math.min(300,height*0.45));
  const clampHeight=(value:number)=>Math.max(72,Math.min(maxKeyHeight,value));
  const keyHeight=clampHeight(keyHeightPreference);
  heightRef.current=keyHeight;maxHeightRef.current=maxKeyHeight;
  const octaves=Array.from({length:7},(_,i)=>octaveKeys(i));
  const whiteWidth=keyWidth;
  const blackWidth=whiteWidth*0.58;
  const totalWidth=49*keyWidth;
  const maxOffset=Math.max(0,totalWidth-viewportWidth);
  const clampOffset=(x:number)=>Math.max(0,Math.min(maxOffset,x));
  const navigate=(x:number,animated=false)=>{
    const next=clampOffset(x);
    scrollX.current=next;setOffset(next);
    scrollRef.current?.scrollTo({x:next,animated});
  };
  const changeSize=(delta:number)=>{
    const next=Math.max(24,Math.min(96,keyWidth+delta));
    if(locked||next===keyWidth)return;
    stop();
    const anchor=pendingOffset.current??scrollX.current;
    pendingOffset.current=Math.max(0,Math.min(49*next-viewportWidth,(anchor+viewportWidth/2)*next/keyWidth-viewportWidth/2));
    setOffset(pendingOffset.current);
    setKeyWidth(next);
  };
  const flatNames:Record<number,string>={1:"D♭",3:"E♭",6:"G♭",8:"A♭",10:"B♭"};
  const flatName=(n:number)=>flatNames[n%12]+(Math.floor(n/12)-1);
  const miniWidth=overviewWidth/49;
  const rangeLeft=totalWidth?Math.min(overviewWidth,offset/totalWidth*overviewWidth):0;
  const rangeWidth=totalWidth?Math.min(overviewWidth,viewportWidth/totalWidth*overviewWidth):0;
  const iconButton=(name:keyof typeof Ionicons.glyphMap,label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={action} style={[styles.navButton,{backgroundColor:colors.surfaceSecondary,borderColor:colors.border,opacity:disabled?0.4:1}]}><Ionicons name={name} size={19} color={colors.accent}/></Pressable>;
  return <Animated.View pointerEvents={docked&&!dockInteractive?"none":"auto"} accessibilityElementsHidden={docked&&!dockInteractive} importantForAccessibility={docked&&!dockInteractive?"no-hide-descendants":"auto"} onLayout={docked?e=>{const h=e.nativeEvent.layout.height;setMeasuredDock(h);onDockHeight(h);}:undefined} style={[styles.panel,docked?[styles.dock,{position:"absolute",bottom:0,left:0,right:0}]:{position:"absolute",right:12,top:80,width:Math.min(380,width-24),borderRadius:14},{backgroundColor:colors.elevated,borderColor:colors.border},docked&&{paddingBottom:Math.max(8,insets.bottom),opacity:measuredDock>0?1:0,transform:[{translateY:dockAnchored?0:dockTranslation}]}]}>
    {docked&&<View style={styles.resizeHandle} accessibilityRole="adjustable" accessibilityLabel="Keyboard panel height" accessibilityValue={{min:72,max:Math.round(maxKeyHeight),now:Math.round(keyHeight)}} accessibilityActions={[{name:"increment"},{name:"decrement"}]} onAccessibilityAction={e=>setKeyHeightPreference(clampHeight(keyHeight+(e.nativeEvent.actionName==="increment"?20:-20)))} {...resizeResponder.panHandlers}><View pointerEvents="none" style={{width:44,height:5,borderRadius:3,backgroundColor:colors.secondaryText}}/></View>}
    <View style={docked?styles.dockToolbar:styles.row}><Text style={{flex:docked?0:1,color:colors.text,fontSize:docked?14:18,fontWeight:"700"}}>{docked?"Keyboard":"Pitch & Tuner"}</Text>
      {docked&&<><Text numberOfLines={1} style={{flex:1,color:colors.secondaryText,fontSize:11}}>{playing===null?"":noteName(playing)}</Text><Pressable accessibilityRole="button" accessibilityLabel="Sustain (extend notes after release)" accessibilityState={{selected:sustain}} onPress={()=>{stop();setSustain(v=>!v);}} style={[styles.navButton,{backgroundColor:sustain?colors.selectedBackground:colors.surfaceSecondary,borderColor:colors.border}]}><Text style={{color:sustain?colors.accent:colors.secondaryText,fontSize:10,fontWeight:"700"}}>SUS</Text></Pressable><Ionicons name="volume-medium-outline" size={18} color={colors.secondaryText}/><Slider style={{width:Math.min(160,width*0.26),height:32}} minimumValue={0} maximumValue={1} value={volume} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.separator} thumbTintColor={colors.accent} onSlidingComplete={v=>{stop();setVolume(v);}}/></>}
      <Pressable accessibilityRole="button" accessibilityLabel="Close pitch and keyboard" onPress={()=>{stop();onClose();}} style={docked?styles.navButton:styles.close}>
        <Ionicons name="close" size={24} color={colors.accent}/>
      </Pressable>
    </View>
    {!docked&&<View style={[styles.pitchTabs,{backgroundColor:colors.surfaceSecondary}]} accessibilityRole="tablist">
      {([{value:"reference",label:"Pitch reference"},{value:"tuner",label:"Tuner"}] as const).map(tab=>{
        const selected=pitchTab===tab.value;
        return <Pressable key={tab.value} accessibilityRole="tab" accessibilityState={{selected}}
          onPress={()=>setPitchTab(tab.value)}
          style={[styles.pitchTab,{backgroundColor:selected?colors.selectedBackground:"transparent"}]}>
          <Text style={{fontWeight:"700",color:selected?colors.accent:colors.secondaryText,textAlign:"center"}}>{tab.label}</Text>
        </Pressable>;
      })}
    </View>}
    {!docked&&<View style={styles.tuningSection}>
      <Text style={{color:colors.secondaryText,fontSize:12,fontWeight:"600"}}>Concert pitch (A4)</Text>
      <View style={styles.tuningRow}>
        <View style={[styles.tuningStepper,{backgroundColor:colors.surfaceSecondary,borderColor:colors.border}]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Decrease concert pitch by 1 Hz"
            accessibilityState={{disabled:a4<=415}} disabled={a4<=415}
            onPress={()=>{stop();setA4(v=>Math.max(415,v-1));}}
            style={[styles.tuningStep,{opacity:a4<=415?0.4:1}]}>
            <Ionicons name="remove" size={20} color={colors.accent}/>
          </Pressable>
          <View style={[styles.tuningValue,{borderColor:colors.border}]}>
            <Text style={{color:colors.text,fontSize:18,fontWeight:"700",fontVariant:["tabular-nums"]}}>{a4} Hz</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Increase concert pitch by 1 Hz"
            accessibilityState={{disabled:a4>=466}} disabled={a4>=466}
            onPress={()=>{stop();setA4(v=>Math.min(466,v+1));}}
            style={[styles.tuningStep,{opacity:a4>=466?0.4:1}]}>
            <Ionicons name="add" size={20} color={colors.accent}/>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Reset concert pitch to 440 Hz"
          accessibilityState={{disabled:a4===440}} disabled={a4===440}
          onPress={()=>{stop();setA4(440);}}
          style={[styles.tuningReset,{backgroundColor:colors.surfaceSecondary,borderColor:colors.border,opacity:a4===440?0.5:1}]}>
          <Ionicons name="refresh-outline" size={15} color={colors.accent}/>
          <Text style={{color:colors.text,fontSize:13,fontWeight:"600"}}>440</Text>
        </Pressable>
      </View>
    </View>}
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
      <View style={styles.navigatorRow}>
        {iconButton(locked?"lock-closed":"lock-open",locked?"Unlock keyboard navigation":"Lock keyboard navigation",()=>setLocked(v=>!v))}
        <View onLayout={e=>setOverviewWidth(e.nativeEvent.layout.width)} style={[styles.overview,{borderColor:colors.border}]}
          accessibilityRole="adjustable" accessibilityLabel="Keyboard visible range"
          accessibilityActions={locked?[]:[{name:"increment"},{name:"decrement"}]}
          onAccessibilityAction={e=>{if(!locked)navigate(scrollX.current+(e.nativeEvent.actionName==="increment"?1:-1)*7*keyWidth);}}
          onStartShouldSetResponder={()=>!locked&&overviewWidth>0}
          onMoveShouldSetResponder={()=>!locked&&overviewWidth>0}
          onResponderGrant={e=>{
            const local=e.nativeEvent.locationX;
            const next=local>=rangeLeft&&local<=rangeLeft+rangeWidth?scrollX.current:clampOffset(local/overviewWidth*totalWidth-viewportWidth/2);
            drag.current={pageX:e.nativeEvent.pageX,start:next};navigate(next);
          }}
          onResponderMove={e=>navigate(drag.current.start+(e.nativeEvent.pageX-drag.current.pageX)*totalWidth/overviewWidth)}
          onResponderTerminationRequest={()=>true}>
          <View pointerEvents="none" style={{width:"100%",height:36}}>
            {overviewWidth>0&&<Svg width={overviewWidth} height={36} viewBox={`0 0 ${overviewWidth} 36`}>
              {octaves.flatMap(o=>o.white).map((n,i)=><Rect key={n} x={i*miniWidth} y={0} width={miniWidth} height={36} fill={n===60?"#F0B65C":"#ECECEC"} stroke="#747474" strokeWidth={0.5}/>)}
              {octaves.flatMap((o,i)=>o.black.map(k=>({...k,after:k.after+7*i}))).map(k=><Rect key={k.midi} x={(k.after+1)*miniWidth-miniWidth*0.29} y={0} width={miniWidth*0.58} height={21} fill="#20242B"/>)}
              <Rect x={0} y={0} width={rangeLeft} height={36} fill="#000" opacity={0.48}/>
              <Rect x={rangeLeft+rangeWidth} y={0} width={Math.max(0,overviewWidth-rangeLeft-rangeWidth)} height={36} fill="#000" opacity={0.48}/>
              <Rect x={rangeLeft+1} y={1} width={Math.max(0,rangeWidth-2)} height={34} fill="none" stroke={colors.accent} strokeWidth={2} rx={2}/>
            </Svg>}
          </View>
        </View>
        {iconButton("remove","Show more keys",()=>changeSize(-4),locked||keyWidth<=24)}
        {iconButton("add","Enlarge keys",()=>changeSize(4),locked||keyWidth>=96)}
      </View>
      <ScrollView horizontal ref={scrollRef} showsHorizontalScrollIndicator={false} nestedScrollEnabled scrollEnabled={false}
        style={{height:keyHeight,flexGrow:0,flexShrink:0}}
        onLayout={e=>{const w=e.nativeEvent.layout.width;if(w!==viewportWidthRef.current){viewportWidthRef.current=w;setViewportWidth(w);}}}
        onScroll={e=>{if(pendingOffset.current!==null)return;scrollX.current=e.nativeEvent.contentOffset.x;setOffset(scrollX.current);}} scrollEventThrottle={16}
        onContentSizeChange={(w)=>{
          // Height-only changes must never reset horizontal scrolling.
          if(w===contentWidthRef.current&&initialized.current)return;
          contentWidthRef.current=w;
          const vw=viewportWidthRef.current;
          if(vw<=0)return;
          const next=Math.max(0,Math.min(w-vw,pendingOffset.current??(initialized.current?scrollX.current:savedCenter.current*keyWidth-vw/2)));
          initialized.current=true;pendingOffset.current=null;scrollX.current=next;setOffset(next);
          scrollRef.current?.scrollTo({x:next,animated:false});
        }}>
        <View accessible={false} collapsable={false} onStartShouldSetResponder={()=>tonesAvailable} onMoveShouldSetResponder={()=>tonesAvailable} onResponderGrant={e=>updateTouches(e)} onResponderStart={e=>updateTouches(e)} onResponderMove={e=>updateTouches(e)} onResponderEnd={e=>updateTouches(e,true)} onResponderRelease={()=>{fingers.current.clear();keyboardOrigin.current=null;syncFingers();}} onResponderTerminate={cancelTouches} onResponderTerminationRequest={()=>false} style={[styles.keyboard,{height:keyHeight,width:49*keyWidth}]}>
          <View style={{flexDirection:"row",flex:1}}>
            {octaves.flatMap(o=>o.white).map(n=><View key={n} pointerEvents="none" accessible accessibilityRole="button" accessibilityLabel={noteName(n)} accessibilityActions={[{name:"activate"}]} onAccessibilityAction={()=>accessibilityPlay(n)} style={[styles.white,{width:whiteWidth,backgroundColor:(held.includes(n)||playing===n)?"#A9C8FF":n===60?"#FFF3D9":"#FFFFFF"}]}>
              <Text style={{color:n===60?"#A65C00":"#333333",fontSize:keyWidth<36?9:12,fontWeight:"700"}}>{noteName(n)}</Text>
            </View>)}
          </View>
          {octaves.flatMap((o,i)=>o.black.map(k=>({...k,after:k.after+7*i}))).map(k=><View key={k.midi} pointerEvents="none" accessible accessibilityRole="button" accessibilityLabel={noteName(k.midi)} accessibilityActions={[{name:"activate"}]} onAccessibilityAction={()=>accessibilityPlay(k.midi)} style={[styles.black,{left:(k.after+1)*whiteWidth-blackWidth/2,width:blackWidth,height:keyHeight*0.62,backgroundColor:(held.includes(k.midi)||playing===k.midi)?"#3978DB":"#20242B"}]}>
              {keyWidth>=44&&<Text style={{color:"#FFFFFF",fontSize:keyWidth<60?9:11,fontWeight:"600",textAlign:"center"}}>{noteName(k.midi)}{"\n"}{flatName(k.midi)}</Text>}
            </View>)}
        </View>
      </ScrollView>
    </>}
    {!docked&&pitchTab==="reference"&&<View style={styles.row}><Ionicons name="volume-medium-outline" size={22} color={colors.secondaryText}/>
      <Slider style={{flex:1,height:36}} minimumValue={0} maximumValue={1} value={volume} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.separator} thumbTintColor={colors.accent} onSlidingComplete={v=>{stop();setVolume(v);}}/>
      <Text style={{color:colors.secondaryText}}>{Math.round(volume*100)}%</Text>
    </View>}
    {!tonesAvailable&&(docked||pitchTab==="reference")&&<Text style={{color:colors.secondaryText,fontSize:12}}>A new native developer build is required for audio playback.</Text>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger}}>{error}</Text>}
  </Animated.View>;
}
const styles=StyleSheet.create({
  panel:{borderWidth:1,padding:12,gap:8,zIndex:2100,elevation:24},
  dock:{flexShrink:0,borderTopLeftRadius:14,borderTopRightRadius:14,paddingHorizontal:12,paddingTop:2,gap:9},
  row:{flexDirection:"row",alignItems:"center",gap:6,flexWrap:"wrap"},
  button:{minHeight:42,borderWidth:1,borderRadius:8,paddingHorizontal:10,alignItems:"center",justifyContent:"center"},
  close:{width:44,height:44,alignItems:"center",justifyContent:"center"},
  pitchTabs:{alignSelf:"center",width:"100%",maxWidth:320,flexDirection:"row",borderRadius:10,padding:3},
  pitchTab:{flex:1,minHeight:38,paddingVertical:9,paddingHorizontal:4,borderRadius:8,alignItems:"center",justifyContent:"center"},
  tuningSection:{alignItems:"center",gap:6,paddingVertical:4},
  tuningRow:{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8},
  tuningStepper:{flexDirection:"row",alignItems:"center",borderWidth:1,borderRadius:9,overflow:"hidden"},
  tuningStep:{width:44,height:42,alignItems:"center",justifyContent:"center"},
  tuningValue:{width:94,height:42,alignItems:"center",justifyContent:"center",borderLeftWidth:StyleSheet.hairlineWidth,borderRightWidth:StyleSheet.hairlineWidth},
  tuningReset:{height:44,borderWidth:1,borderRadius:9,paddingHorizontal:10,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:5},
  navButton:{width:38,height:38,borderWidth:1,borderRadius:8,alignItems:"center",justifyContent:"center"},
  resizeHandle:{height:18,alignItems:"center",justifyContent:"center",marginTop:-4},
  dockToolbar:{height:42,flexDirection:"row",alignItems:"center",gap:6},
  navigatorRow:{flexDirection:"row",alignItems:"center",gap:6,height:44,flexShrink:0},
  overview:{flexBasis:0,flexGrow:1,flexShrink:1,minWidth:40,height:38,alignSelf:"center",borderWidth:1,borderRadius:4,overflow:"hidden",backgroundColor:"#ECECEC"},
  keyboard:{height:140,position:"relative",borderRadius:6,overflow:"hidden",borderWidth:1,borderColor:"#6B7280"},
  white:{borderRightWidth:1,borderColor:"#9CA3AF",justifyContent:"flex-end",alignItems:"center",paddingBottom:9},
  black:{position:"absolute",top:0,height:88,justifyContent:"flex-end",paddingBottom:5,alignItems:"center",borderBottomLeftRadius:5,borderBottomRightRadius:5,zIndex:2,elevation:3},
});
