import { newEventDraft, programmeChoices, selectedProgrammeKey, selectProgramme, setProgrammePractice, filterProgrammeChoices, NO_PROGRAMME, type EventDraft } from '../selection';
import type { RepertoireData } from '../../practice/repertoires';

const draft:EventDraft={title:'Sunday Eucharist',kind:'Service',status:'planned',day:'2027-01-03',location:'',notes:'',repertoire_id:null};
const rep=(id:string,name:string,setlist_id:number|null,archived:0|1=0):RepertoireData=>({id,name,setlist_id,kind:setlist_id?'linked':'custom',priority:'normal',deadline_on:null,planned_minutes:30,archived,members:[]});
const setlists=[{id:1,name:'Already linked',count:1},{id:2,name:'Sunday programme',count:5},{id:3,name:'Archived programme',count:2}];

test('all setlists remain selectable independently even when a linked repertoire exists',()=>{
  const collections=[rep('one','Already linked',1),rep('custom','Works in Progress',null),rep('archived','Archived programme',3,1)];
  const choices=programmeChoices(collections,setlists,draft);
  expect(choices.repertoires.map(c=>c.key)).toEqual(['repertoire:custom']);
  expect(choices.setlists.map(c=>c.key)).toEqual(['setlist:1','setlist:3','setlist:2']);
  expect(filterProgrammeChoices(choices.setlists,'  SUNDAY  ').map(c=>c.key)).toEqual(['setlist:2']);
  expect(selectedProgrammeKey({...draft,repertoire_id:'archived',setlist_id:3})).toBe('setlist:3');
});
test('setlist selection defaults to no practice, with an explicit reversible opt-in',()=>{
  const choices=programmeChoices([rep('custom','Works in Progress',null)],setlists,draft);
  const attached=selectProgramme({...draft,repertoire_id:'custom'},choices.setlists.find(c=>c.key==='setlist:2')!);
  expect(attached).toMatchObject({repertoire_id:null,setlist_id:2});
  expect(attached.pendingSetlistId).toBeUndefined();
  expect(selectedProgrammeKey(attached)).toBe('setlist:2');
  const optedIn=setProgrammePractice(attached,true);
  expect(optedIn.pendingSetlistId).toBe(2);
  expect(setProgrammePractice(optedIn,false)).toEqual(attached);
  const existing={...attached,repertoire_id:'linked'};
  expect(setProgrammePractice(existing,false)).toEqual(attached);
  const selected=selectProgramme(optedIn,choices.repertoires[0]);
  expect(selected).toMatchObject({repertoire_id:'custom',setlist_id:null});
  expect(selected.pendingSetlistId).toBeUndefined();
  expect(selectedProgrammeKey(selectProgramme(selected,NO_PROGRAMME))).toBe('none');
  expect(draft.repertoire_id).toBeNull();
});


test('dashboard and calendar creation start with a clean unlinked draft on the requested date',()=>{
  const created=newEventDraft('2027-01-10');
  expect(created).toMatchObject({day:'2027-01-10',title:'',status:'planned',repertoire_id:null,setlist_id:null,start_time:null,end_time:null});
  expect(created).not.toHaveProperty('id');
  expect(created).not.toHaveProperty('pendingSetlistId');
  expect(created).not.toHaveProperty('series_id');
});
test('setlist-origin creation preselects the programme without linking Practice even with an existing repertoire',()=>{
  const created=newEventDraft('2027-01-10',{kind:'setlist',id:1,title:'Sunday programme'});
  const choices=programmeChoices([rep('existing','Already linked',1)],setlists,created);
  expect(created).toMatchObject({title:'Sunday programme',setlist_id:1,repertoire_id:null});
  expect(created.pendingSetlistId).toBeUndefined();
  expect(choices.setlists.find(c=>c.key===selectedProgrammeKey(created))).toMatchObject({kind:'setlist',id:1});
  expect(setProgrammePractice(created,true).pendingSetlistId).toBe(1);
});
test('creating from a repertoire explicitly links that repertoire, including its setlist when available',()=>{
  const custom=newEventDraft('2027-01-10',{kind:'repertoire',id:'custom',title:'Works in Progress'});
  expect(selectedProgrammeKey(custom)).toBe('repertoire:custom');
  expect(custom.setlist_id).toBeNull();
  const linked=newEventDraft('2027-01-10',{kind:'repertoire',id:'linked',title:'Sunday programme',setlistId:2});
  expect(selectedProgrammeKey(linked)).toBe('setlist:2');
  expect(linked.repertoire_id).toBe('linked');
  expect(linked.pendingSetlistId).toBeUndefined();
  expect(setProgrammePractice(linked,false).repertoire_id).toBeNull();
});
