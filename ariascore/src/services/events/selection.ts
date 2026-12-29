import type { RepertoireData, PracticeSetlist } from '../practice/repertoires';
import type { MusicEvent } from './model';

export type EventDraft = Omit<MusicEvent,'id'>&{id?:string; pendingSetlistId?:number};
export type ProgrammeChoice =
  | {kind:'none';key:'none';title:string;subtitle:string}
  | {kind:'repertoire';key:string;id:string;title:string;subtitle:string}
  | {kind:'setlist';key:string;id:number;title:string;subtitle:string};

export const NO_PROGRAMME:ProgrammeChoice={kind:'none',key:'none',title:'No programme',subtitle:'Leave this event unlinked'};
const countLabel=(count:number)=>count+' '+(count===1?'entry':'entries');

export function programmeChoices(repertoires:readonly RepertoireData[],setlists:readonly PracticeSetlist[],draft:EventDraft){
  const visible=repertoires.filter(r=>!r.archived||r.id===draft.repertoire_id);
  const linked=new Set(visible.filter(r=>r.kind==='linked').map(r=>r.setlist_id));
  const reps:ProgrammeChoice[]=visible.map(r=>({
    kind:'repertoire',key:'repertoire:'+r.id,id:r.id,title:r.name,
    subtitle:[r.kind==='linked'?'Linked setlist':r.kind==='imported'?'Imported repertoire':'Repertoire',countLabel(r.members.length),r.archived?'Archived':null].filter(Boolean).join(' · '),
  }));
  const lists:ProgrammeChoice[]=setlists.filter(s=>!linked.has(s.id)).map(s=>({kind:'setlist',key:'setlist:'+s.id,id:s.id,title:s.name,subtitle:countLabel(s.count)+' · Link on save'}));
  const sort=(a:ProgrammeChoice,b:ProgrammeChoice)=>a.title.localeCompare(b.title);
  return {repertoires:reps.sort(sort),setlists:lists.sort(sort)};
}
export function selectedProgrammeKey(draft:EventDraft){
  return draft.pendingSetlistId!==undefined?'setlist:'+draft.pendingSetlistId:draft.repertoire_id!==null?'repertoire:'+draft.repertoire_id:'none';
}
export function selectProgramme(draft:EventDraft,choice:ProgrammeChoice):EventDraft{
  const {pendingSetlistId:_pending,...rest}=draft;
  return {...rest,repertoire_id:choice.kind==='repertoire'?choice.id:null,...(choice.kind==='setlist'?{pendingSetlistId:choice.id}:{})};
}
export function filterProgrammeChoices(choices:readonly ProgrammeChoice[],query:string){
  const term=query.trim().toLocaleLowerCase();
  return choices.filter(c=>c.title.toLocaleLowerCase().includes(term));
}
