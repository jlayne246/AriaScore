import React from "react";
import {Text,View} from "react-native";
import {useAppTheme} from "../../utils/theme/useAppTheme";
// The native microphone capture and pitch analysis will be added separately.
export default function TunerPanel({active,a4}:{active:boolean;a4:number}) {
  const {colors}=useAppTheme();
  return <View style={{alignItems:"center",gap:8,paddingVertical:16}}>
    <Text style={{color:colors.text,fontSize:26,fontWeight:"700"}}>Chromatic tuner</Text>
    <Text style={{color:colors.secondaryText,textAlign:"center"}}>Microphone pitch detection is not yet available.</Text>
    <Text style={{color:colors.secondaryText}}>Reference: A4 = {a4} Hz</Text>
  </View>;
}
