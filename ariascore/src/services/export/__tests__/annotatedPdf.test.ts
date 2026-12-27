import { PDFDocument, degrees } from "pdf-lib";
import { createAnnotatedPdf, pageGeometry } from "../annotatedPdf";
import type { Annotation } from "../../annotations/types";

const common={id:"a",pageIndex:1,color:"#FF0000",opacity:0.5,createdAt:1,updatedAt:1};
describe("annotated PDF",()=>{
  it("preserves selected source pages and adds ink, symbols and links",async()=>{
    const source=await PDFDocument.create();
    source.addPage([200,300]); source.addPage([400,600]); source.addPage([500,700]);
    const annotations:Annotation[]=[
      {...common,type:"pen",strokeWidth:0.004,points:[{x:0.1,y:0.2},{x:0.3,y:0.4}]},
      {...common,id:"s",type:"symbol",glyph:"accidentalSharp",size:0.04,position:{x:0.5,y:0.5}},
      {...common,id:"t",type:"text",text:"Allegro",font:"system",size:0.03,position:{x:0.5,y:0.3}},
      {...common,id:"l",type:"link",appearance:"hotspot",size:0.05,position:{x:0.2,y:0.2},targetPageIndex:2},
    ];
    const output=await PDFDocument.load(await createAnnotatedPdf(await source.saveAsBase64(),annotations,{start:2,end:3}));
    expect(output.getPageCount()).toBe(2);
    expect(output.getPage(0).getSize()).toEqual({width:400,height:600});
    expect(output.getPage(0).node.Annots()?.size()).toBe(1);
    expect(output.getPage(0).node.Contents()).toBeDefined();
  });
  it("exports stretchable crescendo and diminuendo without affecting legacy stamps",async()=>{
    const source=await PDFDocument.create();
    source.addPage([400,600]);
    const shared={...common,pageIndex:0,type:"symbol" as const,size:0.04,position:{x:0.5,y:0.5}};
    const annotations:Annotation[]=[
      {...shared,id:"cres",glyph:"dynamicCrescendoHairpin",hairpinLength:0.35},
      {...shared,id:"dim",glyph:"dynamicDiminuendoHairpin",hairpinLength:0.6,position:{x:0.5,y:0.7}},
      {...shared,id:"legacy",glyph:"dynamicCrescendoHairpin",position:{x:0.3,y:0.2}},
    ];
    const output=await PDFDocument.load(await createAnnotatedPdf(await source.saveAsBase64(),annotations,{start:1,end:1}));
    expect(output.getPageCount()).toBe(1);
    expect(output.getPage(0).getSize()).toEqual({width:400,height:600});
    expect(output.getPage(0).node.Contents()).toBeDefined();
  });
  it("exports adjustable markings and staff vectors on a rotated page",async()=>{
    const source=await PDFDocument.create();
    const page=source.addPage([400,600]); page.setRotation(degrees(90));
    const shared={...common,pageIndex:0,type:"symbol" as const,size:0.04,position:{x:0.5,y:0.5}};
    const annotations:Annotation[]=["spanSlurAbove","spanOttavaAlta","spanVolta1","spanArpeggio","spanGrandStaff","spanStaffTreble"].map((glyph,i)=>({...shared,id:String(i),glyph,spanLength:0.35,position:{x:0.5,y:0.1+i*0.15}}));
    const output=await PDFDocument.load(await createAnnotatedPdf(await source.saveAsBase64(),annotations));
    expect(output.getPage(0).getRotation().angle).toBe(90);
    expect(output.getPage(0).node.Contents()).toBeDefined();
  });
  it("maps rotated crop box coordinates",async()=>{
    const pdf=await PDFDocument.create();const page=pdf.addPage([400,600]);
    page.setCropBox(10,20,300,500);page.setRotation(degrees(90));
    const g=pageGeometry(page);
    expect([g.width,g.height]).toEqual([500,300]);
    expect(g.map({x:0,y:0})).toEqual({x:310,y:20});
    expect(g.map({x:500,y:300})).toEqual({x:10,y:520});
  });
});
