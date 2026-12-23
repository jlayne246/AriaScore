import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../utils/theme/useAppTheme';
import { loadSections } from '../../src/services/sections/repository';
import { orderedSections, sectionPages, visibleSectionRows, sectionBranchIds } from '../../src/services/sections/model';
import type { ScoreSection } from '../../src/services/sections/model';

export default function SavedSectionsPicker({musicId,onSelect,disabled=false}:{musicId:number;onSelect:(section:ScoreSection,path:string)=>void;disabled?:boolean}){
  const {colors}=useAppTheme();
  const [sections,setSections]=useState<ScoreSection[]>([]);
  const [expanded,setExpanded]=useState(false);
  const [collapsed,setCollapsed]=useState<Set<string>>(()=>new Set());
  const rows=useMemo(()=>orderedSections(sections),[sections]);
  const branches=useMemo(()=>sectionBranchIds(sections),[sections]);
  const toggle=(id:string)=>setCollapsed(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});
  const [error,setError]=useState(false);
  useEffect(()=>{let active=true;setSections([]);setExpanded(false);setCollapsed(new Set());setError(false);loadSections(musicId).then(s=>{if(active)setSections(s);}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[musicId]);
  if(error)return <Text style={{color:colors.secondaryText}}>Saved contents unavailable. Enter the excerpt manually.</Text>;
  if(!sections.length)return null;
  return <View style={{gap:5,marginVertical:5}}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded}} disabled={disabled} onPress={()=>setExpanded(v=>!v)} style={{padding:10,borderWidth:1,borderColor:colors.border,borderRadius:8}}>
      <Text style={{color:colors.accent,fontWeight:'600'}}>Choose from contents ({sections.length}) {expanded?'▾':'›'}</Text>
    </TouchableOpacity>
    {expanded&&<>
      {branches.size>0&&<View style={{flexDirection:'row',justifyContent:'flex-end',gap:12,padding:5}}>
        <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={()=>setCollapsed(new Set())}><Text style={{color:colors.accent}}>Expand all</Text></TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={()=>setCollapsed(new Set(branches))}><Text style={{color:colors.accent}}>Collapse all</Text></TouchableOpacity>
      </View>}
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:220}}>
        {visibleSectionRows(rows,collapsed).map(({section,path,depth})=><View key={section.id} style={{marginLeft:Math.min(depth,5)*14,borderLeftWidth:depth?2:0,borderLeftColor:colors.separator,flexDirection:'row',alignItems:'center',gap:5,padding:6,borderBottomWidth:1,borderColor:colors.separator}}>
          {branches.has(section.id)?<TouchableOpacity accessibilityRole="button" accessibilityState={{expanded:!collapsed.has(section.id)}} accessibilityLabel={(collapsed.has(section.id)?'Expand ':'Collapse ')+section.title} disabled={disabled} onPress={()=>toggle(section.id)} style={{padding:8}}><Ionicons name={collapsed.has(section.id)?'chevron-forward':'chevron-down'} size={19} color={colors.accent}/></TouchableOpacity>:<Ionicons name="document-text-outline" size={19} color={colors.secondaryText}/>}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={path} disabled={disabled} onPress={()=>{onSelect(section,path);setExpanded(false);}} style={{flex:1,padding:5}}><Text style={{color:colors.text,fontWeight:'600'}}>{section.title}</Text><Text style={{color:colors.secondaryText}}>{sectionPages(section)}</Text></TouchableOpacity>
        </View>)}
      </ScrollView>
    </>}
  </View>;
}
