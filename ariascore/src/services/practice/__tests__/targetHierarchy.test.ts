import { partitionScoreTargets, targetKey } from '../target';

test('whole score comes first regardless of input order or custom label; passages and parts are sub-targets', () => {
  const make = (segmentId: string | null, partIds: string[] | null, label: string) => ({
    music_id: 1, identity_key: targetKey({musicId:1,segmentId,partIds}), label,
  });
  const page = make('pages:2-3',null,'Verse 6');
  const hand = make(null,['left-hand'],'Left hand');
  const both = make('pages:3-4',['pedals'],'Pedals passage');
  const whole = make(null,null,'Entire piece');
  expect(partitionScoreTargets([page,hand,whole,both])).toEqual({whole:[whole],subTargets:[page,hand,both]});
  expect(partitionScoreTargets([page,hand])).toEqual({whole:[],subTargets:[page,hand]});
  expect(partitionScoreTargets([])).toEqual({whole:[],subTargets:[]});
});
