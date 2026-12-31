import React,{useState} from "react";
import {Modal,ScrollView,Text,TouchableOpacity,View,useWindowDimensions} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import {EmailImportPanel} from "../settings/EmailImportLabSection";

export default function EmailImportModal({onClose,onImported}:{onClose:()=>void;onImported:()=>void}){
 const {colors}=useAppTheme();
 const {width,height}=useWindowDimensions();
 const [busy,setBusy]=useState(false);
 return <Modal visible transparent animationType="fade" onRequestClose={()=>{if(!busy)onClose();}} supportedOrientations={["portrait","portrait-upside-down","landscape-left","landscape-right"]}>
  <View style={{flex:1,backgroundColor:"rgba(0,0,0,0.55)",justifyContent:"center",alignItems:"center",padding:16}}>
   <View accessibilityViewIsModal style={{width:Math.min(width-32,560),maxHeight:height-64,borderRadius:16,backgroundColor:colors.elevated,overflow:"hidden"}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:12,padding:16,borderBottomWidth:1,borderBottomColor:colors.separator}}>
     <Ionicons name="mail-outline" size={24} color={colors.accent}/><Text style={{flex:1,color:colors.text,fontSize:18,fontWeight:"700"}}>Email imports</Text>
     <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close email imports" disabled={busy} onPress={onClose} style={{padding:6,opacity:busy?0.4:1}}><Ionicons name="close" size={24} color={colors.text}/></TouchableOpacity>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled"><EmailImportPanel onImported={onImported} onBusyChange={setBusy}/></ScrollView>
   </View>
  </View>
 </Modal>;
}
