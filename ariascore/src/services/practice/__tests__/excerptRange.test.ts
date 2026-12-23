import { parsePracticeExcerptRange, targetKey } from '../target';
describe('individual excerpt practice targets',()=>{
  test('accepts a single page or inclusive range',()=>{
    expect(parsePracticeExcerptRange(' 3 ','',12)).toEqual({start:3,end:3});
    expect(parsePracticeExcerptRange('3','8',12)).toEqual({start:3,end:8});
  });
  test.each([['',''],['0','1'],['5','3'],['1','13'],['2.5','4'],['1e1','']])('rejects invalid range %s–%s',(start,end)=>{
    expect(()=>parsePracticeExcerptRange(start,end,12)).toThrow();
  });
  test('excerpt is independent of the whole score or another selected range',()=>{
    const key=(segmentId:string|null)=>targetKey({musicId:1,segmentId,partIds:null});
    expect(key('pages:3-8')).not.toBe(key(null));
    expect(key('pages:3-8')).not.toBe(key('pages:3-9'));
    expect(key('pages:3-8')).toBe(key('pages:3-8'));
  });
});
