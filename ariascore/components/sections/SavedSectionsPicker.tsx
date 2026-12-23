import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { useAppTheme } from '../../utils/theme/useAppTheme';
import { loadSections } from '../../src/services/sections/repository';
import { orderedSections, sectionPages } from '../../src/services/sections/model';
import type { ScoreSection } from '../../src/services/sections/model';

export default function SavedSectionsPicker({musicId,onSelect,disabled=false}:{musicId:number;onSelect:(section:ScoreSection,path:string)=>void;disabled?:boolean}){
  const {colors}=useAppTheme();
  const [sections,setSections]=useState<ScoreSection[]>([]);
  const [expanded,setExpanded]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{let active=true;setSections([]);setExpanded(false);setError(false);loadSections(musicId).then(s=>{if(active)setSections(s);}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[musicId]);
  if(error)return <Text style={{color:colors.secondaryText}}>Saved contents unavailable. Enter the excerpt manually.</Text>;
  if(!sections.length)return null;
  return <View style={{gap:5,marginVertical:5}}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded}} disabled={disabled} onPress={()=>setExpanded(v=>!v)} style={{padding:10,borderWidth:1,borderColor:colors.border,borderRadius:8}}>
      <Text style={{color:colors.accent,fontWeight:'600'}}>Choose from contents ({sections.length}) {expanded?'▾':'›'}</Text>
    </TouchableOpacity>
    {expanded&&<ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:185}}>
      {orderedSections(sections).map(({section,path})=><TouchableOpacity key={section.id} accessibilityRole="button" disabled={disabled} onPress={()=>{onSelect(section,path);setExpanded(false);}} style={{padding:10,borderBottomWidth:1,borderColor:colors.separator}}>
        <Text style={{color:colors.text,fontWeight:'600'}}>{path}</Text><Text style={{color:colors.secondaryText}}>{sectionPages(section)}</Text>
      </TouchableOpacity>)}
    </ScrollView>}
  </View>;
}
