import React from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import { Menu, MenuTrigger, MenuOptions, MenuOption } from "react-native-popup-menu";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../utils/theme/useAppTheme";
import { parseSignatures, serializeSignatures, splitSignature, nextSignature, KEY_NOTES, KEY_MODES, NUMERATORS, DENOMINATORS } from "../utils/signatures";

const display = (s:string) => /^[A-G][#b]$/.test(s) ? s.replace("#","♯").replace("b","♭") : s==="major" ? "Major" : s==="minor" ? "Minor" : s;
function Dropdown({value,options,onSelect,label,disabledOptions=[]}:{value:string;options:string[];onSelect:(s:string)=>void;label:string;disabledOptions?:string[]}) {
  const {colors}=useAppTheme();
  return <Menu onSelect={onSelect} style={{flex:1}}>
    <MenuTrigger customStyles={{TriggerTouchableComponent:TouchableOpacity,triggerTouchable:{accessibilityLabel:label+", "+display(value)}}}>
      <View style={{minHeight:48,paddingHorizontal:12,borderWidth:1,borderColor:colors.border,borderRadius:10,backgroundColor:colors.surface,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
        <Text style={{color:colors.text,fontSize:16}}>{display(value)}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.secondaryText}/>
      </View>
    </MenuTrigger>
    <MenuOptions customStyles={{optionsContainer:{backgroundColor:colors.surface,borderRadius:10,maxHeight:300}}}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:300}}>
        {[...new Set([...options,value])].map(option=><MenuOption key={option} value={option} disabled={disabledOptions.includes(option)}>
          <View style={{padding:10,flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}>
            <Text style={{color:disabledOptions.includes(option)?colors.disabledText:colors.text,fontSize:16}}>{display(option)}</Text>
            {option===value&&<Ionicons name="checkmark" color={colors.accent} size={18}/>}
          </View>
        </MenuOption>)}
      </ScrollView>
    </MenuOptions>
  </Menu>;
}
export default function SignatureEditor({kind,value,onChange}:{kind:"key"|"time";value:string;onChange:(s:string)=>void}) {
  const {colors}=useAppTheme();
  const values=parseSignatures(value);
  const key=kind==="key";
  const separator=key?" ":"/";
  const next=nextSignature(values,kind);
  const update=(i:number,s:string)=>onChange(serializeSignatures(values.map((v,j)=>j===i?s:v)));
  return <View style={{marginVertical:12,gap:8}}>
    <Text style={{color:colors.text,fontSize:16,fontWeight:"500"}}>{key?"Key signatures":"Time signatures"}</Text>
    {values.map((entry,i)=>{
      const pair=splitSignature(entry,kind);
      const others=values.filter((_,j)=>j!==i);
      return <View key={i} style={{flexDirection:"row",alignItems:"center",gap:8}}>
        {pair?<><Dropdown label={key?"Note name":"Numerator"} value={pair[0]} options={key?KEY_NOTES:NUMERATORS} onSelect={v=>update(i,v+separator+pair[1])} disabledOptions={(key?KEY_NOTES:NUMERATORS).filter(v=>others.includes(v+separator+pair[1]))}/>
          {!key&&<Text style={{fontSize:20,color:colors.text}}>/</Text>}
          <Dropdown label={key?"Mode":"Denominator"} value={pair[1]} options={key?KEY_MODES:DENOMINATORS} onSelect={v=>update(i,pair[0]+separator+v)} disabledOptions={(key?KEY_MODES:DENOMINATORS).filter(v=>others.includes(pair[0]+separator+v))}/></>:
          <View style={{flex:1,minHeight:48,padding:12,borderWidth:1,borderColor:colors.border,borderRadius:10,backgroundColor:colors.surface}}><Text style={{color:colors.text}}>{entry}</Text><Text style={{color:colors.secondaryText,fontSize:11}}>Existing custom signature</Text></View>}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Remove "+entry} onPress={()=>onChange(serializeSignatures(others))} style={{padding:10}}><Ionicons name="close" size={22} color={colors.secondaryText}/></TouchableOpacity>
      </View>;
    })}
    <TouchableOpacity accessibilityRole="button" disabled={!next} onPress={()=>next&&onChange(serializeSignatures([...values,next]))} style={{minHeight:44,flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:10,opacity:next?1:0.4}}>
      <Ionicons name="add-circle-outline" size={21} color={colors.accent}/><Text style={{color:colors.accent,fontWeight:"600"}}>Add {kind} signature</Text>
    </TouchableOpacity>
  </View>;
}
