import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../utils/theme/useAppTheme';
import { AppAlert } from '../utils/appAlert';
import type { RootStackParamList } from '../types';
import AriaScorePdfRenderer from '../native/AriaScorePdfRenderer';
import * as practice from '../src/services/practice/repository';
import type { ProfileFields, Score, Session, Target } from '../src/services/practice/repository';
import type { Phase, Priority, Rating, ReviewOutcome } from '../src/services/practice/types';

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
  return <ScrollView style={{flex:1,backgroundColor:colors.pageBackground}} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{padding:16,paddingBottom:insets.bottom+28,gap:12,width:'100%',maxWidth:880,alignSelf:'center'}}>{children}</ScrollView>;
}
function Card({children}:{children:React.ReactNode}) {
  const {colors}=useAppTheme();
  return <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.separator}]}>{children}</View>;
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
function Field({label,value,onChange,number=false,placeholder,multiline=false}:{label:string;value:string;onChange:(s:string)=>void;number?:boolean;placeholder?:string;multiline?:boolean}){
  const {colors}=useAppTheme();
  return <View style={{gap:5}}><Body>{label}</Body><TextInput accessibilityLabel={label} value={value} onChangeText={onChange}
    placeholder={placeholder} placeholderTextColor={colors.tertiaryText} keyboardType={number?'number-pad':'default'} multiline={multiline} autoCapitalize="none"
    style={{color:colors.text,backgroundColor:colors.pageBackground,borderColor:colors.border,borderWidth:1,borderRadius:10,padding:12,minHeight:44}}/></View>;
}
function Options<T extends string|number|null>({values,value,onChange,label}:{values:T[];value:T;onChange:(v:T)=>void;label?:(v:T)=>string}){
  return <View style={styles.row}>{values.map(v=><Button key={String(v)} label={label?label(v):String(v)} selected={value===v} onPress={()=>onChange(v)}/>)}</View>;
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

function TargetCard({target:t,onOpen,onStart,busy}:{target:Target;onOpen:()=>void;onStart:()=>void;busy:boolean}){
  const {colors}=useAppTheme();const p=practice.planning(t);
  const parts=JSON.parse(t.parts_json) as string[]|null;
  return <Card><TouchableOpacity accessibilityRole="button" onPress={onOpen} style={{gap:4}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:8}}><Text style={{fontSize:17,fontWeight:'700',color:colors.text,flex:1}}>{t.title}</Text><Ionicons name="chevron-forward" size={20} color={colors.secondaryText}/></View>
    <Body>{t.label}{t.start_page!==null?` · pp. ${t.start_page}–${t.end_page}`:''}{parts?` · ${parts.join(' + ').replace(/-/g,' ')}`:''}</Body>
    <Body muted>{phaseName(t.phase)} · {t.archived?'Archived':p.isDue?'Due now':`Next ${p.dueOn}`}{p.reason==='performance-deadline'?' · Performance deadline':''}{t.target_tempo?` · ${t.target_tempo} BPM`:''}</Body>
    </TouchableOpacity>{!t.archived&&<Button label="Practise" onPress={onStart} disabled={busy}/>}</Card>;
}
export function PracticeScreen(){
  const navigation=useNavigation<Nav>(); const {colors}=useAppTheme();
  const [tab,setTab]=useState<'Today'|'Repertoire'|'History'>('Today');
  const [targets,setTargets]=useState<Target[]>([]),[scores,setScores]=useState<Score[]>([]),[logs,setLogs]=useState<Session[]>([]);
  const [pending,setPending]=useState<Session|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null);
  const [adding,setAdding]=useState(false),[search,setSearch]=useState('');
  const action=useAction();
  const refresh=useCallback(async()=>{
    const [t,s,h,p]=await Promise.all([practice.listTargets(),practice.listScores(),practice.history(),practice.pendingSession()]);
    setTargets(t);setScores(s);setLogs(h);setPending(p);setError(null);
  },[]);
  useFocusEffect(useCallback(()=>{let alive=true;setLoading(true);void refresh().catch(e=>{if(alive)setError(errorMessage(e));}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[refresh]));
  const active=targets.filter(t=>!t.archived);
  const due=active.filter(t=>practice.planning(t).isDue).sort((a,b)=>{
    const rank={high:2,normal:1,low:0};
    return rank[b.priority]-rank[a.priority]||practice.planning(b).overdueDays-practice.planning(a).overdueDays;
  });
  const start=(t:Target)=>void action.run(async()=>{if(pending){await resume(navigation,pending);return;}openReader(navigation,t,await practice.startSession(t));});
  const add=(s:Score)=>void action.run(async()=>{
    const t=await practice.createTarget(s,'Whole score',null,null,null);setAdding(false);navigation.navigate('PracticeProfile',{targetId:t.id});
  });
  const today=practice.localToday();
  const seconds=logs.filter(s=>s.completed_at&&practice.localToday(new Date(s.completed_at))===today).reduce((n,s)=>n+s.active_seconds,0);
  return <Page>
    <Options<'Today'|'Repertoire'|'History'> values={['Today','Repertoire','History']} value={tab} onChange={setTab}/>
    {loading?<ActivityIndicator color={colors.accent}/>:error?<Card><Body>{error}</Body><Button label="Retry" onPress={()=>void action.run(refresh)}/></Card>:<>
    {pending&&<Card><Heading>Continue practice</Heading><Body>{pending.score_title} · {pending.target_label}</Body><Body muted>{duration(pending.active_seconds)} recorded · {pending.status==='review'?'Awaiting review':'Paused or interrupted'}</Body>
      <View style={styles.row}><Button label={pending.status==='review'?'Complete review':'Resume'} selected disabled={action.busy} onPress={()=>void action.run(()=>resume(navigation,pending))}/>
      <Button label="Discard" disabled={action.busy} onPress={()=>AppAlert.alert('Discard practice?','This session will not change your review schedule.',[{text:'Cancel',style:'cancel'},{text:'Discard',style:'destructive',onPress:()=>void action.run(async()=>{await practice.discardSession(pending.id);await refresh();})}])}/></View></Card>}
    {tab==='Today'&&<>
      <View style={styles.row}><View style={{flex:1}}><Card><Body muted>Due targets</Body><Heading>{due.length}</Heading></Card></View><View style={{flex:1}}><Card><Body muted>Practised today</Body><Heading>{Math.floor(seconds/60)} min</Heading></Card></View></View>
      <Heading>Today's practice</Heading>
      {due.length===0?<Card><Body muted>{active.length?'You’re up to date. Practise any score from Repertoire.':'Add a score to your practice repertoire to get started.'}</Body><Button label="Open repertoire" onPress={()=>setTab('Repertoire')}/></Card>:due.map(t=><TargetCard key={t.id} target={t} onOpen={()=>navigation.navigate('PracticeProfile',{targetId:t.id})} onStart={()=>start(t)} busy={action.busy||!!pending}/>)}
    </>}
    {tab==='Repertoire'&&<>
      <View style={styles.row}><Button label={adding?'Close library picker':'Add from library'} selected onPress={()=>setAdding(!adding)}/></View>
      {adding&&<Card><Field label="Find a local score" value={search} onChange={setSearch}/>{scores.filter(s=>(s.title+' '+(s.composer??'')).toLowerCase().includes(search.toLowerCase())).slice(0,60).map(s=><TouchableOpacity key={s.id} accessibilityRole="button" disabled={action.busy} onPress={()=>add(s)} style={{paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:colors.separator}}><Body>{s.title}</Body>{s.composer&&<Body muted>{s.composer}</Body>}</TouchableOpacity>)}{!scores.length&&<Body muted>Import or download a score into your local library first.</Body>}</Card>}
      <Heading>Active repertoire</Heading>
      {active.length?active.map(t=><TargetCard key={t.id} target={t} onOpen={()=>navigation.navigate('PracticeProfile',{targetId:t.id})} onStart={()=>start(t)} busy={action.busy||!!pending}/>):<Body muted>No active practice targets.</Body>}
      {targets.some(t=>t.archived)&&<><Heading>Archived</Heading>{targets.filter(t=>t.archived).map(t=><TargetCard key={t.id} target={t} onOpen={()=>navigation.navigate('PracticeProfile',{targetId:t.id})} onStart={()=>{}} busy/>)}</>}
    </>}
    {tab==='History'&&<><Heading>Completed practice</Heading>{logs.length?logs.map(s=><Card key={s.id}><Heading>{s.score_title}</Heading><Body>{s.target_label} · {duration(s.active_seconds)} · {s.outcome}</Body><Body muted>{s.completed_at?new Date(s.completed_at).toLocaleString():''}{s.achieved_tempo?` · ${s.achieved_tempo} BPM`:''}</Body>{!!s.notes&&<Body>{s.notes}</Body>}</Card>):<Card><Body muted>No completed sessions yet.</Body></Card>}</>}
    </>}
  </Page>;
}
type ProfileProps=NativeStackScreenProps<RootStackParamList,'PracticeProfile'>;
export function PracticeProfileScreen({route,navigation}:ProfileProps){
  const [t,setT]=useState<Target|null>(null),[fields,setFields]=useState<ProfileFields>(practice.defaultProfile);
  const [tempo,setTempo]=useState(''),[deadline,setDeadline]=useState(''),[override,setOverride]=useState('');
  const [label,setLabel]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[part,setPart]=useState(0);
  const [loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null);const action=useAction();
  const load=useCallback(async()=>{const next=await practice.getTarget(route.params.targetId);if(!next)throw new Error('Target no longer exists.');
    setT(next);setFields(next);setTempo(next.target_tempo?.toString()??'');setDeadline(next.deadline_on??'');setOverride(next.override_on??'');setError(null);},[route.params.targetId]);
  useFocusEffect(useCallback(()=>{setLoading(true);void load().catch(e=>setError(errorMessage(e))).finally(()=>setLoading(false));},[load]));
  function update<K extends keyof ProfileFields>(key:K,value:ProfileFields[K]){setFields(f=>({...f,[key]:value}));}
  const save=async()=>{if(!t)return;await practice.saveProfile(t.id,{...fields,target_tempo:tempo.trim()?Number(tempo):null,deadline_on:deadline.trim()||null,override_on:override.trim()||null});await load();};
  if(loading||!t)return <Page>{loading?<ActivityIndicator/>:<Body>{error??'Target unavailable.'}</Body>}</Page>;
  const p=practice.planning(t);
  return <Page><Heading>{t.title}</Heading><Body>{t.label}</Body><Body muted>{p.isDue?'Due now':`Next review: ${p.dueOn}`} · {t.retention_interval_days??'—'} day interval</Body>
    <Card><Heading>Learning profile</Heading><Body>Learning phase</Body><Options values={PHASES} value={fields.phase} onChange={v=>update('phase',v)} label={phaseName}/>
      <Body>Difficulty · 1 easy, 5 difficult</Body><Options<Rating|null> values={[null,1,2,3,4,5]} value={fields.difficulty} onChange={v=>update('difficulty',v)} label={v=>v===null?'Unrated':String(v)}/>
      <Body>Proficiency · 1 unfamiliar, 5 mastered</Body><Options<Rating|null> values={[null,1,2,3,4,5]} value={fields.proficiency} onChange={v=>update('proficiency',v)} label={v=>v===null?'Unrated':String(v)}/>
      <Body>Priority</Body><Options<Priority> values={['low','normal','high']} value={fields.priority} onChange={v=>update('priority',v)}/>
      <Field label="Performance deadline" value={deadline} onChange={setDeadline} placeholder="YYYY-MM-DD (optional)"/>
      <Field label="Override next practice date" value={override} onChange={setOverride} placeholder="YYYY-MM-DD (optional)"/>
      <Field label="Target tempo (BPM)" value={tempo} onChange={setTempo} number placeholder="Optional"/>
      <View style={styles.row}><Button label="Save profile" selected disabled={action.busy} onPress={()=>void action.run(async()=>{await save();AppAlert.alert('Saved','Practice profile updated.');})}/>
      {!t.archived&&<Button label="Practise" disabled={action.busy} onPress={()=>void action.run(async()=>{await save();openReader(navigation,t,await practice.startSession(t));})}/>}
      <Button label={t.archived?'Restore to repertoire':'Archive target'} disabled={action.busy} onPress={()=>void action.run(async()=>{await practice.archiveTarget(t.id,!t.archived);await load();})}/></View>
    </Card>
    <Card><Heading>Add another target</Heading><Body muted>Practise a specific passage or part independently. Leave the pages blank for the whole score.</Body>
      <Field label="Target name" value={label} onChange={setLabel} placeholder="e.g. Fugue exposition"/>
      <View style={styles.row}><View style={{flex:1,minWidth:120}}><Field label="Start page" value={from} onChange={setFrom} number/></View><View style={{flex:1,minWidth:120}}><Field label="End page" value={to} onChange={setTo} number/></View></View>
      <Body>Parts</Body><View style={styles.row}>{PARTS.map((p,i)=><Button key={p.label} label={p.label} selected={part===i} onPress={()=>setPart(i)}/>)}</View>
      <Button label="Create practice target" selected disabled={action.busy} onPress={()=>void action.run(async()=>{
        const score=(await practice.listScores()).find(s=>s.id===t.music_id);if(!score)throw new Error('Score unavailable.');
        const a=from.trim()?Number(from):null,b=to.trim()?Number(to):null;
        const pages=a!==null||b!==null?await AriaScorePdfRenderer.getPageCount(score.uri):undefined;
        const target=await practice.createTarget(score,label.trim()||PARTS[part].label,a,b,PARTS[part].ids,pages);
        setLabel('');setFrom('');setTo('');navigation.push('PracticeProfile',{targetId:target.id});
      })}/>
    </Card>
  </Page>;
}
type ReviewProps=NativeStackScreenProps<RootStackParamList,'PracticeReview'>;
export function PracticeReviewScreen({route,navigation}:ReviewProps){
  const [session,setSession]=useState<Session|null>(null),[outcome,setOutcome]=useState<ReviewOutcome|null>(null),[notes,setNotes]=useState(''),[tempo,setTempo]=useState(''),[loading,setLoading]=useState(true);
  const action=useAction();
  useFocusEffect(useCallback(()=>{let alive=true;void practice.getSession(route.params.sessionId).then(s=>{if(alive)setSession(s);}).catch(failure).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;};},[route.params.sessionId]));
  if(loading||!session||session.status!=='review')return <Page>{loading?<ActivityIndicator/>:<Body>No session awaiting review.</Body>}</Page>;
  return <Page><Heading>{session.score_title}</Heading><Body>{session.target_label} · {duration(session.active_seconds)} active practice</Body>
    <Card><Heading>How did it go?</Heading><Options<ReviewOutcome|null> values={OUTCOMES} value={outcome} onChange={setOutcome} label={v=>v? v.charAt(0).toUpperCase()+v.slice(1):''}/>
      <Field label="Achieved tempo (BPM)" value={tempo} onChange={setTempo} number placeholder="Optional"/>
      <Field label="Practice notes" value={notes} onChange={setNotes} multiline placeholder="What improved? What needs attention?"/>
      <Button label="Save review" selected disabled={!outcome||action.busy} onPress={()=>void action.run(async()=>{if(!outcome)return;await practice.completeSession(session.id,outcome,notes,tempo.trim()?Number(tempo):null);const updated=session.target_id?await practice.getTarget(session.target_id):null;navigation.goBack();if(updated)AppAlert.alert('Practice saved',`Next suggested review: ${practice.planning(updated).dueOn}. You can reschedule in the practice profile.`);})}/>
      <Button label="Discard session" disabled={action.busy} onPress={()=>AppAlert.alert('Discard practice?','No review will be recorded.',[{text:'Cancel',style:'cancel'},{text:'Discard',style:'destructive',onPress:()=>void action.run(async()=>{await practice.discardSession(session.id);navigation.goBack();})}])}/>
    </Card>
  </Page>;
}
const styles=StyleSheet.create({card:{borderWidth:1,borderRadius:14,padding:16,gap:10},row:{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'}});
