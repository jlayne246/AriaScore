import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types';
import { useAppTheme } from '../utils/theme/useAppTheme';
import { AppAlert } from '../utils/appAlert';
import SettingsSection from '../components/settings/SettingsSection';
import SettingsSegmentedRow from '../components/settings/SettingsSegmentedRow';
import { PracticeKeyboardViewport, PracticeFormScroll, usePracticeFieldFocus } from '../components/practice/PracticeKeyboard';
import { defaultReviewScheme, PHASE_ORDER, reviewTarget } from '../src/services/practice/scheduler';
import { defaultPracticePreferences, loadPracticePreferences, savePracticePreferences, type PracticePreferences } from '../src/services/practice/preferences';
import type { Phase } from '../src/services/practice/types';

type Props=NativeStackScreenProps<RootStackParamList,'PracticeSettings'>;
type DraftIntervals=Record<Phase,{initial:string;maximum:string}>;
const name=(phase:Phase)=>phase.charAt(0).toUpperCase()+phase.slice(1).replace('-',' ');
function toDraft(p:PracticePreferences): DraftIntervals {
  return Object.fromEntries(PHASE_ORDER.map(phase=>[phase,{initial:String(p.scheme.initial[phase]),maximum:String(p.scheme.maximum[phase])}])) as DraftIntervals;
}
function Header({onBack}:{onBack:()=>void}){
  const {colors}=useAppTheme();const insets=useSafeAreaInsets();
  return <View style={{paddingTop:insets.top,backgroundColor:colors.background}}>
    <View style={{minHeight:56,flexDirection:'row',alignItems:'center',paddingHorizontal:8}}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} style={{width:42,height:42,alignItems:'center',justifyContent:'center'}}><Ionicons name="chevron-back" size={26} color={colors.accent}/></TouchableOpacity>
      <Text accessibilityRole="header" numberOfLines={1} style={{flex:1,marginLeft:4,fontSize:24,fontWeight:'600',color:colors.text}}>Practice settings</Text>
    </View>
  </View>;
}
function NumberField({label,value,onChange,placeholder}:{label:string;value:string;onChange:(s:string)=>void;placeholder?:string}){
  const {colors}=useAppTheme();const focus=usePracticeFieldFocus();const input=useRef<React.ComponentRef<typeof TextInput>>(null);
  return <TextInput ref={input} accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType="number-pad" placeholder={placeholder} placeholderTextColor={colors.tertiaryText}
    onFocus={()=>{if(input.current)focus?.focus(input.current);}} onBlur={()=>{if(input.current)focus?.blur(input.current);}}
    style={{minHeight:44,flex:1,minWidth:64,maxWidth:144,textAlign:'center',borderWidth:1,borderColor:colors.border,borderRadius:9,paddingHorizontal:8,color:colors.text,backgroundColor:colors.pageBackground}}/>;
}
export default function PracticeSettingsScreen({navigation}:Props){
  const {colors}=useAppTheme();const insets=useSafeAreaInsets();const lock=useRef(false);
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState<string|null>(null);
  const [goal,setGoal]=useState('30'),[minutes,setMinutes]=useState(''),[method,setMethod]=useState<PracticePreferences['method']>('recommended');
  const [intervals,setIntervals]=useState(()=>toDraft(defaultPracticePreferences()));
  useLayoutEffect(()=>{navigation.setOptions({header:()=> <Header onBack={()=>navigation.goBack()}/>});},[navigation]);
  useEffect(()=>{let alive=true;void loadPracticePreferences().then(p=>{if(alive){setGoal(String(p.dailyGoal));setMinutes(p.sessionMinutes===null?'':String(p.sessionMinutes));setMethod(p.method);setIntervals(toDraft(p));}}).catch(()=>{if(alive)setError('Unable to load practice settings. Go back and try again.');}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[]);
  const makeScheme=()=>({initial:Object.fromEntries(PHASE_ORDER.map(phase=>[phase,Number(intervals[phase].initial)])) as PracticePreferences['scheme']['initial'],maximum:Object.fromEntries(PHASE_ORDER.map(phase=>[phase,Number(intervals[phase].maximum)])) as PracticePreferences['scheme']['maximum']});
  let example:string|null=null;
  try{const result=reviewTarget({today:'2026-01-01',outcome:'good',state:{phase:'consolidation',difficulty:null,proficiency:null,retentionIntervalDays:null,retentionDueOn:null,lastReviewedOn:null},scheme:method==='custom'?makeScheme():undefined});example=String(result.retentionIntervalDays);}catch{/* Do not preview invalid inputs. */}
  const save=async()=>{if(lock.current)return;lock.current=true;setSaving(true);
    try{const scheme=method==='custom'?makeScheme():defaultReviewScheme();
      await savePracticePreferences({dailyGoal:Number(goal),sessionMinutes:minutes.trim()?Number(minutes):null,method,scheme});navigation.goBack();}
    catch(e){AppAlert.alert('Practice settings',e instanceof Error?e.message:'Unable to save settings.');}
    finally{lock.current=false;setSaving(false);}
  };
  const row=(label:string,description:string,value:string,onChange:(s:string)=>void,placeholder?:string)=><View style={[styles.row,{borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}]}><View style={{flex:2,gap:4}}><Text style={{color:colors.text,fontSize:16,fontWeight:'600'}}>{label}</Text><Text style={{color:colors.secondaryText,fontSize:13}}>{description}</Text></View><NumberField label={label} value={value} onChange={onChange} placeholder={placeholder}/></View>;
  const info=(message:string)=><Text style={{padding:16,color:colors.secondaryText,lineHeight:20}}>{message}</Text>;
  return <PracticeKeyboardViewport style={{backgroundColor:colors.pageBackground}}><PracticeFormScroll style={{flex:1}} contentContainerStyle={{width:'100%',maxWidth:880,alignSelf:'center',padding:20,paddingBottom:insets.bottom+24}}>
    {loading?<ActivityIndicator color={colors.accent}/>:error?info(error):<>
      <SettingsSection title="General">
        {row('Daily practice goal','Minutes of active practice per day',goal,setGoal)}
        {row('Default session duration','Minutes for a new daily plan; blank uses daily goal',minutes,setMinutes,'Daily goal')}
      </SettingsSection>
      <SettingsSection title="Scheduling">
        <SettingsSegmentedRow<PracticePreferences['method']> icon="repeat-outline" title="Scheduling method" subtitle="Both methods adjust intervals based on review outcomes." value={method} options={[{label:'Recommended',value:'recommended'},{label:'Custom',value:'custom'}]} onValueChange={setMethod}/>
        {method==='custom'&&<>
          {info('Set initial and maximum review intervals (days) for each learning phase. The chosen scheme applies at subsequent reviews; existing due dates stay unchanged.')}
          <View style={[styles.row,{paddingVertical:6}]}><Text style={{flex:2,color:colors.secondaryText,fontWeight:'600'}}>Learning phase</Text><Text style={{flex:1,textAlign:'center',color:colors.secondaryText}}>Initial</Text><Text style={{flex:1,textAlign:'center',color:colors.secondaryText}}>Maximum</Text></View>
          {PHASE_ORDER.map(phase=><View key={phase} style={[styles.row,{borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}]}><Text style={{flex:2,color:colors.text,fontWeight:'600'}}>{name(phase)}</Text>{(['initial','maximum'] as const).map(key=><NumberField key={key} label={name(phase)+' '+key+' days'} value={intervals[phase][key]} onChange={v=>setIntervals(old=>({...old,[phase]:{...old[phase],[key]:v}}))}/>)}</View>)}
          <TouchableOpacity accessibilityRole="button" onPress={()=>setIntervals(toDraft(defaultPracticePreferences()))} style={{padding:16,minHeight:44}}><Text style={{color:colors.accent,fontWeight:'600'}}>Restore default intervals</Text></TouchableOpacity>
        </>}
        {example!==null&&info('Example: a new consolidation target rated Good with neutral difficulty and proficiency is due in '+example+' days.')}
      </SettingsSection>
      <SettingsSection title="Notifications">{info('Event reminders are set per event and shown in AriaScore while the app is open. Export an event to your calendar to use its device notifications. Native background reminders for Practice require a future app build.')}</SettingsSection>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:saving}} disabled={saving} onPress={()=>void save()} style={{backgroundColor:colors.accent,borderRadius:12,padding:16,alignItems:'center',opacity:saving ? .6 : 1}}><Text style={{color:colors.onAccent,fontWeight:'700',fontSize:16}}>{saving?'Saving…':'Save settings'}</Text></TouchableOpacity>
    </>}
  </PracticeFormScroll></PracticeKeyboardViewport>;
}
const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',padding:16,gap:10}});
