// Keep event/database mutation code independent of native modules and the scheduler.
const listeners=new Set<()=>Promise<unknown>>();
export function subscribeReminderInvalidation(listener:()=>Promise<unknown>){
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
export async function invalidateReminders(){
  // Notification failures must not turn a committed database change into a failed save.
  await Promise.allSettled([...listeners].map(async listener=>listener()));
}
