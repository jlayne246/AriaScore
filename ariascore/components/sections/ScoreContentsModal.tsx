import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../utils/theme/useAppTheme';

import { loadSections, saveSections } from '../../src/services/sections/repository';
import { orderedSections, removeSection, sectionPages } from '../../src/services/sections/model';
import type { ScoreSection } from '../../src/services/sections/model';

type Draft = Omit<ScoreSection,'startPage'|'endPage'> & { startPage: string; endPage: string };
type Props = { visible: boolean; musicId: number; pageCount: number; onClose: () => void; onSelect?: (page: number) => void; minimumPage?: number; maximumPage?: number };

export default function ScoreContentsModal({visible,musicId,pageCount,onClose,onSelect,minimumPage=1,maximumPage=pageCount}: Props) {
  const {colors}=useAppTheme();
  const insets=useSafeAreaInsets();
  const [sections,setSections]=useState<ScoreSection[]>([]);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [formError,setFormError]=useState('');
  const [deleteId,setDeleteId]=useState<string|null>(null);
  const editing=!onSelect;
  useEffect(()=>{
    if (!visible) return;
    let active=true;
    setSections([]);setDraft(null);setError('');setFormError('');setDeleteId(null);setLoading(true);
    loadSections(musicId).then(s=>{if(active)setSections(s);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Unable to load contents.');}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[visible,musicId]);
  const rows=orderedSections(sections);
  const field=(label:string,key:'title'|'startPage'|'endPage'|'composer'|'keySignature'|'timeSignature',numeric=false)=>(
    <View style={{gap:5}}>
      <Text style={{color:colors.text,fontWeight:'600'}}>{label}</Text>
      <TextInput accessibilityLabel={label} value={draft?.[key]??''} onChangeText={v=>setDraft(d=>d?{...d,[key]:v}:d)} keyboardType={numeric?'number-pad':'default'} style={{borderColor:colors.border,borderWidth:1,borderRadius:9,padding:12,color:colors.text,backgroundColor:colors.surface}} placeholderTextColor={colors.secondaryText}/>
    </View>
  );
  const button=(label:string,action:()=>void,disabled=false)=>(
    <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={action} style={{padding:12,alignItems:'center',borderWidth:1,borderColor:colors.border,borderRadius:9,opacity:disabled ? .45 : 1}}>
      <Text style={{color:colors.accent,fontWeight:'600'}}>{label}</Text>
    </TouchableOpacity>
  );
  const persist=async(next:ScoreSection[])=>{
    setBusy(true);setFormError('');
    try {await saveSections(musicId,next,pageCount);setSections(next);setDraft(null);setDeleteId(null);}
    catch(e){setFormError(e instanceof Error?e.message:'Unable to save contents. Please try again.');}
    finally{setBusy(false);}
  };
  const commit=()=>{
    if(!draft)return;
    if(!/^\d+$/.test(draft.startPage.trim()) || (draft.endPage.trim()&&!/^\d+$/.test(draft.endPage.trim()))) {setFormError('Use whole PDF page numbers.');return;}
    const next:ScoreSection={...draft,title:draft.title.trim(),startPage:Number(draft.startPage),endPage:Number(draft.endPage.trim()||draft.startPage),composer:draft.composer?.trim(),keySignature:draft.keySignature?.trim(),timeSignature:draft.timeSignature?.trim()};
    void persist(sections.some(s=>s.id===next.id)?sections.map(s=>s.id===next.id?next:s):[...sections,next]);
  };
  const openNew=()=>{setFormError('');setDeleteId(null);setDraft({id:randomUUID(),parentId:null,title:'',startPage:'',endPage:''});};
  const openEdit=(s:ScoreSection)=>{setFormError('');setDeleteId(null);setDraft({...s,startPage:String(s.startPage),endPage:String(s.endPage)});};
  const validParent=(s:ScoreSection)=>{let candidate:ScoreSection|undefined=s;while(candidate){if(candidate.id===draft?.id)return false;const parentId:string|null=candidate.parentId;candidate=sections.find(item=>item.id===parentId);}return true;};
  return <Modal visible={visible} animationType="slide" onRequestClose={()=>{if(!busy)onClose();}}>
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:colors.surface,paddingTop:insets.top,paddingBottom:insets.bottom}}>
      <View style={{flexDirection:'row',alignItems:'center',padding:16,borderBottomWidth:1,borderColor:colors.separator,gap:12}}>
        <Text style={{flex:1,fontSize:20,fontWeight:'700',color:colors.text}}>{draft?(sections.some(s=>s.id===draft.id)?'Edit section':'Add section'):'Contents'}</Text>
        <TouchableOpacity accessibilityLabel="Close contents" disabled={busy} onPress={onClose}><Ionicons name="close" size={26} color={colors.text}/></TouchableOpacity>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:12,width:'100%',maxWidth:720,alignSelf:'center'}}>
        {!!formError&&<Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{formError}</Text>}
        {loading?<ActivityIndicator color={colors.accent}/>:error?<Text style={{color:colors.text}}>{error}</Text>:draft?<>
          {field('Section title','title')}
          <Text style={{color:colors.secondaryText}}>Use PDF page numbers (1–{pageCount}). Leave the end blank for one page.</Text>
          <View style={{flexDirection:'row',gap:12}}><View style={{flex:1}}>{field('Start page','startPage',true)}</View><View style={{flex:1}}>{field('End page','endPage',true)}</View></View>
          <Text style={{color:colors.text,fontWeight:'600'}}>Parent section</Text>
          {button(draft.parentId===null?'✓ Top level':'Top level',()=>setDraft(d=>d?{...d,parentId:null}:d),busy)}
          {rows.filter(({section})=>validParent(section)).map(({section,path})=><TouchableOpacity key={section.id} disabled={busy} onPress={()=>setDraft(d=>d?{...d,parentId:section.id}:d)} style={{padding:10,backgroundColor:draft.parentId===section.id?colors.selectedBackground:colors.surface,borderRadius:8,borderWidth:1,borderColor:colors.border}}><Text style={{color:colors.text}}>{draft.parentId===section.id?'✓ ':''}{path}</Text></TouchableOpacity>)}
          <Text style={{color:colors.secondaryText}}>Optional section-specific metadata. The overall score information remains unchanged.</Text>
          {field('Composer','composer')}{field('Key signature','keySignature')}{field('Time signature','timeSignature')}
          {button(busy?'Saving…':'Save section',commit,busy||!draft.title.trim()||!draft.startPage.trim())}
          {button('Cancel',()=>{setFormError('');setDraft(null);},busy)}
        </>:<>
          {editing&&<Text style={{color:colors.secondaryText}}>Name movements, works or passages to build your own table of contents. Sections may share pages. Bookmarks remain separate.</Text>}
          {editing&&button('Add section',openNew,busy||pageCount<1)}
          {rows.length===0&&<Text style={{color:colors.secondaryText}}>{editing?'No sections yet.':'No contents yet. Add sections in the score’s metadata.'}</Text>}
          {deleteId&&<View style={{padding:12,borderWidth:1,borderColor:colors.border,borderRadius:10,gap:8}}><Text style={{color:colors.text,fontWeight:'600'}}>Delete {sections.find(s=>s.id===deleteId)?.title}?</Text><Text style={{color:colors.secondaryText}}>Subsections will be retained. Existing practice targets and setlist excerpts will not change.</Text>{button('Delete section',()=>void persist(removeSection(sections,deleteId)),busy)}{button('Cancel',()=>setDeleteId(null),busy)}</View>}
          {rows.map(({section,depth})=>{
            const enabled=editing||section.startPage<=maximumPage&&section.endPage>=minimumPage;
            return <View key={section.id} style={{marginLeft:Math.min(depth,5)*14,borderLeftWidth:depth?2:0,borderLeftColor:colors.separator,paddingLeft:depth?9:0,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1,borderBottomColor:colors.separator,paddingVertical:8,opacity:enabled?1:.4}}>
              <TouchableOpacity accessibilityRole="button" disabled={!enabled||busy} onPress={()=>editing?openEdit(section):onSelect?.(Math.max(section.startPage,minimumPage))} style={{flex:1,paddingVertical:8}}>
                <Text style={{color:colors.text,fontWeight:'600',fontSize:16}}>{section.title}</Text>
                <Text style={{color:colors.secondaryText}}>{[sectionPages(section),section.composer,section.keySignature,section.timeSignature].filter(Boolean).join(' · ')}</Text>
              </TouchableOpacity>
              {editing?<TouchableOpacity accessibilityLabel={'Delete '+section.title} disabled={busy} onPress={()=>{setDeleteId(section.id);setFormError('');}}><Ionicons name="trash-outline" size={22} color={colors.secondaryText}/></TouchableOpacity>:<Ionicons name="chevron-forward" size={20} color={colors.secondaryText}/>}
            </View>;
          })}
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>;
}
