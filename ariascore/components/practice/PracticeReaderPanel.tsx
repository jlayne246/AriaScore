import React, { useCallback, useRef, useState } from 'react';
import { AppState, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAppTheme } from '../../utils/theme/useAppTheme';
import { AppAlert } from '../../utils/appAlert';
import * as practice from '../../src/services/practice/repository';
import type { Session, Target } from '../../src/services/practice/repository';

const clock=()=>performance.now();
const format=(n:number)=>`${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;
export default function PracticeReaderPanel({sessionId,onReview}:{sessionId:string;onReview:()=>void}){
  const {colors}=useAppTheme();
  const [session,setSession]=useState<Session|null>(null),[target,setTarget]=useState<Target|null>(null);
  const [seconds,setSeconds]=useState(0),[running,setRunning]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
  const lastCheckpoint=useRef(0);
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
    focused.current=true;let alive=true;
    void queue(async()=>{
      const s=await practice.getSession(sessionId);
      if(!s||!s.target_id||!['paused','running','review'].includes(s.status))throw new Error('Practice session unavailable.');
      const t=await practice.getTarget(s.target_id);
      if(s.status==='running')await practice.checkpoint(s.id,s.active_seconds,true);
      if(alive){setSession(s);setTarget(t);base.current=s.active_seconds;lastCheckpoint.current=base.current;setSeconds(base.current);setError(null);}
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
  const finish=()=>void act(async()=>{
    if(session?.status==='review'){onReview();return;}
    const n=nowSeconds();
    if(n<1){AppAlert.alert('Start practising','Record some active practice before completing a review.');return;}
    await pause();
    await queue(()=>practice.requestReview(sessionId,n));
    onReview();
  });
  const button=(label:string,fn:()=>void,primary=false,disabled=false)=><TouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled}
      onPress={fn} style={{minHeight:44,justifyContent:'center',paddingHorizontal:12,borderRadius:8,backgroundColor:primary?colors.accent:colors.surfaceSecondary,opacity:disabled ? .5 : 1}}>
      <Text style={{fontWeight:'600',color:primary?colors.onAccent:colors.text}}>{label}</Text></TouchableOpacity>;
  return <View style={{padding:8,gap:4,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.separator,backgroundColor:colors.readerChrome}}>
    <View style={{flexDirection:'row',gap:8,alignItems:'center',flexWrap:'wrap'}}>
      <View style={{flex:1,minWidth:140}}><Text numberOfLines={1} style={{color:colors.text,fontWeight:'700'}}>Practice · {session?.target_label??'Opening session'}</Text>
      <Text numberOfLines={1} style={{color:colors.secondaryText,fontSize:12}}>{format(seconds)} · {running?'Practising':session?.status==='review'?'Awaiting review':'Paused'}{target?.start_page!=null?` · pp. ${target.start_page}–${target.end_page}`:''}{target?.target_tempo?` · ${target.target_tempo} BPM`:''}</Text></View>
      {session?.status!=='review'&&button(running?'Pause':'Start / resume',toggle,false,busy||!session)}
      {button('Complete',finish,true,busy||!session)}
    </View>
    {error&&<Text accessibilityRole="alert" style={{color:colors.danger,fontSize:12}}>{error}</Text>}
  </View>;
}
