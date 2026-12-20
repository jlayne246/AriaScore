import type {ExtraKind} from "./scoreExtras";
export interface BulkOptions {annotations:boolean;bookmarks:boolean;labels:boolean;setlists:boolean}
export const DEFAULT_BULK_OPTIONS:BulkOptions={annotations:true,bookmarks:true,labels:true,setlists:true};
export interface BulkScore {id:number;cloudId:string;title:string}
export interface BulkSetlist {id:number;cloudId:string;name:string}
export interface BulkPlan {
  accountId:string;rootId:string;scores:BulkScore[];setlists:BulkSetlist[];options:BulkOptions;
  estimatedPdfBytes:number;pdfCandidates:number;unreadable:number;quotaRemaining?:number;
}
export type BulkTask =
 | {kind:"score";score:BulkScore}
 | {kind:"extra";score:BulkScore;extra:ExtraKind}
 | {kind:"setlist";setlist:BulkSetlist};
export interface BulkProgress {done:number;total:number;published:number;unchanged:number;skipped:number;current:string;issues:string[];cancelled:boolean;stopped:boolean}
export function makeBulkTasks(plan:BulkPlan):BulkTask[]{
 const tasks:BulkTask[]=plan.scores.map(score=>({kind:"score",score}));
 const kinds:ExtraKind[]=[];
 if(plan.options.annotations)kinds.push("annotation-document");
 if(plan.options.bookmarks)kinds.push("score-bookmarks");
 if(plan.options.labels)kinds.push("score-labels");
 for(const score of plan.scores)for(const extra of kinds)tasks.push({kind:"extra",score,extra});
 for(const setlist of plan.setlists)tasks.push({kind:"setlist",setlist});
 return tasks;
}
export function taskLabel(task:BulkTask):string{
 return task.kind==="setlist"?task.setlist.name+" · setlist":task.score.title+(task.kind==="extra"?" · "+task.extra.replace(/-/g," "):" · score");
}
export class BulkSkip extends Error {}
export function safeBulkMessage(error:unknown):string{
 const m=error instanceof Error?error.message:"Cloud operation failed.";
 return /https?:|Bearer |access_token|upload_id/i.test(m)?"Cloud request failed. Check connection and authorization.":m;
}
/** No concurrent transfers. A transport failure stops the run; known
 * conflicts skip the affected item and its dependent supplements. */
export async function runBulkTasks(tasks:BulkTask[],execute:(task:BulkTask)=>Promise<boolean>,cancel:()=>boolean,report:(p:BulkProgress)=>void):Promise<BulkProgress>{
 const p:BulkProgress={done:0,total:tasks.length,published:0,unchanged:0,skipped:0,current:"Preparing",issues:[],cancelled:false,stopped:false};
 const failed=new Set<string>();
 const emit=()=>report({...p,issues:[...p.issues]});
 emit();
 for(const task of tasks){
   if(cancel()){p.cancelled=true;break;}
   p.current=taskLabel(task);emit();
   try{
     if(task.kind==="extra"&&failed.has(task.score.cloudId))throw new BulkSkip("Score publication was skipped.");
     if(await execute(task))p.published++;else p.unchanged++;
   }catch(e){
     if(task.kind==="score")failed.add(task.score.cloudId);
     const message=taskLabel(task)+": "+safeBulkMessage(e);
     if(p.issues.length<100)p.issues.push(message);
     if(e instanceof BulkSkip)p.skipped++;
     else{p.stopped=true;break;}
   }
   p.done++;emit();
 }
 if(!p.stopped&&cancel()&&p.done<tasks.length)p.cancelled=true;
 p.current=p.stopped?"Stopped — retry to continue":p.cancelled?"Cancelled — completed transfers retained":"Finished";emit();
 return {...p,issues:[...p.issues]};
}

export type BulkOutcome = "success"|"attention"|"cancelled"|"stopped";
export function bulkOutcome(progress:BulkProgress):BulkOutcome {
  if(progress.stopped)return "stopped";
  if(progress.cancelled)return "cancelled";
  if(progress.skipped>0||progress.issues.length>0||progress.done!==progress.total)return "attention";
  return "success";
}
