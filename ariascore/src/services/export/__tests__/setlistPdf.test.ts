import { PDFDocument, PDFArray, PDFDict, PDFName, degrees } from "pdf-lib";
import { createSetlistPdf } from "../setlistPdf";
import type { Annotation } from "../../annotations/types";

describe("setlist PDF",()=>{
  it("preserves order, dimensions, excerpts, repeated scores and entry-local links",async()=>{
    const score=await PDFDocument.create();score.addPage([100,200]);score.addPage([300,400]).setRotation(degrees(90));score.addPage([500,600]);
    const source=await score.saveAsBase64();
    const annotations:Annotation[]=[{id:"link",pageIndex:1,type:"link",appearance:"hotspot",color:"#000000",opacity:1,createdAt:1,updatedAt:1,size:0.05,position:{x:0.5,y:0.5},targetPageIndex:2}];
    const output=await PDFDocument.load(await createSetlistPdf([{source,title:"A",startPage:2,endPage:3,annotations},{source,title:"B",startPage:1,endPage:1},{source,title:"A again",startPage:2,endPage:3,annotations}]));
    expect(output.getPages().map(p=>p.getWidth())).toEqual([300,500,100,300,500]);
    expect(output.getPage(0).getRotation().angle).toBe(90);
    for(const [from,to] of [[0,1],[3,4]]){
      const annots=output.getPage(from).node.Annots()!;
      const link=output.context.lookup(annots.get(0),PDFDict);
      const dest=link.lookup(PDFName.of("Dest"),PDFArray);
      expect(dest.get(0).toString()).toBe(output.getPage(to).ref.toString());
    }
    const excluded=await PDFDocument.load(await createSetlistPdf([{source,title:"Excerpt",startPage:2,endPage:2,annotations},{source,title:"Other",startPage:3,endPage:3}]));
    expect(excluded.getPage(0).node.Annots()?.size()??0).toBe(0);
  });
  it("rejects empty or invalid setlists",async()=>{
    await expect(createSetlistPdf([])).rejects.toThrow("no pages");
    const doc=await PDFDocument.create();doc.addPage();
    await expect(createSetlistPdf([{source:await doc.saveAsBase64(),title:"Invalid",startPage:1,endPage:2}])).rejects.toThrow("Invalid page range");
  });
});
