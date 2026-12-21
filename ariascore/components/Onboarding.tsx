import React, { useState, useMemo } from "react";
import { Modal, PanResponder, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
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
];

function Preview({ index }: { index: number }) {
  const { colors:c } = useAppTheme();
  const icon = (name: React.ComponentProps<typeof Ionicons>["name"], size=20) => <Ionicons name={name} size={size} color={c.accent}/>;
  const score = <View style={{backgroundColor:"#faf8ef",padding:16,borderRadius:4,gap:12,flex:1}}>
    <Text style={{color:"#222",fontWeight:"600",textAlign:"center"}}>Prelude</Text>
    {[0,1,2,3].map(n=><View key={n} style={{height:30,justifyContent:"center"}}>
      {[0,1,2,3,4].map(j=><View key={j} style={{height:1,backgroundColor:"#777",marginBottom:4}}/>)}
      <Text style={{position:"absolute",left:8,top:0,color:"#222",fontSize:24}}>♩  ♪  ♫  ♩  ♪</Text>
      {index===3 && n===1 && <View style={{position:"absolute",left:8,right:12,top:8,height:14,backgroundColor:"#e9bb4266",borderRadius:3}}/>}
    </View>)}
  </View>;
  return <View accessible accessibilityLabel="Illustrative feature preview" style={{width:"100%",maxWidth:440,alignSelf:"center",padding:14,borderRadius:20,borderWidth:1,borderColor:c.border,backgroundColor:c.surface,gap:12}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>{icon(pages[index].icon)}<Text style={{color:c.text,fontWeight:"600"}}>{["AriaScore","Library","Setlists","Reader","Musical tools","Backups"][index]}</Text>{icon("ellipsis-horizontal")}</View>
    {index===0 || index===3 ? <>{score}<View style={{flexDirection:"row",justifyContent:"space-around"}}>{icon("bookmark-outline")}{icon("list-outline")}{icon("create-outline")}{icon("musical-note-outline")}</View></> : index===1 ? <>
      <View style={{padding:10,backgroundColor:c.surfaceSecondary,borderRadius:8,flexDirection:"row",gap:8}}>{icon("search-outline")}<Text style={{color:c.secondaryText}}>Search your music</Text></View>
      {["Prelude in C major","Amazing Grace","Evening Hymn"].map((title,i)=><View key={title} style={{flexDirection:"row",alignItems:"center",gap:12,padding:12,backgroundColor:c.surfaceSecondary,borderRadius:8}}>{icon("document-text-outline",30)}<View style={{flex:1}}><Text style={{color:c.text,fontWeight:"600"}}>{title}</Text><Text style={{color:c.secondaryText}}>{["J. S. Bach","Traditional","Setlist favourite"][i]}</Text></View>{icon("ellipsis-vertical")}</View>)}
    </> : index===2 ? <>
      <View style={{flexDirection:"row",alignItems:"center",gap:10,padding:12,backgroundColor:c.surfaceSecondary,borderRadius:10}}>{icon("list-outline",28)}<View style={{flex:1}}><Text style={{color:c.text,fontWeight:"700"}}>Sunday service</Text><Text style={{color:c.secondaryText}}>3 scores</Text></View>{icon("play-circle-outline",28)}</View>
      {["Prelude in C major","Amazing Grace","Evening Hymn"].map((title,i)=><View key={title} style={{flexDirection:"row",alignItems:"center",gap:12,padding:12,backgroundColor:c.surfaceSecondary,borderRadius:8}}><Text style={{color:c.secondaryText,fontWeight:"600"}}>{i+1}</Text>{icon("document-text-outline",24)}<Text style={{flex:1,color:c.text,fontWeight:"600"}}>{title}</Text>{icon("reorder-three-outline",24)}</View>)}
    </> : index===4 ? <>
      <View style={{alignItems:"center",padding:12,backgroundColor:c.surfaceSecondary,borderRadius:10}}><Text style={{fontSize:38,color:c.text,fontWeight:"700"}}>80</Text><Text style={{color:c.secondaryText}}>BPM · 4/4</Text><Text style={{color:c.accent,fontSize:24}}>● ○ ○ ○</Text></View>
      <View style={{height:72,flexDirection:"row",borderRadius:6,overflow:"hidden"}}>{Array.from({length:7},(_,i)=><View key={i} style={{flex:1,backgroundColor:"#fafafa",borderRightWidth:1,borderColor:"#777"}}>{[0,1,3,4,5].includes(i)&&<View style={{position:"absolute",right:0,width:"45%",height:"62%",backgroundColor:"#222"}}/>}</View>)}</View>
      <Text style={{color:c.secondaryText,textAlign:"center"}}>Pitch keyboard · Metronome</Text>
    </> : <>{["Offline library","Local backups","Your scores"].map((label,i)=><View key={label} style={{flexDirection:"row",alignItems:"center",gap:12,padding:16,backgroundColor:c.surfaceSecondary,borderRadius:10}}>{icon((["library-outline","save-outline","folder-outline"] as const)[i],28)}<Text style={{flex:1,color:c.text,fontWeight:"600"}}>{label}</Text>{icon("checkmark-circle-outline")}</View>)}</>}
  </View>;
}

export default function Onboarding({ onFinish }: {onFinish: (importScore: boolean) => void}) {
  const { colors } = useAppTheme();
  const {width,height} = useWindowDimensions();
  const [index,setIndex] = useState(0);
  const page = pages[index];
  const last = index === pages.length-1;
  const wide = width >= 700 && width > height;
  const swipe = useMemo(() => PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>24 && Math.abs(g.dx)>Math.abs(g.dy)*1.5,onPanResponderRelease:(_,g)=>{if(g.dx < -45)setIndex(i=>Math.min(pages.length-1,i+1));if(g.dx > 45)setIndex(i=>Math.max(0,i-1));}}),[]);
  const button = (label:string, action:()=>void, primary=false) => (
    <TouchableOpacity accessibilityRole="button" onPress={action} style={{padding:14,minHeight:48,borderRadius:12,alignItems:"center",backgroundColor:primary?colors.accent:colors.background}}>
      <Text style={{color:primary?colors.onAccent:colors.accent,fontSize:16,fontWeight:"600",textAlign:"center"}}>{label}</Text>
    </TouchableOpacity>
  );
  return <Modal visible animationType="fade" onRequestClose={()=>onFinish(false)} presentationStyle="fullScreen">
    <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
      <View style={{flex:1,width:"100%",maxWidth:wide?960:560,alignSelf:"center",paddingHorizontal:24}}>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
          <Text style={{color:colors.text,fontSize:20,fontWeight:"600"}}>AriaScore</Text>
          {button("Skip",()=>onFinish(false))}
        </View>
        <ScrollView style={{flex:1}} contentContainerStyle={{flexGrow:1,justifyContent:"center",paddingVertical:16}}>
          <View {...swipe.panHandlers} style={{flexDirection:wide?"row":"column",alignItems:"center",gap:wide?32:16}}>
            <View style={{width:wide?"48%":"100%"}}><Preview index={index}/></View>
            <View style={{flex:wide?1:undefined,width:wide?undefined:"100%",gap:10}}>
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
        <View style={{flexDirection:"row",justifyContent:"space-between",minHeight:48}}>{index>0?button("Back",()=>setIndex(i=>i-1)):<View/>}{last?button("Explore Library",()=>onFinish(false)):<View/>}</View>
      </View>
    </SafeAreaView>
  </Modal>;
}

export async function markOnboardingComplete() {
  await AsyncStorage.setItem(ONBOARDING_KEY,"1");
}
