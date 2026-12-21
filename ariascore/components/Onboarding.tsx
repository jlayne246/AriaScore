import React, { useState, useMemo } from "react";
import { ActivityIndicator, Image, PanResponder, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../utils/theme/useAppTheme";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const ONBOARDING_KEY = "ariascore.onboarding.v1";
export const REPLAY_ONBOARDING = "ariascore.replayOnboarding";
const pages: {icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; description: string; details: string[]}[] = [
  {icon:"musical-notes-outline",title:"Your music, always at hand.",description:"Welcome to AriaScore, your digital sheet-music companion.",details:["Read your scores offline","Prepare for rehearsals and performances"]},
  {icon:"library-outline",title:"Bring your music together.",description:"Import PDF scores and organise your repertoire.",details:["Find scores by title, composer or category","Organise scores with labels"]},
  {icon:"list-outline",title:"Ready for every performance.",description:"Create setlists for rehearsals, services and concerts.",details:["Arrange scores in performance order","Move between pieces without returning to Library"]},
  {icon:"book-outline",title:"Make every score your own.",description:"Read, navigate and annotate your music.",details:["Tap the page edges to turn pages when enabled","Use bookmarks and annotation tools"]},
  {icon:"musical-note-outline",title:"Practise with purpose.",description:"Keep musical tools close to your score.",details:["Use the metronome to establish a tempo","Find pitches with the keyboard"]},
  {icon:"folder-open-outline",title:"Keep your music safe.",description:"Create portable backups and restore your music whenever you need it.",details:["Back up scores, annotations, setlists and bookmarks","Save or share backups to your preferred storage provider","Use your local library without an account or internet connection"]},
  {icon:"checkmark-circle-outline",title:"You’re ready to get started.",description:"Your next rehearsal, service or performance starts here. Import your first score and make AriaScore your own.",details:[]},
];

const previews = [
  require("../assets/onboarding/01-portrait-reader.png"),
  require("../assets/onboarding/05-library.png"),
  require("../assets/onboarding/08-setlist.png"),
  require("../assets/onboarding/03-annotations.png"),
  require("../assets/onboarding/06-keyboard.png"),
  require("../assets/onboarding/09-backups.png"),
  require("../assets/onboarding/04-dashboard.png"),
];

function Preview({ index }: { index: number }) {
  const { colors } = useAppTheme();
  const { height, width } = useWindowDimensions();
  const wide = width >= 700 && width > height;
  const source = previews[index];
  const resolved = Image.resolveAssetSource(source);
  const ratio = (resolved?.width ?? 1) / Math.max(1, resolved?.height ?? 1);
  const tablet = Math.min(width, height) >= 600;
  const previewHeight = Math.min(wide ? height * 0.68 : tablet ? height * 0.53 : height * 0.40, tablet ? 760 : 440);
  return <View style={{alignSelf:"center",width:"100%",maxWidth:previewHeight * ratio,height:previewHeight,borderRadius:12,overflow:"hidden",backgroundColor:colors.surface}}>
    <Image source={source} resizeMode="contain" accessibilityLabel={pages[index].title + " Application screenshot"} style={{width:"100%",height:"100%"}}/>
  </View>;
}

export default function Onboarding({ onFinish }: {onFinish: (importScore: boolean) => void | Promise<void>}) {
  const { colors } = useAppTheme();
  const {width,height} = useWindowDimensions();
  const [index,setIndex] = useState(0);
  const [importing,setImporting] = useState(false);
  const page = pages[index];
  const last = index === pages.length-1;
  const wide = width >= 700 && width > height;
  const tablet = Math.min(width, height) >= 600;
  const swipe = useMemo(() => PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>24 && Math.abs(g.dx)>Math.abs(g.dy)*1.5,onPanResponderRelease:(_,g)=>{if(g.dx < -45)setIndex(i=>Math.min(pages.length-1,i+1));if(g.dx > 45)setIndex(i=>Math.max(0,i-1));}}),[]);
  const button = (label:string, action:()=>void, primary=false) => (
    <TouchableOpacity accessibilityRole="button" onPress={action} style={{padding:14,minHeight:48,borderRadius:12,alignItems:"center",backgroundColor:primary?colors.accent:colors.background}}>
      <Text style={{color:primary?colors.onAccent:colors.accent,fontSize:16,fontWeight:"600",textAlign:"center"}}>{label}</Text>
    </TouchableOpacity>
  );
  return <View style={{position:"absolute",top:0,right:0,bottom:0,left:0,zIndex:1000,elevation:1000,backgroundColor:colors.background}} accessibilityViewIsModal>
    <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
      {importing ? <View style={{flex:1,alignItems:"center",justifyContent:"center",gap:12}}><ActivityIndicator size="large" color={colors.accent}/><Text style={{color:colors.text}}>Opening score…</Text></View> : <View style={{flex:1,width:"100%",maxWidth:wide?1280:tablet?920:560,alignSelf:"center",paddingHorizontal:tablet?32:24}}>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
          <Text style={{color:colors.text,fontSize:20,fontWeight:"600"}}>AriaScore</Text>
          {button("Skip",()=>onFinish(false))}
        </View>
        <ScrollView style={{flex:1}} contentContainerStyle={{flexGrow:1,justifyContent:"center",paddingVertical:16}}>
          <View {...swipe.panHandlers} style={{flexDirection:wide?"row":"column",alignItems:"center",gap:wide?40:tablet?24:16}}>
            <View style={{width:wide?"52%":"100%"}}><Preview index={index}/></View>
            <View style={{flex:wide?1:undefined,width:wide?undefined:"100%",gap:tablet?14:10}}>
              <Text accessibilityRole="header" style={{fontSize:tablet?34:30,fontWeight:"700",color:colors.text,textAlign:wide?"left":"center"}}>{page.title}</Text>
              <Text style={{fontSize:tablet?19:17,lineHeight:tablet?28:25,color:colors.secondaryText,textAlign:wide?"left":"center"}}>{page.description}</Text>
              {page.details.map(detail=><View key={detail} style={{flexDirection:"row",alignItems:"center",gap:10,padding:tablet?16:12,borderRadius:12,backgroundColor:colors.surfaceSecondary}}>
                <Ionicons name="checkmark-circle-outline" size={22} color={colors.accent}/><Text style={{flex:1,color:colors.text,fontSize:tablet?17:15}}>{detail}</Text>
              </View>)}
            </View>
          </View>
        </ScrollView>
        <View style={{flexDirection:"row",justifyContent:"center",gap:8,marginTop:16,marginBottom:20}} accessibilityLabel={`Page ${index+1} of ${pages.length}`}>
          {pages.map((_,i)=><View key={i} style={{width:i===index?24:8,height:8,borderRadius:4,backgroundColor:i===index?colors.accent:colors.border}}/>)}
        </View>
        {button(last?"Import your first score":"Continue",async ()=>{if(!last){setIndex(i=>i+1);return;}setImporting(true);try{await onFinish(true);}finally{setImporting(false);}},true)}
        <View style={{flexDirection:"row",justifyContent:"space-between",minHeight:48,marginTop:12}}>{index>0?button("Back",()=>setIndex(i=>i-1)):<View/>}{last?button("Explore AriaScore",()=>onFinish(false)):<View/>}</View>
      </View>}
    </SafeAreaView>
  </View>;
}

export async function markOnboardingComplete() {
  await AsyncStorage.setItem(ONBOARDING_KEY,"1");
}
