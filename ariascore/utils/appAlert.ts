import type {AlertButton,AlertOptions} from "react-native";

export type AlertIconKind="cloud"|"sync"|"delete"|"warning"|"info"|"confirm"|"download"|"upload"|"backup"|"restore"|"annotation"|"success"|"logout"|"update";
export interface AppAlertOptions extends AlertOptions { icon?:AlertIconKind }
export interface AppAlertRequest {
  id:number; title:string; message?:string; buttons:AlertButton[]; options?:AppAlertOptions;
}
/** Shared queue; only the host renders a dialog. Requests from services and
 * components use the same path without depending on a navigation screen. */
export class AlertQueue {
  private nextId=1;
  private pending:AppAlertRequest[]=[];
  private current:AppAlertRequest|null=null;
  private closing=false;
  private listeners=new Set<()=>void>();
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};};
  snapshot=()=>this.current;
  private emit(){for(const listener of this.listeners)listener();}
  private advance(){if(this.closing||this.current)return;this.current=this.pending.shift()??null;this.emit();}
  enqueue(title:string,message?:string,buttons?:AlertButton[],options?:AppAlertOptions){
    this.pending.push({id:this.nextId++,title,message,buttons:buttons?.length?[...buttons]:[{text:"OK"}],options});
    this.advance();
  }
  /** Take exactly one response. Complete after the modal has been dismissed. */
  take(id:number,index?:number):(()=>void)|undefined{
    const request=this.current;
    if(!request||request.id!==id||this.closing)return;
    if(index!==undefined&&(!Number.isInteger(index)||index<0||index>=request.buttons.length))return;
    if(index===undefined&&request.options?.cancelable!==true&&!request.buttons.some(b=>b.style==="cancel"))return;
    if(index===undefined&&request.options?.cancelable===false)return;
    this.closing=true;this.current=null;this.emit();
    let completed=false;
    return ()=>{
      if(completed)return;completed=true;
      try{
        if(index!==undefined)request.buttons[index].onPress?.();
        else if(request.options?.onDismiss)request.options.onDismiss();
        else request.buttons.find(b=>b.style==="cancel")?.onPress?.();
      }finally{this.closing=false;this.advance();}
    };
  }
}
export const appAlertQueue=new AlertQueue();
export const AppAlert={alert:(title:string,message?:string,buttons?:AlertButton[],options?:AppAlertOptions)=>appAlertQueue.enqueue(title,message,buttons,options)};

/** Explicit context wins; legacy callers receive a conservative title/action
 * based default. Destructive controls are always styled independently. */
export function resolveAlertIcon(request:Pick<AppAlertRequest,"title"|"buttons"|"options">):AlertIconKind{
 if(request.options?.icon)return request.options.icon;
 const title=request.title.toLowerCase();
 const destructive=request.buttons.some(b=>b.style==="destructive");
 if(destructive&&/\b(delete|remove|clear|erase|discard|drop)\b/.test(title))return "delete";
 if(/\b(disconnect|sign out|log out)\b/.test(title))return "logout";
 if(/\b(error|failed|unable|could not|conflict|warning|invalid|unavailable|required|interrupted)\b/.test(title))return "warning";
 if(/\b(reset|overwrite|replace)\b/.test(title)||destructive)return "warning";
 if(/\b(restore|restoration)\b/.test(title))return "restore";
 if(/\b(backup|backups)\b/.test(title))return "backup";
 if(/\b(connect)\b/.test(title)&&/\b(google drive|cloud)\b/.test(title))return "cloud";
 if(/\b(sync|synchronisation|synchronization|refresh cloud)\b/.test(title))return "sync";
 if(/\b(publish|upload)\b/.test(title))return "upload";
 if(/\b(download|retrieve)\b/.test(title))return "download";
 if(/\b(update|updates)\b/.test(title))return "update";
 if(/\b(annotation|annotations|layers)\b/.test(title))return "annotation";
 if(/\b(saved|completed|complete|success|successful)\b/.test(title))return "success";
 return request.buttons.length>1?"confirm":"info";
}
