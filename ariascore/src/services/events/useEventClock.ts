import { useCallback,useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { AppState } from 'react-native';

/** Refresh only while the containing screen is focused, including on foreground return. */
export function useEventClock(){
  const [now,setNow]=useState(()=>new Date());
  useFocusEffect(useCallback(()=>{
    let timer:ReturnType<typeof setInterval>|undefined;
    const stop=()=>{if(timer!==undefined){clearInterval(timer);timer=undefined;}};
    const start=()=>{stop();setNow(new Date());timer=setInterval(()=>setNow(new Date()),30000);};
    if(AppState.currentState==='active'||AppState.currentState===null)start();
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')start();else stop();});
    return ()=>{stop();subscription.remove();};
  },[]));
  return now;
}
