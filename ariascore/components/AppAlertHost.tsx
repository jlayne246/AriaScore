import React,{useSyncExternalStore,useRef} from "react";
import {Modal,View,Text,ScrollView,TouchableOpacity,StyleSheet,useWindowDimensions} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {useAppTheme} from "../utils/theme/useAppTheme";
import {appAlertQueue,resolveAlertIcon,type AlertIconKind,type AlertQueue} from "../utils/appAlert";

const iconNames:Record<AlertIconKind,keyof typeof Ionicons.glyphMap>={
 cloud:"cloud-outline",sync:"sync-outline",delete:"trash-outline",warning:"warning-outline",
 info:"information-circle-outline",confirm:"help-circle-outline",download:"cloud-download-outline",
 upload:"cloud-upload-outline",backup:"archive-outline",restore:"reload-outline",annotation:"create-outline",
 success:"checkmark-circle-outline",logout:"log-out-outline",update:"refresh-circle-outline",
};
export default function AppAlertHost({queue=appAlertQueue,inline=false}:{queue?:AlertQueue;inline?:boolean}={}){
 const {colors}=useAppTheme();
 const request=useSyncExternalStore(queue.subscribe,queue.snapshot,queue.snapshot);
 const insets=useSafeAreaInsets();
 const {width}=useWindowDimensions();
 const pending=useRef<(()=>void)|undefined>(undefined);
 const finish=()=>{
   const callback=pending.current;pending.current=undefined;callback?.();
 };
 const respond=(index?:number)=>{
   if(!request)return;
   const callback=queue.take(request.id,index);
   if(!callback)return;
   if(inline){callback();return;}
   pending.current=callback;
   // No native dismissal animation: allow the React/native host to remove its
   // window before the action opens another modal or navigates. onDismiss is
   // available on iOS; the frame fallback also covers Android.
   requestAnimationFrame(()=>requestAnimationFrame(finish));
 };
 const destructive=request?.buttons.some(b=>b.style==="destructive")??false;
 const kind=request?resolveAlertIcon(request):"info";
 const stack=(request?.buttons.length??0)>2||width<360;
 const actions=request?.buttons.map((button,index)=>({button,index})).sort((a,b)=>Number(b.button.style==="cancel")-Number(a.button.style==="cancel"))??[];
 const tone=destructive||kind==="delete"?colors.danger:kind==="warning"?colors.warning:kind==="success"?colors.success:colors.accent;
 const dialog=request&&<View style={[styles.overlay,{backgroundColor:colors.overlay,paddingTop:inline?20:Math.max(insets.top,20),paddingBottom:inline?20:Math.max(insets.bottom,20)}]}>
    <View accessibilityViewIsModal style={[styles.dialog,{backgroundColor:colors.elevated,borderColor:colors.border}]}>
      <View style={styles.header}>
       <View style={[styles.icon,{backgroundColor:destructive||kind==="delete"?colors.dangerBackground:kind==="warning"||kind==="success"?colors.surfaceSecondary:colors.selectedBackground}]}><Ionicons name={iconNames[kind]} size={26} color={tone}/></View>
       <Text accessibilityRole="header" style={[styles.title,{color:colors.text}]}>{request.title}</Text>
      </View>
      {!!request.message&&<ScrollView style={styles.scroll} contentContainerStyle={{paddingBottom:4}}><Text selectable={false} style={[styles.message,{color:colors.secondaryText,backgroundColor:"transparent"}]}>{request.message}</Text></ScrollView>}
      <View style={[styles.actions,stack&&{flexDirection:"column"}]}>
        {actions.map(({button,index})=>{
          const cancel=button.style==="cancel",danger=button.style==="destructive";
          const background=cancel?colors.surfaceSecondary:danger?colors.danger:colors.accent;
          const foreground=cancel?colors.text:danger?colors.onDanger:colors.onAccent;
          return <TouchableOpacity key={index} accessibilityRole="button" onPress={()=>respond(index)} style={[styles.button,{backgroundColor:background},stack&&{width:"100%",flexBasis:"auto",flexGrow:0}]}>
            <Text style={[styles.label,{color:foreground}]}>{button.text??"OK"}</Text>
          </TouchableOpacity>;
        })}
      </View>
    </View>
  </View>;
 // A local queue can render inside a native Modal, above its content, without
 // trying to present a second native Modal from the root navigator.
 if(inline)return request?<View style={[StyleSheet.absoluteFill,{zIndex:100}]} accessibilityViewIsModal onStartShouldSetResponder={()=>true}>{dialog}</View>:null;
 return <Modal visible={!!request} transparent animationType="none" onRequestClose={()=>respond()} onDismiss={finish} statusBarTranslucent>{dialog}</Modal>;
}
const styles=StyleSheet.create({
 overlay:{flex:1,alignItems:"center",justifyContent:"center",paddingHorizontal:20},
 dialog:{width:"100%",maxWidth:480,maxHeight:"90%",borderRadius:18,borderWidth:1,padding:22,gap:16,elevation:8},
 header:{flexDirection:"row",alignItems:"center",gap:12},
 icon:{width:44,height:44,borderRadius:12,alignItems:"center",justifyContent:"center"},
 title:{flex:1,fontSize:20,fontWeight:"700",lineHeight:26},
 scroll:{flexGrow:0,flexShrink:1},
 message:{fontSize:15,lineHeight:23},
 actions:{flexDirection:"row",gap:10,justifyContent:"flex-end",flexWrap:"wrap",paddingTop:4},
 button:{flexGrow:1,flexBasis:110,minHeight:46,paddingHorizontal:16,paddingVertical:12,borderRadius:10,alignItems:"center",justifyContent:"center"},
 label:{fontSize:15,fontWeight:"600",textAlign:"center"},
});
