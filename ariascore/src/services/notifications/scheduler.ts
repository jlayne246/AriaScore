import { listEvents } from '../events/repository';
import { loadReminderPreferences } from './preferences';
import { reconcilePlan,reminderPlan,notificationRoute,REMINDER_PREFIX } from './model';
import { createReminderChannels,notificationAPI,reminderPermission,scheduleReminder } from './native';

// Serialise all reconciliations. Each run reads committed data afresh, never an old draft.
let queue:Promise<unknown>=Promise.resolve();
export function syncReminders():Promise<void>{
  const work=async()=>{
    const n=await notificationAPI();if(!n)return;
    const preferences=await loadReminderPreferences();
    const allowed=await reminderPermission()==='granted';
    const events=allowed&&preferences.eventsEnabled?await listEvents():[];
    const desired=allowed?reminderPlan(events,preferences,Date.now()):[];
    const existing=(await n.getAllScheduledNotificationsAsync()).map(r=>({id:r.identifier,fingerprint:r.content.data?.fingerprint}));
    const {cancel,schedule}=reconcilePlan(existing,desired);
    for(const id of cancel)await n.cancelScheduledNotificationAsync(id);
    if(allowed&&schedule.length){await createReminderChannels(n);for(const r of schedule)if(r.kind!=='date'||r.at>Date.now())await scheduleReminder(n,r);}
    // Delivered notices are separate from the pending queue. Clear invalidated ones on a best-effort basis.
    const presented=await n.getPresentedNotificationsAsync().catch(()=>[]);
    for(const notice of presented){
      if(!notice.request.identifier.startsWith(REMINDER_PREFIX))continue;
      const route=notificationRoute(notice.request.content.data);
      const valid=route?.kind==='practice'?preferences.practiceEnabled:route?.kind==='event'&&preferences.eventsEnabled&&events.some(e=>e.id===route.eventId&&e.day===route.day&&e.status==='planned'&&e.reminder_minutes!=null);
      if(!allowed||!valid)await n.dismissNotificationAsync(notice.request.identifier).catch(()=>{});
    }
  };
  const next=queue.then(work,work);
  queue=next.catch(()=>{});
  return next;
}
