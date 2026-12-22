import {createCoalescedRefresh,isTransientCatalogueError,retryCatalogueRead,observeCatalogueChanges} from "../catalogueRefresh";

describe("catalogue refresh resilience",()=>{
  it("serializes overlapping refreshes with a single trailing pass",async()=>{
    let release!:()=>void;
    let reads=0;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const refresh=createCoalescedRefresh(async()=>{reads++;if(reads===1)await gate;return reads;});
    const first=refresh();
    await Promise.resolve();
    const second=refresh();
    const third=refresh();
    expect(reads).toBe(1);
    release();
    expect(await first).toBe(2);
    expect(await second).toBe(2);
    expect(await third).toBe(2);
    expect(reads).toBe(2);
  });
  it("retries transient SQLite contention without retrying permanent failures",async()=>{
    let attempts=0;
    const result=await retryCatalogueRead(async()=>{
      if(++attempts<3)throw Error("database is locked");
      return "ready";
    },[0,0]);
    expect(result).toBe("ready");
    expect(attempts).toBe(3);
    expect(isTransientCatalogueError(new Error("no such table"))).toBe(false);
    const permanent=jest.fn(async()=>{throw Error("no such table");});
    await expect(retryCatalogueRead(permanent,[0,0])).rejects.toThrow("no such table");
    expect(permanent).toHaveBeenCalledTimes(1);
  });
  it("defers cloud notifications until idle and cancels refresh on blur",()=>{
    jest.useFakeTimers();
    try{
      let operation:"idle"|"manual"|"automatic"="automatic";
      let change=()=>{};
      let onOperation: (value:"idle"|"manual"|"automatic")=>void=()=>{};
      const refresh=jest.fn();
      const stop=observeCatalogueChanges({
        getOperation:()=>operation,
        onChanges:listener=>{change=listener;return ()=>{};},
        onOperation:listener=>{onOperation=listener;return ()=>{};},
      },refresh);
      change();change();jest.advanceTimersByTime(500);
      expect(refresh).not.toHaveBeenCalled();
      operation="idle";onOperation(operation);change();change();
      jest.advanceTimersByTime(250);
      expect(refresh).toHaveBeenCalledTimes(1);
      change();stop();jest.advanceTimersByTime(250);
      expect(refresh).toHaveBeenCalledTimes(1);
    }finally{jest.useRealTimers();}
  });
});
