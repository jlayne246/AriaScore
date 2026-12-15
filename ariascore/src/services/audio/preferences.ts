import AsyncStorage from "@react-native-async-storage/async-storage";
import {getDatabase} from "../../../utils/database";
export const musicDefaults={metronome:{bpm:96,beats:4,subdivision:1,accentMask:1,volume:0.7,unit:4,flash:false},keyboard:{a4:440,volume:0.6,keyWidth:52,keyHeight:130,center:28.5,locked:false,sustain:true}};
type Preferences=typeof musicDefaults;
const key="ariascore.musicUtilities.v1";
let queue:Promise<unknown>=Promise.resolve();
let migration:Promise<void>|null=null;
const number=(v:unknown,fallback:number,min:number,max:number)=>typeof v==="number"&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function normalizeMusicPreferences(raw:unknown):Preferences {
 const x=(raw&&typeof raw==="object"?raw:{}) as Partial<Preferences>;
 const m=x.metronome??musicDefaults.metronome,k=x.keyboard??musicDefaults.keyboard;
 const beats=Math.round(number(m.beats,4,1,12));
 return {metronome:{bpm:Math.round(number(m.bpm,96,20,300)),beats,subdivision:Math.round(number(m.subdivision,1,1,4)),accentMask:Math.round(number(m.accentMask,1,0,4095))&((1<<beats)-1),volume:number(m.volume,0.7,0,1),unit:[2,2.5,4,4.5,8].includes(m.unit)?m.unit:4,flash:m.flash===true},keyboard:{a4:Math.round(number(k.a4,440,415,466)),volume:number(k.volume,0.6,0,1),keyWidth:number(k.keyWidth,52,24,96),keyHeight:number(k.keyHeight,130,72,300),center:number(k.center,28.5,0,49),locked:k.locked===true,sustain:k.sustain!==false}};
}
export function migrateLegacyMusicPreferences(){
 if(!migration)migration=(async()=>{
  const raw=await AsyncStorage.getItem(key);
  if(raw!==null){const db=await getDatabase();await db.runAsync("INSERT INTO reader_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO NOTHING",key,JSON.stringify(normalizeMusicPreferences(JSON.parse(raw))));await AsyncStorage.removeItem(key);}
 })().catch(e=>{migration=null;throw e;});
 return migration;
}
async function load(){await migrateLegacyMusicPreferences();const db=await getDatabase();const row=await db.getFirstAsync<{value:string}>("SELECT value FROM reader_settings WHERE key=?",key);return normalizeMusicPreferences(row?.value?JSON.parse(row.value):null);}
export function readMusicPreferences():Promise<Preferences>{const next=queue.then(load);queue=next.catch(()=>{});return next;}
export function saveMusicPreferences<K extends keyof Preferences>(section:K,patch:Partial<Preferences[K]>){const next=queue.then(async()=>{const old=await load();const next=normalizeMusicPreferences({...old,[section]:{...old[section],...patch}});const db=await getDatabase();await db.runAsync("INSERT INTO reader_settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",key,JSON.stringify(next));});queue=next.catch(()=>{});return next;}
