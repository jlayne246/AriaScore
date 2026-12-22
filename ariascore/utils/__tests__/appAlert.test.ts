import {AlertQueue,resolveAlertIcon} from "../appAlert";
describe("app alert queue",()=>{
 it("isolates a scanner-local discard dialog from the application alert queue",()=>{
  const app=new AlertQueue(), scanner=new AlertQueue(),discard=jest.fn();
  app.enqueue("Background alert");
  scanner.enqueue("Discard scan?",undefined,[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:discard}],{icon:"delete",cancelable:true});
  scanner.take(scanner.snapshot()!.id)?.();
  expect(discard).not.toHaveBeenCalled();
  expect(scanner.snapshot()).toBeNull();
  expect(app.snapshot()?.title).toBe("Background alert");
 });
 it("serializes requests and runs a selected action once after dismissal",()=>{
  const q=new AlertQueue(),action=jest.fn();q.enqueue("First","Message",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:action}]);q.enqueue("Second");
  const id=q.snapshot()!.id;const done=q.take(id,1)!;expect(q.snapshot()).toBeNull();expect(q.take(id,1)).toBeUndefined();expect(action).not.toHaveBeenCalled();
  done();done();expect(action).toHaveBeenCalledTimes(1);expect(q.snapshot()?.title).toBe("Second");
 });
 it("never confirms a destructive action on back and honors dismiss callback",()=>{
  const q=new AlertQueue(),cancel=jest.fn(),remove=jest.fn(),dismiss=jest.fn();q.enqueue("Delete",undefined,[{text:"Cancel",style:"cancel",onPress:cancel},{text:"Delete",style:"destructive",onPress:remove}],{cancelable:true,onDismiss:dismiss});q.take(q.snapshot()!.id)?.();expect(dismiss).toHaveBeenCalledTimes(1);expect(remove).not.toHaveBeenCalled();expect(cancel).not.toHaveBeenCalled();
 });
 it("handles noncancelable requests and callbacks that enqueue more requests",()=>{
  const q=new AlertQueue();q.enqueue("First",undefined,[{text:"OK",onPress:()=>q.enqueue("Next")}],{cancelable:false});expect(q.take(q.snapshot()!.id)).toBeUndefined();q.take(q.snapshot()!.id,0)?.();expect(q.snapshot()?.title).toBe("Next");
 });
});

describe("contextual alert icons",()=>{
 const buttons=[{text:"Cancel",style:"cancel" as const},{text:"Continue"}];
 it("uses cloud and sync icons for connection and synchronization",()=>{
  expect(resolveAlertIcon({title:"Connect Google Drive",buttons})).toBe("cloud");
  expect(resolveAlertIcon({title:"Enable automatic sync?",buttons})).toBe("sync");
 });
 it("distinguishes destructive actions, warnings and information",()=>{
  expect(resolveAlertIcon({title:"Delete score?",buttons:[{text:"Delete",style:"destructive"}]})).toBe("delete");
  expect(resolveAlertIcon({title:"Upload failed",buttons:[{text:"OK"}]})).toBe("warning");
  expect(resolveAlertIcon({title:"Backup details",buttons:[{text:"OK"}]})).toBe("backup");
  expect(resolveAlertIcon({title:"Details",buttons:[{text:"OK"}]})).toBe("info");
  expect(resolveAlertIcon({title:"Continue?",buttons})).toBe("confirm");
 });
 it("allows explicit semantic context",()=>expect(resolveAlertIcon({title:"Continue?",buttons,options:{icon:"cloud"}})).toBe("cloud"));
});
