import React from "react";
import {View,Text,TouchableOpacity} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useAppTheme} from "../../utils/theme/useAppTheme";
import type {CloudSetlist} from "../../src/services/cloud/drive/liveLibrary";
import SetlistContextMenu from "./SetlistContextMenu";

export default function CloudSetlistCard({item,busy,onDownload,onOpen,subtitle}:{item:CloudSetlist;busy:boolean;onDownload:()=>void;onOpen:()=>void;subtitle?:string}){
  const {colors}=useAppTheme();
  const available=item.status==="cloud-only";
  return <View style={{flexDirection:"row",alignItems:"center",backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:14,marginBottom:12,padding:12,gap:12}}>
    <TouchableOpacity disabled={busy||!available} onPress={onOpen} accessibilityRole="button" accessibilityLabel={item.name+", cloud only, download and open"} style={{flex:1,flexDirection:"row",alignItems:"center",gap:12}}>
      <View style={{width:54,height:54,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:colors.selectedBackground}}>
        <Ionicons name={available?"cloud-download-outline":"alert-circle-outline"} size={28} color={colors.accent}/>
      </View>
      <View style={{flex:1,gap:5}}>
        <Text style={{fontSize:17,fontWeight:"600",color:colors.text}} numberOfLines={2}>{item.name}</Text>
        {!!item.payload?.description&&<Text style={{color:colors.secondaryText}} numberOfLines={2}>{item.payload.description}</Text>}
        {!!subtitle&&<Text style={{color:colors.tertiaryText}} numberOfLines={1}>{subtitle}</Text>}
        <Text style={{color:colors.secondaryText,fontSize:13}}>{available?"Cloud only":"Cloud conflict"} · {item.entryCount} {item.entryCount===1?"score":"scores"}</Text>
      </View>
    </TouchableOpacity>
    {available&&<SetlistContextMenu accessibilityLabel={"Options for "+item.name} actions={[
      {id:"download",label:"Download setlist",icon:"cloud-download-outline",disabled:busy,onPress:onDownload,afterClose:true},
      {id:"open",label:"Download & open",icon:"open-outline",disabled:busy,onPress:onOpen,afterClose:true},
    ]}/>}
  </View>;
}
