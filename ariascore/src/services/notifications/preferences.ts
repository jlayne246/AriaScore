import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultReminderPreferences,validateReminderPreferences,type ReminderPreferences } from './model';

const KEY='ariascore.reminders.v1';
export async function loadReminderPreferences():Promise<ReminderPreferences>{
  const raw=await AsyncStorage.getItem(KEY);
  if(raw)try{const preferences=JSON.parse(raw);validateReminderPreferences(preferences);return preferences;}catch{/* Invalid stored settings are safely opt-out. */}
  return defaultReminderPreferences();
}
export async function saveReminderPreferences(preferences:ReminderPreferences){
  validateReminderPreferences(preferences);
  await AsyncStorage.setItem(KEY,JSON.stringify(preferences));
}
