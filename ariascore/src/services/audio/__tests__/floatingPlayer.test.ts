import {audioCloseAction,audioPlayerPresentation,shouldLoadAudioTrack,clampPlayer,playerPoint,snapPlayer,MINI_WIDTH,MINI_HEIGHT} from '../floatingPlayer';
const size={width:MINI_WIDTH,height:MINI_HEIGHT};
test('a loaded track collapses instead of closing, even while paused',()=>{
  expect(audioCloseAction('playback',true)).toBe('collapse');
  expect(audioCloseAction('playback',false)).toBe('close');
  expect(audioCloseAction('recording',true)).toBe('close');
});
test('drag remains inside viewport and snaps to closest edge',()=>{
  const view={width:800,height:1000};
  expect(clampPlayer({x:-200,y:2000},view,size)).toEqual({x:12,y:940});
  expect(snapPlayer({x:-200,y:2000},view,size)).toEqual({side:'left',vertical:1});
  expect(snapPlayer({x:700,y:-12},view,size)).toEqual({side:'right',vertical:0});
});
test('relative anchor survives orientation and expanded player size changes',()=>{
  const anchor={side:'right' as const,vertical:0.5};
  expect(playerPoint(anchor,{width:800,height:1000},size)).toEqual({x:692,y:476});
  expect(playerPoint(anchor,{width:1000,height:800},{width:360,height:400})).toEqual({x:628,y:200});
  expect(playerPoint(anchor,{width:96,height:48},size)).toEqual({x:0,y:0});
});

test('the player stays hidden until a track is selected and is independent of the menu',()=>{
  expect(audioPlayerPresentation('playback',false,true,true)).toBe('hidden');
  expect(audioPlayerPresentation('playback',true,true,true)).toBe('expanded');
  expect(audioPlayerPresentation('playback',true,false,true)).toBe('collapsed');
  expect(audioPlayerPresentation('playback',true,true,false)).toBe('hidden');
  expect(audioPlayerPresentation('recording',false,false,true)).toBe('recording');
});
test('selecting the current audio again never reloads the native track',()=>{
  expect(shouldLoadAudioTrack('a','a')).toBe(false);
  expect(shouldLoadAudioTrack('a','b')).toBe(true);
  expect(shouldLoadAudioTrack(undefined,'a')).toBe(true);
});
