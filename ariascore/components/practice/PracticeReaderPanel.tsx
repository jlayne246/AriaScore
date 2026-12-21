import React, { useCallback, useRef, useState } from 'react';
import { AppState, Text, TouchableOpacity, View, StyleSheet, Modal, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAppTheme } from '../../utils/theme/useAppTheme';
import { AppAlert } from '../../utils/appAlert';
import * as practice from '../../src/services/practice/repository';
import { suggestedPracticeTempo } from '../../src/services/practice/tempo';
import type { Session, Target } from '../../src/services/practice/repository';

const clock=()=>performance.now();
const format=(n:number)=>`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;
export default function PracticeReaderPanel({sessionId,onReview,onSwitch,onTempo}:{sessionId:string;onReview:(nextTargetId?:string)=>void;onSwitch:(target:Target,newSessionId:string)=>void;onTempo:(bpm:number)=>void}){
  const {colors}=useAppTheme();
  const [session,setSession]=useState<Session|null>(null),[target,setTarget]=useState<Target|null>(null);
  const [seconds,setSeconds]=useState(0),[running,setRunning]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
  const lastCheckpoint=useRef(0);
  const autoStarted=useRef(false);
  const [choices,setChoices]=useState<Target[]|null>(null),[suggestedTempo,setSuggestedTempo]=useState<number|null>(null);
  const base=useRef(0),started=useRef<number|null>(null),focused=useRef(false),lock=useRef(false);
  const writes=useRef(Promise.resolve());
  const nowSeconds=useCallback(()=>base.current+(started.current===null?0:Math.max(0,Math.floor((clock()-started.current)/1000))),[]);
  const queue=useCallback((operation:()=>Promise<void>)=>{
    const next=writes.current.catch(()=>undefined).then(operation);
    writes.current=next;return next;
  },[]);
  const report=useCallback((e:unknown)=>{setError(e instanceof Error?e.message:'Could not save session');},[]);
  const pause=useCallback(()=>{
    if(started.current===null)return writes.current;
    const n=nowSeconds();base.current=n;started.current=null;setSeconds(n);setRunning(false);
    return queue(()=>practice.checkpoint(sessionId,n,true)).catch(report);
  },[nowSeconds,queue,report,sessionId]);
  useFocusEffect(useCallback(()=>{
    focused.current=true;let alive=true;setSession(null);
    void queue(async()=>{
      const s=await practice.getSession(sessionId);
      if(!s||!s.target_id||!['paused','running','review'].includes(s.status))throw new Error('Practice session unavailable.');
      const t=await practice.getTarget(s.target_id);
      if(s.status==='running')await practice.checkpoint(s.id,s.active_seconds,true);
      if(alive){base.current=s.active_seconds;lastCheckpoint.current=base.current;setSeconds(base.current);setError(null);
        if(!autoStarted.current&&s.status!=='review'&&alive&&focused.current&&AppState.currentState==='active'){
          await practice.resumeSession(sessionId);autoStarted.current=true;
          if(alive&&focused.current&&AppState.currentState==='active'){started.current=clock();setRunning(true);}else await practice.checkpoint(sessionId,base.current,true);
        }
        if(alive){setSession(s);setTarget(t);}
        if(t?.target_tempo){void practice.history().then(history=>{
          const previous=history.find(h=>h.target_id===t.id&&h.achieved_tempo!==null);
          if(alive)setSuggestedTempo(suggestedPracticeTempo(t.target_tempo!,previous?.achieved_tempo!=null?{achievedTempo:previous.achieved_tempo,outcome:previous.outcome}:undefined));
        }).catch(()=>{});}
      }
    }).catch(e=>{if(alive)report(e);});
    const timer=setInterval(()=>{
      if(started.current===null)return;
      const n=nowSeconds();setSeconds(n);
      if(n-lastCheckpoint.current>=5){lastCheckpoint.current=n;void queue(()=>practice.checkpoint(sessionId,n)).catch(report);}
    },1000);
    const listener=AppState.addEventListener('change',state=>{if(state!=='active')void pause();});
    return()=>{alive=false;focused.current=false;clearInterval(timer);listener.remove();void pause();};
  },[sessionId,nowSeconds,pause,queue,report]));
  const act=async(fn:()=>Promise<void>)=>{
    if(lock.current)return;lock.current=true;setBusy(true);setError(null);
    try{await fn();}catch(e){report(e);}finally{lock.current=false;setBusy(false);}
  };
  const toggle=()=>void act(async()=>{
    if(started.current!==null){await pause();return;}
    if(AppState.currentState!=='active'||!focused.current)return;
    await queue(()=>practice.resumeSession(sessionId));
    if(!focused.current||AppState.currentState!=='active'){await queue(()=>practice.checkpoint(sessionId,base.current,true));return;}
    started.current=clock();setRunning(true);
  });
  const finish=(nextTargetId?:string)=>void act(async()=>{
    if(session?.status==='review'){onReview(nextTargetId);return;}
    const n=nowSeconds();
    if(n<1){AppAlert.alert('Start practising','Record some active practice before completing a review.');return;}
    await pause();
    await queue(()=>practice.requestReview(sessionId,n));
    onReview(nextTargetId);
  });
  const switchTarget=(next:Target)=>{setChoices(null);if(nowSeconds()>0){finish(next.id);return;}void act(async()=>{await pause();await queue(()=>practice.discardSession(sessionId));const id=await practice.startSession(next);onSwitch(next,id);});};
  const button=(icon:React.ComponentProps<typeof Ionicons>['name'],label:string,fn:()=>void,primary=false,disabled=false)=><TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled}
      onPress={fn} style={{width:44,height:44,justifyContent:'center',alignItems:'center',borderRadius:22,backgroundColor:primary?colors.accent:colors.surfaceSecondary,opacity:disabled ? .5 : 1}}>
      <Ionicons name={icon} size={23} color={primary?colors.onAccent:colors.text}/></TouchableOpacity>;
  return <View style={{padding:8,gap:4,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.separator,backgroundColor:colors.readerChrome}}>
    <View style={{flexDirection:'row',gap:8,alignItems:'center'}}>
      <Text accessibilityLabel={`Active practice ${format(seconds)}`} style={{color:colors.text,fontSize:26,fontWeight:'700',fontVariant:['tabular-nums']}}>{format(seconds)}</Text>
      <View style={{flex:1}}><Text numberOfLines={1} style={{color:colors.secondaryText,fontSize:11}}>{running?'Current practice target':session?.status==='review'?'Awaiting review':'Practice paused'}</Text><Text numberOfLines={1} style={{color:colors.text,fontWeight:'700'}}>{session?.target_label??'Opening session'}</Text></View>
      {session?.status!=='review'&&button(running?'pause':'play',running?'Pause practice':'Resume practice',toggle,true,busy||!session)}
      {button('checkmark-circle-outline','Complete practice',()=>finish(),false,busy||!session)}
    </View>
    <View style={{flexDirection:'row',gap:10,alignItems:'center',flexWrap:'wrap'}}>
      {target?.start_page!=null&&<Text style={{color:colors.secondaryText,fontSize:12}}>Pages {target.start_page}–{target.end_page}</Text>}
      {target?.target_tempo!=null&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Use suggested practice tempo in metronome" onPress={()=>onTempo(suggestedTempo??target.target_tempo!)} style={{minHeight:36,justifyContent:'center'}}><Text style={{color:colors.accent,fontSize:13}}>♩ {suggestedTempo??target.target_tempo} → {target.target_tempo} BPM · Metronome</Text></TouchableOpacity>}
      {!running&&session?.status!=='review'&&<TouchableOpacity accessibilityRole="button" disabled={busy||!session} onPress={()=>void act(async()=>{await pause();setChoices((await practice.listTargets()).filter(t=>!t.archived&&t.id!==target?.id));})} style={{minHeight:36,justifyContent:'center'}}><Text style={{color:colors.accent,fontSize:13}}>Switch target</Text></TouchableOpacity>}
    </View>
    {error&&<Text accessibilityRole="alert" style={{color:colors.danger,fontSize:12}}>{error}</Text>}
    {choices!==null&&<Modal transparent visible onRequestClose={()=>setChoices(null)} animationType="fade"><View style={{flex:1,backgroundColor:'rgba(0,0,0,.5)',justifyContent:'center',padding:20}}><View style={{alignSelf:'center',width:'100%',maxWidth:480,maxHeight:'80%',padding:16,gap:12,borderRadius:16,backgroundColor:colors.surface}}><Text style={{fontSize:20,fontWeight:'700',color:colors.text}}>Switch practice target</Text><Text style={{color:colors.secondaryText}}>If you've recorded time, review this target before starting the next one.</Text><ScrollView>{choices.length?choices.map(t=><TouchableOpacity key={t.id} onPress={()=>switchTarget(t)} style={{paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}><Text style={{fontWeight:'600',color:colors.text}}>{t.title}</Text><Text style={{color:colors.secondaryText}}>{t.label}{t.start_page!=null?` · pp. ${t.start_page}–${t.end_page}`:''}</Text></TouchableOpacity>):<Text style={{color:colors.secondaryText}}>No other active targets.</Text>}</ScrollView><TouchableOpacity onPress={()=>setChoices(null)} style={{padding:12,alignItems:'center'}}><Text style={{color:colors.accent}}>Cancel</Text></TouchableOpacity></View></View></Modal>}
  </View>;
}
