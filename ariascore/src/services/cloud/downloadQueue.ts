/** Resume after the last attempted identity, including if the item has since
 * been downloaded and disappeared from the missing-entity query. */
export function rotateMissingDownloads<T extends {entity_id:string}>(ordered:T[], after?:string):T[]{
  if(!after||!ordered.length)return ordered;
  const exact=ordered.findIndex(row=>row.entity_id===after);
  // Order is SQLite's ascending binary order. IDs are opaque ASCII UUIDs.
  const next=exact>=0?exact+1:ordered.findIndex(row=>row.entity_id>after);
  if(next<=0||next>=ordered.length)return ordered;
  return [...ordered.slice(next),...ordered.slice(0,next)];
}
export function shouldContinueDownloads(attempted:number, succeeded:number, limit:number, candidates:number):boolean{
  return Number.isFinite(limit)&&attempted>=limit&&succeeded>0&&candidates>attempted;
}
