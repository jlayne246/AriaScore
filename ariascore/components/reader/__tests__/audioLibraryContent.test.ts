import {createAudioLibraryStore} from '../AudioLibraryContent';

test('menu content survives subscriber remounts and independent stores stay isolated',()=>{
  const reader=createAudioLibraryStore(), other=createAudioLibraryStore();
  const first=jest.fn();
  const unsubscribe=reader.subscribe(first);
  reader.setContent('audio tracks');
  expect(first).toHaveBeenCalledTimes(1);
  unsubscribe();
  expect(reader.getSnapshot()).toBe('audio tracks');
  const second=jest.fn();
  const unsubscribeSecond=reader.subscribe(second);
  reader.setContent('updated tracks');
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
  expect(reader.getSnapshot()).toBe('updated tracks');
  expect(other.getSnapshot()).toBeNull();
  reader.setContent(null);
  expect(reader.getSnapshot()).toBeNull();
  unsubscribeSecond();
});
