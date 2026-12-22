import type { Priority } from './types';

export const PRIORITIES: Priority[] = ['very-low','low','normal','high','very-high'];
export const PRIORITY_RANK: Record<Priority,number> = {'very-low':1,low:2,normal:3,high:4,'very-high':5};
export function priorityLabel(p:Priority){return ['Very low','Low','Normal','High','Very high'][PRIORITY_RANK[p]-1];}
export function legacyPriority(p:Priority){return PRIORITY_RANK[p]<3?'low':PRIORITY_RANK[p]>3?'high':'normal';}
/** Numeric persistence, with legacy text retained for older app versions. */
export function prioritySql(column:string){return `CASE ${column} WHEN 1 THEN 'very-low' WHEN 2 THEN 'low' WHEN 4 THEN 'high' WHEN 5 THEN 'very-high' ELSE 'normal' END`;}
/** Allocate at least one minute per activity; distribute the remainder proportionally. */
export function weightedMinutes(total:number,priorities:Priority[]):string[]{
  if(!priorities.length)return [];
  const remaining=Math.max(0,total-priorities.length),sum=priorities.reduce((n,p)=>n+PRIORITY_RANK[p],0);
  const shares=priorities.map(p=>remaining*PRIORITY_RANK[p]/sum);
  const minutes=shares.map(n=>1+Math.floor(n));
  let extra=remaining-shares.reduce((n,v)=>n+Math.floor(v),0);
  const order=shares.map((v,i)=>({i,remainder:v-Math.floor(v)})).sort((a,b)=>b.remainder-a.remainder||PRIORITY_RANK[priorities[b.i]]-PRIORITY_RANK[priorities[a.i]]||a.i-b.i);
  for(const {i} of order){if(extra--<=0)break;minutes[i]++;}
  return minutes.map(String);
}
