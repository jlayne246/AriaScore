import {AlertQueue} from "../appAlert";
describe("app alert queue",()=>{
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
