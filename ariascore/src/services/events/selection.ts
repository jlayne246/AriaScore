import type { RepertoireData, PracticeSetlist } from '../practice/repertoires';
import type { MusicEvent } from './model';

export type EventDraft = Omit<MusicEvent,'id'>&{id?:string; pendingSetlistId?:number};
/** Build a fresh event without creating any practice records. A repertoire origin
 * explicitly links that repertoire; a setlist origin stays independent. */
export function newEventDraft(day:string,source?:
  | {kind:'setlist';id:number;title:string}
  | {kind:'repertoire';id:string;title:string;setlistId?:number|null}):EventDraft {
  return {
    day, kind:'Service', title:source?.title??'', location:'', notes:'',
    repertoire_id:source?.kind==='repertoire'?source.id:null,
    setlist_id:source?.kind==='setlist'?source.id:source?.setlistId??null,
    status:'planned', start_time:null, end_time:null,
  };
}

export type ProgrammeChoice =
  | {kind:'none';key:'none';title:string;subtitle:string}
  | {kind:'repertoire';key:string;id:string;title:string;subtitle:string}
  | {kind:'setlist';key:string;id:number;title:string;subtitle:string};

export const NO_PROGRAMME:ProgrammeChoice={kind:'none',key:'none',title:'No programme',subtitle:'Leave this event unlinked'};
const countLabel=(count:number)=>count+' '+(count===1?'entry':'entries');

export function programmeChoices(repertoires:readonly RepertoireData[],setlists:readonly PracticeSetlist[],draft:EventDraft){
  const visible=repertoires.filter(r=>!r.archived||r.id===draft.repertoire_id);
  const availableSetlists=new Set(setlists.map(s=>s.id));
  const reps:ProgrammeChoice[]=visible.filter(r=>r.kind!=='linked'||r.setlist_id===null||!availableSetlists.has(r.setlist_id)).map(r=>({
    kind:'repertoire',key:'repertoire:'+r.id,id:r.id,title:r.name,
    subtitle:[r.kind==='linked'?'Linked setlist':r.kind==='imported'?'Imported repertoire':'Repertoire',countLabel(r.members.length),r.archived?'Archived':null].filter(Boolean).join(' · '),
  }));
  const lists:ProgrammeChoice[]=setlists.map(s=>({kind:'setlist',key:'setlist:'+s.id,id:s.id,title:s.name,subtitle:countLabel(s.count)+' · Setlist'}));
  const sort=(a:ProgrammeChoice,b:ProgrammeChoice)=>a.title.localeCompare(b.title);
  return {repertoires:reps.sort(sort),setlists:lists.sort(sort)};
}
export function selectedProgrammeKey(draft:EventDraft){
  return draft.setlist_id!=null?'setlist:'+draft.setlist_id:draft.repertoire_id!==null?'repertoire:'+draft.repertoire_id:'none';
}
export function selectProgramme(draft:EventDraft,choice:ProgrammeChoice):EventDraft{
  const {pendingSetlistId:_pending,...rest}=draft;
  return {...rest,setlist_id:choice.kind==='setlist'?choice.id:null,repertoire_id:choice.kind==='repertoire'?choice.id:null};
}
export function setProgrammePractice(draft:EventDraft,enabled:boolean):EventDraft{
  if(draft.setlist_id==null)return draft;
  const {pendingSetlistId:_pending,...rest}=draft;
  if(!enabled)return {...rest,repertoire_id:null};
  if(draft.repertoire_id)return rest;
  return {...rest,pendingSetlistId:draft.setlist_id};
}
export function filterProgrammeChoices(choices:readonly ProgrammeChoice[],query:string){
  const term=query.trim().toLocaleLowerCase();
  return choices.filter(c=>c.title.toLocaleLowerCase().includes(term));
}
