import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultReviewScheme, validateReviewScheme } from './scheduler';
import type { ReviewScheme } from './types';

const KEY='practice.preferences.v1';
export interface PracticePreferences {
  dailyGoal: number;
  sessionMinutes: number|null;
  method: 'recommended'|'custom';
  scheme: ReviewScheme;
}
export function defaultPracticePreferences(): PracticePreferences {
  return {dailyGoal:30,sessionMinutes:null,method:'recommended',scheme:defaultReviewScheme()};
}
function validMinutes(n: number): boolean {return Number.isInteger(n)&&n>=1&&n<=1440;}
export function validatePracticePreferences(value: PracticePreferences): void {
  if(!validMinutes(value.dailyGoal)||value.sessionMinutes!==null&&!validMinutes(value.sessionMinutes))
    throw new Error('Enter whole minutes between 1 and 1440.');
  if(value.method!=='recommended'&&value.method!=='custom')throw new Error('Unknown scheduling method.');
  validateReviewScheme(value.scheme);
}
export async function loadPracticePreferences(): Promise<PracticePreferences> {
  const raw=await AsyncStorage.getItem(KEY);
  if(raw){
    try {const parsed=JSON.parse(raw) as PracticePreferences;validatePracticePreferences(parsed);return parsed;}catch{/* Recover using the previous daily goal. */}
  }
  const legacy=Number(await AsyncStorage.getItem('practice.dailyGoalMinutes'));
  return {...defaultPracticePreferences(),dailyGoal:validMinutes(legacy)?legacy:30};
}
export async function savePracticePreferences(value: PracticePreferences): Promise<void> {
  validatePracticePreferences(value);
  await AsyncStorage.setItem(KEY,JSON.stringify(value));
}
