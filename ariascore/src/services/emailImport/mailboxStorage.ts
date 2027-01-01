import {requireOptionalNativeModule} from "expo-modules-core";
import {Platform} from "react-native";
import {validateEnrollment,type EmailEnrollment} from "./client";

type Vault={readEmailMailbox():Promise<string|null>;writeEmailMailbox(value:string):Promise<void>;clearEmailMailbox():Promise<void>};
export type SavedMailbox={token:string;enrollment?:EmailEnrollment};
const native=Platform.OS==="android"?requireOptionalNativeModule<Partial<Vault>>("AriaScoreCloudAuth"):null;
export const mailboxStorageAvailable=Boolean(native?.readEmailMailbox&&native?.writeEmailMailbox&&native?.clearEmailMailbox);

export function encodeMailbox(origin:string,mailbox:SavedMailbox):string {
 if(!/^[a-f0-9]{64}$/.test(mailbox.token))throw Error("Invalid mailbox access key.");
 if(mailbox.enrollment&&validateEnrollment(mailbox.enrollment).token!==mailbox.token)throw Error("Mailbox enrollment does not match.");
 return JSON.stringify({version:1,origin,token:mailbox.token,enrollment:mailbox.enrollment});
}
export function decodeMailbox(origin:string,raw:string):SavedMailbox {
 const record=JSON.parse(raw);
 if(record?.version!==1||record.origin!==origin||typeof record.token!=="string"||!/^[a-f0-9]{64}$/.test(record.token))throw Error("Invalid saved mailbox.");
 const enrollment=record.enrollment===undefined?undefined:validateEnrollment(record.enrollment);
 if(enrollment&&enrollment.token!==record.token)throw Error("Mailbox enrollment does not match.");
 return {token:record.token,enrollment};
}
export async function loadMailbox(origin:string):Promise<SavedMailbox|undefined>{
 if(!mailboxStorageAvailable)return;
 const raw=await native!.readEmailMailbox!();
 return raw===null?undefined:decodeMailbox(origin,raw);
}
export async function saveMailbox(origin:string,mailbox:SavedMailbox):Promise<boolean>{
 if(!mailboxStorageAvailable)return false;
 await native!.writeEmailMailbox!(encodeMailbox(origin,mailbox));
 return true;
}
export async function clearMailbox():Promise<void>{
 if(mailboxStorageAvailable)await native!.clearEmailMailbox!();
}
