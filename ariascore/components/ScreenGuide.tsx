import React, {createContext,useContext,useEffect,useRef,useState} from "react";
import {Modal,View,Text,TouchableOpacity,StyleSheet,useWindowDimensions} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {useIsFocused} from "@react-navigation/native";
import {useAppTheme} from "../utils/theme/useAppTheme";
import {useSafeAreaInsets} from "react-native-safe-area-context";

type Step={target:string;title:string;body:string};
type Rect={x:number;y:number;width:number;height:number};
const Targets=createContext<React.MutableRefObject<Record<string,React.ComponentRef<typeof View>|null>>[]>([]);
export function GuideTarget({name,children,flex=false}:{name:string;children:React.ReactNode;flex?:boolean}){
 const targets=useContext(Targets);
 return <View collapsable={false} style={flex?{flex:1}:undefined} ref={node=>{for(const target of targets)target.current[name]=node;}}>{children}</View>;
}
export default function ScreenGuide({id,steps,children,enabled=true,actionLabel,onAction}:{id:string;steps:Step[];children:React.ReactNode;enabled?:boolean;actionLabel?:string;onAction?:()=>void}){
 const parents=useContext(Targets);
 const targets=useRef<Record<string,React.ComponentRef<typeof View>|null>>({});
 const focused=useIsFocused();
 const {colors}=useAppTheme();
 const insets=useSafeAreaInsets();
 const {width,height}=useWindowDimensions();
 const [index,setIndex]=useState(-1);
 const [rect,setRect]=useState<Rect|null>(null);
 const key="ariascore.screenGuide."+id+".v1";
 useEffect(()=>{let active=true;if(focused&&enabled)AsyncStorage.getItem(key).then(v=>{if(active&&!v)setIndex(0);}).catch(console.warn);return()=>{active=false;};},[focused,key,enabled]);
 const step=steps[index];
 useEffect(()=>{setRect(null);if(!focused||!enabled||!step)return;let active=true;let frame:number;let attempts=0;const measure=()=>{if(!active)return;const node=targets.current[step.target];if(node)node.measureInWindow((x,y,width,height)=>{if(active&&width>0&&height>0)setRect({x,y,width,height});});if(++attempts<12)frame=requestAnimationFrame(measure);};frame=requestAnimationFrame(measure);return()=>{active=false;cancelAnimationFrame(frame);};},[focused,enabled,index,width,height,step?.target]);
 const close=()=>{setIndex(-1);void AsyncStorage.setItem(key,"1").catch(console.warn);};
 const shade=(style:object)=><View pointerEvents="none" style={[{position:"absolute",backgroundColor:"rgba(0,0,0,0.65)"},style]}/>;
 return <Targets.Provider value={[...parents,targets]}>{children}
 <Modal visible={focused&&enabled&&!!step} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
 <View style={{flex:1}}>
 {rect?<>{shade({top:0,left:0,right:0,height:rect.y})}{shade({top:rect.y,left:0,width:rect.x,height:rect.height})}{shade({top:rect.y,left:rect.x+rect.width,right:0,height:rect.height})}{shade({top:rect.y+rect.height,left:0,right:0,bottom:0})}<View pointerEvents="none" style={{position:"absolute",left:rect.x,top:rect.y,width:rect.width,height:rect.height,borderWidth:2,borderColor:colors.accent,borderRadius:10}}/></>:shade(StyleSheet.absoluteFill)}
 <View style={{position:"absolute",left:Math.max(20,(width-520)/2),width:Math.min(width-40,520),...(rect&&rect.y>height/2?{top:insets.top+24}:{bottom:insets.bottom+24}),padding:20,borderRadius:18,backgroundColor:colors.elevated,gap:12}}>
 <Text style={{color:colors.secondaryText}}>{index+1} / {steps.length}</Text>
 <Text style={{color:colors.text,fontSize:22,fontWeight:"600"}}>{step?.title}</Text>
 <Text style={{color:colors.text,fontSize:16,lineHeight:23}}>{step?.body}</Text>
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12}}>
 <TouchableOpacity onPress={close}><Text style={{color:colors.secondaryText,paddingVertical:12}}>Skip</Text></TouchableOpacity>
 {index>0&&<TouchableOpacity onPress={()=>setIndex(i=>i-1)}><Text style={{color:colors.accent,paddingVertical:12}}>Back</Text></TouchableOpacity>}
 {index===steps.length-1&&onAction&&<TouchableOpacity onPress={()=>{close();onAction();}}><Text style={{color:colors.accent,fontWeight:"600"}}>{actionLabel}</Text></TouchableOpacity>}
 <TouchableOpacity onPress={()=>index===steps.length-1?close():setIndex(i=>i+1)} style={{padding:12,borderRadius:10,backgroundColor:colors.accent}}><Text style={{color:colors.onAccent,fontWeight:"600"}}>{index===steps.length-1?"Done":"Continue"}</Text></TouchableOpacity>
 </View></View></View></Modal></Targets.Provider>;
}
