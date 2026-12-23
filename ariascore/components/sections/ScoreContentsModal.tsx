import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, Keyboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { MenuProvider } from 'react-native-popup-menu';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../utils/theme/useAppTheme';
import SignatureEditor from '../SignatureEditor';
import PdfPageSelectionModal from '../library/PdfPageSelectionModal';
import { loadSections, saveSections } from '../../src/services/sections/repository';
import { orderedSections, removeSection, sectionPages, inheritedSectionMetadata, effectiveSectionMetadata } from '../../src/services/sections/model';
import type { ScoreSection, SectionMetadata } from '../../src/services/sections/model';

type Draft = Omit<ScoreSection,'startPage'|'endPage'> & { startPage: string; endPage: string };
type Props = {
  visible: boolean; musicId: number; pageCount: number; onClose: () => void;
  onSelect?: (page: number) => void; minimumPage?: number; maximumPage?: number;
  pdfUri?: string; scoreTitle?: string; collectionMetadata?: SectionMetadata;
  currentPage?: number; startNew?: boolean;
};

function newDraft(start?:number,parentId:string|null=null):Draft {
  return {id:randomUUID(),parentId,title:'',startPage:start?String(start):'',endPage:''};
}
function draftPages(draft:Draft,pageCount:number):number[] {
  const start=Number(draft.startPage),end=Number(draft.endPage.trim()||draft.startPage);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<start||end>pageCount)return [];
  return Array.from({length:end-start+1},(_,i)=>start+i);
}

