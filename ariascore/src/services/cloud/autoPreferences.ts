import AsyncStorage from "@react-native-async-storage/async-storage";
type Scope={accountId:string;rootId:string};
const key=(s:Scope)=>"ariascore.cloud.auto.v1:"+JSON.stringify([s.accountId,s.rootId]);
export async function automaticSyncEnabled(s:Scope):Promise<boolean>{return (await AsyncStorage.getItem(key(s)))==="true";}
export async function setAutomaticSync(s:Scope,enabled:boolean):Promise<void>{await AsyncStorage.setItem(key(s),String(enabled));}
export interface AutoStatus{at:number;checked:number;changed:number;needsReview:number;message:string}
export async function saveAutoStatus(s:Scope,status:AutoStatus){await AsyncStorage.setItem(key(s)+":status",JSON.stringify(status));}
export async function readAutoStatus(s:Scope):Promise<AutoStatus|undefined>{const raw=await AsyncStorage.getItem(key(s)+":status");return raw?JSON.parse(raw) as AutoStatus:undefined;}

// Old stored true values never reactivate retired Drive Inbox discovery.
export async function discoveryEnabled(_s:Scope):Promise<boolean>{return false;}
export async function setDiscovery(s:Scope,enabled:boolean):Promise<void>{if(enabled)throw new Error("Drive Inbox discovery is retired.");await AsyncStorage.setItem(key(s)+":discovery","false");}
