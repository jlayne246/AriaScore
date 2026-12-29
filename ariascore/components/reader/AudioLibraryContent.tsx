import React,{useSyncExternalStore,type ReactNode} from "react";

/** Passes only the management UI to the popup's renderer. The playback owner
 * stays mounted in the Reader, even if the popup is remeasured or unmounted. */
export function createAudioLibraryStore(){
  let content:ReactNode=null;
  const listeners=new Set<()=>void>();
  return {
    getSnapshot:()=>content,
    subscribe:(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};},
    setContent:(next:ReactNode)=>{if(content===next)return;content=next;listeners.forEach(listener=>listener());},
  };
}
export type AudioLibraryStore=ReturnType<typeof createAudioLibraryStore>;
export function AudioLibraryContent({store}:{store:AudioLibraryStore}){
  const content=useSyncExternalStore(store.subscribe,store.getSnapshot,store.getSnapshot);
  return <>{content}</>;
}