export default function ScoreContentsModal({visible,musicId,pageCount,onClose,onSelect,minimumPage=1,maximumPage=pageCount,pdfUri,scoreTitle,collectionMetadata={},currentPage,startNew=false}: Props) {
  const {colors}=useAppTheme();
  const insets=useSafeAreaInsets();
  const [sections,setSections]=useState<ScoreSection[]>([]);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [formError,setFormError]=useState('');
  const [deleteId,setDeleteId]=useState<string|null>(null);
  const [parentOpen,setParentOpen]=useState(false);
  const [parentQuery,setParentQuery]=useState('');
  const [pagePicker,setPagePicker]=useState(false);
  const [notice,setNotice]=useState('');
  const rows=useMemo(()=>orderedSections(sections),[sections]);
  const editingExisting=!!draft&&sections.some(s=>s.id===draft.id);

  useEffect(()=>{
    if (!visible) return;
    let active=true;
    setSections([]);setDraft(null);setError('');setFormError('');setDeleteId(null);setParentOpen(false);setParentQuery('');setPagePicker(false);setNotice('');setLoading(true);
    loadSections(musicId).then(s=>{
      if(active){setSections(s);if(startNew)setDraft(newDraft(currentPage));}
    }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Unable to load contents.');}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
    // currentPage is captured when opening, not while the reader is moving.
  },[visible,musicId,startNew]);

  const inherited=inheritedSectionMetadata(sections,draft?.parentId??null,collectionMetadata);
  const selectedParent=rows.find(r=>r.section.id===draft?.parentId);
  const resetForm=()=>{setFormError('');setDeleteId(null);setParentOpen(false);setParentQuery('');setNotice('');};
  const openNew=()=>{resetForm();setDraft(newDraft(currentPage));};
  const openEdit=(s:ScoreSection)=>{resetForm();setDraft({...s,startPage:String(s.startPage),endPage:String(s.endPage)});};
  const cancelDraft=()=>{resetForm();setDraft(null);Keyboard.dismiss();};
  const close=()=>{if(busy)return;if(draft){cancelDraft();return;}onClose();};
  const field=(label:string,key:'title'|'startPage'|'endPage'|'composer',numeric=false,placeholder?:string)=>(
    <View style={{gap:6}}>
      <Text style={{color:colors.text,fontWeight:'600'}}>{label}</Text>
      <TextInput accessibilityLabel={label} editable={!busy} value={draft?.[key]??''} onChangeText={v=>setDraft(d=>d?{...d,[key]:v}:d)} keyboardType={numeric?'number-pad':'default'} placeholder={placeholder}
        style={{minHeight:48,borderColor:colors.border,borderWidth:1,borderRadius:10,paddingHorizontal:12,paddingVertical:10,color:colors.text,backgroundColor:colors.surface,fontSize:16}} placeholderTextColor={colors.tertiaryText}/>
    </View>
  );
  const action=(label:string,press:()=>void,options:{disabled?:boolean;primary?:boolean;danger?:boolean;icon?:keyof typeof Ionicons.glyphMap}={})=>{
    const {disabled,primary,danger,icon}=options;
    const foreground=primary?colors.onAccent:danger?colors.danger:colors.accent;
    return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={press}
      style={{minHeight:48,paddingHorizontal:15,paddingVertical:11,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8,borderWidth:1,borderColor:primary?colors.accent:colors.border,borderRadius:10,backgroundColor:primary?colors.accent:colors.surface,opacity:disabled ? .45 : 1}}>
      {icon&&<Ionicons name={icon} size={20} color={foreground}/>}<Text style={{color:foreground,fontWeight:'700',fontSize:15}}>{label}</Text>
    </TouchableOpacity>;
  };
  const persist=async(next:ScoreSection[],another?:ScoreSection)=>{
    setBusy(true);setFormError('');Keyboard.dismiss();
    try {
      await saveSections(musicId,next,pageCount);setSections(next);setDeleteId(null);setParentOpen(false);setParentQuery('');
      if(another){
        const parent=next.find(s=>s.id===another.parentId);
        const candidate=another.endPage+1;
        setDraft(newDraft(candidate<=(parent?.endPage??pageCount)?candidate:undefined,another.parentId));
        setNotice('Section saved. Add the next section below.');
      }else{setDraft(null);setNotice('');}
    }catch(e){setFormError(e instanceof Error?e.message:'Unable to save contents. Please try again.');}
    finally{setBusy(false);}
  };
  const commit=(another=false)=>{
    if(!draft||busy)return;
    if(!/^\d+$/.test(draft.startPage.trim())||(draft.endPage.trim()&&!/^\d+$/.test(draft.endPage.trim()))){setFormError('Use whole PDF page numbers.');return;}
    const next:ScoreSection={...draft,title:draft.title.trim(),startPage:Number(draft.startPage),endPage:Number(draft.endPage.trim()||draft.startPage),composer:draft.composer?.trim()||undefined,keySignature:draft.keySignature?.trim()||undefined,timeSignature:draft.timeSignature?.trim()||undefined};
    void persist(editingExisting?sections.map(s=>s.id===next.id?next:s):[...sections,next],another?next:undefined);
  };
  const validParent=(s:ScoreSection)=>{let candidate:ScoreSection|undefined=s;while(candidate){if(candidate.id===draft?.id)return false;const parentId:string|null=candidate.parentId;candidate=sections.find(item=>item.id===parentId);}return true;};
  const chooseParent=(parentId:string|null)=>{setDraft(d=>d?{...d,parentId}:d);setParentOpen(false);setParentQuery('');};
  const blocked=busy||!draft?.title.trim()||!draft?.startPage.trim();
  return <Modal visible={visible} animationType="slide" onRequestClose={close}>
    <MenuProvider>
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:colors.background,paddingTop:insets.top,paddingBottom:insets.bottom}}>
        <View style={{flexDirection:'row',alignItems:'center',paddingHorizontal:16,paddingVertical:12,borderBottomWidth:1,borderColor:colors.separator,gap:12,backgroundColor:colors.surface}}>
          {draft&&<TouchableOpacity accessibilityLabel="Back to contents" disabled={busy} onPress={cancelDraft} style={{padding:5}}><Ionicons name="chevron-back" size={26} color={colors.accent}/></TouchableOpacity>}
          <View style={{flex:1}}><Text style={{fontSize:20,fontWeight:'700',color:colors.text}}>{draft?(editingExisting?'Edit section':'Add section'):'Contents'}</Text>{!!scoreTitle&&<Text numberOfLines={1} style={{fontSize:13,color:colors.secondaryText,marginTop:2}}>{scoreTitle}</Text>}</View>
          <TouchableOpacity accessibilityLabel="Close contents" disabled={busy} onPress={onClose} style={{padding:8}}><Ionicons name="close" size={26} color={colors.text}/></TouchableOpacity>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:16,width:'100%',maxWidth:800,alignSelf:'center',paddingBottom:32}}>
          {!!formError&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger,backgroundColor:colors.dangerBackground,padding:12,borderRadius:10}}>{formError}</Text>}
          {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:colors.success}}>{notice}</Text>}
          {loading?<ActivityIndicator color={colors.accent}/>:error?<Text style={{color:colors.danger}}>{error}</Text>:draft?<>
            <View style={{padding:14,gap:12,backgroundColor:colors.surface,borderRadius:14,borderWidth:1,borderColor:colors.border}}>
              {field('Section title','title',false,'e.g. The Vesper Bell')}
              <Text style={{fontSize:16,fontWeight:'700',color:colors.text}}>Pages</Text>
              <View style={{flexDirection:'row',gap:12}}><View style={{flex:1}}>{field('Start page','startPage',true,'1')}</View><View style={{flex:1}}>{field('End page','endPage',true,'Same as start')}</View></View>
              <Text style={{color:colors.secondaryText}}>PDF pages 1–{pageCount}. Leave the end blank for one page.</Text>
              {!!pdfUri&&action('Select pages visually',()=>{Keyboard.dismiss();setPagePicker(true);},{disabled:busy,icon:'grid-outline'})}
              <Text style={{color:colors.text,fontWeight:'600'}}>Parent section</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Parent section" accessibilityState={{expanded:parentOpen}} disabled={busy} onPress={()=>setParentOpen(v=>!v)}
                style={{minHeight:48,padding:12,borderWidth:1,borderColor:colors.border,borderRadius:10,flexDirection:'row',alignItems:'center',gap:10}}>
                <Text style={{flex:1,color:colors.text,fontSize:16}}>{selectedParent?.path??'Top level'}</Text><Ionicons name={parentOpen?'chevron-up':'chevron-down'} size={20} color={colors.secondaryText}/>
              </TouchableOpacity>
              {parentOpen&&<View style={{borderWidth:1,borderColor:colors.border,borderRadius:10,overflow:'hidden'}}>
                <TextInput accessibilityLabel="Search parent sections" placeholder="Search sections" placeholderTextColor={colors.tertiaryText} value={parentQuery} onChangeText={setParentQuery} style={{padding:12,color:colors.text,borderBottomWidth:1,borderColor:colors.separator}}/>
                <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:230}}>
                  {[{id:null,path:'Top level'},...rows.filter(({section})=>validParent(section)).map(({section,path})=>({id:section.id,path}))].filter(p=>p.path.toLowerCase().includes(parentQuery.trim().toLowerCase())).map(p=>
                    <TouchableOpacity key={p.id??'root'} accessibilityRole="button" accessibilityState={{selected:draft.parentId===p.id}} onPress={()=>chooseParent(p.id)} style={{padding:12,flexDirection:'row',gap:8,alignItems:'center',backgroundColor:p.id===draft.parentId?colors.selectedBackground:colors.surface}}>
                      <Text style={{flex:1,color:colors.text}}>{p.path}</Text>{p.id===draft.parentId&&<Ionicons name="checkmark" size={20} color={colors.accent}/>}
                    </TouchableOpacity>)}
                </ScrollView>
              </View>}
            </View>
            <View style={{padding:14,gap:8,backgroundColor:colors.surface,borderRadius:14,borderWidth:1,borderColor:colors.border}}>
              <Text style={{fontSize:16,fontWeight:'700',color:colors.text}}>Section metadata</Text>
              <Text style={{color:colors.secondaryText}}>Override the collection or parent section. Blank fields inherit their values.</Text>
              {field('Composer','composer',false,inherited.composer||'Not specified')}
              {!!draft.composer?.trim()&&!!inherited.composer&&action('Use inherited composer',()=>setDraft(d=>d?{...d,composer:undefined}:d),{disabled:busy})}
              <SignatureEditor kind="key" value={draft.keySignature??''} onChange={v=>setDraft(d=>d?{...d,keySignature:v}:d)}/>
              {!draft.keySignature?.trim()&&<Text style={{color:colors.secondaryText,marginTop:-8}}>{inherited.keySignature?'Inherited: '+inherited.keySignature:'No inherited key signature'}</Text>}
              <SignatureEditor kind="time" value={draft.timeSignature??''} onChange={v=>setDraft(d=>d?{...d,timeSignature:v}:d)}/>
              {!draft.timeSignature?.trim()&&<Text style={{color:colors.secondaryText,marginTop:-8}}>{inherited.timeSignature?'Inherited: '+inherited.timeSignature:'No inherited time signature'}</Text>}
            </View>
            {action(busy?'Saving…':'Save section',()=>commit(),{primary:true,disabled:blocked,icon:'checkmark-outline'})}
            {!editingExisting&&action('Save and add another',()=>commit(true),{disabled:blocked,icon:'add-circle-outline'})}
            {action('Cancel',cancelDraft,{disabled:busy})}
          </>:<>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10}}>
              <View style={{flex:1}}><Text style={{color:colors.text,fontSize:17,fontWeight:'700'}}>{sections.length} {sections.length===1?'section':'sections'}</Text><Text style={{color:colors.secondaryText,marginTop:3}}>{onSelect?'Tap a section to jump to its pages.':'Organise works, movements and passages.'}</Text></View>
              {action('Add section',openNew,{primary:true,disabled:busy||pageCount<1,icon:'add-outline'})}
            </View>
            {rows.length===0&&<View style={{padding:24,alignItems:'center',gap:8,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:14}}><Ionicons name="list-outline" size={32} color={colors.secondaryText}/><Text style={{color:colors.text,fontWeight:'600'}}>No contents yet</Text><Text style={{color:colors.secondaryText,textAlign:'center'}}>Add a work, movement or passage to build your own table of contents.</Text></View>}
            {deleteId&&<View style={{padding:14,borderWidth:1,borderColor:colors.dangerBorder,borderRadius:12,gap:10,backgroundColor:colors.dangerBackground}}><Text style={{color:colors.text,fontWeight:'600'}}>Delete {sections.find(s=>s.id===deleteId)?.title}?</Text><Text style={{color:colors.secondaryText}}>Subsections will be retained. Existing practice targets and setlist excerpts will not change.</Text>{action('Delete section',()=>void persist(removeSection(sections,deleteId)),{disabled:busy,danger:true})}{action('Cancel',()=>setDeleteId(null),{disabled:busy})}</View>}
            {rows.length>0&&<View style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:14,paddingHorizontal:12}}>
              {rows.map(({section,depth},index)=>{
                const canJump=section.startPage<=maximumPage&&section.endPage>=minimumPage;
                const effective=effectiveSectionMetadata(section,sections,collectionMetadata);
                return <View key={section.id} style={{marginLeft:Math.min(depth,5)*14,borderLeftWidth:depth?2:0,borderLeftColor:colors.separator,paddingLeft:depth?9:0,flexDirection:'row',alignItems:'center',gap:6,borderBottomWidth:index===rows.length-1?0:1,borderBottomColor:colors.separator,paddingVertical:9}}>
                  <TouchableOpacity accessibilityRole="button" disabled={busy||!!onSelect&&!canJump} onPress={()=>onSelect?onSelect(Math.max(section.startPage,minimumPage)):openEdit(section)} style={{flex:1,paddingVertical:8,gap:3,opacity:onSelect&&!canJump ? .5 : 1}}>
                    <Text style={{color:colors.text,fontWeight:'600',fontSize:16}}>{section.title}</Text>
                    <Text style={{color:colors.secondaryText}}>{[sectionPages(section),effective.composer,effective.keySignature,effective.timeSignature].filter(Boolean).join(' · ')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Edit '+section.title} disabled={busy} onPress={()=>openEdit(section)} style={{padding:10}}><Ionicons name="create-outline" size={22} color={colors.accent}/></TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Delete '+section.title} disabled={busy} onPress={()=>{setDeleteId(section.id);setFormError('');}} style={{padding:10}}><Ionicons name="trash-outline" size={22} color={colors.secondaryText}/></TouchableOpacity>
                  {!!onSelect&&canJump&&<TouchableOpacity accessibilityLabel={'Jump to '+section.title} disabled={busy} onPress={()=>onSelect(Math.max(section.startPage,minimumPage))} style={{padding:6}}><Ionicons name="chevron-forward" size={20} color={colors.secondaryText}/></TouchableOpacity>}
                </View>;
              })}
            </View>}
          </>}
        </ScrollView>
        {pagePicker&&pdfUri&&draft&&<PdfPageSelectionModal file={{uri:pdfUri,originalFilename:scoreTitle||'Score'}} initialSelection={draftPages(draft,pageCount)} rangeOnly onClose={()=>setPagePicker(false)} onApply={pages=>{if(pages?.length)setDraft(d=>d?{...d,startPage:String(pages[0]),endPage:pages.length===1?'':String(pages[pages.length-1])}:d);setPagePicker(false);}}/>}
      </KeyboardAvoidingView>
    </MenuProvider>
  </Modal>;
}
