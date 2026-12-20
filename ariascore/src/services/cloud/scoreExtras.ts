import { validateAnnotationRecords } from "../annotations/annotationBackup";
import { defaultAnnotationLayers, type Annotation, type AnnotationLayer } from "../annotations/types";
import { canonicalJson } from "./revisionCodec";
import type { JsonValue } from "./types";
export type ExtraKind = "annotation-document" | "score-bookmarks" | "score-labels";
export interface PortableLabel {id:string;name:string;colour:string|null}
export interface PortableBookmark { id:string; page:number; label:string|null; createdAt:string }
export interface AnnotationDocument { annotations:Annotation[]; layers:AnnotationLayer[] }
export type ExtraData =
  | { kind:"annotation-document"; pdfHash:string; document:AnnotationDocument }
  | { kind:"score-bookmarks"; pdfHash:string; bookmarks:PortableBookmark[] }
  | { kind:"score-labels"; pdfHash:string; labels:PortableLabel[] };
export function decodeExtra(kind:ExtraKind,value:unknown):ExtraData {
  if (!value || typeof value!=="object" || Array.isArray(value)) throw new Error("Invalid score supplement");
  const v=value as Record<string,unknown>;
  if(typeof v.pdfHash!=="string"||! /^[a-f0-9]{64}$/.test(v.pdfHash)) throw new Error("Invalid supplement PDF fingerprint");
  if(kind==="annotation-document"){
    if(!v.document||typeof v.document!=="object"||Array.isArray(v.document))throw new Error("Invalid annotation document");
    const d=v.document as Record<string,unknown>;
    const valid=validateAnnotationRecords([{musicId:1,updatedAt:0,annotations:d.annotations,layers:d.layers}])[0];
    return {kind,pdfHash:v.pdfHash,document:{annotations:valid.annotations,layers:valid.layers??defaultAnnotationLayers()}};
  }
  if(kind==="score-labels"){
    if(!Array.isArray(v.labels)||v.labels.length>10000)throw Error("Invalid label collection");
    const seen=new Set<string>();
    const labels=v.labels.map((value:unknown):PortableLabel=>{
      if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid label");
      const l=value as Record<string,unknown>;
      if(typeof l.id!=="string"||! /^[A-Za-z0-9_-]{1,128}$/.test(l.id)||seen.has(l.id)||
         typeof l.name!=="string"||!l.name.trim()||l.name.length>2048||
         (l.colour!==null&&(typeof l.colour!=="string"||l.colour.length>128)))throw Error("Invalid or duplicate label");
      seen.add(l.id);
      return {id:l.id,name:l.name,colour:l.colour as string|null};
    }).sort((a,b)=>a.id.localeCompare(b.id));
    return {kind,pdfHash:v.pdfHash,labels};
  }
  if(!Array.isArray(v.bookmarks)||v.bookmarks.length>10000)throw new Error("Invalid bookmark collection");
  const seen=new Set<string>();
  const bookmarks=v.bookmarks.map((b:unknown):PortableBookmark=>{
    if(!b||typeof b!=="object"||Array.isArray(b))throw new Error("Invalid bookmark");
    const x=b as Record<string,unknown>;
    if(typeof x.id!=="string"||! /^[A-Za-z0-9_-]{1,128}$/.test(x.id)||seen.has(x.id)||
       typeof x.page!=="number"||!Number.isSafeInteger(x.page)||x.page<1||
       (x.label!==null&&(typeof x.label!=="string"||x.label.length>2048))||
       typeof x.createdAt!=="string"||x.createdAt.length>128)throw new Error("Invalid or duplicate bookmark");
    seen.add(x.id);
    return {id:x.id,page:x.page,label:x.label as string|null,createdAt:x.createdAt};
  });
  bookmarks.sort((a,b)=>a.id.localeCompare(b.id));
  return {kind,pdfHash:v.pdfHash,bookmarks};
}
export function extraValue(extra:ExtraData):JsonValue {
  return JSON.parse(JSON.stringify(extra)) as JsonValue;
}
export function sameExtra(a:ExtraData,b:ExtraData):boolean {
  return canonicalJson(extraValue(a))===canonicalJson(extraValue(b));
}
export function emptyExtra(extra:ExtraData):boolean {
  return extra.kind==="score-labels"?extra.labels.length===0:extra.kind==="score-bookmarks"?extra.bookmarks.length===0:
    extra.document.annotations.length===0&&canonicalJson(extra.document.layers)===canonicalJson(defaultAnnotationLayers());
}
