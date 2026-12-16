import type {AlertButton,AlertOptions} from "react-native";

export interface AppAlertRequest {
  id:number; title:string; message?:string; buttons:AlertButton[]; options?:AlertOptions;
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
  enqueue(title:string,message?:string,buttons?:AlertButton[],options?:AlertOptions){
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
export const AppAlert={alert:(title:string,message?:string,buttons?:AlertButton[],options?:AlertOptions)=>appAlertQueue.enqueue(title,message,buttons,options)};
