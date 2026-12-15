import {keyboardNoteAt,keyboardNoteChanges} from "../pitch";
describe("keyboard touch geometry",()=>{
 test("white and black keys have distinct hit regions",()=>{
  expect(keyboardNoteAt(25,100,50,130)).toBe(12);
  expect(keyboardNoteAt(50,20,50,130)).toBe(13);
  expect(keyboardNoteAt(50,100,50,130)).toBe(14);
  expect(keyboardNoteAt(350,100,50,130)).toBe(24);
  expect(keyboardNoteAt(2450,10,50,130)).toBeNull();
  expect(keyboardNoteAt(10,-1,50,130)).toBeNull();
 });
 test("moving fingers releases only notes that are no longer occupied",()=>{
  expect(keyboardNoteChanges(new Set([60,64,67]),new Set([60,65,67]))).toEqual({off:[64],on:[65]});
 });
});
