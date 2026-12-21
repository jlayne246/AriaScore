import { keyboardOverlap, revealScrollOffset } from '../keyboardGeometry';
describe('Practice keyboard geometry',()=>{
  test('does not double compensate for native adjustResize',()=>{
    expect(keyboardOverlap(650,650)).toBe(0);
    expect(keyboardOverlap(620,650)).toBe(0);
    expect(keyboardOverlap(1000,650)).toBe(350);
    expect(keyboardOverlap(1000,null)).toBe(0);
  });
  test('scrolls a field hidden behind the keyboard just into view',()=>{
    expect(revealScrollOffset(100,700,750,100,600)).toBe(266);
  });
  test('does not move a visible input',()=>{
    expect(revealScrollOffset(100,200,250,100,600)).toBe(100);
  });
  test('reveals a field above the scroll viewport and clamps to zero',()=>{
    expect(revealScrollOffset(100,80,130,100,600)).toBe(64);
    expect(revealScrollOffset(10,80,130,100,600)).toBe(0);
  });
  test('handles a tall multiline field and tiny viewport',()=>{
    expect(revealScrollOffset(0,80,750,100,600)).toBe(166);
    expect(revealScrollOffset(15,80,100,100,110)).toBe(15);
  });
});
