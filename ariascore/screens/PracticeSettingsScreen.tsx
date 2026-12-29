import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types';
import { useAppTheme } from '../utils/theme/useAppTheme';
import { AppAlert } from '../utils/appAlert';
import SettingsSection from '../components/settings/SettingsSection';
import SettingsSegmentedRow from '../components/settings/SettingsSegmentedRow';
import SettingsToggleRow from '../components/settings/SettingsToggleRow';
import { defaultReminderPreferences, validateReminderPreferences, EVENT_NOTIFICATION_LIMIT, type ReminderPreferences } from '../src/services/notifications/model';
import { loadReminderPreferences,saveReminderPreferences } from '../src/services/notifications/preferences';
import { notificationAvailable,reminderPermission,type ReminderPermission } from '../src/services/notifications/native';
import { syncReminders } from '../src/services/notifications/scheduler';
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
  const [reminders,setReminders]=useState(defaultReminderPreferences);
  const [reminderHour,setReminderHour]=useState('18'),[reminderMinute,setReminderMinute]=useState('00');
  const [permission,setPermission]=useState<ReminderPermission>(notificationAvailable?'undetermined':'unavailable');
  const [notificationError,setNotificationError]=useState<string|null>(null);
  useEffect(()=>{
    if(!notificationAvailable)return;
    let alive=true;
    const check=()=>void reminderPermission().then(value=>{if(alive)setPermission(value);}).catch(()=>{if(alive)setNotificationError('Unable to check notification permissions.');});
    check();
    const sub=AppState.addEventListener('change',state=>{if(state==='active')check();});
    return()=>{alive=false;sub.remove();};
  },[]);
  useLayoutEffect(()=>{navigation.setOptions({header:()=> <Header onBack={()=>navigation.goBack()}/>});},[navigation]);
  useEffect(()=>{let alive=true;void Promise.all([loadPracticePreferences(),loadReminderPreferences()]).then(([p,r])=>{if(alive){setGoal(String(p.dailyGoal));setMinutes(p.sessionMinutes===null?'':String(p.sessionMinutes));setMethod(p.method);setIntervals(toDraft(p));setReminders(r);const [h,m]=r.practiceTime.split(':');setReminderHour(h);setReminderMinute(m);}}).catch(()=>{if(alive)setError('Unable to load practice settings. Go back and try again.');}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[]);
  const makeScheme=()=>({initial:Object.fromEntries(PHASE_ORDER.map(phase=>[phase,Number(intervals[phase].initial)])) as PracticePreferences['scheme']['initial'],maximum:Object.fromEntries(PHASE_ORDER.map(phase=>[phase,Number(intervals[phase].maximum)])) as PracticePreferences['scheme']['maximum']});
  let example:string|null=null;
  try{const result=reviewTarget({today:'2026-01-01',outcome:'good',state:{phase:'consolidation',difficulty:null,proficiency:null,retentionIntervalDays:null,retentionDueOn:null,lastReviewedOn:null},scheme:method==='custom'?makeScheme():undefined});example=String(result.retentionIntervalDays);}catch{/* Do not preview invalid inputs. */}
  const save=async()=>{if(lock.current)return;lock.current=true;setSaving(true);
    try{const scheme=method==='custom'?makeScheme():defaultReviewScheme();
      // Validate both groups before changing either. Older builds never alter native reminder settings.
      let next:ReminderPreferences|undefined;
      if(notificationAvailable){
        if(reminders.practiceEnabled&&(!/^\d{1,2}$/.test(reminderHour)||!/^\d{1,2}$/.test(reminderMinute)))throw new Error('Enter a valid reminder time.');
        next={...reminders,practiceTime:reminders.practiceEnabled?reminderHour.padStart(2,'0')+':'+reminderMinute.padStart(2,'0'):reminders.practiceTime};
        validateReminderPreferences(next);
      }
      await savePracticePreferences({dailyGoal:Number(goal),sessionMinutes:minutes.trim()?Number(minutes):null,method,scheme});
      if(next){
        await saveReminderPreferences(next);setReminders(next);
        try{
          const status=await reminderPermission(next.eventsEnabled||next.practiceEnabled);setPermission(status);
          await syncReminders();setNotificationError(null);
          if((next.eventsEnabled||next.practiceEnabled)&&status!=='granted'){
            AppAlert.alert('Notification permission needed','Your preferences were saved. Allow notifications in your device settings to receive reminders.');return;
          }
        }catch(error){setNotificationError('Settings saved, but reminders could not be scheduled. Try again or check device notification settings.');return;}
      }
      navigation.goBack();}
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
      <SettingsSection title="Notifications">
        {!notificationAvailable?info('Device notifications require a newer app build. Event reminders remain visible in AriaScore and in calendar exports.'):
          <>
            <SettingsToggleRow icon="calendar-outline" title="Event reminders" subtitle="Notify before planned events with a reminder set." value={reminders.eventsEnabled} disabled={saving} onValueChange={eventsEnabled=>setReminders(r=>({...r,eventsEnabled}))}/>
            <SettingsToggleRow icon="notifications-outline" title="Practice reminder" subtitle="A gentle reminder to open your daily practice plan." value={reminders.practiceEnabled} disabled={saving} onValueChange={practiceEnabled=>setReminders(r=>({...r,practiceEnabled}))}/>
            {reminders.practiceEnabled&&<>
              <View style={styles.row}><View style={{flex:2}}><Text style={{color:colors.text,fontSize:16,fontWeight:'600'}}>Reminder time</Text><Text style={{color:colors.secondaryText,fontSize:13}}>Local time · 24-hour</Text></View><NumberField label="Reminder hour" placeholder="18" value={reminderHour} onChange={setReminderHour}/><Text style={{color:colors.text}}>:</Text><NumberField label="Reminder minute" placeholder="00" value={reminderMinute} onChange={setReminderMinute}/></View>
              <View style={{padding:16,gap:8}}><Text style={{color:colors.text,fontWeight:'600'}}>Repeat on</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:5}}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((day,index)=>{
                const n=index+1,selected=reminders.practiceDays.includes(n);
                return <TouchableOpacity key={day} accessibilityRole="checkbox" accessibilityState={{checked:selected,disabled:saving}} disabled={saving} onPress={()=>setReminders(r=>({...r,practiceDays:selected?r.practiceDays.length===1?r.practiceDays:r.practiceDays.filter(d=>d!==n):[...r.practiceDays,n]}))} style={{minHeight:44,minWidth:44,paddingHorizontal:8,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:selected?colors.accent:colors.surfaceSecondary}}><Text style={{fontWeight:'600',color:selected?colors.onAccent:colors.text}}>{day}</Text></TouchableOpacity>;
              })}</View></View>
            </>}
            {permission!=='granted'&&(reminders.eventsEnabled||reminders.practiceEnabled)&&<>{info('Device notification permission is needed. You can grant it when saving, or enable it in Settings.')}<TouchableOpacity accessibilityRole="button" onPress={()=>void Linking.openSettings().catch(()=>AppAlert.alert('Settings','Open your device notification settings manually.'))} style={{padding:16,minHeight:44}}><Text style={{color:colors.accent,fontWeight:'600'}}>Open device settings</Text></TouchableOpacity></>}
            {notificationError&&info(notificationError)}
            {info('Device notifications are local, with no push service. Up to '+EVENT_NOTIFICATION_LIMIT+' future event reminders are scheduled and refreshed whenever the app opens. Delivery depends on device settings.')}
          </>}
      </SettingsSection>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:saving}} disabled={saving} onPress={()=>void save()} style={{backgroundColor:colors.accent,borderRadius:12,padding:16,alignItems:'center',opacity:saving ? .6 : 1}}><Text style={{color:colors.onAccent,fontWeight:'700',fontSize:16}}>{saving?'Saving…':'Save settings'}</Text></TouchableOpacity>
    </>}
  </PracticeFormScroll></PracticeKeyboardViewport>;
}
const styles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',padding:16,gap:10}});
