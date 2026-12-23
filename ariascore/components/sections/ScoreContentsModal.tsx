import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, Keyboard, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import { MenuProvider, Menu, MenuTrigger, MenuOptions, MenuOption } from 'react-native-popup-menu';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../utils/theme/useAppTheme';
import SignatureEditor from '../SignatureEditor';
import PdfPageSelectionModal from '../library/PdfPageSelectionModal';
import { loadSections, saveSections } from '../../src/services/sections/repository';
import { orderedSections, removeSection, sectionPages, inheritedSectionMetadata, effectiveSectionMetadata, eligibleSectionParents, suggestSectionParent, groupingCandidates, groupSectionChildren, sectionBranchIds, visibleSectionRows } from '../../src/services/sections/model';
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
  const {width}=useWindowDimensions();
  const compactHeader=width<440;
  const [sections,setSections]=useState<ScoreSection[]>([]);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [formError,setFormError]=useState('');
  const [deleteId,setDeleteId]=useState<string|null>(null);
  const [parentOpen,setParentOpen]=useState(false);
  const [parentRequested,setParentRequested]=useState(false);
  const [collapsed,setCollapsed]=useState<Set<string>>(()=>new Set());
  const [groupParentId,setGroupParentId]=useState<string|null>(null);
  const [groupSelected,setGroupSelected]=useState<Set<string>>(()=>new Set());
  const [parentQuery,setParentQuery]=useState('');
  const [pagePicker,setPagePicker]=useState(false);
  const [notice,setNotice]=useState('');
  const rows=useMemo(()=>orderedSections(sections),[sections]);
  const editingExisting=!!draft&&sections.some(s=>s.id===draft.id);
  const branches=useMemo(()=>sectionBranchIds(sections),[sections]);
  const visibleRows=useMemo(()=>visibleSectionRows(rows,collapsed),[rows,collapsed]);
  const groupParent=sections.find(s=>s.id===groupParentId);
  const possibleChildren=groupParent?groupingCandidates(sections,groupParent.id):[];
  const start=Number(draft?.startPage),end=Number(draft?.endPage.trim()||draft?.startPage);
  const range=Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=1&&end>=start&&end<=pageCount?{startPage:start,endPage:end}:undefined;
  const eligibleIds=new Set(draft?eligibleSectionParents(sections,draft.id,range).map(s=>s.id):[]);
  const suggestedParent=draft&&range&&draft.parentId===null&&!parentRequested?suggestSectionParent(sections,draft.id,range):null;
  const toggleCollapsed=(id:string)=>setCollapsed(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});

  useEffect(()=>{
    if (!visible) return;
    let active=true;
    setSections([]);setDraft(null);setError('');setFormError('');setDeleteId(null);setParentOpen(false);setParentRequested(false);setParentQuery('');setPagePicker(false);setNotice('');setCollapsed(new Set());setGroupParentId(null);setGroupSelected(new Set());setLoading(true);
    loadSections(musicId).then(s=>{
      if(active){setSections(s);if(startNew)setDraft(newDraft(currentPage));}
    }).catch(e=>{if(active)setError(e instanceof Error?e.message:'Unable to load contents.');}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
    // currentPage is captured when opening, not while the reader is moving.
  },[visible,musicId,startNew]);

  const inherited=inheritedSectionMetadata(sections,draft?.parentId??null,collectionMetadata);
  const selectedParent=rows.find(r=>r.section.id===draft?.parentId);
  const resetForm=()=>{setFormError('');setDeleteId(null);setParentOpen(false);setParentRequested(false);setParentQuery('');setNotice('');};
  const openNew=()=>{resetForm();setDraft(newDraft(currentPage));};
  const openChild=(parent:ScoreSection)=>{resetForm();setParentRequested(true);setDraft(newDraft(currentPage!=null&&currentPage>=parent.startPage&&currentPage<=parent.endPage?currentPage:parent.startPage,parent.id));setCollapsed(old=>{const next=new Set(old);next.delete(parent.id);return next;});};
  const openEdit=(s:ScoreSection)=>{resetForm();setParentRequested(s.parentId!==null);setDraft({...s,startPage:String(s.startPage),endPage:String(s.endPage)});};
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
      {icon&&<Ionicons name={icon} size={20} color={foreground}/>}<Text style={{color:foreground,fontWeight:'700',fontSize:15,flexShrink:1,textAlign:'center'}}>{label}</Text>
    </TouchableOpacity>;
  };
  const persist=async(next:ScoreSection[],another?:ScoreSection,created?:ScoreSection,grouped=false)=>{
    setBusy(true);setFormError('');Keyboard.dismiss();
    try {
      await saveSections(musicId,next,pageCount);setSections(next);setDeleteId(null);setParentOpen(false);setParentQuery('');
      if(grouped){setCollapsed(old=>{const expanded=new Set(old);if(groupParentId)expanded.delete(groupParentId);return expanded;});setGroupParentId(null);setGroupSelected(new Set());}
      if(created&&groupingCandidates(next,created.id).length){setGroupParentId(created.id);setGroupSelected(new Set());}
      if(created?.parentId)setCollapsed(old=>{const expanded=new Set(old);expanded.delete(created.parentId!);return expanded;});
      if(another){
        const parent=next.find(s=>s.id===another.parentId);
        const candidate=another.endPage+1;
        setDraft(newDraft(candidate<=(parent?.endPage??pageCount)?candidate:undefined,another.parentId));setParentRequested(another.parentId!==null);
        setNotice('Section saved. Add the next section below.');
      }else{setDraft(null);setParentRequested(false);setNotice('');}
    }catch(e){setFormError(e instanceof Error?e.message:'Unable to save contents. Please try again.');}
    finally{setBusy(false);}
  };
  const commit=(another=false)=>{
    if(!draft||busy)return;
    if(!/^\d+$/.test(draft.startPage.trim())||(draft.endPage.trim()&&!/^\d+$/.test(draft.endPage.trim()))){setFormError('Use whole PDF page numbers.');return;}
    const next:ScoreSection={...draft,title:draft.title.trim(),startPage:Number(draft.startPage),endPage:Number(draft.endPage.trim()||draft.startPage),composer:draft.composer?.trim()||undefined,keySignature:draft.keySignature?.trim()||undefined,timeSignature:draft.timeSignature?.trim()||undefined};
    if(parentRequested&&!next.parentId){setFormError('Choose a parent section or turn off Add as a subsection.');return;}
    void persist(editingExisting?sections.map(s=>s.id===next.id?next:s):[...sections,next],another?next:undefined,editingExisting?undefined:next);
  };
  const chooseParent=(parentId:string|null)=>{setDraft(d=>d?{...d,parentId}:d);setParentRequested(parentId!==null);setParentOpen(false);setParentQuery('');};
  const blocked=busy||!draft?.title.trim()||!draft?.startPage.trim()||(parentRequested&&!draft?.parentId);
  return <Modal visible={visible} animationType="slide" onRequestClose={close}>
    <MenuProvider>
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:colors.background,paddingTop:insets.top,paddingBottom:insets.bottom}}>
        <View style={{minHeight:56,flexDirection:'row',alignItems:'center',paddingLeft:8+insets.left,paddingRight:12+insets.right,backgroundColor:colors.background}}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={draft?'Back to contents':'Close contents'} disabled={busy} onPress={close} style={{width:44,height:44,borderRadius:10,alignItems:'center',justifyContent:'center',opacity:busy ? .45 : 1}}>
            <Ionicons name="chevron-back" size={26} color={colors.accent}/>
          </TouchableOpacity>
          <Text accessibilityRole="header" numberOfLines={1} style={{flex:1,fontSize:24,fontWeight:'600',color:colors.text,marginLeft:4,marginRight:8}}>{draft?(editingExisting?'Edit section':'Add section'):'Contents'}</Text>
          {draft?<TouchableOpacity accessibilityRole="button" accessibilityLabel="Save section" disabled={blocked} onPress={()=>commit()} style={{minHeight:44,minWidth:44,paddingHorizontal:12,alignItems:'center',justifyContent:'center',opacity:blocked ? .45 : 1}}>
            <Text style={{color:colors.accent,fontSize:16,fontWeight:'600'}}>{busy?'Saving…':'Save'}</Text>
          </TouchableOpacity>:<TouchableOpacity accessibilityRole="button" accessibilityLabel="Add section" disabled={busy||loading||!!error||pageCount<1} onPress={openNew} style={{minHeight:44,minWidth:44,paddingHorizontal:compactHeader?10:14,borderRadius:10,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,backgroundColor:colors.accent,opacity:busy||loading||!!error||pageCount<1 ? .45 : 1}}>
            <Ionicons name="add" size={22} color={colors.onAccent}/>
            {!compactHeader&&<Text style={{fontSize:15,fontWeight:'600',color:colors.onAccent}}>Add section</Text>}
          </TouchableOpacity>}
        </View>
        <View style={{height:1,backgroundColor:colors.separator}}/>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:20,paddingTop:20,gap:16,width:'100%',maxWidth:800,alignSelf:'center',paddingBottom:32}}>
          {!!formError&&<Text accessibilityLiveRegion="polite" style={{color:colors.danger,backgroundColor:colors.dangerBackground,padding:12,borderRadius:10}}>{formError}</Text>}
          {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:colors.success}}>{notice}</Text>}
          {loading?<ActivityIndicator color={colors.accent}/>:error?<Text style={{color:colors.danger}}>{error}</Text>:draft?<>
            {!!scoreTitle&&<Text style={{color:colors.secondaryText,fontSize:15}} numberOfLines={2}>{scoreTitle}</Text>}
            <View style={{padding:14,gap:12,backgroundColor:colors.surface,borderRadius:14,borderWidth:1,borderColor:colors.border}}>
              {field('Section title','title',false,'e.g. The Vesper Bell')}
              <Text style={{fontSize:16,fontWeight:'700',color:colors.text}}>Pages</Text>
              <View style={{flexDirection:'row',gap:12}}><View style={{flex:1}}>{field('Start page','startPage',true,'1')}</View><View style={{flex:1}}>{field('End page','endPage',true,'Same as start')}</View></View>
              <Text style={{color:colors.secondaryText}}>PDF pages 1–{pageCount}. Leave the end blank for one page.</Text>
              {!!pdfUri&&action('Select pages visually',()=>{Keyboard.dismiss();setPagePicker(true);},{disabled:busy,icon:'grid-outline'})}
              {sections.some(s=>s.id!==draft.id)&&<>
                <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{checked:parentRequested}} disabled={busy} onPress={()=>{if(parentRequested)chooseParent(null);else{setParentRequested(true);setParentOpen(true);}}} style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:8}}>
                  <Ionicons name={parentRequested?'checkbox-outline':'square-outline'} size={24} color={colors.accent}/>
                  <Text style={{flex:1,color:colors.text,fontWeight:'600',fontSize:16}}>Add as a subsection</Text>
                </TouchableOpacity>
                {!!suggestedParent&&<View style={{backgroundColor:colors.selectedBackground,padding:12,borderRadius:10,gap:8}}>
                  <Text style={{color:colors.text,fontWeight:'700'}}>Suggested parent</Text>
                  <Text style={{color:colors.text}}>{rows.find(r=>r.section.id===suggestedParent.id)?.path??suggestedParent.title} · {sectionPages(suggestedParent)}</Text>
                  <Text style={{color:colors.secondaryText}}>Your page range falls within this section.</Text>
                  {action('Nest under '+suggestedParent.title,()=>chooseParent(suggestedParent.id),{disabled:busy,icon:'git-branch-outline'})}
                </View>}
                {parentRequested&&<>
                  <Text style={{color:colors.text,fontWeight:'600'}}>Parent section</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose parent section" accessibilityState={{expanded:parentOpen}} disabled={busy} onPress={()=>setParentOpen(v=>!v)}
                    style={{minHeight:48,padding:12,borderWidth:1,borderColor:colors.border,borderRadius:10,flexDirection:'row',alignItems:'center',gap:10}}>
                    <View style={{flex:1,gap:3}}><Text style={{color:colors.text,fontSize:16}}>{selectedParent?.path??'Choose parent'}</Text>{selectedParent&&<Text style={{color:range&&!eligibleIds.has(selectedParent.section.id)?colors.danger:colors.secondaryText}}>{range&&!eligibleIds.has(selectedParent.section.id)?'Range must fit within ':''}{sectionPages(selectedParent.section)}</Text>}</View>
                    <Ionicons name={parentOpen?'chevron-up':'chevron-down'} size={20} color={colors.secondaryText}/>
                  </TouchableOpacity>
                  {parentOpen&&<View style={{borderWidth:1,borderColor:colors.border,borderRadius:10,overflow:'hidden'}}>
                    <TextInput accessibilityLabel="Search parent sections" placeholder="Search sections" placeholderTextColor={colors.tertiaryText} value={parentQuery} onChangeText={setParentQuery} style={{padding:12,color:colors.text,borderBottomWidth:1,borderColor:colors.separator}}/>
                    <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:260}}>
                      {rows.filter(r=>eligibleIds.has(r.section.id)&&r.path.toLowerCase().includes(parentQuery.trim().toLowerCase())).map(({section,path,depth})=>
                        <TouchableOpacity key={section.id} accessibilityRole="button" accessibilityLabel={path} accessibilityState={{selected:draft.parentId===section.id}} onPress={()=>chooseParent(section.id)} style={{padding:12,paddingLeft:12+Math.min(depth,4)*16,flexDirection:'row',gap:8,alignItems:'center',backgroundColor:section.id===draft.parentId?colors.selectedBackground:colors.surface}}>
                          <Ionicons name={branches.has(section.id)?'folder-outline':'document-text-outline'} size={20} color={colors.accent}/>
                          <View style={{flex:1}}><Text style={{color:colors.text,fontWeight:'600'}}>{parentQuery.trim()?path:section.title}</Text><Text style={{color:colors.secondaryText}}>{sectionPages(section)}</Text></View>{section.id===draft.parentId&&<Ionicons name="checkmark" size={20} color={colors.accent}/>}
                        </TouchableOpacity>)}
                      {eligibleIds.size===0&&<Text style={{padding:12,color:colors.secondaryText}}>No parent fits this range. Change the pages or turn off Add as a subsection.</Text>}
                    </ScrollView>
                  </View>}
                </>}
              </>}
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
            <View style={{gap:5,paddingBottom:2}}>
              {!!scoreTitle&&<Text accessibilityRole="header" style={{color:colors.text,fontSize:22,fontWeight:'600'}}>{scoreTitle}</Text>}
              <Text style={{color:colors.secondaryText,fontSize:14}}>{sections.length} {sections.length===1?'section':'sections'}{pageCount>0?' · '+pageCount+' '+(pageCount===1?'page':'pages'):''}</Text>
            </View>
            {groupParent&&possibleChildren.length>0&&<View style={{backgroundColor:colors.selectedBackground,padding:14,borderRadius:12,gap:10}}>
              <Text style={{fontSize:16,fontWeight:'700',color:colors.text}}>Group sections under {groupParent.title}?</Text>
              <Text style={{color:colors.secondaryText}}>These existing sibling sections fit inside its page range. Choose which to move.</Text>
              {possibleChildren.map(child=><TouchableOpacity key={child.id} accessibilityRole="checkbox" accessibilityState={{checked:groupSelected.has(child.id)}} disabled={busy} onPress={()=>setGroupSelected(old=>{const next=new Set(old);if(next.has(child.id))next.delete(child.id);else next.add(child.id);return next;})} style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:5}}><Ionicons name={groupSelected.has(child.id)?'checkbox-outline':'square-outline'} size={22} color={colors.accent}/><View style={{flex:1}}><Text style={{color:colors.text,fontWeight:'600'}}>{child.title}</Text><Text style={{color:colors.secondaryText}}>{sectionPages(child)}</Text></View></TouchableOpacity>)}
              {action('Group selected sections',()=>void persist(groupSectionChildren(sections,groupParent.id,groupSelected),undefined,undefined,true),{primary:true,disabled:busy||!possibleChildren.some(c=>groupSelected.has(c.id))})}
              {action('Keep existing hierarchy',()=>{setGroupParentId(null);setGroupSelected(new Set());},{disabled:busy})}
            </View>}
            {branches.size>0&&<View style={{flexDirection:'row',justifyContent:'flex-end',gap:16}}>
              <TouchableOpacity accessibilityRole="button" onPress={()=>setCollapsed(new Set())} style={{paddingVertical:8}}><Text style={{color:colors.accent,fontWeight:'600'}}>Expand all</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={()=>setCollapsed(new Set(branches))} style={{paddingVertical:8}}><Text style={{color:colors.accent,fontWeight:'600'}}>Collapse all</Text></TouchableOpacity>
            </View>}
            {rows.length===0&&<View style={{padding:24,alignItems:'center',gap:8,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:14}}><Ionicons name="list-outline" size={32} color={colors.secondaryText}/><Text style={{color:colors.text,fontWeight:'600'}}>No contents yet</Text><Text style={{color:colors.secondaryText,textAlign:'center'}}>Add a work, movement or passage to build your own table of contents.</Text></View>}
            {deleteId&&<View style={{padding:14,borderWidth:1,borderColor:colors.dangerBorder,borderRadius:12,gap:10,backgroundColor:colors.dangerBackground}}><Text style={{color:colors.text,fontWeight:'600'}}>Delete {sections.find(s=>s.id===deleteId)?.title}?</Text><Text style={{color:colors.secondaryText}}>Subsections will be retained. Existing practice targets and setlist excerpts will not change.</Text>{action('Delete section',()=>void persist(removeSection(sections,deleteId)),{disabled:busy,danger:true})}{action('Cancel',()=>setDeleteId(null),{disabled:busy})}</View>}
            {rows.length>0&&<View style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:14,paddingHorizontal:10}}>
              {visibleRows.map(({section,depth},index)=>{
                const canJump=section.startPage<=maximumPage&&section.endPage>=minimumPage;
                const effective=effectiveSectionMetadata(section,sections,collectionMetadata);
                return <View key={section.id} style={{marginLeft:Math.min(depth,5)*14,borderLeftWidth:depth?2:0,borderLeftColor:colors.separator,paddingLeft:depth?9:0,flexDirection:'row',alignItems:'center',gap:6,borderBottomWidth:index===visibleRows.length-1?0:1,borderBottomColor:colors.separator,paddingVertical:6,minHeight:64}}>
                  {branches.has(section.id)?<TouchableOpacity accessibilityRole="button" accessibilityLabel={(collapsed.has(section.id)?'Expand ':'Collapse ')+section.title} accessibilityState={{expanded:!collapsed.has(section.id)}} onPress={()=>toggleCollapsed(section.id)} style={{width:36,minHeight:44,alignItems:'center',justifyContent:'center'}}><Ionicons name={collapsed.has(section.id)?'chevron-forward':'chevron-down'} size={20} color={colors.accent}/></TouchableOpacity>:<View style={{width:36,alignItems:'center'}}><Ionicons name="document-text-outline" size={18} color={colors.secondaryText}/></View>}
                  <TouchableOpacity accessibilityRole="button" disabled={busy||!!onSelect&&!canJump} onPress={()=>onSelect?onSelect(Math.max(section.startPage,minimumPage)):openEdit(section)} style={{flex:1,paddingVertical:8,gap:3,opacity:onSelect&&!canJump ? .5 : 1}}>
                    <Text style={{color:colors.text,fontWeight:'600',fontSize:16}}>{section.title}</Text>
                    <Text style={{color:colors.secondaryText}}>{[sectionPages(section),effective.composer,effective.keySignature,effective.timeSignature,branches.has(section.id)?sections.filter(s=>s.parentId===section.id).length+' subsections':null].filter(Boolean).join(' · ')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Edit '+section.title} disabled={busy} onPress={()=>openEdit(section)} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Ionicons name="create-outline" size={22} color={colors.accent}/></TouchableOpacity>
                  <Menu onSelect={(value:string)=>{if(value==='child')openChild(section);else if(value==='move'){openEdit(section);setParentRequested(true);setParentOpen(true);}else if(value==='delete'){setDeleteId(section.id);setFormError('');}}}>
                    <MenuTrigger disabled={busy} customStyles={{triggerTouchable:{accessibilityLabel:'More options for '+section.title}}}><View style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Ionicons name="ellipsis-vertical" size={22} color={colors.secondaryText}/></View></MenuTrigger>
                    <MenuOptions customStyles={{optionsContainer:{backgroundColor:colors.surface,borderRadius:10}}}>
                      <MenuOption value="child"><Text style={{padding:10,color:colors.text}}>Add subsection</Text></MenuOption>
                      <MenuOption value="move"><Text style={{padding:10,color:colors.text}}>Change parent</Text></MenuOption>
                      <MenuOption value="delete"><Text style={{padding:10,color:colors.danger}}>Delete section</Text></MenuOption>
                    </MenuOptions>
                  </Menu>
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
