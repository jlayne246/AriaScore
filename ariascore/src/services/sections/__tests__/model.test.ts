import {decodeSections,orderedSections,removeSection,validateSections,inheritedSectionMetadata,effectiveSectionMetadata,suggestSectionParent,eligibleSectionParents,groupingCandidates,groupSectionChildren,visibleSectionRows,sectionBranchIds} from '../model';
import type {ScoreSection} from '../model';
const root:ScoreSection={id:'a',parentId:null,title:'Suite',startPage:2,endPage:10};
const child:ScoreSection={id:'b',parentId:'a',title:'Fugue',startPage:4,endPage:8};
const other:ScoreSection={id:'c',parentId:null,title:'Prelude',startPage:1,endPage:3};
test('orders contents by page, retaining hierarchy and overlaps',()=>{
  expect(orderedSections([child,root,other]).map(r=>[r.section.id,r.depth,r.path])).toEqual([['c',0,'Prelude'],['a',0,'Suite'],['b',1,'Suite / Fugue']]);
});
test('accepts one-page sections, optional metadata and overlapping siblings',()=>{
  expect(()=>validateSections([root,child,{...other,startPage:4,endPage:4,composer:'Bach'}],10)).not.toThrow();
});
test('rejects invalid ranges, duplicate IDs, orphan parents and cycles',()=>{
  for (const data of [[{...root,endPage:11}],[{...root,startPage:0}],[{...root,endPage:1}],[root,root],[child],[{...root,parentId:'b'},child],[root,{...child,endPage:11}],[{...root,title:' '}],[root,{...child,startPage:1}]]) {
    expect(()=>validateSections(data,10)).toThrow();
  }
});
test('deleting a parent retains children and promotes them',()=>{
  expect(removeSection([root,child],'a')).toEqual([{...child,parentId:null}]);
});
test('decodes backup settings without silently discarding corrupted data',()=>{
  expect(decodeSections(null)).toEqual([]);
  expect(decodeSections(JSON.stringify([root,child]))).toEqual([root,child]);
  expect(()=>decodeSections('{}')).toThrow();
  expect(()=>decodeSections('[null]')).toThrow();
});

test('section overrides inherit per field from parent and then collection',()=>{
  const collection={composer:'Various',keySignature:'G major',timeSignature:'3/4'};
  const parent={...root,composer:'Bach',timeSignature:'4/4'};
  const leaf={...child,keySignature:'D minor',composer:' '};
  expect(inheritedSectionMetadata([parent,leaf],leaf.parentId,collection)).toEqual({composer:'Bach',keySignature:'G major',timeSignature:'4/4'});
  expect(effectiveSectionMetadata(leaf,[parent,leaf],collection)).toEqual({composer:'Bach',keySignature:'D minor',timeSignature:'4/4'});
  expect(effectiveSectionMetadata({...leaf,composer:'Mendelssohn'},[parent,leaf],collection).composer).toBe('Mendelssohn');
  expect(effectiveSectionMetadata(other,[parent,leaf,other],collection)).toEqual(collection);
});

test('suggests the smallest unambiguous strict parent without moving sections',()=>{
  expect(suggestSectionParent([root,child],'new',{startPage:5,endPage:6})?.id).toBe('b');
  expect(suggestSectionParent([root,child],'new',{startPage:4,endPage:8})?.id).toBe('a');
  expect(suggestSectionParent([root],'new',{startPage:2,endPage:10})).toBeNull();
  expect(suggestSectionParent([root],'new',{startPage:9,endPage:11})).toBeNull();
  expect(suggestSectionParent([root,{...root,id:'duplicate'}],'new',{startPage:3,endPage:4})).toBeNull();
  expect(eligibleSectionParents([root,child],'a',{startPage:4,endPage:8})).toEqual([]);
});
test('grouping only moves selected contained siblings, retaining their descendants',()=>{
  const leaf={...other,id:'leaf',parentId:'b',startPage:5,endPage:6};
  const parent={...root,id:'new',startPage:1,endPage:12};
  const outside={...other,id:'outside',startPage:11,endPage:14};
  const data=[root,child,leaf,parent,outside];
  expect(groupingCandidates(data,'new').map(s=>s.id)).toEqual(['a']);
  const grouped=groupSectionChildren(data,'new',new Set(['a','leaf','outside']));
  expect(grouped.map(s=>[s.id,s.parentId])).toEqual([['a','new'],['b','a'],['leaf','b'],['new',null],['outside',null]]);
  expect(data[0].parentId).toBeNull();
});
test('collapse hides descendants while keeping the parent selectable and siblings visible',()=>{
  const leaf={...other,id:'leaf',parentId:'b',startPage:5,endPage:6};
  const data=[root,child,leaf,other];
  expect([...sectionBranchIds(data)].sort()).toEqual(['a','b']);
  expect(visibleSectionRows(orderedSections(data),new Set(['a'])).map(r=>r.section.id)).toEqual(['c','a']);
  expect(visibleSectionRows(orderedSections(data),new Set(['b'])).map(r=>r.section.id)).toEqual(['c','a','b']);
});
