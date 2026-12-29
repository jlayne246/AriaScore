import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import type * as Notifications from 'expo-notifications';
import { EVENT_CHANNEL,PRACTICE_CHANNEL,notificationRoute,reminderFingerprint,type DesiredReminder,type ReminderRoute } from './model';

type NativeAPI=typeof Notifications;
export const notificationAvailable=Platform.OS!=='web'&&!!requireOptionalNativeModule('ExpoNotificationScheduler')&&!!requireOptionalNativeModule('ExpoNotificationPermissionsModule');
let apiPromise:Promise<NativeAPI>|undefined;
/** Do not evaluate expo-notifications' native entry point in older runtimes. */
export function notificationAPI():Promise<NativeAPI|null>{
  if(!notificationAvailable)return Promise.resolve(null);
  return apiPromise??=(import('expo-notifications').catch(error=>{apiPromise=undefined;throw error;}));
}
export type ReminderPermission='unavailable'|'granted'|'undetermined'|'denied';
function granted(n:NativeAPI,status:Notifications.NotificationPermissionsStatus){
  return status.granted||status.ios?.status===n.IosAuthorizationStatus.PROVISIONAL||status.ios?.status===n.IosAuthorizationStatus.EPHEMERAL;
}
export async function createReminderChannels(n:NativeAPI){
  if(Platform.OS==='android'){
    await n.setNotificationChannelAsync(EVENT_CHANNEL,{name:'Event reminders',importance:n.AndroidImportance.DEFAULT});
    await n.setNotificationChannelAsync(PRACTICE_CHANNEL,{name:'Practice reminders',importance:n.AndroidImportance.DEFAULT});
  }
}
export async function reminderPermission(request=false):Promise<ReminderPermission>{
  const n=await notificationAPI();if(!n)return 'unavailable';
  let status=await n.getPermissionsAsync();
  if(request&&!granted(n,status)&&status.canAskAgain){
    await createReminderChannels(n);
    status=await n.requestPermissionsAsync({ios:{allowAlert:true,allowSound:true,allowBadge:false}});
  }
  return granted(n,status)?'granted':status.status==='undetermined'?'undetermined':'denied';
}
export async function scheduleReminder(n:NativeAPI,r:DesiredReminder){
  const type=n.SchedulableTriggerInputTypes;
  const trigger:Notifications.NotificationTriggerInput=r.kind==='date'
    ?{type:type.DATE,date:r.at,channelId:r.channelId}
    :r.kind==='daily'?{type:type.DAILY,hour:r.hour,minute:r.minute,channelId:r.channelId}
      :{type:type.WEEKLY,weekday:r.weekday,hour:r.hour,minute:r.minute,channelId:r.channelId};
  await n.scheduleNotificationAsync({identifier:r.id,content:{title:r.title,body:r.body,sound:'default',data:{marker:'ariascore-local-reminder',fingerprint:reminderFingerprint(r),...r.route}},trigger});
}
/** Native taps work for cold start and already-running apps. Only handle our own local notifications. */
export async function startReminderRuntime(onRoute:(route:ReminderRoute)=>void,canPresent:()=>boolean):Promise<()=>void>{
  const n=await notificationAPI();if(!n)return ()=>{};
  n.setNotificationHandler({handleNotification:async notification=>{
    const allowed=!!notificationRoute(notification.request.content.data)&&canPresent();
    return {shouldShowBanner:allowed,shouldShowList:allowed,shouldPlaySound:allowed,shouldSetBadge:false};
  }});
  let lastHandled:string|undefined;
  const handle=(response:Notifications.NotificationResponse|null)=>{
    if(!response||response.actionIdentifier!==n.DEFAULT_ACTION_IDENTIFIER)return;
    const route=notificationRoute(response.notification.request.content.data);
    if(!route)return;
    const key=response.notification.request.identifier+':'+response.notification.date;
    if(key!==lastHandled){lastHandled=key;onRoute(route);}
    n.clearLastNotificationResponse();
  };
  const subscription=n.addNotificationResponseReceivedListener(handle);
  handle(n.getLastNotificationResponse());
  return ()=>{subscription.remove();n.setNotificationHandler(null);};
}
