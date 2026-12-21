import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, TextInput, View } from 'react-native';
import type { ScrollViewProps, StyleProp, ViewStyle } from 'react-native';
import { keyboardOverlap, revealScrollOffset } from './keyboardGeometry';

/**
 * Android already uses adjustResize, but edge-to-edge activity/modal windows
 * may still overlap the IME. Measure the actual viewport and compensate only
 * for the remaining overlap, avoiding double keyboard padding on resize.
 */
export function PracticeKeyboardViewport({children,style,contentStyle}:{
  children: React.ReactNode; style?: StyleProp<ViewStyle>; contentStyle?: StyleProp<ViewStyle>;
}) {
  const root=useRef<React.ComponentRef<typeof View>>(null);
  const top=useRef<number|null>(Keyboard.metrics()?.screenY??null);
  const [overlap,setOverlap]=useState(0);
  const frame=useRef<number|null>(null);
  const mounted=useRef(true);
  const measure=useCallback(()=>{
    if(frame.current!==null)cancelAnimationFrame(frame.current);
    frame.current=requestAnimationFrame(()=>{
      frame.current=null;
      root.current?.measureInWindow((_x,y,_w,h)=>{
        if(mounted.current&&h>0)setOverlap(Math.round(keyboardOverlap(y+h,top.current)));
      });
    });
  },[]);
  useEffect(()=>{
    mounted.current=true;
    top.current=Keyboard.metrics()?.screenY??null;
    measure();
    const show=Keyboard.addListener('keyboardDidShow',e=>{top.current=e.endCoordinates.screenY;measure();});
    const hide=Keyboard.addListener('keyboardDidHide',()=>{top.current=null;setOverlap(0);});
    const change=Platform.OS==='ios'?Keyboard.addListener('keyboardWillChangeFrame',e=>{top.current=e.endCoordinates.screenY;measure();}):null;
    return()=>{mounted.current=false;show.remove();hide.remove();change?.remove();if(frame.current!==null)cancelAnimationFrame(frame.current);};
  },[measure]);
  return <FocusContext.Provider value={null}><View ref={root} collapsable={false} onLayout={measure} style={[{flex:1,minHeight:0},style]}>
    <View style={[{flex:1,minHeight:0,marginBottom:overlap},contentStyle]}>{children}</View>
  </View></FocusContext.Provider>;
}

type FocusController={focus:(input:React.ComponentRef<typeof TextInput>)=>void;blur:(input:React.ComponentRef<typeof TextInput>)=>void};
const FocusContext=createContext<FocusController|null>(null);
export function usePracticeFieldFocus(){return useContext(FocusContext);}

/**
 * Focus-aware scrolling is needed even when the OS resizes the viewport:
 * shrinking a ScrollView doesn't itself guarantee the input is visible.
 * Each form owns its own focus/scroll context, including nested modal forms.
 */
export function PracticeFormScroll({children,onLayout,onScroll,...props}:ScrollViewProps){
  const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const active=useRef<React.ComponentRef<typeof TextInput>|null>(null);
  const offset=useRef(0);
  const frame=useRef<number|null>(null);
  const settle=useRef<ReturnType<typeof setTimeout>|null>(null);
  const reveal=useCallback(()=>{
    if(frame.current!==null)cancelAnimationFrame(frame.current);
    if(settle.current!==null)clearTimeout(settle.current);
    const measure=()=>{
      const input=active.current,view=scroll.current;
      if(!input||!view)return;
      view.measureInWindow((_x,y,_w,h)=>{
        if(active.current!==input||scroll.current!==view||h<=0)return;
        input.measureInWindow((_ix,iy,_iw,ih)=>{
          if(active.current!==input||scroll.current!==view||ih<=0)return;
          const keyboardTop=Keyboard.metrics()?.screenY;
          const bottom=keyboardTop===undefined?y+h:Math.min(y+h,keyboardTop);
          const current=offset.current;
          const next=revealScrollOffset(current,iy,iy+ih,y,bottom);
          if(Math.abs(next-current)>2)view.scrollTo({y:next,animated:true});
        });
      });
    };
    frame.current=requestAnimationFrame(()=>{frame.current=null;measure();});
    // A second pass catches IME/modal layout animation finishing after focus.
    settle.current=setTimeout(()=>{settle.current=null;measure();},280);
  },[]);
  useEffect(()=>{
    const show=Keyboard.addListener('keyboardDidShow',reveal);
    const change=Platform.OS==='ios'?Keyboard.addListener('keyboardDidChangeFrame',reveal):null;
    return()=>{show.remove();change?.remove();active.current=null;if(frame.current!==null)cancelAnimationFrame(frame.current);if(settle.current!==null)clearTimeout(settle.current);};
  },[reveal]);
  const focus=useCallback((input:React.ComponentRef<typeof TextInput>)=>{active.current=input;reveal();},[reveal]);
  const blur=useCallback((input:React.ComponentRef<typeof TextInput>)=>{if(active.current===input)active.current=null;},[]);
  return <FocusContext.Provider value={{focus,blur}}>
    <ScrollView {...props} ref={scroll} keyboardShouldPersistTaps="handled" scrollEventThrottle={16}
      onLayout={e=>{onLayout?.(e);reveal();}} onScroll={e=>{offset.current=e.nativeEvent.contentOffset.y;onScroll?.(e);}}>
      {children}
    </ScrollView>
  </FocusContext.Provider>;
}
