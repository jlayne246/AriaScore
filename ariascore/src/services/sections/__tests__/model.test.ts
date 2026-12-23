import {decodeSections,orderedSections,removeSection,validateSections} from '../model';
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
