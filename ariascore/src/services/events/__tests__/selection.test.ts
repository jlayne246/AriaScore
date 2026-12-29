import { programmeChoices, selectedProgrammeKey, selectProgramme, filterProgrammeChoices, NO_PROGRAMME, type EventDraft } from '../selection';
import type { RepertoireData } from '../../practice/repertoires';

const draft:EventDraft={title:'Sunday Eucharist',kind:'Service',status:'planned',day:'2027-01-03',location:'',notes:'',repertoire_id:null};
const rep=(id:string,name:string,setlist_id:number|null,archived:0|1=0):RepertoireData=>({id,name,setlist_id,kind:setlist_id?'linked':'custom',priority:'normal',deadline_on:null,planned_minutes:30,archived,members:[]});
const setlists=[{id:1,name:'Already linked',count:1},{id:2,name:'Sunday programme',count:5},{id:3,name:'Archived programme',count:2}];

test('programme picker deduplicates active linked setlists and permits relinking archived ones',()=>{
  const collections=[rep('one','Already linked',1),rep('custom','Works in Progress',null),rep('archived','Archived programme',3,1)];
  const choices=programmeChoices(collections,setlists,draft);
  expect(choices.repertoires.map(c=>c.key)).toEqual(['repertoire:one','repertoire:custom']);
  expect(choices.setlists.map(c=>c.key)).toEqual(['setlist:3','setlist:2']);
  expect(filterProgrammeChoices(choices.setlists,'  SUNDAY  ').map(c=>c.key)).toEqual(['setlist:2']);
  const existing=programmeChoices(collections,setlists,{...draft,repertoire_id:'archived'});
  expect(existing.repertoires.some(c=>c.key==='repertoire:archived')).toBe(true);
  expect(existing.setlists.some(c=>c.key==='setlist:3')).toBe(false);
});
test('choosing a setlist is a draft-only selection and replaces a previous repertoire',()=>{
  const choices=programmeChoices([rep('custom','Works in Progress',null)],setlists,draft);
  const attached=selectProgramme({...draft,repertoire_id:'custom'},choices.setlists.find(c=>c.key==='setlist:2')!);
  expect(attached).toMatchObject({repertoire_id:null,pendingSetlistId:2});
  expect(selectedProgrammeKey(attached)).toBe('setlist:2');
  const selected=selectProgramme(attached,choices.repertoires[0]);
  expect(selected.repertoire_id).toBe('custom');
  expect(selected.pendingSetlistId).toBeUndefined();
  expect(selectedProgrammeKey(selectProgramme(selected,NO_PROGRAMME))).toBe('none');
  expect(draft.repertoire_id).toBeNull();
});
