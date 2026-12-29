import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Keyboard, Modal, Platform, SectionList, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDays, daysBetween, planReview, reviewTarget } from '../src/services/practice/scheduler';
import { Ionicons } from '@expo/vector-icons';
import { PracticeKeyboardViewport, PracticeFormScroll, usePracticeFieldFocus } from '../components/practice/PracticeKeyboard';
import { useAppTheme } from '../utils/theme/useAppTheme';
import { AppAlert } from '../utils/appAlert';
import type { MusicItem, MusicItemWithAllData, RootStackParamList } from '../types';
import MusicItemCard from '../components/MusicItemCard';
import SavedSectionsPicker from '../components/sections/SavedSectionsPicker';
import { loadSectionIndex } from '../src/services/sections/repository';
import { orderedSections, sectionPages, visibleSectionRows, sectionBranchIds } from '../src/services/sections/model';
import type { ScoreSection } from '../src/services/sections/model';
import { getMusicWithAllData, getMusicWithMetadata, initDB, openDatabase } from '../utils/database';
import { getScoreTitle, getScoreContributors } from '../utils/library/attribution';
import { partitionScoreTargets, targetKey, parsePracticeExcerptRange } from '../src/services/practice/target';
import { calendarDays, calendarDayLabel as dayLabel, calendarMonthLabel, groupByDay, monthOf, shiftMonth } from '../src/services/practice/calendar';
import * as reps from '../src/services/practice/repertoires';
import type { RepertoireData, RepertoireKind, PracticeSetlist } from '../src/services/practice/repertoires';
import AriaScorePdfRenderer from '../native/AriaScorePdfRenderer';
import * as routinesRepo from '../src/services/practice/routines';
import type { PracticeRoutine } from '../src/services/practice/routines';
import * as activities from '../src/services/practice/activityRepository';
import { ACTIVITY_TYPES, journalEntries, practiceSummary, practiceStreaks, type ActivityLog, type ActivityType, type JournalEntry } from '../src/services/practice/journal';
import * as eventsRepo from '../src/services/events/repository';
import { exportCalendar } from '../src/services/events/exportCalendar';
import { toTimeInput, fromTimeInput, stepTimeInput, suggestedEndTime, timeInputError, type TimeInput } from '../src/services/events/timeInput';
import { useEventClock } from '../src/services/events/useEventClock';
import { EVENT_TYPES, upcomingMusicEvents, eventTimeLabel, occurrenceDays, REPEAT_FREQUENCIES, MAX_EVENT_OCCURRENCES, canChangeFollowing, duplicateEventDraft, eventReminderLabel, REMINDER_MINUTES, reminderIsDue, prioritizeEventReminders, type RepeatFrequency, type MusicEvent } from '../src/services/events/model';
import { newEventDraft, NO_PROGRAMME, programmeChoices, selectedProgrammeKey, selectProgramme, setProgrammePractice, filterProgrammeChoices, type EventDraft, type ProgrammeChoice } from '../src/services/events/selection';
import * as practice from '../src/services/practice/repository';
import type { ProfileFields, Score, Session, Target } from '../src/services/practice/repository';
import type { Phase, Priority, Rating, ReviewOutcome, ReviewScheme } from '../src/services/practice/types';
import { PRIORITIES, PRIORITY_RANK, priorityLabel, weightedMinutes } from '../src/services/practice/priority';
import { defaultPracticePreferences, loadPracticePreferences } from '../src/services/practice/preferences';
import { PHASE_DESCRIPTIONS, practiceTime, practiceTimeRemaining, profileScheduleLabel } from '../src/services/practice/presentation';
import { difficultyTone, phaseTone, practiceColours, priorityTone, proficiencyTone } from '../src/services/practice/colours';
import type { PracticeTone } from '../src/services/practice/colours';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const PHASES: Phase[] = ['exploration','acquisition','consolidation','refinement','performance-ready','maintenance'];
const phaseName = (p: Phase) => p.charAt(0).toUpperCase()+p.slice(1).replace('-',' ');
const OUTCOMES: ReviewOutcome[] = ['again','hard','good','easy'];
const PARTS = [
  {label:'All parts',ids:null}, {label:'Right hand',ids:['right-hand']},
  {label:'Left hand',ids:['left-hand']}, {label:'Pedals',ids:['pedals']},
  {label:'Hands / manuals together',ids:['right-hand','left-hand']},
  {label:'Right hand + pedals',ids:['right-hand','pedals']},
  {label:'Left hand + pedals',ids:['left-hand','pedals']},
  ...['Soprano','Alto','Tenor','Bass'].map(label=>({label,ids:[label.toLowerCase()]})),
];
export const duration = (seconds: number) => `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
const errorMessage=(e:unknown)=>e instanceof Error?e.message:'Please try again.';
function failure(e:unknown){AppAlert.alert('Practice unavailable',errorMessage(e));}
function Page({children}:{children:React.ReactNode}) {
  const {colors}=useAppTheme(), insets=useSafeAreaInsets();
  return <PracticeKeyboardViewport style={{backgroundColor:colors.pageBackground}}><PracticeFormScroll style={{flex:1}}
    contentContainerStyle={{padding:16,paddingBottom:insets.bottom+28,gap:12,width:'100%',maxWidth:880,alignSelf:'center'}}>{children}</PracticeFormScroll></PracticeKeyboardViewport>;
}
function Card({children,compact=false}:{children:React.ReactNode;compact?:boolean}) {
  const {colors}=useAppTheme();
  return <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.separator},compact&&{gap:4,padding:12}]}>{children}</View>;
}
function Heading({children}:{children:React.ReactNode}) {
  const {colors}=useAppTheme();return <Text style={{fontSize:20,fontWeight:'700',color:colors.text}}>{children}</Text>;
}
function Body({children,muted=false}:{children:React.ReactNode;muted?:boolean}){
  const {colors}=useAppTheme();return <Text style={{fontSize:14,lineHeight:21,color:muted?colors.secondaryText:colors.text}}>{children}</Text>;
}
function Button({label,onPress,selected=false,disabled=false}:{label:string;onPress:()=>void;selected?:boolean;disabled?:boolean}){
  const {colors}=useAppTheme();
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled,selected}} disabled={disabled} onPress={onPress}
    style={{backgroundColor:selected?colors.accent:colors.surfaceSecondary,borderRadius:10,paddingHorizontal:14,paddingVertical:11,opacity:disabled ? .45 : 1,minHeight:44,justifyContent:'center'}}>
    <Text style={{color:selected?colors.onAccent:colors.text,fontWeight:'600',textAlign:'center'}}>{label}</Text>
  </TouchableOpacity>;
}
function Field({label,value,onChange,number=false,placeholder,multiline=false,sentenceCase=false,minHeight=44}:{label:string;value:string;onChange:(s:string)=>void;number?:boolean;placeholder?:string;multiline?:boolean;sentenceCase?:boolean;minHeight?:number}){
  const {colors}=useAppTheme();const input=useRef<React.ComponentRef<typeof TextInput>>(null);const focus=usePracticeFieldFocus();
  return <View style={{gap:5}}><Body>{label}</Body><TextInput ref={input} accessibilityLabel={label} value={value} onChangeText={onChange}
    onFocus={()=>{if(input.current)focus?.focus(input.current);}} onBlur={()=>{if(input.current)focus?.blur(input.current);}}
    onContentSizeChange={()=>{if(multiline&&input.current?.isFocused())focus?.focus(input.current);}}
    placeholder={placeholder} placeholderTextColor={colors.tertiaryText} keyboardType={number?'number-pad':'default'} multiline={multiline} autoCapitalize={sentenceCase?'sentences':'none'} textAlignVertical={multiline?'top':'center'}
    style={{color:colors.text,backgroundColor:colors.pageBackground,borderColor:colors.border,borderWidth:1,borderRadius:10,padding:12,minHeight}}/></View>;
}
function Options<T extends string|number|null>({values,value,onChange,label,tone}:{values:T[];value:T;onChange:(v:T)=>void;label?:(v:T)=>string;tone?:(v:T)=>PracticeTone}){
  const {isDark}=useAppTheme();
  return <View style={[styles.row,tone&&{gap:4}]}>{values.map(v=>{
    const title=label?label(v):String(v),selected=value===v;
    if(!tone)return <Button key={String(v)} label={title} selected={selected} onPress={()=>onChange(v)}/>;
    const {ink,wash}=practiceColours(tone(v),isDark);
    return <TouchableOpacity key={String(v)} accessibilityRole="radio" accessibilityState={{checked:selected}} onPress={()=>onChange(v)}
      accessibilityLabel={title}
      style={{minHeight:44,justifyContent:'center'}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:selected?ink:wash,borderWidth:1,borderColor:selected?ink:'transparent',borderRadius:9,minHeight:34,paddingHorizontal:12,paddingVertical:5,justifyContent:'center'}}>
        {selected&&<Ionicons name="checkmark-circle" size={14} color={wash}/>}
        <Text style={{color:selected?wash:ink,fontWeight:'600'}}>{title}</Text>
      </View>
    </TouchableOpacity>;
  })}</View>;
}
function StatusTag({label,tone,ribbon=false,accessibilityLabel,rating,summary=false}:{label:string;tone:PracticeTone;ribbon?:boolean;accessibilityLabel?:string;rating?:Rating;summary?:boolean}){
  const {isDark}=useAppTheme();const {ink,wash}=practiceColours(tone,isDark);
  return <View accessible accessibilityLabel={accessibilityLabel??label} style={{alignSelf:summary?'center':'flex-start',flexDirection:'row',alignItems:'center',gap:5,maxWidth:summary?'42%':'100%',backgroundColor:wash,borderRadius:5,borderLeftWidth:ribbon?3:0,borderLeftColor:ink,paddingHorizontal:summary?10:7,paddingVertical:summary?4:2}}>
    {rating!==undefined&&<View style={{flexDirection:'row',gap:2}}>{[1,2,3,4,5].map(n=><View key={n} style={{width:3,height:9,borderRadius:1,backgroundColor:n<=rating?ink:'transparent',borderWidth:n<=rating?0:0.7,borderColor:ink}}/>)}</View>}
    <Text style={{flexShrink:1,color:ink,fontSize:summary?13:12,lineHeight:summary?18:16,fontWeight:'600'}}>{label}</Text>
  </View>;
}
function useAction() {
  const lock=useRef(false); const [busy,setBusy]=useState(false);
  return {busy,run:async(fn:()=>Promise<void>)=>{
    if(lock.current)return;lock.current=true;setBusy(true);
    try{await fn();}catch(e){failure(e);}finally{lock.current=false;setBusy(false);}
  }};
}
function openReader(nav:Nav,t:Target,id:string) {
  nav.navigate('Reader',{uri:t.uri,musicId:t.music_id,origin:'library',startPage:t.start_page??1,practiceSessionId:id});
}
async function resume(nav:Nav,s:Session) {
  if(s.status==='review'){nav.navigate('PracticeReview',{sessionId:s.id});return;}
  if(!s.target_id)throw new Error('The target is no longer available.');
  const t=await practice.getTarget(s.target_id);
  if(!t)throw new Error('The score is no longer available.');
  if(s.status==='running')await practice.checkpoint(s.id,s.active_seconds,true);
  openReader(nav,t,s.id);
}

const OUTCOME_LABELS: Record<ReviewOutcome,string> = {again:'Again — significant difficulties',hard:'Hard — inconsistent execution',good:'Good — satisfactory progress',easy:'Easy — confident execution'};
const PROFICIENCY = ['Unrated','Unfamiliar','Learning','Developing','Confident','Mastered'];
const DIFFICULTY = ['Unrated','Very easy','Easy','Moderate','Difficult','Very difficult'];
const plural=(n:number,singular:string,pluralForm=singular+'s')=>n+' '+(n===1?singular:pluralForm);
const groupBy=<T,>(items:T[],key:(item:T)=>string|number)=>Array.from(items.reduce((m,item)=>{const k=key(item);const bucket=m.get(k);if(bucket)bucket.push(item);else m.set(k,[item]);return m;},new Map<string|number,T[]>()).entries());
function Bar({fraction}:{fraction:number}){
  const {colors}=useAppTheme();
  return <View style={{height:6,borderRadius:4,backgroundColor:colors.trackInactive,overflow:'hidden'}}><View style={{width:`${Math.max(0,Math.min(1,fraction))*100}%`,height:6,backgroundColor:colors.accent,borderRadius:4}}/></View>;
}
function IconAction({icon,label,onPress,disabled=false}:{icon:React.ComponentProps<typeof Ionicons>['name'];label:string;onPress:()=>void;disabled?:boolean}){
  const {colors}=useAppTheme();return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={{width:46,height:46,alignItems:'center',justifyContent:'center',opacity:disabled ? .4 : 1}}><Ionicons name={icon} size={27} color={colors.accent}/></TouchableOpacity>;
}
function Sheet({title,onClose,children,footer,onBack,closeDisabled=false,expanded=false}:{title:string;onClose:()=>void;children:React.ReactNode;footer?:React.ReactNode;onBack?:()=>void;closeDisabled?:boolean;expanded?:boolean}){
  const {colors}=useAppTheme();const insets=useSafeAreaInsets();
  const close=()=>{if(closeDisabled)return;Keyboard.dismiss();(onBack??onClose)();};
  return <Modal visible animationType="slide" transparent onRequestClose={close}><PracticeKeyboardViewport style={{backgroundColor:'rgba(0,0,0,.45)'}} contentStyle={{justifyContent:'flex-end'}}><View style={{backgroundColor:colors.surface,borderTopLeftRadius:22,borderTopRightRadius:22,padding:16,paddingBottom:insets.bottom+16,maxHeight:expanded?'94%':'90%',height:expanded?'94%':undefined,flexShrink:1,width:'100%',maxWidth:720,alignSelf:'center',gap:12}}><View style={styles.line}>{onBack&&<IconAction icon="chevron-back" label="Back" onPress={close} disabled={closeDisabled}/>}<View style={{flex:1}}><Heading>{title}</Heading></View>{!onBack&&<IconAction icon="close" label="Close" onPress={close} disabled={closeDisabled}/>}</View>{children}{footer&&<View style={{paddingTop:10,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.separator}}>{footer}</View>}</View></PracticeKeyboardViewport></Modal>;
}
function DateField({label,value,onChange,required=false}:{label:string;value:string;onChange:(s:string)=>void;required?:boolean}){
  const {colors}=useAppTheme();const [open,setOpen]=useState(false),[month,setMonth]=useState(new Date());
  const first=new Date(month.getFullYear(),month.getMonth(),1),count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  return <View style={{gap:5}}><Body>{label}</Body><View style={styles.line}><TouchableOpacity accessibilityRole="button" accessibilityLabel={label} style={{flex:1,padding:12,minHeight:44,borderWidth:1,borderColor:colors.border,borderRadius:10,flexDirection:'row',alignItems:'center',gap:8,backgroundColor:colors.pageBackground}} onPress={()=>{Keyboard.dismiss();setMonth(value?new Date(value+'T12:00:00'):new Date());setOpen(true);}}>{required&&<Ionicons name="calendar-outline" size={17} color={colors.accent}/>}<Text style={{flex:1,color:colors.text}}>{value?dayLabel(value):required?'Choose date':'Choose date (optional)'}</Text></TouchableOpacity>{!required&&!!value&&<IconAction icon="close-circle-outline" label="Clear date" onPress={()=>onChange('')}/>}</View>{open&&<Sheet title={label} onClose={()=>setOpen(false)}><View style={styles.line}><IconAction icon="chevron-back" label="Previous month" onPress={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}/><Text style={{flex:1,textAlign:'center',color:colors.text,fontWeight:'700'}}>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</Text><IconAction icon="chevron-forward" label="Next month" onPress={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}/></View><View style={{flexDirection:'row',flexWrap:'wrap'}}>{['S','M','T','W','T','F','S'].map((d,i)=><Text key={i} style={{width:'14.2857%',textAlign:'center',color:colors.secondaryText}}>{d}</Text>)}{Array.from({length:first.getDay()+count},(_,i)=>{const n=i-first.getDay()+1;const date=practice.localToday(new Date(month.getFullYear(),month.getMonth(),n));return <TouchableOpacity key={i} disabled={n<1} onPress={()=>{onChange(date);setOpen(false);}} style={{width:'14.2857%',height:44,alignItems:'center',justifyContent:'center',backgroundColor:n>0&&date===value?colors.accent:'transparent',borderRadius:8}}><Text style={{color:date===value?colors.onAccent:colors.text}}>{n>0?n:''}</Text></TouchableOpacity>;})}</View><Button label="Today" onPress={()=>{onChange(practice.localToday());setOpen(false);}}/></Sheet>}</View>;
}
function TimeNumber({label,value,onChange,onStep,stepLabel,valid}:{label:string;value:string;onChange:(value:string)=>void;onStep:(direction:number)=>void;stepLabel:string;valid:boolean}){
  const {colors}=useAppTheme(),focus=usePracticeFieldFocus();
  const ref=useRef<React.ComponentRef<typeof TextInput>>(null);
  const step=(direction:number)=><TouchableOpacity accessibilityRole="button" accessibilityLabel={(direction>0?'Increase ':'Decrease ')+label.toLowerCase()+' by '+stepLabel} disabled={!valid} onPress={()=>onStep(direction)} style={{minHeight:44,width:'100%',alignItems:'center',justifyContent:'center',opacity:valid?1:.35}}>
    <Ionicons name={direction>0?'chevron-up':'chevron-down'} size={23} color={colors.accent}/>
  </TouchableOpacity>;
  return <View style={{flex:1,minWidth:0,alignItems:'center',gap:3}}>
    <Text style={{color:colors.secondaryText,fontSize:13,fontWeight:'600'}}>{label}</Text>
    {step(1)}
    <TextInput ref={ref} accessibilityLabel={label} value={value} onChangeText={s=>onChange(s.replace(/\D/g,'').slice(0,2))}
      onFocus={()=>{if(ref.current)focus?.focus(ref.current);}} onBlur={()=>{if(ref.current)focus?.blur(ref.current);}}
      keyboardType="number-pad" selectTextOnFocus maxLength={2} returnKeyType="done" onSubmitEditing={()=>Keyboard.dismiss()}
      style={{width:'100%',minHeight:56,borderRadius:10,borderWidth:1,borderColor:colors.border,backgroundColor:colors.pageBackground,color:colors.text,fontSize:30,fontWeight:'700',fontVariant:['tabular-nums'],textAlign:'center',padding:4}}/>
    {step(-1)}
  </View>;
}
function TimeField({label,value,onChange,disabled=false,after}:{label:string;value:string|null|undefined;onChange:(s:string|null)=>void;disabled?:boolean;after?:string|null}){
  const {colors}=useAppTheme();
  const [open,setOpen]=useState(false),[input,setInput]=useState<TimeInput>(()=>toTimeInput('09:00'));
  const time=fromTimeInput(input);
  const error=timeInputError(time,after);
  const change=(field:'hour'|'minute',value:string)=>setInput(old=>({...old,[field]:value}));
  const step=(delta:number)=>setInput(old=>stepTimeInput(old,delta));
  const close=()=>{Keyboard.dismiss();setOpen(false);};
  return <View style={{gap:5}}><Body>{label}</Body><View style={{flexDirection:'row',alignItems:'center',gap:4}}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label+', '+(eventTimeLabel({start_time:value})??'not set')} accessibilityState={{disabled}} disabled={disabled} onPress={()=>{Keyboard.dismiss();setInput(toTimeInput(value??(after?suggestedEndTime(after):'09:00')));setOpen(true);}} style={{flex:1,minHeight:44,padding:12,borderWidth:1,borderColor:colors.border,borderRadius:10,backgroundColor:colors.pageBackground,flexDirection:'row',alignItems:'center',gap:8,opacity:disabled ? .45 : 1}}>
      <Ionicons name="time-outline" size={18} color={colors.accent}/><Text style={{flex:1,color:colors.text}}>{eventTimeLabel({start_time:value})??'Not set'}</Text>
    </TouchableOpacity>{value&&<IconAction icon="close-circle-outline" label={'Clear '+label.toLowerCase()} onPress={()=>onChange(null)}/>}</View>
    {open&&<Sheet title={label} onClose={close} footer={<Button selected label={time?'Set '+eventTimeLabel({start_time:time}):'Set time'} disabled={!!error} onPress={()=>{if(time&&!error){onChange(time);close();}}}/>}>
      <PracticeFormScroll style={{flexShrink:1,minHeight:0}} contentContainerStyle={{gap:10,paddingBottom:4}}>
        <View style={{width:'100%',maxWidth:340,alignSelf:'center',flexDirection:'row',alignItems:'center',gap:8}}>
          <TimeNumber label="Hour" value={input.hour} onChange={v=>change('hour',v)} onStep={d=>step(d*60)} stepLabel="one hour" valid={!!time}/>
          <Text style={{fontSize:30,fontWeight:'700',color:colors.secondaryText}}>:</Text>
          <TimeNumber label="Minute" value={input.minute} onChange={v=>change('minute',v)} onStep={d=>step(d*5)} stepLabel="five minutes" valid={!!time}/>
          <View style={{gap:4,marginLeft:4}}>
            {(['AM','PM'] as const).map(period=><TouchableOpacity key={period} accessibilityRole="radio" accessibilityLabel={period} accessibilityState={{checked:input.period===period}} onPress={()=>setInput(old=>({...old,period}))} style={{minHeight:44,minWidth:62,alignItems:'center',justifyContent:'center',borderRadius:9,backgroundColor:input.period===period?colors.accent:colors.surfaceSecondary}}><Text style={{fontWeight:'700',color:input.period===period?colors.onAccent:colors.text}}>{period}</Text></TouchableOpacity>)}
          </View>
        </View>
        <Text style={{color:error?colors.danger:colors.secondaryText,textAlign:'center',fontSize:13}} accessibilityLiveRegion="polite">{error??'Tap the numbers to enter a time directly.'}</Text>
      </PracticeFormScroll>
    </Sheet>}
  </View>;
}
function EventChips<T extends string>({values,value,label,onChange}:{values:readonly T[];value:T;label?:(v:T)=>string;onChange:(v:T)=>void}){
  const {colors}=useAppTheme();
  return <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{values.map(v=>{
    const checked=v===value;
    return <TouchableOpacity key={v} accessibilityRole="radio" accessibilityState={{checked}} onPress={()=>onChange(v)}
      style={{minHeight:44,justifyContent:'center',paddingHorizontal:12,borderRadius:9,borderWidth:1,borderColor:checked?colors.accent:colors.separator,backgroundColor:checked?colors.accent:colors.surfaceSecondary}}>
      <Text style={{color:checked?colors.onAccent:colors.text,fontWeight:'600',fontSize:13}}>{label?.(v)??v}</Text>
    </TouchableOpacity>;
  })}</View>;
}
const statusLabel=(status:MusicEvent['status'])=>status.charAt(0).toUpperCase()+status.slice(1);
function ProgrammeRow({choice,selected,onPress,selector=false}:{choice:ProgrammeChoice;selected?:boolean;onPress:()=>void;selector?:boolean}){
  const {colors}=useAppTheme();
  return <TouchableOpacity onPress={onPress} accessibilityRole={selector?'button':'radio'} accessibilityLabel={selector?'Choose repertoire or setlist: '+choice.title:choice.title} accessibilityState={selector?undefined:{checked:!!selected}}
    style={{flexDirection:'row',gap:12,alignItems:'center',paddingVertical:10,paddingHorizontal:selector?12:6,minHeight:56,borderWidth:selector?1:0,borderBottomWidth:selector?1:StyleSheet.hairlineWidth,borderColor:colors.border,borderRadius:selector?10:0,backgroundColor:selector?colors.pageBackground:'transparent'}}>
    <View style={{width:36,height:36,borderRadius:9,backgroundColor:colors.surfaceSecondary,alignItems:'center',justifyContent:'center'}}>
      <Ionicons name={choice.kind==='none'?'link-outline':choice.kind==='setlist'?'list-outline':'folder-open-outline'} size={21} color={colors.accent}/>
    </View>
    <View style={{flex:1,minWidth:0,gap:2}}><Text style={{fontSize:15,fontWeight:'600',color:colors.text}}>{choice.title}</Text><Text style={{fontSize:12,color:colors.secondaryText}}>{choice.subtitle}</Text></View>
    <Ionicons name={selector?'chevron-forward':selected?'checkmark-circle':'ellipse-outline'} size={selector?20:23} color={selector||selected?colors.accent:colors.secondaryText}/>
  </TouchableOpacity>;
}
function EventProgrammePicker({choices,selected,onSelect}:{choices:ReturnType<typeof programmeChoices>;selected:string;onSelect:(choice:ProgrammeChoice)=>void}){
  const [query,setQuery]=useState('');
  const {colors}=useAppTheme();
  const sections=[{title:'Setlists',data:filterProgrammeChoices(choices.setlists,query)},{title:'Practice repertoires',data:filterProgrammeChoices(choices.repertoires,query)}].filter(s=>s.data.length>0);
  return <View style={{flex:1,gap:10,minHeight:0}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:8,borderRadius:10,borderWidth:1,borderColor:colors.border,paddingHorizontal:12,backgroundColor:colors.pageBackground}}>
      <Ionicons name="search-outline" size={19} color={colors.secondaryText}/>
      <TextInput accessibilityLabel="Search repertoire and setlists" placeholder="Search repertoire or setlists" placeholderTextColor={colors.tertiaryText} value={query} onChangeText={setQuery} style={{flex:1,color:colors.text,minHeight:44}}/>
      {!!query&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setQuery('')} style={{minWidth:32,minHeight:44,alignItems:'center',justifyContent:'center'}}><Ionicons name="close-circle" size={20} color={colors.secondaryText}/></TouchableOpacity>}
    </View>
    <SectionList style={{flex:1,minHeight:0}} sections={sections} stickySectionHeadersEnabled={false}
      keyExtractor={item=>item.key} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={!query.trim()?<ProgrammeRow choice={NO_PROGRAMME} selected={selected===NO_PROGRAMME.key} onPress={()=>onSelect(NO_PROGRAMME)}/>:undefined}
      renderSectionHeader={({section})=><Text style={{color:colors.secondaryText,fontWeight:'700',fontSize:12,paddingTop:15,paddingBottom:5}}>{section.title}</Text>}
      renderItem={({item})=><ProgrammeRow choice={item} selected={item.key===selected} onPress={()=>onSelect(item)}/>}
      ListEmptyComponent={<View style={{paddingVertical:16}}><Body muted>{query.trim()?'No matching programmes.':'No repertoire or setlists available yet.'}</Body></View>}
      contentContainerStyle={{paddingBottom:8}}/>
  </View>;
}
function EventCard({event,repertoire,setlist,onOpen,onPerform,readiness,reminderDue=false,showDate=false}:{event:MusicEvent;repertoire?:RepertoireData;setlist?:reps.PracticeSetlist;onOpen:()=>void;onPerform?:()=>void;readiness?:string;reminderDue?:boolean;showDate?:boolean}){
  const {colors}=useAppTheme();
  const day=new Date(event.day+'T12:00:00');
  return <Card compact>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={showDate?`View ${event.title}, ${dayLabel(event.day)}`:`View ${event.title}`} onPress={onOpen} style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:56}}>
      {showDate&&<View style={{width:52,minHeight:56,borderRadius:10,backgroundColor:colors.surfaceSecondary,justifyContent:'center',alignItems:'center',paddingVertical:6}}><Text style={{color:colors.accent,fontWeight:'800',fontSize:21}}>{day.getDate()}</Text><Text style={{fontSize:11,color:colors.secondaryText,fontWeight:'600'}}>{day.toLocaleDateString(undefined,{month:'short'})}</Text>{day.getFullYear()!==new Date().getFullYear()&&<Text style={{fontSize:10,color:colors.secondaryText}}>{day.getFullYear()}</Text>}</View>}
      <View style={{flex:1,minWidth:0,gap:4}}><View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6}}><Text style={{color:colors.text,fontSize:16,fontWeight:'700',flexShrink:1}}>{event.title}</Text>{!!event.series_id&&<Ionicons name="repeat-outline" size={17} color={colors.secondaryText}/>}<StatusTag label={event.kind} tone="blue"/>{reminderDue&&<StatusTag label="Reminder" tone="amber"/>}{event.status!=='planned'&&<StatusTag label={statusLabel(event.status)} tone={event.status==='completed'?'green':'neutral'}/>}</View>
      {!!eventTimeLabel(event)&&<Body muted>{eventTimeLabel(event)}</Body>}{!!event.location&&<Body muted>{event.location}</Body>}{!!(setlist||repertoire)&&<Body muted>{setlist?.name??repertoire?.name}</Body>}
      {!showDate&&!!event.notes&&<Text numberOfLines={2} style={{color:colors.secondaryText,fontSize:13}}>{event.notes}</Text>}</View>
      <Ionicons name="chevron-forward" size={20} color={colors.accent}/>
    </TouchableOpacity>
    {!!readiness&&<Body muted>{readiness}</Body>}
    {onPerform&&<TouchableOpacity accessibilityRole="button" onPress={onPerform} style={{flexDirection:'row',alignItems:'center',gap:6,minHeight:44}}><Ionicons name="play-circle-outline" size={18} color={colors.accent}/><Text style={{fontWeight:'600',color:colors.accent,fontSize:13}}>Start performance</Text></TouchableOpacity>}
  </Card>;
}
function TargetRow({target:t,onOpen,onStart,busy,showTitle=false,current=false,plannedMinutes,headerPlay=false,profileAction=false}:{target:Target;onOpen:()=>void;onStart:()=>void;busy:boolean;showTitle?:boolean;current?:boolean;plannedMinutes?:string;headerPlay?:boolean;profileAction?:boolean}){
  const {colors}=useAppTheme();const p=practice.planning(t);const parts=JSON.parse(t.parts_json) as string[]|null;
  const details=[showTitle?t.label:null,t.start_page!==null?(`pp. ${t.start_page}–${t.end_page}`):null,parts?parts.join(' + ').replace(/-/g,' '):null].filter(Boolean).join(' · ');
  const dueLabel=t.archived?'Archived':p.overdueDays?`Overdue · ${p.overdueDays}d`:p.isDue?'Due today':`Next ${dayLabel(p.dueOn)}`;
  const accessibilityLabel=[showTitle?t.title:t.label,showTitle?t.composer:null,current?'Editing':null,phaseName(t.phase),details,dueLabel,p.reason==='performance-deadline'?'Deadline':null,plannedMinutes?`${plannedMinutes} minutes planned`:null,t.difficulty!==null?DIFFICULTY[t.difficulty]+' difficulty':null,t.proficiency!==null?`Self-rated proficiency: ${PROFICIENCY[t.proficiency]}, ${t.proficiency} of 5`:'Proficiency not rated',priorityLabel(t.priority)+' priority'].filter(Boolean).join(', ');
  return <View style={{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:4}}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{disabled:current}} disabled={current} onPress={onOpen} style={{flex:1,minWidth:0,gap:5,minHeight:44,justifyContent:'center'}}>
      <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:8,rowGap:3}}>
        <Text style={{flexShrink:1,fontSize:showTitle?18:15,fontWeight:'700',color:colors.text}}>{showTitle?t.title:t.label}{current?' · Editing':''}</Text>
        <StatusTag label={phaseName(t.phase)} tone={phaseTone(t.phase)} ribbon/>
      </View>
      {showTitle&&!!t.composer&&<Text style={{color:colors.secondaryText,fontSize:13}}>{t.composer}</Text>}
      {!!details&&<Text style={{color:colors.secondaryText,fontSize:13}}>{details}</Text>}
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',columnGap:14,rowGap:5}}>
        <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5,maxWidth:'100%'}}>
          <Ionicons name={t.archived?'archive-outline':'calendar-outline'} size={14} color={p.overdueDays&&!t.archived?colors.danger:colors.secondaryText}/>
          <Text style={{flexShrink:1,color:p.overdueDays&&!t.archived?colors.danger:colors.text,fontSize:13,fontWeight:'500'}}>{dueLabel}{p.reason==='performance-deadline'?' · Deadline':''}</Text>
          {!!plannedMinutes&&<Text style={{color:colors.secondaryText,fontSize:12}}>· {plannedMinutes} min planned</Text>}
        </View>
        <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:4,maxWidth:'100%'}}>
          {t.difficulty!==null&&<StatusTag label={DIFFICULTY[t.difficulty]+' difficulty'} tone={difficultyTone(t.difficulty)}/>}
          {t.proficiency!==null?<StatusTag label={PROFICIENCY[t.proficiency]+' · '+t.proficiency+'/5'} tone={proficiencyTone(t.proficiency)} rating={t.proficiency} accessibilityLabel={'Self-rated proficiency: '+PROFICIENCY[t.proficiency]+', '+t.proficiency+' of 5'}/>:<StatusTag label="Proficiency not rated" tone={proficiencyTone(null)}/>}
          {t.priority!=='normal'&&<StatusTag label={priorityLabel(t.priority)+' priority'} tone={priorityTone(t.priority)}/>}
        </View>
      </View>
    </TouchableOpacity>
    {!t.archived&&!headerPlay&&<IconAction icon="play-circle" label={`Practise ${t.label}`} onPress={onStart} disabled={busy}/>}
    {profileAction&&<ScoreCardAction icon="chevron-forward" accessibilityLabel={`Open profile for ${t.label}`} onPress={onOpen}/>}
  </View>;
}
function ScoreTargetRows({targets,renderTarget,showEmpty=false}:{targets:Target[];renderTarget:(t:Target)=>React.ReactNode;showEmpty?:boolean}){
  const {colors}=useAppTheme();
  const {whole,subTargets}=partitionScoreTargets(targets);
  return <View style={{gap:5}}>
    {whole.map(renderTarget)}
    {(subTargets.length>0||showEmpty)&&<View style={{gap:4,borderTopWidth:whole.length?StyleSheet.hairlineWidth:0,borderTopColor:colors.separator,paddingTop:whole.length?7:0}}>
      <Text style={{fontSize:13,fontWeight:'600',color:colors.secondaryText}}>{whole.length?'Sub-targets':'Excerpts and parts'}</Text>
      {subTargets.length>0?<View style={{gap:4,borderLeftWidth:2,borderLeftColor:colors.separator,paddingLeft:9}}>{subTargets.map(renderTarget)}</View>:<Body muted>No passages or parts added yet.</Body>}
    </View>}
  </View>;
}
function ScoreCardAction({icon,accessibilityLabel,onPress,disabled=false}:{icon:React.ComponentProps<typeof Ionicons>['name'];accessibilityLabel:string;onPress:()=>void;disabled?:boolean}){
  const {colors}=useAppTheme();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{disabled}} onPress={onPress} disabled={disabled} style={{minWidth:48,minHeight:46,justifyContent:'center',alignItems:'center',opacity:disabled ? .45 : 1}}>
    <Ionicons name={icon} size={icon==='play-circle'?30:22} color={colors.accent}/>
  </TouchableOpacity>;
}
function ScoreHeader({item,target,onStart,busy=false}:{item?:MusicItemWithAllData;target:Target;onStart:()=>void;busy?:boolean}){
  const {colors}=useAppTheme();
  return <View style={{flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:colors.separator,paddingBottom:6}}>
    <View style={{flex:1,minWidth:0}}>{item?<MusicItemCard item={item} practiceHeader/>:<><Heading>{target.title}</Heading>{!!target.composer&&<Body muted>{target.composer}</Body>}</>}</View>
    {!target.archived&&<ScoreCardAction icon="play-circle" accessibilityLabel={`Practise ${target.title}, ${target.label}`} onPress={onStart} disabled={busy}/>}
  </View>;
}
function PracticeScoreCard({item,targets,onOpen,onStart,busy,plannedMinutes,children}:{item?:MusicItemWithAllData;targets:Target[];onOpen:(t:Target)=>void;onStart:(t:Target)=>void;busy:boolean;plannedMinutes?:(t:Target)=>string|undefined;children?:React.ReactNode}){
  const primary=partitionScoreTargets(targets).whole.find(t=>!t.archived)??targets.find(t=>!t.archived)??targets[0];
  if(!primary)return null;
  return <Card compact><ScoreHeader item={item} target={primary} onStart={()=>onStart(primary)} busy={busy}/>
    <ScoreTargetRows targets={targets} renderTarget={t=><TargetRow key={t.id} target={t} headerPlay={t.id===primary.id&&!primary.archived} profileAction plannedMinutes={plannedMinutes?.(t)} onOpen={()=>onOpen(t)} onStart={()=>onStart(t)} busy={busy}/>}/>{children}
  </Card>;
}
const CalendarCell=React.memo(function CalendarCell({day:d,label,inMonth,active,isToday,due,done,eventCount,wide,onSelect}:{day:string;label:string;inMonth:boolean;active:boolean;isToday:boolean;due:number;done:number;eventCount:number;wide:boolean;onSelect:(day:string)=>void}){
  const {colors,isDark}=useAppTheme();
  const scheduledColour=practiceColours('blue',isDark),completedColour=practiceColours('green',isDark);
  const marker=(count:number,kind:'scheduled'|'completed')=>{
    const tone=kind==='scheduled'?scheduledColour:completedColour;
    return count>0?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:2,flexShrink:1,maxWidth:'100%',backgroundColor:tone.wash,paddingHorizontal:wide?5:3,paddingVertical:1,borderRadius:5}}><Ionicons name={kind==='scheduled'?'calendar-outline':'checkmark'} size={11} color={tone.ink}/><Text numberOfLines={1} adjustsFontSizeToFit style={{flexShrink:1,color:tone.ink,fontSize:wide?12:10,lineHeight:14,fontWeight:'600',fontVariant:['tabular-nums']}}>{count>99?'99+':count}</Text></View>:null;
  };
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={`${label}${isToday?', today':''}, ${due} scheduled, ${done} completed, ${eventCount} events`} onPress={()=>onSelect(d)} style={{flex:1,minWidth:0,minHeight:wide?64:72,alignItems:'center',justifyContent:'center',paddingHorizontal:1,paddingVertical:5,gap:2,borderRadius:8,borderWidth:1,borderColor:active||isToday?colors.accent:colors.separator,backgroundColor:active?colors.selectedBackground:colors.surfaceSecondary}}>
    <Text style={{color:isToday?colors.accent:inMonth?colors.text:colors.secondaryText,fontSize:15,lineHeight:20,fontVariant:['tabular-nums'],fontWeight:active||isToday?'800':'500',textAlign:'center'}}>{Number(d.slice(8))}</Text>
    <View style={{width:'100%',minHeight:wide?18:34,flexDirection:wide?'row':'column',alignItems:'center',justifyContent:'center',gap:2}}>{marker(due,'scheduled')}{marker(done,'completed')}</View>{eventCount>0&&<View style={{flexDirection:'row',alignItems:'center',gap:2}}><Ionicons name="flag-outline" size={12} color={colors.accent}/><Text style={{fontSize:11,color:colors.accent}}>{eventCount}</Text></View>}
  </TouchableOpacity>;
});
const PracticeCalendar=React.memo(function PracticeCalendar({today,selected,month,onSelect,onMonth,scheduled,completed,events}:{today:string;selected:string;month:string;onSelect:(day:string)=>void;onMonth:(month:string)=>void;scheduled:Map<string,Target[]>;completed:Map<string,JournalEntry[]>;events:Map<string,MusicEvent[]>}){
  const {colors,isDark}=useAppTheme();
  const {width}=useWindowDimensions();
  const wide=width>=760,cellGap=wide?6:4;
  const days=useMemo(()=>calendarDays(month).map(day=>({day,label:dayLabel(day),inMonth:monthOf(day)===month})),[month]);
  const scheduledColour=practiceColours('blue',isDark),completedColour=practiceColours('green',isDark);
  const monthLabel=useMemo(()=>calendarMonthLabel(month),[month]);
  return <Card>
    <View style={styles.line}><IconAction icon="chevron-back" label="Previous month" onPress={()=>onMonth(shiftMonth(month,-1))}/><View style={{flex:1,alignItems:'center'}}><Heading>{monthLabel}</Heading></View><IconAction icon="chevron-forward" label="Next month" onPress={()=>onMonth(shiftMonth(month,1))}/></View>
    <View style={{gap:cellGap}}>
    <View style={{flexDirection:'row',gap:cellGap}}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><View key={d} style={{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:4}}><Text numberOfLines={1} adjustsFontSizeToFit style={{textAlign:'center',color:colors.secondaryText,fontSize:12,fontWeight:'600'}}>{d}</Text></View>)}</View>
    {Array.from({length:days.length/7},(_,week)=><View key={week} style={{flexDirection:'row',gap:cellGap}}>{days.slice(week*7,week*7+7).map(({day,label,inMonth})=>
      <CalendarCell key={day} day={day} label={label} inMonth={inMonth} active={day===selected} isToday={day===today} due={scheduled.get(day)?.length??0} done={completed.get(day)?.length??0} eventCount={events.get(day)?.length??0} wide={wide} onSelect={onSelect}/>
    )}</View>)}
    </View>
    <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:12}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:5}}><Ionicons name="calendar-outline" color={scheduledColour.ink} size={14}/><Body muted>Scheduled targets</Body></View>
      <View style={{flexDirection:'row',alignItems:'center',gap:5}}><Ionicons name="checkmark" color={completedColour.ink} size={14}/><Body muted>Logged practice</Body></View><View style={{flexDirection:'row',alignItems:'center',gap:5}}><Ionicons name="flag-outline" color={colors.accent} size={14}/><Body muted>Events</Body></View>
    </View>
  </Card>;
});
function ModeCard({icon,label,description,onPress,disabled,primary=false}:{icon:React.ComponentProps<typeof Ionicons>['name'];label:string;description:string;onPress:()=>void;disabled:boolean;primary?:boolean}){
  const {colors}=useAppTheme();
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={{flex:1,minWidth:0,minHeight:116,padding:12,borderRadius:12,backgroundColor:primary?colors.accent:colors.surfaceSecondary,opacity:disabled ? .48 : 1,gap:7,alignItems:'center',justifyContent:'center'}}>
    <Ionicons name={icon} size={26} color={primary?colors.onAccent:colors.accent}/><Text style={{fontSize:14,fontWeight:'700',color:primary?colors.onAccent:colors.text,textAlign:'center'}}>{label}</Text><Text style={{fontSize:12,color:primary?colors.onAccent:colors.secondaryText,textAlign:'center'}}>{description}</Text>
  </TouchableOpacity>;
}
function PracticeHeader({onBack,onSettings}:{onBack:()=>void;onSettings:()=>void}){
  const {colors}=useAppTheme();
  const insets=useSafeAreaInsets();
  return <View style={{width:'100%',paddingTop:insets.top,backgroundColor:colors.background}}>
    <View style={{minHeight:56,flexDirection:'row',alignItems:'center',paddingHorizontal:8}}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} style={{width:42,height:42,borderRadius:10,alignItems:'center',justifyContent:'center'}}>
        <Ionicons name="chevron-back" size={26} color={colors.accent}/>
      </TouchableOpacity>
      <Text accessibilityRole="header" numberOfLines={1} style={{flex:1,fontSize:24,fontWeight:'600',marginLeft:4,color:colors.text}}>Practice</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Practice settings" onPress={onSettings} style={{width:42,height:42,borderRadius:10,alignItems:'center',justifyContent:'center'}}>
        <Ionicons name="settings-outline" size={23} color={colors.text}/>
      </TouchableOpacity>
    </View>
  </View>;
}
export function PracticeScreen({route}:NativeStackScreenProps<RootStackParamList,'Practice'>){
  const navigation=useNavigation<Nav>(); const {colors}=useAppTheme();const {width,height}=useWindowDimensions();
  const [tab,setTab]=useState<'Overview'|'Calendar'|'Repertoire'|'History'>('Overview');
  const [targets,setTargets]=useState<Target[]>([]),[scores,setScores]=useState<MusicItemWithAllData[]>([]),[logs,setLogs]=useState<Session[]>([]);
  const [routines,setRoutines]=useState<PracticeRoutine[]>([]),[routinesOpen,setRoutinesOpen]=useState(false),[routineName,setRoutineName]=useState('');
  const [activityLogs,setActivityLogs]=useState<ActivityLog[]>([]),[events,setEvents]=useState<MusicEvent[]>([]);
  const [activityDraft,setActivityDraft]=useState<{id?:string;day:string;category:ActivityType;title:string;minutes:string;notes:string}|null>(null);
  const [activityTimer,setActivityTimer]=useState<{startedAt:number|null;elapsedMs:number}|null>(null);
  const [timerNow,setTimerNow]=useState(Date.now);
  const pauseActivity=useCallback(()=>setActivityTimer(old=>old?.startedAt!=null?{startedAt:null,elapsedMs:Math.max(0,Date.now()-old.startedAt)+old.elapsedMs}:old),[]);
  useEffect(()=>{if(activityTimer?.startedAt==null)return;const clock=setInterval(()=>setTimerNow(Date.now()),250);const listener=AppState.addEventListener('change',state=>{if(state!=='active')pauseActivity();});return()=>{clearInterval(clock);listener.remove();};},[activityTimer?.startedAt,pauseActivity]);
  useFocusEffect(useCallback(()=>()=>pauseActivity(),[pauseActivity]));
  const [eventDraft,setEventDraft]=useState<EventDraft|null>(null),[eventPicker,setEventPicker]=useState(false);
  const [eventDetailId,setEventDetailId]=useState<string|null>(null);
  const [repeatFrequency,setRepeatFrequency]=useState<RepeatFrequency|'Never'>('Never'),[repeatCount,setRepeatCount]=useState('4');
  const [editFollowing,setEditFollowing]=useState(false);
  const eventDetail=events.find(e=>e.id===eventDetailId);
  const [historyFilter,setHistoryFilter]=useState<'All'|'Scores'|'Activities'>('All');
  const [collections,setCollections]=useState<RepertoireData[]>([]),[selectedRep,setSelectedRep]=useState<string|null>(null);
  const [addMenu,setAddMenu]=useState(false),[visibleCount,setVisibleCount]=useState(24),[dueCount,setDueCount]=useState(12);
  const [memberPicker,setMemberPicker]=useState(false),[memberQuery,setMemberQuery]=useState('');
  const [setlists,setSetlists]=useState<PracticeSetlist[]>([]),[createRep,setCreateRep]=useState(false),[editRep,setEditRep]=useState(false);
  const [kind,setKind]=useState<RepertoireKind>('linked'),[source,setSource]=useState<number|null>(null),[repName,setRepName]=useState('');
  const [repDeadline,setRepDeadline]=useState(''),[repPriority,setRepPriority]=useState<Priority>('normal'),[repMinutes,setRepMinutes]=useState('30');
  const [pending,setPending]=useState<Session|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null);
  const [adding,setAdding]=useState(false),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState<'Active'|'Archived'>('Active');
  const [excerptScore,setExcerptScore]=useState<MusicItemWithAllData|null>(null);
  const [sectionScore,setSectionScore]=useState<MusicItemWithAllData|null>(null);
  const [sectionQuery,setSectionQuery]=useState('');
  const [collapsedSections,setCollapsedSections]=useState<Set<string>>(()=>new Set());
  const [sectionIndex,setSectionIndex]=useState<Map<number,ScoreSection[]>>(()=>new Map());
  useEffect(()=>{
    if(!adding)return;
    let active=true;
    loadSectionIndex().then(index=>{if(active)setSectionIndex(index);}).catch(e=>{if(active)console.warn('Unable to load score contents',e);});
    return()=>{active=false;};
  },[adding]);
  const [excerptName,setExcerptName]=useState(''),[excerptFrom,setExcerptFrom]=useState(''),[excerptTo,setExcerptTo]=useState(''),[excerptPart,setExcerptPart]=useState(0);
  const openLibraryPicker=()=>{setSearch('');setExcerptScore(null);setSectionScore(null);setSectionIndex(new Map());setAdding(true);};
  const chooseExcerpt=(score:MusicItemWithAllData,section?:ScoreSection,path?:string)=>{Keyboard.dismiss();setSectionScore(null);setExcerptName(path??section?.title??'');setExcerptFrom(section?String(section.startPage):'');setExcerptTo(section?String(section.endPage):'');setExcerptPart(0);setExcerptScore(score);};
  const chooseSections=(score:MusicItemWithAllData)=>{Keyboard.dismiss();setExcerptScore(null);setSectionQuery('');setCollapsedSections(new Set());setSectionScore(score);};
  const sectionRows=useMemo(()=>orderedSections(sectionScore?.id!=null?sectionIndex.get(sectionScore.id)??[]:[]),[sectionScore,sectionIndex]);
  const sectionBranches=useMemo(()=>sectionBranchIds(sectionRows.map(r=>r.section)),[sectionRows]);
  const toggleSectionBranch=(id:string)=>setCollapsedSections(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});
  const [planOpen,setPlanOpen]=useState(false),[plan,setPlan]=useState<{day:string;repertoireId?:string;mode?:string;items:{targetId:string;entryLabel?:string;minutes:string;sessionId?:string;skipped?:boolean}[]}|null>(null);
  const [calendarDay,setCalendarDay]=useState(practice.localToday),[calendarMonth,setCalendarMonth]=useState(()=>monthOf(practice.localToday())),[upcomingCount,setUpcomingCount]=useState(7);
  const [preferences,setPreferences]=useState(defaultPracticePreferences);
  const goal=String(preferences.dailyGoal);
  const openSettings=useCallback(()=>navigation.navigate('PracticeSettings'),[navigation]);
  useLayoutEffect(()=>{navigation.setOptions({header:()=> <PracticeHeader onBack={()=>navigation.goBack()} onSettings={openSettings}/>});},[navigation,openSettings]);
  const action=useAction();const returnToPlan=useRef(false);
  const refresh=useCallback(async()=>{
    await initDB();
    const groups=await reps.listRepertoires(true);
    const [t,s,h,p,g,savedPlan,lists,activityRows,eventRows,routineRows]=await Promise.all([practice.listTargets(),getMusicWithAllData(),practice.history(),practice.pendingSession(),loadPracticePreferences(),AsyncStorage.getItem('practice.dailyPlan'),reps.listPracticeSetlists(),activities.listActivities(),eventsRepo.listEvents(),routinesRepo.listRoutines()]);
    setRoutines(routineRows);setActivityLogs(activityRows);setEvents(eventRows);setCollections(groups);setSetlists(lists);setTargets(t);setScores(s.filter(item=>item.id!=null&&!!item.uri).sort((a,b)=>getScoreTitle(a).localeCompare(getScoreTitle(b))));setLogs(h);setPending(p);setPreferences(g);if(savedPlan){try{const parsed=JSON.parse(savedPlan);setPlan(parsed.day===practice.localToday()&&Array.isArray(parsed.items)?parsed:null);}catch{setPlan(null);}}else setPlan(null);setError(null);
  },[]);
  useFocusEffect(useCallback(()=>{let alive=true;setLoading(true);void refresh().catch(e=>{if(alive)setError(errorMessage(e));}).finally(()=>{if(alive){setLoading(false);if(returnToPlan.current){returnToPlan.current=false;setPlanOpen(true);}}});return()=>{alive=false;};},[refresh]));
  useEffect(()=>{if(route.params?.addSetlistId!=null){
    setTab('Repertoire');setSelectedRep(null);setKind('linked');setSource(route.params.addSetlistId);setRepName('');setCreateRep(true);navigation.setParams({addSetlistId:undefined});
  }},[route.params?.addSetlistId,navigation]);
  const today=practice.localToday();
  const allView=selectedRep==='all';
  const collection=collections.find(r=>r.id===selectedRep);
  const effectiveTargets=useMemo(()=>targets.map(t=>reps.contextualTarget(t,collections,today,events)),[targets,collections,today,events]);
  const active=useMemo(()=>effectiveTargets.filter(t=>!t.archived),[effectiveTargets]);
  const targetById=useMemo(()=>new Map(effectiveTargets.map(t=>[t.id,t])),[effectiveTargets]);
  const collectionTargets=useCallback((r:RepertoireData)=>r.members.flatMap(m=>{const t=targetById.get(m.target_id);return t?[t]:[];}),[targetById]);
  const uniqueTargets=(ts:Target[])=>Array.from(new Map(ts.map(t=>[t.id,t])).values());
  const planningById=useMemo(()=>new Map(active.map(t=>[t.id,practice.planning(t,today)])),[active,today]);
  const orderDue=useCallback((a:Target,b:Target)=>PRIORITY_RANK[b.priority]-PRIORITY_RANK[a.priority]||(planningById.get(b.id)?.overdueDays??0)-(planningById.get(a.id)?.overdueDays??0),[planningById]);
  const collectionPieces=useMemo(()=>collection?new Set(collectionTargets(collection).map(t=>t.music_id)):new Set<number>(),[collection,collectionTargets]);
  const addableTargets=useMemo(()=>collection?active.filter(t=>collectionPieces.has(t.music_id)):active,[collection,active,collectionPieces]);

  const due=useMemo(()=>active.filter(t=>planningById.get(t.id)?.isDue).sort(orderDue),[active,planningById,orderDue]);
  const start=(t:Target)=>void action.run(async()=>{if(pending){await resume(navigation,pending);return;}openReader(navigation,t,await practice.startSession(t));});
  const profile=(t:Target)=>navigation.navigate('PracticeProfile',{targetId:t.id});
  const wholeTargets=useMemo(()=>new Map(targets.map(t=>[t.identity_key,t])),[targets]);
  const add=(s:MusicItemWithAllData)=>void action.run(async()=>{
    if(s.id==null)return;
    const existing=wholeTargets.get(targetKey({musicId:s.id,segmentId:null,partIds:null}));
    const score:Score={id:s.id,title:s.title,uri:s.uri,composer:s.metadata?.composer??null,page_count:s.metadata?.page_count??null};
    const t=existing&&!existing.archived?existing:await practice.createTarget(score,'Whole score',null,null,null);
    if(collection&&collection.kind!=='linked'){
      await reps.addMember(collection.id,t.id);await refresh();
    }
    Keyboard.dismiss();setAdding(false);if(!collection){setSelectedRep('all');setFilter('Active');profile(t);}
  });
  const addExcerpt=()=>void action.run(async()=>{
    if(!excerptScore||excerptScore.id==null)throw new Error('Select a local score.');
    const s=excerptScore;
    const score:Score={id:s.id!,title:s.title,uri:s.uri,composer:s.metadata?.composer??null,page_count:s.metadata?.page_count??null};
    const pages=await AriaScorePdfRenderer.getPageCount(score.uri);
    const {start,end}=parsePracticeExcerptRange(excerptFrom,excerptTo,pages);
    const parts=PARTS[excerptPart];
    const defaultName=[start===end?`Page ${start}`:`Pages ${start}–${end}`,parts.ids?parts.label:null].filter(Boolean).join(' · ');
    const t=await practice.createTarget(score,excerptName.trim()||defaultName,start,end,parts.ids,pages);
    if(collection&&collection.kind!=='linked'){await reps.addMember(collection.id,t.id);await refresh();}
    Keyboard.dismiss();setExcerptScore(null);setAdding(false);
    if(!collection){setSelectedRep('all');setFilter('Active');setQuery('');profile(t);}
  });
  const monday=addDays(today,-((new Date().getDay()+6)%7));
  const journal=useMemo(()=>journalEntries(logs,activityLogs,practice.localToday),[logs,activityLogs]);
  const completed=useMemo(()=>groupByDay(journal,s=>s.day),[journal]);
  const eventsByDay=useMemo(()=>groupByDay(events.filter(e=>e.status!=='cancelled'),e=>e.day),[events]);
  const eventNow=useEventClock();
  const upcomingEvents=upcomingMusicEvents(events,today);
  const overviewEvents=prioritizeEventReminders(upcomingEvents,eventNow);
  const weekSummary=practiceSummary(journal,monday,today),monthSummary=practiceSummary(journal,monthOf(today),today),streaks=practiceStreaks(journal,today);
  const openActivity=(day=today)=>{setActivityTimer(null);setActivityDraft({day,category:'Technique',title:'',minutes:'',notes:''});};
  const timerSeconds=activityTimer?Math.floor((activityTimer.elapsedMs+(activityTimer.startedAt===null?0:Math.max(0,timerNow-activityTimer.startedAt)))/1000):0;
  const closeActivity=()=>{if(activityTimer){pauseActivity();AppAlert.alert('Discard activity?','Unsaved timer progress will be lost.',[{text:'Keep editing',style:'cancel'},{text:'Discard',style:'destructive',onPress:()=>{setActivityTimer(null);setActivityDraft(null);}}]);}else setActivityDraft(null);};
  const openEvent=useCallback((day=today,source?:Parameters<typeof newEventDraft>[1])=>{setEventDetailId(null);setEventPicker(false);setRepeatFrequency('Never');setRepeatCount('4');setEditFollowing(false);setEventDraft(newEventDraft(day,source));},[today]);
  const editEvent=(event:MusicEvent)=>{setEventDetailId(null);setEventPicker(false);setRepeatFrequency('Never');setEditFollowing(false);setEventDraft(event);};
  const duplicateEvent=(event:MusicEvent)=>{setEventDetailId(null);setEventPicker(false);setRepeatFrequency('Never');setRepeatCount('4');setEditFollowing(false);setEventDraft(duplicateEventDraft(event,event.day>=today?event.day:today));};
  const exportEvents=(selected:readonly MusicEvent[])=>{
    const run=(destination:'save'|'share')=>void action.run(async()=>{const result=await exportCalendar(selected,destination);if(result==='saved')AppAlert.alert('Calendar exported','Import the .ics file into your calendar app. Calendar reminders depend on that app.');});
    if(Platform.OS==='android')AppAlert.alert('Export calendar','Save or share an .ics file. Import it into your calendar for calendar notifications.',[{text:'Cancel',style:'cancel'},{text:'Save file',onPress:()=>run('save')},{text:'Share',onPress:()=>run('share')}]);
    else run('share');
  };
  const closeEvent=()=>{if(!action.busy){setEventDraft(null);setEventPicker(false);}};
  const eventChoices=useMemo(()=>eventDraft?programmeChoices(collections,setlists,eventDraft):null,[collections,setlists,eventDraft]);
  const eventSelection=eventDraft&&eventChoices?[NO_PROGRAMME,...eventChoices.repertoires,...eventChoices.setlists].find(c=>c.key===selectedProgrammeKey(eventDraft))??NO_PROGRAMME:NO_PROGRAMME;
  const originalEvent=eventDraft?.id?events.find(e=>e.id===eventDraft.id):undefined;
  const seriesEditable=!!originalEvent&&canChangeFollowing(originalEvent,today);
  const repeat=repeatFrequency==='Never'?undefined:{frequency:repeatFrequency,count:Number(repeatCount)};
  let repeatDays:string[]=[];
  if(eventDraft&&!eventDraft.id&&repeat){try{repeatDays=occurrenceDays(eventDraft.day,repeat);}catch{/* incomplete input */}}
  const saveEvent=()=>void action.run(async()=>{if(!eventDraft)return;const {id,pendingSetlistId,...fields}=eventDraft;await eventsRepo.saveEvent(fields,id,pendingSetlistId??null,{repeat:id?undefined:repeat,followingFrom:editFollowing?today:undefined});setEventDraft(null);setEventPicker(false);Keyboard.dismiss();await refresh();openCalendar(fields.day);});
  const removeEvent=(following=false)=>{if(!eventDraft?.id)return;const id=eventDraft.id;AppAlert.alert(following?'Delete upcoming occurrences?':'Delete event?',following?'This and later planned occurrences will be removed. Completed and cancelled events, repertoire and practice history will remain.':'The associated repertoire and practice history will remain.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>void action.run(async()=>{await eventsRepo.deleteEvent(id,following?today:undefined);setEventDraft(null);setEventPicker(false);await refresh();})}]);};
  const editActivity=(id:string)=>{const a=activityLogs.find(v=>v.id===id);if(a){setActivityTimer(null);setActivityDraft({...a,minutes:String(a.active_seconds/60)});}};
  const daySeconds=useCallback((day:string)=>(completed.get(day)??[]).reduce((n,s)=>n+s.active_seconds,0),[completed]);
  const week=useMemo(()=>Array.from({length:7},(_,i)=>{const day=addDays(monday,i);return {day,seconds:daySeconds(day)};}),[monday,daySeconds]);
  const openPlan=()=>{if(!plan){const allocation=weightedMinutes(preferences.sessionMinutes??preferences.dailyGoal,due.map(t=>t.priority));setPlan({day:today,items:due.map((t,i)=>({targetId:t.id,minutes:allocation[i]}))});}setPlanOpen(true);};
  const openCollectionPlan=(r:RepertoireData,mode:'Scheduled practice'|'Full run-through'|'Targeted practice')=>{
    const launch=()=>void action.run(async()=>{
      const entries=collectionTargets(r).filter(t=>!t.archived);
      const ts=mode==='Full run-through'?entries:mode==='Scheduled practice'?uniqueTargets(entries).filter(t=>practice.planning(t).isDue).sort(orderDue):[];
      const entriesForPlan=mode==='Full run-through'?r.members.flatMap(m=>{const t=targetById.get(m.target_id);return t&&!t.archived?[{targetId:t.id,entryLabel:m.label??undefined}]:[];}):ts.map(t=>({targetId:t.id}));
      const weighted=weightedMinutes(r.planned_minutes,ts.map(t=>t.priority));
      const items=entriesForPlan.map((item,i)=>({...item,minutes:mode==='Scheduled practice'?weighted[i]:reps.allocatedMinutes(r.planned_minutes,entriesForPlan.length,i)}));
      const next={day:today,repertoireId:r.id,mode,items};
      await persistPlan(next);setPlanOpen(true);
    });
    if(plan?.items.length)AppAlert.alert('Replace today’s plan?','Your completed practice reviews will be kept, but the current plan will be replaced.',[{text:'Cancel',style:'cancel'},{text:'Replace',onPress:launch}]);else launch();
  };
  const persistPlan=async(next:NonNullable<typeof plan>)=>{if(next.items.some(i=>!Number.isInteger(Number(i.minutes))||Number(i.minutes)<1||Number(i.minutes)>1440))throw new Error('Enter planned durations between 1 and 1440 minutes.');await AsyncStorage.setItem('practice.dailyPlan',JSON.stringify(next));setPlan(next);};
  const launchRoutine=(routine:PracticeRoutine)=>{
    const next=routinesRepo.routinePlan(routine,today,new Set(active.map(t=>t.id)));
    const launch=()=>void action.run(async()=>{if(!next.items.length)throw new Error('No active targets in this routine.');await persistPlan(next);setRoutinesOpen(false);setPlanOpen(true);});
    if(plan?.items.length)AppAlert.alert('Replace today’s plan?','Completed reviews will be kept.',[{text:'Cancel',style:'cancel'},{text:'Replace',onPress:launch}]);else launch();
  };
  const planLog=(item:NonNullable<typeof plan>['items'][number])=>logs.find(s=>s.id===item.sessionId);
  const planCompleted=plan?.items.filter(item=>!!planLog(item)).length??0;
  const planMinutes=plan?.items.reduce((n,item)=>n+(Number(item.minutes)||0),0)??0;
  const planActual=plan?.items.reduce((n,item)=>n+(planLog(item)?.active_seconds??(pending?.id===item.sessionId?pending?.active_seconds??0:0)),0)??0;
  const editPlan=(index:number,patch:Partial<NonNullable<typeof plan>['items'][number]>)=>setPlan(old=>old?{...old,items:old.items.map((item,i)=>i===index?{...item,...patch}:item)}:old);
  const movePlan=(index:number,offset:number)=>setPlan(old=>{if(!old)return old;const items=[...old.items];const next=index+offset;if(next<0||next>=items.length)return old;[items[index],items[next]]=[items[next],items[index]];return {...old,items};});
  const startPlanned=(index:number)=>void action.run(async()=>{if(!plan)return;const item=plan.items[index],t=active.find(v=>v.id===item.targetId);if(!t)throw new Error('Target unavailable.');await persistPlan(plan);if(pending){if(pending.id===item.sessionId){returnToPlan.current=true;setPlanOpen(false);await resume(navigation,pending);return;}throw new Error('Complete your pending practice first.');}const id=await practice.startSession(t);try{await persistPlan({...plan,items:plan.items.map((v,i)=>i===index?{...v,sessionId:id,skipped:false}:v)});}catch(e){await practice.discardSession(id);throw e;}returnToPlan.current=true;setPlanOpen(false);openReader(navigation,t,id);});
  const planGroup=collections.find(r=>r.id===plan?.repertoireId);
  const planAvailable=useMemo(()=>{if(!planGroup)return plan?.repertoireId?[]:active;const pieces=new Set(collectionTargets(planGroup).map(t=>t.music_id));return active.filter(t=>pieces.has(t.music_id));},[planGroup,plan?.repertoireId,active,collectionTargets]);
  const planRemaining=plan?.items.findIndex(i=>!i.skipped&&!planLog(i)&&active.some(t=>t.id===i.targetId))??-1;
  const scoreById=useMemo(()=>new Map(scores.map(s=>[s.id,s])),[scores]);
  const scheduled=useMemo(()=>groupByDay(active,t=>planningById.get(t.id)!.dueOn),[active,planningById]);
  const upcoming=useMemo(()=>[...scheduled].filter(([day])=>day>today),[scheduled,today]);
  const selectCalendarDay=useCallback((day:string)=>{setCalendarDay(day);setCalendarMonth(monthOf(day));},[]);
  useEffect(()=>{if(route.params?.eventDay){
    selectCalendarDay(route.params.eventDay);setTab('Calendar');navigation.setParams({eventDay:undefined});
  }},[route.params?.eventDay,navigation,selectCalendarDay]);
  useEffect(()=>{
    const request=route.params?.createEvent;
    // Wait for the programme data to load, rather than displaying an unlinked draft.
    if(!request||loading||error)return;
    navigation.setParams({createEvent:undefined});
    selectCalendarDay(today);setTab('Calendar');
    if(request===true){openEvent(today);return;}
    const source=setlists.find(s=>s.id===request.setlistId);
    if(!source){AppAlert.alert('Setlist unavailable','The setlist could not be found. You can still create an event from the calendar.');return;}
    openEvent(today,{kind:'setlist',id:source.id,title:source.name});
  },[route.params?.createEvent,loading,error,navigation,selectCalendarDay,openEvent,setlists,today]);
  const openCalendar=(day:string=today)=>{selectCalendarDay(day);setTab('Calendar');};
  const changeCalendarMonth=useCallback((month:string)=>{setCalendarMonth(month);setCalendarDay(monthOf(today)===month?today:month);},[today]);
  const renderScoreCards=(items:Target[],planned=false)=>groupBy(items,t=>t.music_id).map(([id,group])=><PracticeScoreCard key={id} item={scoreById.get(Number(id))} targets={group} onOpen={profile} onStart={start} busy={action.busy||!!pending} plannedMinutes={planned?t=>plan?.items.find(i=>i.targetId===t.id&&!i.skipped)?.minutes:undefined}/>);
  const matchesTarget=useCallback((t:Target)=>!query.trim()||[t.title,t.composer,t.label,...(scoreById.get(t.music_id)?[getScoreTitle(scoreById.get(t.music_id)!),...getScoreContributors(scoreById.get(t.music_id)!)]:[])].join(' ').toLowerCase().includes(query.trim().toLowerCase()),[scoreById,query]);
  const filteredTargets=useMemo(()=>effectiveTargets.filter(t=>!!t.archived===(filter==='Archived')),[effectiveTargets,filter]);
  const groupedTargets=useMemo(()=>groupBy(filteredTargets.filter(matchesTarget),t=>t.music_id),[filteredTargets,matchesTarget]);
  const memberTargets=useMemo(()=>collection?Array.from(new Map(collectionTargets(collection).map(t=>[t.id,t])).values()).filter(t=>!t.archived):[],[collection,collectionTargets]);
  const ratedMembers=useMemo(()=>memberTargets.filter(t=>t.proficiency!==null),[memberTargets]);
  const confidentMembers=ratedMembers.filter(t=>t.proficiency!>=4).length;
  const openAll=()=>{setSelectedRep('all');setVisibleCount(24);};
  const backToRepertoires=()=>{setSelectedRep(null);setQuery('');setVisibleCount(24);};
  const collectionLogs=useMemo(()=>collection?logs.filter(l=>l.target_id&&collectionPieces.has(targetById.get(l.target_id)?.music_id??-1)):[],[collection,logs,collectionPieces,targetById]);
  const seconds=daySeconds(today),weekTotal=week.reduce((n,d)=>n+d.seconds,0),max=Math.max(1800,...week.map(d=>d.seconds));
  const activePieceCount=useMemo(()=>new Set(active.map(t=>t.music_id)).size,[active]);
  const collectionDueCount=useMemo(()=>memberTargets.filter(t=>planningById.get(t.id)?.isDue).length,[memberTargets,planningById]);
  const stat=(value:string,label:string)=><View style={{flex:1,minWidth:0,backgroundColor:colors.surfaceSecondary,borderRadius:14,paddingHorizontal:8,paddingVertical:13,minHeight:80,justifyContent:'flex-start',alignItems:'center',gap:5}}><Text adjustsFontSizeToFit numberOfLines={1} style={{fontSize:25,lineHeight:32,fontWeight:'800',color:colors.accent}}>{value}</Text><Text style={{color:colors.secondaryText,textAlign:'center',fontSize:12,width:'100%'}}>{label}</Text></View>;
  const activity=tab==='Overview'?<Card><Heading>Practice activity</Heading><Body muted>This week · {practiceTime(weekTotal)}</Body><View style={{flexDirection:'row',alignItems:'flex-end',gap:8,height:114}}>{week.map((d,i)=><View key={d.day} accessible accessibilityLabel={`${dayLabel(d.day)}, ${practiceTime(d.seconds)}`} style={{flex:1,alignItems:'center',justifyContent:'flex-end',gap:4}}><Text style={{color:colors.secondaryText,fontSize:10}}>{practiceTime(d.seconds,true)}</Text><View style={{height:Math.max(2,76*d.seconds/max),width:'70%',borderRadius:4,backgroundColor:d.seconds?colors.accent:colors.trackInactive}}/><Body muted>{['M','T','W','T','F','S','S'][i]}</Body></View>)}</View></Card>:null;
  return <Page>
    <View style={{flexDirection:'row',backgroundColor:colors.surfaceSecondary,borderRadius:12,padding:4,gap:3}}>{(['Overview','Calendar','Repertoire','History'] as const).map(v=><TouchableOpacity key={v} accessibilityRole="tab" accessibilityState={{selected:tab===v}} onPress={()=>setTab(v)} style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:9,backgroundColor:tab===v?colors.accent:'transparent'}}><Text style={{fontWeight:'700',color:tab===v?colors.onAccent:colors.secondaryText}}>{v}</Text></TouchableOpacity>)}</View>
    {loading?<ActivityIndicator color={colors.accent}/>:error?<Card><Body>{error}</Body><Button label="Retry" onPress={()=>void action.run(refresh)}/></Card>:<>
    {pending&&<Card><Heading>Continue practice</Heading><Body>{pending.score_title} · {pending.target_label}</Body><Body muted>{duration(pending.active_seconds)} recorded · {pending.status==='review'?'Awaiting review':'Paused or interrupted'}</Body>
      <View style={styles.row}><Button label={pending.status==='review'?'Complete review':'Resume'} selected disabled={action.busy} onPress={()=>void action.run(()=>resume(navigation,pending))}/>
      <Button label="Discard" disabled={action.busy} onPress={()=>AppAlert.alert('Discard practice?','This session will not change your review schedule.',[{text:'Cancel',style:'cancel'},{text:'Discard',style:'destructive',onPress:()=>void action.run(async()=>{await practice.discardSession(pending.id);await refresh();})}])}/></View></Card>}
    {tab==='Overview'&&<>
      <View style={{flex:1}}><View style={styles.line}><View style={{flex:1}}><Heading>Today</Heading><Body muted>{dayLabel(today)}</Body></View><Button label="Log activity" onPress={()=>openActivity()}/></View></View>
      <View style={{flexDirection:'row',gap:8}}>{stat(String(due.length),due.length===1?'Due target':'Due targets')}{stat(String(activePieceCount),activePieceCount===1?'Active piece':'Active pieces')}{stat(practiceTime(weekTotal),'Weekly practice')}</View>
      <View style={{flexDirection:width>=760?'row':'column',gap:12,alignItems:'stretch'}}><View style={{flex:width>=760?1.5:undefined,gap:12}}><View style={styles.line}><View style={{flex:1}}><Heading>Today's practice</Heading></View></View>
      {due.length===0?<Card><Body muted>{active.length?'You’re up to date. Practise any score from Repertoire.':'Add a score to your practice repertoire to get started.'}</Body><Button label="Open repertoire" onPress={()=>{setTab('Repertoire');backToRepertoires();}}/></Card>:renderScoreCards(due.slice(0,dueCount),true)}
      {due.length>dueCount&&<Button label="Show more due targets" onPress={()=>setDueCount(n=>n+12)}/>}
      {(!!active.length||!!plan)&&<Button label={plan?'Open today’s practice session':'▶  Start practice session'} selected disabled={action.busy} onPress={openPlan}/>}<Button label="Practice routines" onPress={()=>setRoutinesOpen(true)}/></View><View style={{flex:width>=760?1:undefined,gap:12}}><Card><Heading>Daily goal</Heading><Body>{practiceTime(seconds)} / {goal} min</Body><Bar fraction={seconds/(Math.max(1,Number(goal)||30)*60)}/><Body muted>{seconds>=Number(goal)*60?'Goal reached':`${practiceTimeRemaining(Number(goal),seconds)} remaining`}</Body></Card>{activity}</View></View>
      <View style={styles.line}><View style={{flex:1}}><Heading>Upcoming events</Heading></View>{!!upcomingEvents.length&&<IconAction icon="share-outline" label="Export upcoming events" disabled={action.busy} onPress={()=>exportEvents(upcomingEvents)}/>}<IconAction icon="add-circle-outline" label="Add event" onPress={()=>openEvent()}/></View>
      {upcomingEvents.length?overviewEvents.slice(0,3).map(e=><EventCard key={e.id} event={e} reminderDue={reminderIsDue(e,eventNow)} showDate repertoire={collections.find(r=>r.id===e.repertoire_id)} setlist={setlists.find(s=>s.id===e.setlist_id)} onOpen={()=>openCalendar(e.day)}/>):<Card compact><Body muted>No upcoming events.</Body></Card>}
      <View style={styles.line}><View style={{flex:1}}><Heading>Upcoming practice</Heading></View><Button label="View calendar" onPress={()=>openCalendar(upcoming[0]?.[0]??today)}/></View>
      {upcoming.length?upcoming.slice(0,upcomingCount).map(([day,items])=><Card key={day}><TouchableOpacity accessibilityRole="button" accessibilityLabel={`View ${dayLabel(day)} in calendar`} onPress={()=>openCalendar(day)} style={styles.line}><View style={{flex:1}}><Heading>{dayLabel(day)}</Heading><Body muted>{plural(items.length,'target')}</Body></View><Ionicons name="chevron-forward" size={20} color={colors.accent}/></TouchableOpacity>{items.map(t=><TargetRow key={t.id} target={t} showTitle busy={action.busy||!!pending} onOpen={()=>profile(t)} onStart={()=>start(t)}/>)}</Card>):<Card><Body muted>No future practice scheduled yet.</Body></Card>}
      {upcoming.length>upcomingCount&&<Button label="Show more upcoming dates" onPress={()=>setUpcomingCount(n=>n+7)}/>}
    </>}
    {tab==='Calendar'&&<>
      <View style={styles.line}><View style={{flex:1}}><Heading>Practice calendar</Heading></View><Button label="Today" onPress={()=>selectCalendarDay(today)}/></View>
      <PracticeCalendar today={today} selected={calendarDay} month={calendarMonth} onSelect={selectCalendarDay} onMonth={changeCalendarMonth} scheduled={scheduled} completed={completed} events={eventsByDay}/>
      <View style={styles.line}><View style={{flex:1}}><Heading>{dayLabel(calendarDay)}</Heading></View><IconAction icon="add-circle-outline" label="Add event" onPress={()=>openEvent(calendarDay)}/></View>
      {events.filter(e=>e.day===calendarDay).map(e=>{
        const repertoire=collections.find(r=>r.id===e.repertoire_id);
        const linkedSetlist=setlists.find(s=>s.id===(e.setlist_id??repertoire?.setlist_id));
        const members=repertoire?Array.from(new Map(collectionTargets(repertoire).filter(t=>!t.archived).map(t=>[t.id,t])).values()):[];
        const ready=members.filter(t=>t.proficiency!==null&&t.proficiency>=4).length;
        return <EventCard key={e.id} event={e} repertoire={repertoire} setlist={linkedSetlist} reminderDue={reminderIsDue(e,eventNow)} onOpen={()=>setEventDetailId(e.id)}
          readiness={members.length?`${ready} of ${members.length} active targets at proficiency 4–5`:undefined}
          onPerform={linkedSetlist&&linkedSetlist.count>0&&e.status==='planned'?()=>navigation.push('SetlistDetail',{setlistId:linkedSetlist.id,startPerformance:true}):undefined}/>;
      })}
      {calendarDay<=today&&<Button label="Log practice activity" onPress={()=>openActivity(calendarDay)}/>}
      <Body muted>{plural(scheduled.get(calendarDay)?.length??0,'scheduled target')} · {plural(completed.get(calendarDay)?.length??0,'logged activity','logged activities')}</Body>
      {scheduled.get(calendarDay)?.length?renderScoreCards(scheduled.get(calendarDay)!):<Card><Body muted>No targets currently scheduled for this date.</Body></Card>}
      {!!completed.get(calendarDay)?.length&&<Card><Heading>Completed practice</Heading>{completed.get(calendarDay)!.map(s=><View key={s.kind+":"+s.id} style={{gap:3,paddingVertical:4}}><Body>{s.score_title} · {s.target_label}</Body><Body muted>{practiceTime(s.active_seconds)}{s.outcome?' · '+OUTCOME_LABELS[s.outcome]:''}</Body></View>)}</Card>}
    </>}
    {tab==='Repertoire'&&<>
      <View style={styles.line}>
        {(collection||allView)&&<IconAction icon="chevron-back" label="Back to repertoires" onPress={backToRepertoires}/>}
        <View style={{flex:1}}><Heading>{collection?.name??(allView?'All practice targets':'Repertoire')}</Heading>{collection&&<Body muted>{collection.kind==='linked'?'Linked setlist':collection.kind==='imported'?'Imported setlist':'Custom repertoire'}{collection.archived?' · Archived':''}</Body>}</View>
        {collection&&<IconAction icon="settings-outline" label="Repertoire settings" onPress={()=>{setRepName(collection.name);setRepPriority(collection.priority);setRepDeadline(collection.deadline_on??'');setRepMinutes(String(collection.planned_minutes));setEditRep(true);}}/>}
        {(!collection||collection.kind!=='linked'&&!collection.archived)&&<IconAction icon="add-circle-outline" label={collection?'Add to repertoire':'Add to practice'} onPress={()=>{if(allView)openLibraryPicker();else setAddMenu(true);}}/>}
      </View>
      {!collection&&<>
        <Field label={allView?'Search targets':'Search repertoire'} value={query} onChange={v=>{setQuery(v);setVisibleCount(24);}} placeholder={allView?'Score, composer or target':'Repertoire, score, composer or target'}/>
        <Options values={['Active','Archived'] as ('Active'|'Archived')[]} value={filter} onChange={v=>{setFilter(v);setVisibleCount(24);}}/>
      </>}
      {!collection&&!allView&&<>
        <Card><TouchableOpacity accessibilityRole="button" onPress={openAll} style={styles.repertoireLine}>
          <Ionicons name="library-outline" size={29} color={colors.accent} style={{width:32,textAlign:'center'}}/><View style={{flex:1,gap:5}}><Heading>All practice targets</Heading><Body muted>{plural(new Set(filteredTargets.filter(matchesTarget).map(t=>t.music_id)).size,'piece')} · {plural(filteredTargets.filter(matchesTarget).length,'target')}{filter==='Active'?' · '+filteredTargets.filter(matchesTarget).filter(t=>practice.planning(t).isDue).length+' due':''}</Body></View><Ionicons name="chevron-forward" size={20} color={colors.secondaryText}/>
        </TouchableOpacity></Card>
        {collections.filter(r=>!!r.archived===(filter==='Archived')&&(r.name.toLowerCase().includes(query.trim().toLowerCase())||collectionTargets(r).some(matchesTarget))).map(r=>{
          const ts=uniqueTargets(collectionTargets(r)).filter(t=>!t.archived),rated=ts.filter(t=>t.proficiency!==null);
          return <Card key={r.id}><TouchableOpacity accessibilityRole="button" onPress={()=>{setSelectedRep(r.id);setQuery('');setVisibleCount(24);}} style={styles.repertoireLine}>
            <Ionicons name={r.kind==='custom'?'folder-outline':'list-outline'} size={29} color={colors.accent} style={{width:32,textAlign:'center'}}/>
            <View style={{flex:1,gap:4}}><Heading>{r.name}</Heading><Body muted>{plural(new Set(ts.map(t=>t.music_id)).size,'piece')} · {ts.filter(t=>practice.planning(t).isDue).length} due · {r.kind==='linked'?'Linked':r.kind==='imported'?'Imported':'Custom'}</Body>{r.deadline_on&&<Body muted>Performance · {dayLabel(r.deadline_on)}</Body>}{r.syncError&&<Text style={{color:colors.warning}}>Setlist could not be refreshed</Text>}</View><Ionicons name="chevron-forward" size={20} color={colors.secondaryText}/>
          </TouchableOpacity>{rated.length>0&&<><Bar fraction={rated.reduce((n,t)=>n+t.proficiency!,0)/(5*rated.length)}/><Body muted>Mean self-rated proficiency · {rated.length}/{ts.length} rated</Body></>}</Card>;
        })}
        {!collections.some(r=>!!r.archived===(filter==='Archived'))&&<Body muted>{filter==='Archived'?'No archived repertoires.':'Add a score, link a setlist or create a repertoire using the Add button.'}</Body>}
      </>}
      {allView&&<>
        {groupedTargets.slice(0,visibleCount).map(([id,items])=><PracticeScoreCard key={id} item={scoreById.get(Number(id))} targets={items} onOpen={profile} onStart={start} busy={action.busy||!!pending}/>)}
        {!groupedTargets.length&&<Body muted>{query.trim()?'No matching targets.':`No ${filter.toLowerCase()} practice targets.`}</Body>}
        {groupedTargets.length>visibleCount&&<Button label="Show more scores" onPress={()=>setVisibleCount(n=>n+24)}/>}
      </>}
      {collection&&<>
        {collection.syncError&&<Card><Text style={{color:colors.warning}}>Setlist refresh failed: {collection.syncError} Showing the last saved programme.</Text></Card>}
        <View style={{flexDirection:'row',gap:8}}>{stat(String(collectionDueCount),collectionDueCount===1?'Due target':'Due targets')}{stat(ratedMembers.length?String(confidentMembers)+'/'+ratedMembers.length:'—','Confident or mastered')}{stat(collection.planned_minutes+' min','Planned time')}</View>
        <Card><View style={{gap:4}}>
          <View style={[styles.line,{alignItems:'flex-start',gap:16}]}><View style={{flex:1,minWidth:0}}><Body muted>Performance deadline</Body></View><Body muted>Priority</Body></View>
          <View style={[styles.line,{gap:16}]}><View style={{flex:1,minWidth:0}}><Heading>{collection.deadline_on?dayLabel(collection.deadline_on):'Not set'}</Heading></View><StatusTag summary label={priorityLabel(collection.priority)} tone={priorityTone(collection.priority)}/></View>
        </View>
          <Body muted>{ratedMembers.length} of {memberTargets.length} active targets rated · {plural(collection.members.length,'programme entry','programme entries')}</Body>
          {collection.members.some(m=>targetById.get(m.target_id)?.archived)&&<Body muted>Archived targets are excluded from practice plans.</Body>}
        </Card>
        {!collection.archived&&<>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Create event from repertoire" onPress={()=>openEvent(today,{kind:'repertoire',id:collection.id,title:collection.name,setlistId:collection.kind==='linked'&&setlists.some(s=>s.id===collection.setlist_id)?collection.setlist_id:null})} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,justifyContent:'center',borderRadius:10,backgroundColor:colors.surfaceSecondary}}>
            <Ionicons name="calendar-outline" size={20} color={colors.accent}/><Text style={{color:colors.accent,fontWeight:'600'}}>Create Event</Text>
          </TouchableOpacity>
          {plan?.repertoireId===collection.id&&<Button selected label="Continue current practice plan" onPress={()=>setPlanOpen(true)}/>}
          <View style={{flexDirection:'row',gap:8}}>
            <ModeCard icon="calendar-outline" label="Scheduled practice" description="Due targets first" primary disabled={!!pending||action.busy||!!collection.syncError||!memberTargets.some(t=>practice.planning(t).isDue)} onPress={()=>openCollectionPlan(collection,'Scheduled practice')}/>
            <ModeCard icon="list-outline" label="Full run-through" description="Programme order" disabled={!!pending||action.busy||!!collection.syncError||!memberTargets.length} onPress={()=>openCollectionPlan(collection,'Full run-through')}/>
            <ModeCard icon="musical-notes-outline" label="Targeted practice" description="Choose passages" disabled={!!pending||action.busy||!!collection.syncError||!addableTargets.length} onPress={()=>openCollectionPlan(collection,'Targeted practice')}/>
          </View>
        </>}
        <Heading>Practice targets</Heading>
         {collection.members.slice(0,visibleCount).map(m=>{const t=targetById.get(m.target_id);return t?<PracticeScoreCard key={m.position} item={scoreById.get(t.music_id)} targets={[t]} onOpen={profile} onStart={start} busy={!!pending||action.busy||!!collection.archived}>{!!m.label&&m.label!==t.title&&<Body muted>{m.label}</Body>}{collection.kind!=='linked'&&!collection.archived&&<Button label="Remove from repertoire" disabled={action.busy} onPress={()=>void action.run(async()=>{await reps.removeMember(collection.id,m.position);await refresh();})}/>}</PracticeScoreCard>:null;})}
        {!collection.members.length&&<Body muted>No scores in this repertoire yet.</Body>}
        {collection.members.length>visibleCount&&<Button label="Show more scores" onPress={()=>setVisibleCount(n=>n+24)}/>}
        <Card><Heading>Recent practice history</Heading>{collectionLogs.slice(0,10).map(l=><View key={l.id}><Body>{l.score_title} · {duration(l.active_seconds)}</Body><Body muted>{l.completed_at?dayLabel(practice.localToday(new Date(l.completed_at))):''} · {l.outcome?OUTCOME_LABELS[l.outcome]:''}</Body></View>)}{!collectionLogs.length&&<Body muted>No completed sessions for these targets yet.</Body>}</Card>
      </>}
    </>}
    {addMenu&&<Sheet title={collection?'Add to repertoire':'Add to practice'} onClose={()=>setAddMenu(false)}>
      <Button label="Add from library" onPress={()=>{setAddMenu(false);openLibraryPicker();}}/>
      {collection?<Button label="Add existing practice targets" onPress={()=>{setAddMenu(false);setMemberQuery('');setMemberPicker(true);}}/>:<>
        <Button label="Link or import a setlist" onPress={()=>{setAddMenu(false);setKind('linked');setSource(null);setRepName('');setCreateRep(true);}}/>
        <Button label="Create custom repertoire" onPress={()=>{setAddMenu(false);setKind('custom');setSource(null);setRepName('');setCreateRep(true);}}/>
      </>}
    </Sheet>}
    {memberPicker&&collection&&<Sheet title="Add existing practice targets" onClose={()=>setMemberPicker(false)}>
      <Field label="Search targets" value={memberQuery} onChange={setMemberQuery} placeholder="Score or target"/>
      <FlatList style={{maxHeight:Math.min(560,height*.6),flexShrink:1}} keyboardShouldPersistTaps="handled"
        data={targets.filter(t=>!t.archived&&(t.title+' '+t.label).toLowerCase().includes(memberQuery.toLowerCase()))} keyExtractor={t=>t.id}
        ListEmptyComponent={<Body muted>No matching practice targets.</Body>} renderItem={({item:t})=>{
          const added=collection.members.some(m=>m.target_id===t.id);
          return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:added||action.busy}} disabled={added||action.busy} style={[styles.line,{paddingVertical:12}]} onPress={()=>void action.run(async()=>{await reps.addMember(collection.id,t.id);await refresh();})}><View style={{flex:1}}><Body>{t.title}</Body><Body muted>{t.label}</Body></View><Ionicons name={added?'checkmark-circle-outline':'add-circle-outline'} size={25} color={colors.accent}/></TouchableOpacity>;
        }}/>
    </Sheet>}
    {createRep&&<Sheet title="Create repertoire" onClose={()=>setCreateRep(false)}><PracticeFormScroll style={{maxHeight:560,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:16}}>
      <Options<RepertoireKind> values={['linked','imported','custom']} value={kind} onChange={v=>{setKind(v);if(v==='custom')setSource(null);}} label={v=>v==='linked'?'Linked setlist':v==='imported'?'Import setlist':'Custom'}/>
      <Body muted>{kind==='linked'?'Follows changes to the original setlist.':kind==='imported'?'Copies the current programme into an independent repertoire.':'Build a repertoire from individual scores.'}</Body>
      {kind!=='custom'&&<><Heading>Choose a setlist</Heading>{setlists.map(l=><TouchableOpacity key={l.id} accessibilityRole="radio" accessibilityState={{checked:source===l.id}} style={[styles.line,{paddingVertical:12}]} onPress={()=>setSource(l.id)}><Ionicons name={source===l.id?'radio-button-on':'radio-button-off'} size={23} color={colors.accent}/><View style={{flex:1}}><Body>{l.name}</Body><Body muted>{plural(l.count,'entry','entries')}</Body></View></TouchableOpacity>)}{!setlists.length&&<Body muted>No setlists in the library yet.</Body>}</>}
      {kind!=='linked'&&<Field label="Repertoire name" value={repName} onChange={setRepName} placeholder={kind==='imported'?'Use setlist name (optional)':'Name'}/>}
      <Button label="Create repertoire" selected disabled={action.busy||(kind==='custom'?!repName.trim():source===null)} onPress={()=>void action.run(async()=>{const id=await reps.createRepertoire(kind,kind==='linked'?'':repName,source);await refresh();setSelectedRep(id);setVisibleCount(24);setFilter('Active');setCreateRep(false);setQuery('');Keyboard.dismiss();})}/>
    </PracticeFormScroll></Sheet>}
    {editRep&&collection&&<Sheet title="Repertoire settings" onClose={()=>setEditRep(false)}><PracticeFormScroll style={{maxHeight:500,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:16}}>
      {collection.kind!=='linked'&&<Field label="Name" value={repName} onChange={setRepName}/>}
      <Body>Priority</Body><Options<Priority> values={PRIORITIES} value={repPriority} onChange={setRepPriority} label={priorityLabel} tone={priorityTone}/>
      <DateField label="Performance deadline" value={repDeadline} onChange={setRepDeadline}/>
      <Field label="Planned practice minutes" value={repMinutes} onChange={setRepMinutes} number/>
      <Button label="Save settings" selected disabled={action.busy} onPress={()=>void action.run(async()=>{await reps.saveRepertoire(collection.id,{name:repName,priority:repPriority,deadline_on:repDeadline||null,planned_minutes:Number(repMinutes),archived:collection.archived});await refresh();setEditRep(false);})}/>
      <Button label={collection.archived?'Restore repertoire':'Archive repertoire'} disabled={action.busy} onPress={()=>void action.run(async()=>{await reps.saveRepertoire(collection.id,{name:collection.name,priority:collection.priority,deadline_on:collection.deadline_on,planned_minutes:collection.planned_minutes,archived:collection.archived?0:1});await refresh();setEditRep(false);})}/>
      <Body muted>Archiving removes the repertoire's scheduling priority without deleting shared targets or their history.</Body>
    </PracticeFormScroll></Sheet>}
    {tab==='History'&&<>
      <View style={styles.line}><View style={{flex:1}}><Heading>Practice journal</Heading></View><Button label="Log activity" onPress={()=>openActivity()}/></View>
      <Card><Heading>This week</Heading><View style={{flexDirection:'row',gap:8}}>{stat(practiceTime(weekSummary.seconds),'Practice time')}{stat(String(weekSummary.days),'Practice days')}{stat(String(streaks.current),'Current streak')}</View><Body muted>{weekSummary.scoreSessions} score reviews · {weekSummary.activities} other activities · Longest streak: {streaks.longest} days</Body></Card>
      <Card><Heading>This month</Heading><Body>{practiceTime(monthSummary.seconds)} across {plural(monthSummary.days,'day')} · {plural(monthSummary.scoreSessions,'score review')} · {plural(monthSummary.activities,'activity','activities')}</Body></Card>
      <Options values={['All','Scores','Activities'] as ('All'|'Scores'|'Activities')[]} value={historyFilter} onChange={setHistoryFilter}/>
      {journal.some(s=>historyFilter==='All'||(historyFilter==='Scores'?s.kind==='score':s.kind==='activity'))?groupBy(journal.filter(s=>historyFilter==='All'||(historyFilter==='Scores'?s.kind==='score':s.kind==='activity')),s=>s.day).map(([day,items])=><Card key={day}><View style={styles.line}><View style={{flex:1}}><Heading>{dayLabel(String(day))}</Heading></View><Body muted>{practiceTime(items.reduce((n,s)=>n+s.active_seconds,0))}</Body></View>{items.map(s=><View key={s.kind+':'+s.id} style={{gap:4,paddingVertical:10,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}><Text style={{fontSize:16,color:colors.text,fontWeight:'700'}}>{s.score_title}</Text><Body>{s.target_label} · {duration(s.active_seconds)}{s.outcome?' · '+OUTCOME_LABELS[s.outcome]:''}</Body><Body muted>{s.completed_at?new Date(s.completed_at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):'Manually logged'}{s.achieved_tempo?` · ${s.achieved_tempo} BPM`:''}</Body>{!!s.notes&&<Body>{s.notes}</Body>}{s.kind==='activity'&&<Button label="Edit activity" onPress={()=>editActivity(s.id)}/>}</View>)}</Card>):<Card><Body muted>No practice logged yet.</Body></Card>}
    </>}
    </>}
    {routinesOpen&&<Sheet title="Practice routines" onClose={()=>setRoutinesOpen(false)}><PracticeFormScroll style={{maxHeight:520,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:16}}>
      {!routines.length&&<Body muted>Build a daily practice plan and save it as a routine to reuse it here.</Body>}
      {routines.map(r=><Card key={r.id}><Heading>{r.name}</Heading><Body muted>{plural(r.items.length,'target')} · {r.items.reduce((n,i)=>n+i.minutes,0)} min</Body><View style={styles.row}><Button label="Start routine" selected disabled={action.busy||!!pending||!r.items.some(i=>active.some(t=>t.id===i.target_id))} onPress={()=>launchRoutine(r)}/><Button label="Delete routine" onPress={()=>AppAlert.alert('Delete routine?','Existing practice reviews and plans are kept.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>void action.run(async()=>{await routinesRepo.deleteRoutine(r.id);setRoutines(await routinesRepo.listRoutines());})}])}/></View></Card>)}
    </PracticeFormScroll></Sheet>}
    {activityDraft&&<Sheet title={activityDraft.id?'Edit activity':'Log practice activity'} onClose={closeActivity}><PracticeFormScroll style={{maxHeight:520,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:16}}>
      <DateField label="Practice date" value={activityDraft.day} onChange={day=>{if(!activityTimer)setActivityDraft({...activityDraft,day});}}/>
      <Body>Activity type</Body><Options values={[...ACTIVITY_TYPES]} value={activityDraft.category} onChange={category=>setActivityDraft({...activityDraft,category})}/>
      <Field label="Activity name" value={activityDraft.title} onChange={title=>setActivityDraft({...activityDraft,title})} placeholder="e.g. Pedal scales"/>
      {!activityDraft.id&&!pending&&(activityTimer||activityDraft.day===today)&&<Card><Heading>{activityTimer?duration(timerSeconds):'Activity timer'}</Heading>{activityTimer?<View style={styles.row}><Button label={activityTimer.startedAt!==null?'Pause':'Resume'} onPress={()=>{if(activityTimer.startedAt!==null)pauseActivity();else{const now=Date.now();setTimerNow(now);setActivityTimer({...activityTimer,startedAt:now});}}}/><Button label="Use elapsed time" disabled={activityTimer.startedAt!==null||timerSeconds<1} onPress={()=>{setActivityDraft({...activityDraft,minutes:(timerSeconds/60).toFixed(2)});setActivityTimer(null);}}/></View>:<Button label="Start timer" onPress={()=>{const now=Date.now();setTimerNow(now);setActivityTimer({startedAt:now,elapsedMs:0});}}/>}<Body muted>Timer pauses when the app leaves the foreground. Save the activity to keep its duration.</Body></Card>}
      {!activityTimer&&<Field label="Minutes practised" value={activityDraft.minutes} onChange={minutes=>setActivityDraft({...activityDraft,minutes})} number/>}
      <Field label="Notes / reflection" value={activityDraft.notes} onChange={notes=>setActivityDraft({...activityDraft,notes})} multiline placeholder="What improved? What is next?"/>
      <Button selected label="Save activity" disabled={action.busy||!!activityTimer} onPress={()=>void action.run(async()=>{const {id,minutes,...fields}=activityDraft;await activities.saveActivity({...fields,active_seconds:Math.round(Number(minutes)*60)},id);setActivityDraft(null);await refresh();})}/>
      {!!activityDraft.id&&<Button label="Delete activity" disabled={action.busy} onPress={()=>AppAlert.alert('Delete activity?','This removes the entry from practice statistics.',[{text:'Cancel',style:'cancel'},{text:'Delete',style:'destructive',onPress:()=>void action.run(async()=>{await activities.deleteActivity(activityDraft.id!);setActivityDraft(null);await refresh();})}])}/>}
    </PracticeFormScroll></Sheet>}
    {eventDetail&&(()=>{
      const repertoire=collections.find(r=>r.id===eventDetail.repertoire_id);
      const linkedSetlist=setlists.find(s=>s.id===(eventDetail.setlist_id??repertoire?.setlist_id));
      const members=repertoire?Array.from(new Map(collectionTargets(repertoire).filter(t=>!t.archived).map(t=>[t.id,t])).values()):[];
      return <Sheet title="Event details" onClose={()=>setEventDetailId(null)} footer={<Button selected label="Edit event" onPress={()=>editEvent(eventDetail)}/>}>
        <PracticeFormScroll style={{maxHeight:460,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:8}}>
          <Heading>{eventDetail.title}</Heading>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}><StatusTag label={eventDetail.kind} tone="blue"/><StatusTag label={statusLabel(eventDetail.status)} tone={eventDetail.status==='completed'?'green':'neutral'}/>{eventDetail.series_id&&<StatusTag label="Recurring" tone="neutral"/>}</View>
          <Body>{dayLabel(eventDetail.day)}{eventTimeLabel(eventDetail)?' · '+eventTimeLabel(eventDetail):''}</Body>
          {!!eventDetail.location&&<Body>{eventDetail.location}</Body>}
          {eventDetail.reminder_minutes!=null&&<View style={{flexDirection:'row',alignItems:'center',gap:8}}><Ionicons name="notifications-outline" size={18} color={colors.accent}/><Body>Reminder: {eventReminderLabel(eventDetail.reminder_minutes)}</Body></View>}
          {!!eventDetail.notes&&<View style={{gap:5}}><Heading>Notes</Heading><Body>{eventDetail.notes}</Body></View>}
          <Heading>Programme</Heading>
          {(linkedSetlist||repertoire)?<><Body>{linkedSetlist?.name??repertoire?.name}</Body>{members.length>0&&<><Bar fraction={members.filter(t=>t.proficiency!==null&&t.proficiency>=4).length/members.length}/><Body muted>{members.filter(t=>t.proficiency!==null&&t.proficiency>=4).length} of {members.length} active targets at proficiency 4–5</Body></>}
            {linkedSetlist&&linkedSetlist.count>0&&eventDetail.status==='planned'&&<Button selected label="Start performance" onPress={()=>{setEventDetailId(null);navigation.push('SetlistDetail',{setlistId:linkedSetlist.id,startPerformance:true});}}/>}
            {repertoire&&<Button label="Open repertoire" onPress={()=>{setEventDetailId(null);setSelectedRep(repertoire.id);setTab('Repertoire');setVisibleCount(24);}}/>}
            {linkedSetlist&&<Button label="Open setlist" onPress={()=>{setEventDetailId(null);navigation.navigate('SetlistDetail',{setlistId:linkedSetlist.id});}}/>}
          </>:<Body muted>No programme linked.</Body>}
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><TouchableOpacity accessibilityRole="button" onPress={()=>duplicateEvent(eventDetail)} style={{flex:1,minHeight:44,flexDirection:'row',gap:7,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:colors.surfaceSecondary}}><Ionicons name="copy-outline" size={18} color={colors.accent}/><Text style={{color:colors.accent,fontWeight:'600'}}>Duplicate event</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={action.busy} onPress={()=>exportEvents([eventDetail])} style={{flex:1,minHeight:44,flexDirection:'row',gap:7,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:colors.surfaceSecondary}}><Ionicons name="share-outline" size={18} color={colors.accent}/><Text style={{color:colors.accent,fontWeight:'600'}}>Export calendar</Text></TouchableOpacity></View>
          {eventDetail.series_id&&upcomingEvents.filter(e=>e.series_id===eventDetail.series_id).length>1&&<Button label="Export upcoming series" disabled={action.busy} onPress={()=>exportEvents(upcomingEvents.filter(e=>e.series_id===eventDetail.series_id))}/>}
        </PracticeFormScroll>
      </Sheet>;
    })()}
    {eventDraft&&eventChoices&&<Sheet title={eventPicker?'Select programme':eventDraft.id?'Edit event':'Create event'} onClose={closeEvent}
      onBack={eventPicker?()=>setEventPicker(false):undefined} closeDisabled={action.busy} expanded
      footer={!eventPicker?<View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        {!!eventDraft.id&&<TouchableOpacity accessibilityRole="button" accessibilityLabel="Delete event" disabled={action.busy} onPress={()=>seriesEditable?AppAlert.alert('Delete recurring event','Choose which occurrences to delete.',[{text:'Cancel',style:'cancel'},{text:'This event',onPress:()=>removeEvent()},{text:'This and following',style:'destructive',onPress:()=>removeEvent(true)}]):removeEvent()} style={{minHeight:44,width:46,alignItems:'center',justifyContent:'center'}}><Ionicons name="trash-outline" size={22} color={colors.danger}/></TouchableOpacity>}
        <View style={{flex:1}}><Button label={action.busy?'Saving…':'Save event'} selected disabled={action.busy||!eventDraft.title.trim()||!eventDraft.day||(!eventDraft.id&&!!repeat&&!repeatDays.length)} onPress={saveEvent}/></View>
      </View>:undefined}>
      {eventPicker?<EventProgrammePicker choices={eventChoices} selected={selectedProgrammeKey(eventDraft)} onSelect={choice=>{Keyboard.dismiss();setEventDraft(d=>d?(selectedProgrammeKey(d)===choice.key?d:selectProgramme(d,choice)):null);setEventPicker(false);}}/>:
      <PracticeFormScroll style={{flex:1,minHeight:0}} contentContainerStyle={{gap:12,paddingBottom:12}}>
        <Field label="Event title" value={eventDraft.title} onChange={title=>setEventDraft({...eventDraft,title})} placeholder="e.g. Sunday Eucharist" sentenceCase/>
        <View style={{flexDirection:width>=680?'row':'column',gap:12}}><View style={{flex:1,minWidth:0}}>{editFollowing?<><Body>Date</Body><Body muted>{dayLabel(eventDraft.day)}</Body></>:<DateField label="Date" value={eventDraft.day} required onChange={day=>setEventDraft({...eventDraft,day})}/>} </View><View style={{flex:1,minWidth:0}}><Field label="Location (optional)" value={eventDraft.location} onChange={location=>setEventDraft({...eventDraft,location})} placeholder="e.g. St Andrew’s" sentenceCase/></View></View>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
          <View style={{flex:1,minWidth:120}}><TimeField label="Start time" value={eventDraft.start_time} onChange={start_time=>setEventDraft({...eventDraft,start_time,end_time:start_time&&eventDraft.end_time&&eventDraft.end_time>start_time?eventDraft.end_time:null})}/></View>
          <View style={{flex:1,minWidth:120}}><TimeField label="End time" value={eventDraft.end_time} after={eventDraft.start_time} disabled={!eventDraft.start_time||eventDraft.start_time==='23:59'} onChange={end_time=>setEventDraft({...eventDraft,end_time})}/></View>
        </View>
        {!eventDraft.id&&<View style={{gap:6}}><Body>Repeat</Body><EventChips values={['Never',...REPEAT_FREQUENCIES] as const} value={repeatFrequency} label={v=>v==='Never'?'No repeat':v} onChange={setRepeatFrequency}/>{repeat&&<><Field label="Total occurrences (including first)" value={repeatCount} onChange={setRepeatCount} number/><Body muted>{repeatDays.length?plural(repeatDays.length,'event')+' · ends '+dayLabel(repeatDays[repeatDays.length-1]):'Enter a whole number from 2 to '+MAX_EVENT_OCCURRENCES+'.'}</Body></>}</View>}
        {seriesEditable&&<View style={{gap:6}}><Body>Apply changes to</Body><EventChips values={['This event','This and following'] as const} value={editFollowing?'This and following':'This event'} onChange={v=>{setEditFollowing(v==='This and following');if(v==='This and following'&&originalEvent)setEventDraft({...eventDraft,day:originalEvent.day,status:originalEvent.status});}}/>{editFollowing&&<Body muted>Updates details of this and later planned events, without changing their dates or status.</Body>}</View>}
        <View style={{gap:5}}><Body>Reminder</Body><Options values={[null,...REMINDER_MINUTES]} value={eventDraft.reminder_minutes??null} label={eventReminderLabel} onChange={reminder_minutes=>setEventDraft({...eventDraft,reminder_minutes})}/>{eventDraft.reminder_minutes!=null&&<Body muted>Shown in AriaScore and included in calendar exports. Import into your calendar for background notifications.{!eventDraft.start_time?' Date-only events use midnight as their start.':''}</Body>}</View>
        <View style={{gap:6}}><Body>Event type</Body><EventChips values={EVENT_TYPES} value={eventDraft.kind} onChange={kind=>setEventDraft({...eventDraft,kind})}/></View>
        <View style={{gap:5}}><Body>Programme</Body><ProgrammeRow choice={eventSelection} selector onPress={()=>{Keyboard.dismiss();setEventPicker(true);}}/>{eventSelection.kind==='setlist'&&<TouchableOpacity accessibilityRole="checkbox" accessibilityState={{checked:!!eventDraft.repertoire_id||eventDraft.pendingSetlistId!==undefined}} onPress={()=>setEventDraft(d=>d?setProgrammePractice(d,!(d.repertoire_id||d.pendingSetlistId!==undefined)):null)} style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:44,paddingHorizontal:4}}><Ionicons name={eventDraft.repertoire_id||eventDraft.pendingSetlistId!==undefined?'checkbox':'square-outline'} size={23} color={colors.accent}/><View style={{flex:1}}><Body>Link to Practice</Body><Body muted>Use the setlist as a practice repertoire and preparation deadline.</Body></View></TouchableOpacity>}</View>
        <Field label="Notes (optional)" value={eventDraft.notes} onChange={notes=>setEventDraft({...eventDraft,notes})} multiline sentenceCase minHeight={64} placeholder="Add notes"/>
        {!!eventDraft.id&&!editFollowing&&<View style={{gap:6}}><Body>Status</Body><EventChips values={['planned','completed','cancelled'] as const} value={eventDraft.status} label={statusLabel} onChange={status=>setEventDraft({...eventDraft,status})}/></View>}
      </PracticeFormScroll>}
    </Sheet>}
    {adding&&<Sheet title={sectionScore?'Choose named section':excerptScore?'Create practice excerpt':'Add from library'} onClose={()=>{if(!action.busy){setAdding(false);setExcerptScore(null);setSectionScore(null);}}}>
      {excerptScore?<PracticeFormScroll style={{maxHeight:480,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:16}}>
        <MusicItemCard item={excerptScore} practiceHeader/>
        <Body muted>Choose the pages to practise. Leave the end page blank for a single-page excerpt. This creates a separate target, not a copy of the score.</Body>
        {excerptScore.id!=null&&<SavedSectionsPicker key={excerptScore.id} musicId={excerptScore.id} disabled={action.busy} onSelect={(section,path)=>{setExcerptName(path);setExcerptFrom(String(section.startPage));setExcerptTo(String(section.endPage));}}/>}
        <Field label="Excerpt name" value={excerptName} onChange={setExcerptName} placeholder="Optional, e.g. Fugue exposition"/>
        <View style={styles.row}><View style={{flex:1,minWidth:120}}><Field label="Start page" value={excerptFrom} onChange={setExcerptFrom} number/></View><View style={{flex:1,minWidth:120}}><Field label="End page" value={excerptTo} onChange={setExcerptTo} number placeholder="Same as start"/></View></View>
        <Body>Parts</Body><View style={styles.row}>{PARTS.map((p,i)=><Button key={p.label} label={p.label} selected={excerptPart===i} onPress={()=>setExcerptPart(i)}/>)}</View>
        <Button label="Create excerpt target" selected disabled={action.busy||!excerptFrom.trim()} onPress={addExcerpt}/>
        <Button label="Choose another score" disabled={action.busy} onPress={()=>{Keyboard.dismiss();setExcerptScore(null);}}/>
      </PracticeFormScroll>:sectionScore?<View style={{gap:12}}>
        <MusicItemCard item={sectionScore} practiceHeader/>
        <Field label="Search sections" value={sectionQuery} onChange={setSectionQuery} placeholder="Work, movement or passage"/>
        {sectionBranches.size>0&&!sectionQuery.trim()&&<View style={{flexDirection:'row',justifyContent:'flex-end',gap:14}}>
          <TouchableOpacity accessibilityRole="button" onPress={()=>setCollapsedSections(new Set())}><Text style={{color:colors.accent,fontWeight:'600'}}>Expand all</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={()=>setCollapsedSections(new Set(sectionBranches))}><Text style={{color:colors.accent,fontWeight:'600'}}>Collapse all</Text></TouchableOpacity>
        </View>}
        <FlatList style={{maxHeight:Math.min(440,height*.46),flexShrink:1}} keyboardShouldPersistTaps="handled"
          data={sectionQuery.trim()?sectionRows.filter(({path,section})=>[path,section.composer,sectionPages(section)].filter(Boolean).join(' ').toLowerCase().includes(sectionQuery.trim().toLowerCase())):visibleSectionRows(sectionRows,collapsedSections)}
          keyExtractor={item=>item.section.id}
          ListEmptyComponent={<Body muted>{sectionRows.length?'No matching sections.':'No saved sections available.'}</Body>}
          renderItem={({item:{section,path,depth}})=><View style={{marginLeft:sectionQuery.trim()?0:Math.min(depth,5)*14,borderLeftWidth:!sectionQuery.trim()&&depth?2:0,borderLeftColor:colors.separator,flexDirection:'row',alignItems:'center',gap:6,paddingVertical:8,paddingHorizontal:8,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}>
            {sectionBranches.has(section.id)&&!sectionQuery.trim()?<TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:!collapsedSections.has(section.id)}} accessibilityLabel={(collapsedSections.has(section.id)?'Expand ':'Collapse ')+section.title} onPress={()=>toggleSectionBranch(section.id)} style={{padding:8}}><Ionicons name={collapsedSections.has(section.id)?'chevron-forward':'chevron-down'} size={21} color={colors.accent}/></TouchableOpacity>:<Ionicons name="document-text-outline" size={22} color={colors.secondaryText}/>}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={path+', '+sectionPages(section)} disabled={action.busy} onPress={()=>chooseExcerpt(sectionScore,section,path)} style={{flex:1,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:8}}>
              <View style={{flex:1}}><Text style={{color:colors.text,fontSize:16,fontWeight:'600'}}>{sectionQuery.trim()?path:section.title}</Text><Body muted>{[sectionPages(section),section.composer].filter(Boolean).join(' · ')}</Body></View><Ionicons name="chevron-forward" size={20} color={colors.secondaryText}/>
            </TouchableOpacity>
          </View>}/>
        <Button label="Back to library" disabled={action.busy} onPress={()=>{Keyboard.dismiss();setSectionScore(null);}}/>
      </View>:<>
      <Field label="Search scores" value={search} onChange={setSearch} placeholder="Title, composer or arranger"/>
      <FlatList
        style={{maxHeight:Math.min(640,height*.62),flexShrink:1}}
        keyboardShouldPersistTaps="handled"
        data={scores.filter(s=>[getScoreTitle(s),s.title,...getScoreContributors(s)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))}
        keyExtractor={s=>String(s.id)}
        ItemSeparatorComponent={()=> <View style={{height:8}}/>}
        ListEmptyComponent={<Body muted>{scores.length?'No matching local scores.':'No local scores in your library.'}</Body>}
        renderItem={({item:s})=>{
          const existing=s.id==null?undefined:wholeTargets.get(targetKey({musicId:s.id,segmentId:null,partIds:null}));
          const added=existing&&!existing.archived&&(!collection||collection.members.some(m=>m.target_id===existing.id));
          const sectionCount=s.id!=null?(sectionIndex.get(s.id)?.length??0):0;
          return <MusicItemCard item={s} pickerAction={{
            label:added?(collection?'Whole score added':'Open whole score'):existing?.archived?'Restore whole score':'Whole score',
            icon:added?'checkmark-circle-outline':existing?.archived?'refresh-circle-outline':'add-circle-outline',
            accessibilityLabel:added?(collection?'Already in repertoire':'Open practice profile'):existing?.archived?'Restore to repertoire':'Add to repertoire',
            onPress:()=>add(s),disabled:action.busy||s.id==null||!!(collection&&added),
            secondary:{label:'Excerpt',icon:'copy-outline',accessibilityLabel:'Create excerpt from',onPress:()=>chooseExcerpt(s),disabled:action.busy||s.id==null},
            tertiary:sectionCount>0?{label:'Sections ('+sectionCount+')',icon:'list-outline',accessibilityLabel:'Choose named section from',onPress:()=>chooseSections(s),disabled:action.busy}:undefined,
          }}/>;
        }}
      />
      </>}
    </Sheet>}
    {planOpen&&plan&&<Sheet title={plan.mode??"Today's practice session"} onClose={()=>setPlanOpen(false)}><PracticeFormScroll style={{maxHeight:480,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:16}}>
      <Card>{planGroup&&<Heading>{planGroup.name}</Heading>}<Body muted>{planCompleted} of {plan.items.length} activities completed</Body><Heading>{practiceTime(planActual)} / {planMinutes} min</Heading><Bar fraction={planMinutes?planActual/(planMinutes*60):0}/></Card>
      {planRemaining>=0&&<Button label="Start next activity" selected disabled={action.busy||!!pending&&pending.id!==plan.items[planRemaining].sessionId} onPress={()=>startPlanned(planRemaining)}/>}
      {plan.items.map((item,i)=>{const t=targetById.get(item.targetId),completed=!!planLog(item),inProgress=!!pending&&pending.id===item.sessionId;return <View key={item.targetId+":"+i} style={{gap:6,paddingBottom:12,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}><View style={styles.line}><Ionicons name={completed?'checkmark-circle':item.skipped?'remove-circle-outline':'ellipse-outline'} size={23} color={completed?colors.accent:colors.secondaryText}/><View style={{flex:1}}><Text style={{color:colors.text,fontSize:16,fontWeight:'700'}}>{item.entryLabel??t?.title??'Unavailable score'}</Text><Body muted>{item.entryLabel&&t?.title? t.title+' · ':''}{t?.label??'Removed target'}{completed?' · Completed':item.skipped?' · Skipped':inProgress?' · In progress':''}</Body></View>{!completed&&!item.skipped&&<IconAction icon="play-circle" label="Start planned target" disabled={!t||!!t.archived||action.busy||!!pending&&!inProgress} onPress={()=>startPlanned(i)}/>}</View>
      <View style={styles.line}><View style={{flex:1}}><Field label="Planned minutes" number value={item.minutes} onChange={minutes=>editPlan(i,{minutes})}/></View><IconAction icon="chevron-up" label="Move up" disabled={i===0} onPress={()=>movePlan(i,-1)}/><IconAction icon="chevron-down" label="Move down" disabled={i===plan.items.length-1} onPress={()=>movePlan(i,1)}/>{!completed&&!inProgress&&<IconAction icon="trash-outline" label="Remove activity" onPress={()=>setPlan(old=>old?{...old,items:old.items.filter((_,j)=>j!==i)}:old)}/>}</View>
      {!completed&&!inProgress&&<TouchableOpacity onPress={()=>{const next={...plan,items:plan.items.map((v,j)=>j===i?{...v,skipped:!v.skipped}:v)};void action.run(()=>persistPlan(next));}}><Text style={{color:colors.accent,paddingVertical:6}}>{item.skipped?'Restore activity':'Skip activity'}</Text></TouchableOpacity>}</View>;})}
      {planAvailable.filter(t=>!plan.items.some(i=>i.targetId===t.id)).length>0&&<><Heading>Add activity</Heading>{planAvailable.filter(t=>!plan.items.some(i=>i.targetId===t.id)).map(t=><TouchableOpacity key={t.id} style={[styles.line,{paddingVertical:8}]} onPress={()=>setPlan(old=>old?{...old,items:[...old.items,{targetId:t.id,minutes:String(planGroup?Math.max(1,Math.ceil(planGroup.planned_minutes/Math.max(1,planAvailable.length))):10)}]}:old)}><View style={{flex:1}}><Body>{t.title}</Body><Body muted>{t.label}</Body></View><Ionicons name="add-circle-outline" size={23} color={colors.accent}/></TouchableOpacity>)}</>}
      {plan.items.length>0&&<Card><Heading>Save as reusable routine</Heading><Field label="Routine name" value={routineName} onChange={setRoutineName} placeholder="e.g. Saturday organ practice"/><Button label="Save routine" disabled={action.busy||!routineName.trim()} onPress={()=>void action.run(async()=>{await routinesRepo.createRoutine(routineName,plan.items.map(i=>({target_id:i.targetId,minutes:Number(i.minutes),entry_label:i.entryLabel??null})));setRoutineName('');setRoutines(await routinesRepo.listRoutines());AppAlert.alert('Routine saved','You can start another run from Practice routines.');})}/></Card>}
      <Button label="Save session plan" selected disabled={action.busy} onPress={()=>void action.run(async()=>{await persistPlan(plan);setPlanOpen(false);})}/>
    </PracticeFormScroll></Sheet>}
  </Page>;
}
type ProfileProps=NativeStackScreenProps<RootStackParamList,'PracticeProfile'>;
export function PracticeProfileScreen({route,navigation}:ProfileProps){
  const [siblings,setSiblings]=useState<Target[]>([]),[showAdd,setShowAdd]=useState(false);
  const [scoreItem,setScoreItem]=useState<MusicItemWithAllData|null>(null);
  const [contexts,setContexts]=useState<RepertoireData[]>([]),[profileEvents,setProfileEvents]=useState<MusicEvent[]>([]),[profileLogs,setProfileLogs]=useState<Session[]>([]);
  const [t,setT]=useState<Target|null>(null),[fields,setFields]=useState<ProfileFields>(practice.defaultProfile);
  const [tempo,setTempo]=useState(''),[deadline,setDeadline]=useState(''),[override,setOverride]=useState('');
  const [label,setLabel]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[part,setPart]=useState(0);
  const [loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null);const action=useAction();
  const load=useCallback(async()=>{const next=await practice.getTarget(route.params.targetId);if(!next)throw new Error('Target no longer exists.');
    const db=await openDatabase();
    const [base,metadata,groups,allTargets,eventRows,historyRows]=await Promise.all([
      db.getFirstAsync<MusicItem>('SELECT * FROM music WHERE id = ?', [next.music_id]),
      getMusicWithMetadata(next.music_id),reps.listRepertoires(),practice.listTargets(),eventsRepo.listEvents(),practice.history(),
    ]);
    setScoreItem(base?{...base,metadata,setlists:[]}:null);
    setProfileEvents(eventRows);setProfileLogs(historyRows.filter(s=>s.target_id===next.id));setContexts(groups);setSiblings(allTargets.filter(v=>v.music_id===next.music_id));setT(next);setFields(next);setTempo(next.target_tempo?.toString()??'');setDeadline(next.deadline_on??'');setOverride(next.override_on??'');setError(null);},[route.params.targetId]);
  useFocusEffect(useCallback(()=>{setLoading(true);void load().catch(e=>setError(errorMessage(e))).finally(()=>setLoading(false));},[load]));
  function update<K extends keyof ProfileFields>(key:K,value:ProfileFields[K]){setFields(f=>({...f,[key]:value}));}
  const save=async()=>{if(!t)return;await practice.saveProfile(t.id,{...fields,target_tempo:tempo.trim()?Number(tempo):null,deadline_on:deadline.trim()||null,override_on:override.trim()||null});await load();};
  if(loading||!t)return <Page>{loading?<ActivityIndicator/>:<Body>{error??'Target unavailable.'}</Body>}</Page>;
  const p=practice.planning(reps.contextualTarget(t,contexts,practice.localToday(),profileEvents));
  return <Page>{scoreItem?<MusicItemCard item={scoreItem} practiceHeader displayPageCount={scoreItem.metadata?.page_count||null}/>:<><Heading>{t.title}</Heading>{!!t.composer&&<Body muted>{t.composer}</Body>}</>}
    <Card><Heading>Practice targets</Heading>
      {!partitionScoreTargets(siblings).whole.length&&<Button label="+ Add whole score" disabled={action.busy} onPress={()=>void action.run(async()=>{
        const score=(await practice.listScores()).find(s=>s.id===t.music_id);if(!score)throw new Error('Score unavailable.');
        const target=await practice.createTarget(score,'Whole score',null,null,null);navigation.push('PracticeProfile',{targetId:target.id});
      })}/>}
      <ScoreTargetRows targets={siblings} showEmpty renderTarget={v=><TargetRow key={v.id} target={reps.contextualTarget(v,contexts,practice.localToday(),profileEvents)} current={v.id===t.id} onOpen={()=>{if(v.id!==t.id)navigation.push('PracticeProfile',{targetId:v.id});}} onStart={()=>void action.run(async()=>{if(v.id===t.id)await save();openReader(navigation,v,await practice.startSession(v));})} busy={action.busy}/>}/>
      <Button label="+ Add sub-target" onPress={()=>{setLabel('');setFrom('');setTo('');setPart(0);setShowAdd(true);}}/>
    </Card>
    <Heading>{t.label} · profile</Heading><Body muted>{profileScheduleLabel(t.last_reviewed_on,t.retention_interval_days,dayLabel(p.dueOn),p.isDue)}</Body>
    <Card><Heading>Learning</Heading><Body>Learning phase</Body><Options values={PHASES} value={fields.phase} onChange={v=>update('phase',v)} label={phaseName} tone={phaseTone}/><Body muted>{PHASE_DESCRIPTIONS[fields.phase]}</Body>
      <Body>Difficulty</Body><Options<Rating|null> values={[null,1,2,3,4,5]} value={fields.difficulty} onChange={v=>update('difficulty',v)} label={v=>DIFFICULTY[v??0]} tone={difficultyTone}/>
      <Body>Proficiency (self-assessed)</Body><Options<Rating|null> values={[null,1,2,3,4,5]} value={fields.proficiency} onChange={v=>update('proficiency',v)} label={v=>PROFICIENCY[v??0]} tone={proficiencyTone}/>
    </Card><Card><Heading>Scheduling</Heading><Body>Priority</Body><Options<Priority> values={PRIORITIES} value={fields.priority} onChange={v=>update('priority',v)} label={priorityLabel} tone={priorityTone}/>
      <DateField label="Override next practice date" value={override} onChange={setOverride}/>
    </Card><Card><Heading>Performance</Heading>
      <DateField label="Performance deadline" value={deadline} onChange={setDeadline}/>
      <Field label="Target tempo (BPM)" value={tempo} onChange={setTempo} number placeholder="Optional"/>
    </Card><Button label="Save profile" selected disabled={action.busy} onPress={()=>void action.run(async()=>{await save();AppAlert.alert('Saved','Practice profile updated.');})}/>
      {!t.archived&&<Button label="Practise this target" disabled={action.busy} onPress={()=>void action.run(async()=>{await save();openReader(navigation,t,await practice.startSession(t));})}/>}
      <Button label={t.archived?'Restore to repertoire':'Archive target'} disabled={action.busy} onPress={()=>void action.run(async()=>{await practice.archiveTarget(t.id,!t.archived);await load();})}/>
    <Card><Heading>Target history</Heading><Body muted>{practiceTime(profileLogs.reduce((n,s)=>n+s.active_seconds,0))} · {plural(profileLogs.length,'review')}</Body>{profileLogs.filter(s=>s.achieved_tempo!==null).length>0&&<Body>Last recorded tempo: {profileLogs.find(s=>s.achieved_tempo!==null)?.achieved_tempo} BPM</Body>}{profileLogs.slice(0,8).map(s=><View key={s.id}><Body>{dayLabel(practice.localToday(new Date(s.completed_at!)))} · {practiceTime(s.active_seconds)}{s.achieved_tempo?' · '+s.achieved_tempo+' BPM':''}</Body><Body muted>{s.outcome?OUTCOME_LABELS[s.outcome]:''}</Body>{!!s.notes&&<Body>{s.notes}</Body>}</View>)}{!profileLogs.length&&<Body muted>No completed reviews for this target.</Body>}</Card>
    {showAdd&&<Sheet title="Add sub-target" onClose={()=>setShowAdd(false)}><PracticeFormScroll style={{maxHeight:480,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:16}}><Body muted>Choose a passage range, specific parts, or both. Leave pages blank to practise selected parts throughout the score.</Body>
      <Field label="Sub-target name" value={label} onChange={setLabel} placeholder="e.g. Fugue exposition"/>
      <View style={styles.row}><View style={{flex:1,minWidth:120}}><Field label="Start page" value={from} onChange={setFrom} number/></View><View style={{flex:1,minWidth:120}}><Field label="End page" value={to} onChange={setTo} number/></View></View>
      <Body>Parts</Body><View style={styles.row}>{PARTS.map((p,i)=><Button key={p.label} label={p.label} selected={part===i} onPress={()=>setPart(i)}/>)}</View>
      <Button label="Create sub-target" selected disabled={action.busy} onPress={()=>void action.run(async()=>{
        const score=(await practice.listScores()).find(s=>s.id===t.music_id);if(!score)throw new Error('Score unavailable.');
        const a=from.trim()?Number(from):null,b=to.trim()?Number(to):null;
        if(a===null&&b===null&&PARTS[part].ids===null)throw new Error('Choose a passage or specific parts for a sub-target.');
        const pages=a!==null||b!==null?await AriaScorePdfRenderer.getPageCount(score.uri):undefined;
        const defaultLabel=[a!==null&&b!==null?(a===b?`Page ${a}`:`Pages ${a}–${b}`):null,PARTS[part].ids?PARTS[part].label:null].filter(Boolean).join(' · ');
        const target=await practice.createTarget(score,label.trim()||defaultLabel,a,b,PARTS[part].ids,pages);
        setShowAdd(false);navigation.push('PracticeProfile',{targetId:target.id});
      })}/></PracticeFormScroll></Sheet>}
  </Page>;
}
type ReviewProps=NativeStackScreenProps<RootStackParamList,'PracticeReview'>;
export function PracticeReviewScreen({route,navigation}:ReviewProps){
  const {colors}=useAppTheme();
  const [session,setSession]=useState<Session|null>(null),[target,setTarget]=useState<Target|null>(null),[outcome,setOutcome]=useState<ReviewOutcome|null>(null),[notes,setNotes]=useState(''),[tempo,setTempo]=useState(''),[loading,setLoading]=useState(true),[override,setOverride]=useState('');
  const action=useAction();
  const [scheme,setScheme]=useState<ReviewScheme|undefined>(undefined);
  useFocusEffect(useCallback(()=>{let alive=true;void (async()=>{const pref=await loadPracticePreferences();const s=await practice.getSession(route.params.sessionId);const t=s?.target_id?await practice.getTarget(s.target_id):null;const contextual=t?reps.contextualTarget(t,await reps.listRepertoires(),practice.localToday(),await eventsRepo.listEvents()):null;if(alive){setSession(s);setTarget(contextual);setScheme(pref.method==='custom'?pref.scheme:undefined);}})().catch(failure).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[route.params.sessionId]));
  if(loading||!session||session.status!=='review')return <Page>{loading?<ActivityIndicator/>:<Body>No session awaiting review.</Body>}</Page>;
  const today=practice.localToday();
  let preview:ReturnType<typeof planReview>|null=null;
  try{if(target&&outcome)preview=planReview({today,state:reviewTarget({today,outcome,state:practice.stateOf(target),scheme}),priority:target.priority,deadlineOn:target.deadline_on,overrideOn:override||null});}catch{/* Save reports invalid imported dates instead of crashing this screen. */}
  const next=async()=>{if(route.params.nextTargetId){try{const t=await practice.getTarget(route.params.nextTargetId);if(t&&!t.archived){const id=await practice.startSession(t);navigation.replace('Reader',{uri:t.uri,musicId:t.music_id,origin:'library',startPage:t.start_page??1,practiceSessionId:id});return;}}catch(e){failure(e);}}navigation.goBack();};
  return <Page><Heading>{session.score_title}</Heading><Body>{session.target_label}</Body><Body muted>Session duration · {duration(session.active_seconds)} active practice</Body>
    <Card><Heading>How did the practice go?</Heading>{OUTCOMES.map(v=><TouchableOpacity key={v} accessibilityRole="radio" accessibilityState={{checked:outcome===v}} onPress={()=>setOutcome(v)} style={[styles.line,{minHeight:48}]}><Ionicons name={outcome===v?'radio-button-on':'radio-button-off'} size={24} color={outcome===v?colors.accent:colors.secondaryText}/><Text style={{flex:1,color:colors.text,fontSize:16}}>{OUTCOME_LABELS[v]}</Text></TouchableOpacity>)}</Card>
    {preview&&<Card><Body muted>{override?'Selected next practice':'Suggested next practice'}</Body><Heading>{preview.isDue?(preview.dueOn===today?'Today':'Past due'):`In ${daysBetween(today,preview.dueOn)} days`}</Heading><Body>{dayLabel(preview.dueOn)}</Body><DateField label="Override next date" value={override} onChange={setOverride}/></Card>}
    <Card><Field label="Achieved tempo (BPM)" value={tempo} onChange={setTempo} number placeholder="Optional"/>
      <Field label="Practice notes" value={notes} onChange={setNotes} multiline placeholder="What improved? What needs attention?"/></Card>
      <Button label={route.params.nextTargetId?'Save review and switch':'Save review'} selected disabled={!outcome||action.busy} onPress={()=>void action.run(async()=>{if(!outcome)return;await practice.completeSession(session.id,outcome,notes,tempo.trim()?Number(tempo):null,undefined,override||null,scheme);await next();})}/>
      <Button label="Discard session" disabled={action.busy} onPress={()=>AppAlert.alert('Discard practice?','No review will be recorded.',[{text:'Cancel',style:'cancel'},{text:'Discard',style:'destructive',onPress:()=>void action.run(async()=>{await practice.discardSession(session.id);await next();})}])}/>
  </Page>;
}
const styles=StyleSheet.create({card:{borderWidth:1,borderRadius:14,padding:16,gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'},line:{flexDirection:'row',gap:8,alignItems:'center'},repertoireLine:{flexDirection:'row',gap:16,alignItems:'center'}});
