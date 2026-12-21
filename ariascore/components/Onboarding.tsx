import React, { useState } from "react";
import { Modal, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../utils/theme/useAppTheme";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const ONBOARDING_KEY = "ariascore.onboarding.v1";
export const REPLAY_ONBOARDING = "ariascore.replayOnboarding";
const pages: {icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; description: string; details: string[]}[] = [
  {icon:"musical-notes-outline",title:"Your music, always at hand.",description:"Welcome to AriaScore, your digital sheet-music companion.",details:["Read your scores offline","Prepare for rehearsals and performances"]},
  {icon:"library-outline",title:"Bring your music together.",description:"Import PDF scores and organise your repertoire.",details:["Find scores by title, composer or category","Arrange music into setlists"]},
  {icon:"book-outline",title:"Make every score your own.",description:"Read, navigate and annotate your music.",details:["Tap the page edges to turn pages when enabled","Use bookmarks and annotation tools"]},
  {icon:"musical-note-outline",title:"Practise with purpose.",description:"Keep musical tools close to your score.",details:["Use the metronome to establish a tempo","Find pitches with the keyboard"]},
  {icon:"folder-open-outline",title:"Keep your music safe.",description:"Your local library works without an account or internet connection.",details:["Explore backup options in the app","Keep a separate copy of important scores"]},
];

export default function Onboarding({ onFinish }: {onFinish: (importScore: boolean) => void}) {
  const { colors } = useAppTheme();
  const {width,height} = useWindowDimensions();
  const [index,setIndex] = useState(0);
  const page = pages[index];
  const last = index === pages.length-1;
  const wide = width >= 700 && width > height;
  const button = (label:string, action:()=>void, primary=false) => (
    <TouchableOpacity accessibilityRole="button" onPress={action} style={{padding:14,minHeight:48,borderRadius:12,alignItems:"center",backgroundColor:primary?colors.selectedBackground:colors.background}}>
      <Text style={{color:colors.accent,fontSize:16,fontWeight:"600",textAlign:"center"}}>{label}</Text>
    </TouchableOpacity>
  );
  return <Modal visible animationType="fade" onRequestClose={()=>onFinish(false)} presentationStyle="fullScreen">
    <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
      <View style={{flex:1,width:"100%",maxWidth:960,alignSelf:"center",paddingHorizontal:24}}>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
          <Text style={{color:colors.text,fontSize:20,fontWeight:"600"}}>AriaScore</Text>
          {button("Skip",()=>onFinish(false))}
        </View>
        <ScrollView style={{flex:1}} contentContainerStyle={{flexGrow:1,justifyContent:"center",paddingVertical:16}}>
          <View style={{flexDirection:wide?"row":"column",alignItems:"center",gap:24}}>
            <View style={{width:wide?240:144,height:wide?240:144,borderRadius:32,backgroundColor:colors.surfaceSecondary,alignItems:"center",justifyContent:"center"}}>
              <Ionicons name={page.icon} size={wide?108:72} color={colors.accent}/>
            </View>
            <View style={{flex:wide?1:undefined,width:wide?undefined:"100%",gap:14}}>
              <Text accessibilityRole="header" style={{fontSize:30,fontWeight:"700",color:colors.text,textAlign:wide?"left":"center"}}>{page.title}</Text>
              <Text style={{fontSize:17,lineHeight:25,color:colors.secondaryText,textAlign:wide?"left":"center"}}>{page.description}</Text>
              {page.details.map(detail=><View key={detail} style={{flexDirection:"row",alignItems:"center",gap:10,padding:12,borderRadius:12,backgroundColor:colors.surfaceSecondary}}>
                <Ionicons name="checkmark-circle-outline" size={22} color={colors.accent}/><Text style={{flex:1,color:colors.text,fontSize:15}}>{detail}</Text>
              </View>)}
            </View>
          </View>
        </ScrollView>
        <View style={{flexDirection:"row",justifyContent:"center",gap:8,marginVertical:12}} accessibilityLabel={`Page ${index+1} of ${pages.length}`}>
          {pages.map((_,i)=><View key={i} style={{width:i===index?24:8,height:8,borderRadius:4,backgroundColor:i===index?colors.accent:colors.border}}/>)}
        </View>
        {button(last?"Import a score":"Continue",()=>last?onFinish(true):setIndex(i=>i+1),true)}
        {last?button("Explore Library",()=>onFinish(false)):index>0?button("Back",()=>setIndex(i=>i-1)):<View style={{height:48}}/>}
      </View>
    </SafeAreaView>
  </Modal>;
}

export async function markOnboardingComplete() {
  await AsyncStorage.setItem(ONBOARDING_KEY,"1");
}
