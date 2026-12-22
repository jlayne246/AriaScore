/** Serialize catalogue reads while preserving one trailing refresh request. */
export function createCoalescedRefresh<T>(read:()=>Promise<T>):()=>Promise<T>{
  let running:Promise<T>|null=null;
  let requested=false;
  return ()=>{
    requested=true;
    if(!running){
      running=Promise.resolve().then(async()=>{
        try{
          let result:T;
          do{requested=false;result=await read();}while(requested);
          return result;
        }finally{running=null;}
      });
    }
    return running;
  };
}

export function isTransientCatalogueError(error:unknown):boolean{
  const candidate=error as {code?:unknown;message?:unknown}|null;
  const detail=String(candidate?.code??"")+" "+String(candidate?.message??error);
  return /SQLITE_BUSY|SQLITE_LOCKED|database(?: table| schema)? is (?:locked|busy)|database (?:locked|busy)|SQLite error (?:5|6)\b/i.test(detail);
}

export async function retryCatalogueRead<T>(read:()=>Promise<T>,delays:readonly number[]=[180,450,900]):Promise<T>{
  for(let attempt=0;;attempt++){
    try{return await read();}
    catch(error){
      if(!isTransientCatalogueError(error)||attempt>=delays.length)throw error;
      await new Promise<void>(resolve=>setTimeout(resolve,delays[attempt]));
    }
  }
}

type Operation="idle"|"manual"|"automatic";
type CatalogueEvents={
  getOperation:()=>Operation;
  onChanges:(listener:()=>void)=>()=>void;
  onOperation:(listener:(operation:Operation)=>void)=>()=>void;
};

/** Burst notifications are collapsed, and no background refresh is
 * initiated by a cloud notification while sync is still writing. */
export function observeCatalogueChanges(source:CatalogueEvents,refresh:()=>void,delay=200):()=>void{
  let previous=source.getOperation();
  let timer:ReturnType<typeof setTimeout>|undefined;
  let active=true;
  const schedule=()=>{
    if(!active||source.getOperation()!=="idle")return;
    if(timer!==undefined)clearTimeout(timer);
    timer=setTimeout(()=>{
      timer=undefined;
      if(active&&source.getOperation()==="idle")refresh();
    },delay);
  };
  const offChanges=source.onChanges(schedule);
  const offOperation=source.onOperation(next=>{
    if(previous!=="idle"&&next==="idle")schedule();
    previous=next;
  });
  return ()=>{active=false;if(timer!==undefined)clearTimeout(timer);offChanges();offOperation();};
}
