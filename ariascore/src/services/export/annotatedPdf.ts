import {
  PDFDocument, PDFName, PDFPage, StandardFonts, PDFFont,
  rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix,
  moveTo, lineTo, appendBezierCurve, closePath, fill, stroke, setLineWidth,
  setLineCap, setLineJoin, LineCapStyle, LineJoinStyle, setFillingColor,
  setStrokingColor, setGraphicsState,
} from "pdf-lib";
import { groupAnnotationsByLayer } from "../annotations/layerOperations";
import { isAnnotationObject, type Annotation, type AnnotationObject, type LinkAnnotation } from "../annotations/types";
import { musicalGlyphPaths } from "../annotations/musicalGlyphPaths";
import { isEditableSpan, isSpanGlyph, spanGeometry, spanPreviewGeometry, type SpanGeometry } from "../annotations/musicalSpans";
import { hairpinGeometry, isStretchableHairpin } from "../annotations/hairpins";
import { normalizeLinkMarker, getLinkMarkerLabel } from "../annotations/linkMarkers";
import type { PageRange } from "./pdfExcerpt";

type Point = { x: number; y: number };
type Matrix = [number, number, number, number, number, number];

// Normalized reader coordinates refer to the displayed crop box, not the media box.
// Work in displayed PDF points (bottom-left origin), then transform to PDF user space.
export function pageGeometry(page: PDFPage) {
  const box = page.getCropBox();
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const { x, y, width: w, height: h } = box;
  const matrix: Matrix = rotation === 90 ? [0, 1, -1, 0, x + w, y] :
    rotation === 180 ? [-1, 0, 0, -1, x + w, y + h] :
    rotation === 270 ? [0, -1, 1, 0, x, y + h] : [1, 0, 0, 1, x, y];
  const width = rotation === 90 || rotation === 270 ? h : w;
  const height = rotation === 90 || rotation === 270 ? w : h;
  const map = (p: Point): Point => ({ x: matrix[0]*p.x + matrix[2]*p.y + matrix[4], y: matrix[1]*p.x + matrix[3]*p.y + matrix[5] });
  return { width, height, matrix, map };
}

function color(hex: string) {
  const h = hex.replace(/^#/, "");
  const full = h.length === 3 ? h.split("").map(c => c+c).join("") : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error("An annotation has an unsupported colour.");
  return rgb(parseInt(full.slice(0,2),16)/255,parseInt(full.slice(2,4),16)/255,parseInt(full.slice(4,6),16)/255);
}
function alpha(value: number) { return Math.max(0, Math.min(1, value)); }

function graphicsState(page: PDFPage, opacity: number) {
  const state = page.doc.context.obj({ Type: "ExtGState", CA: alpha(opacity), ca: alpha(opacity) });
  return setGraphicsState(page.node.newExtGState("AriaInk", state));
}

// Bravura paths use absolute M/L/H/V/C/Z in font coordinates, with y pointing up.
function glyph(page: PDFPage, id: string, center: Point, size: number, hex: string, opacity: number) {
  if (isSpanGlyph(id)) {
    const g = spanPreviewGeometry(id);
    const b = g.bounds, scale = size / Math.max(b.width, b.height);
    drawSpan(page, g, hex, opacity, p => ({
      x: center.x + (p.x - b.left - b.width / 2) * scale,
      y: center.y - (p.y - b.top - b.height / 2) * scale,
    }), scale);
    return;
  }
  const def = musicalGlyphPaths[id];
  if (!def || def.width <= 0 || def.height <= 0) throw new Error("Unsupported musical symbol: " + id);
  const scale = size / Math.max(def.width, def.height);
  const tokens = def.path.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) ?? [];
  let i = 0, x = 0, y = 0, sx = 0, sy = 0;
  let command = "";
  const ops = [];
  const n = () => { const value = Number(tokens[i++]); if (!Number.isFinite(value)) throw new Error("Invalid musical glyph path."); return value; };
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) command = tokens[i++];
    switch (command) {
      case "M": x=n(); y=n(); sx=x; sy=y; ops.push(moveTo(x,y)); command="L"; break;
      case "L": x=n(); y=n(); ops.push(lineTo(x,y)); break;
      case "H": x=n(); ops.push(lineTo(x,y)); break;
      case "V": y=n(); ops.push(lineTo(x,y)); break;
      case "C": { const a=n(), b=n(), c=n(), d=n(); x=n(); y=n(); ops.push(appendBezierCurve(a,b,c,d,x,y)); break; }
      case "Z": case "z": ops.push(closePath()); x=sx; y=sy; command=""; break;
      default: throw new Error("Unsupported musical glyph path command: " + command);
    }
  }
  page.pushOperators(pushGraphicsState(), graphicsState(page, opacity), setFillingColor(color(hex)),
    concatTransformationMatrix(scale,0,0,scale,center.x-(def.xMin+def.width/2)*scale,center.y-(def.yMin+def.height/2)*scale),
    ...ops, fill(), popGraphicsState());
}

function drawSpan(page: PDFPage, g: SpanGeometry, hex: string, opacity: number, map: (p: Point) => Point, scale = 1) {
  // Single paint operation per stroke width keeps opacity consistent at joined segments.
  const byWidth = new Map<number, typeof g.strokes>();
  for (const line of g.strokes) {
    const group = byWidth.get(line.width) ?? [];
    group.push(line); byWidth.set(line.width, group);
  }
  for (const [lineWidth, paths] of byWidth) {
    page.pushOperators(pushGraphicsState(), graphicsState(page, opacity), setStrokingColor(color(hex)),
      setLineWidth(lineWidth * scale), setLineCap(LineCapStyle.Round), setLineJoin(LineJoinStyle.Round));
    for (const path of paths) {
      if (path.points.length < 2) continue;
      const first = map(path.points[0]);
      page.pushOperators(moveTo(first.x, first.y), ...path.points.slice(1).map(p => { const v = map(p); return lineTo(v.x,v.y); }));
    }
    page.pushOperators(stroke(), popGraphicsState());
  }
  for (const mark of g.marks) glyph(page, mark.glyph, map(mark), mark.size * scale, hex, opacity);
}

function objectBox(object: AnnotationObject, width: number, height: number) {
  const size = object.size * width;
  const marker = object.type === "link" ? normalizeLinkMarker(object.marker) : undefined;
  const label = object.type === "link" ? getLinkMarkerLabel(marker, object.targetPageIndex) : "";
  const markerWidth = marker && (marker.type === "text" || marker.type === "page") ? Math.max(size, label.length*size*0.46+size*0.6) : size;
  const w = Math.min(width, Math.max(24, object.type === "link" ? markerWidth*1.1 : object.type === "text" ? Math.min(width*0.65,size*Math.max(3,object.text.length*0.6)) : size*1.3));
  const chars = Math.max(1,Math.floor(w/(size*0.6)));
  const lines = object.type === "text" ? object.text.split("\n").reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/chars)),0) : 1;
  const h = Math.min(height,Math.max(24,object.type === "link" ? size*1.1 : size*1.32*lines));
  const left = Math.max(0,Math.min(width-w,object.position.x*width-w/2));
  const top = Math.max(0,Math.min(height-h,object.position.y*height-h/2));
  return { x:left, y:height-top-h, width:w, height:h, size, markerWidth, center:{x:left+w/2,y:height-top-h/2} };
}

function textLines(font: PDFFont, text: string, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const char of paragraph) {
      // Fail explicitly rather than silently replacing unsupported characters.
      font.encodeText(char);
      if (line && font.widthOfTextAtSize(line+char,size)>maxWidth) { lines.push(line); line=char; }
      else line+=char;
    }
    lines.push(line);
  }
  return lines;
}

function drawText(page: PDFPage, font: PDFFont, text: string, center: Point, size: number, maxWidth: number, hex: string, opacity: number) {
  const lines = textLines(font,text,size,maxWidth);
  const lineHeight=size*1.2;
  lines.forEach((line,i)=>{
    if (!line) return;
    page.drawText(line,{font,size,x:center.x-font.widthOfTextAtSize(line,size)/2,y:center.y+(lines.length-1)*lineHeight/2-i*lineHeight-size*0.32,color:color(hex),opacity:alpha(opacity)});
  });
}

function addLink(page: PDFPage, object: LinkAnnotation, box: ReturnType<typeof objectBox>, geometry: ReturnType<typeof pageGeometry>, target: PDFPage) {
  const corners=[geometry.map({x:box.x,y:box.y}),geometry.map({x:box.x+box.width,y:box.y+box.height})];
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);
  const targetGeometry=pageGeometry(target);
  const position=object.targetPosition;
  const point=position ? targetGeometry.map({x:position.x*targetGeometry.width,y:(1-position.y)*targetGeometry.height}) : null;
  const dest=point ? [target.ref,PDFName.of("XYZ"),point.x,point.y,null] : [target.ref,PDFName.of("Fit")];
  const link=page.doc.context.register(page.doc.context.obj({Type:"Annot",Subtype:"Link",Rect:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],Border:[0,0,0],Dest:dest}));
  const annots=page.node.Annots();
  if (annots) annots.push(link);
  else page.node.set(PDFName.of("Annots"),page.doc.context.obj([link]));
}

export async function createAnnotatedPdf(source: string, annotations: Annotation[], range?: PageRange): Promise<string> {
  const original=await PDFDocument.load(source);
  const start=range?.start ?? 1, end=range?.end ?? original.getPageCount();
  if (!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>original.getPageCount()) throw new Error("Invalid PDF page range.");
  // Keep the full original document intact when exporting all pages.
  const pdf=start===1&&end===original.getPageCount()?original:await PDFDocument.create();
  if(pdf!==original) {
    const copied=await pdf.copyPages(original,Array.from({length:end-start+1},(_,i)=>start-1+i));
    copied.forEach(page=>pdf.addPage(page));
  }
  await flattenPageAnnotations(pdf, pdf.getPages(), annotations, start-1);
  return pdf.saveAsBase64();
}

// Scope links to the copied pages of this occurrence of the score.
export async function flattenPageAnnotations(pdf: PDFDocument, pages: PDFPage[], annotations: Annotation[], sourceOffset: number): Promise<void> {
  const fonts={system:await pdf.embedFont(StandardFonts.Helvetica),serif:await pdf.embedFont(StandardFonts.TimesRoman),monospace:await pdf.embedFont(StandardFonts.Courier)};
  const grouped=new Map<number,Annotation[]>();
  for(const annotation of annotations) {
    const index=annotation.pageIndex-sourceOffset;
    if(index<0||index>=pages.length) continue;
    const list=grouped.get(index)??[];
    list.push(annotation); grouped.set(index,list);
  }
  for(const [index,list] of grouped) {
    const page=pages[index],g=pageGeometry(page),{width,height}=g;
    // Match reader paint order: bottom layer first; ink then objects within each layer.
    page.pushOperators(pushGraphicsState(),concatTransformationMatrix(...g.matrix));
    for (const layer of groupAnnotationsByLayer(list)) {
    for(const item of layer.filter(a=>!isAnnotationObject(a))) {
      if(isAnnotationObject(item)||!item.points.length) continue;
      const points=item.points.map(p=>({x:p.x*width,y:(1-p.y)*height}));
      const first=points[0];
      page.pushOperators(pushGraphicsState(),graphicsState(page,item.opacity),setStrokingColor(color(item.color)),setLineWidth(item.strokeWidth*width),setLineCap(LineCapStyle.Round),setLineJoin(LineJoinStyle.Round),moveTo(first.x,first.y),
        ...(points.length===1?[lineTo(first.x+0.01,first.y)]:points.slice(1).map(p=>lineTo(p.x,p.y))),stroke(),popGraphicsState());
    }
    for(const item of layer.filter(isAnnotationObject)) {
      const box=objectBox(item,width,height);
      if(isEditableSpan(item)) {
        drawSpan(page, spanGeometry(item,width,height), item.color,item.opacity,p=>({x:p.x,y:height-p.y}));
      } else if(isStretchableHairpin(item)) {
        const h = hairpinGeometry(item,width,height);
        page.pushOperators(pushGraphicsState(),graphicsState(page,item.opacity),setStrokingColor(color(item.color)),setLineWidth(h.strokeWidth),setLineCap(LineCapStyle.Round),setLineJoin(LineJoinStyle.Round),moveTo(h.upper.x,height-h.upper.y),lineTo(h.tip.x,height-h.tip.y),lineTo(h.lower.x,height-h.lower.y),stroke(),popGraphicsState());
      } else if(item.type==="symbol") glyph(page,item.glyph,box.center,box.size,item.color,item.opacity);
      else if(item.type==="text") drawText(page,fonts[item.font],item.text,box.center,box.size,box.width,item.color,item.opacity);
      else {
        const marker=normalizeLinkMarker(item.marker);
        if(item.appearance!=="hotspot") {
          const size=Math.min(box.size,box.height), mw=Math.min(box.markerWidth,box.width);
          const filled=marker.style==="filled", outlined=marker.style==="outlined";
          const foreground=filled ? "#FFFFFF" : item.color;
          if(filled||outlined) {
            const options={color:filled?color(item.color):undefined,borderColor:outlined?color(item.color):undefined,borderWidth:outlined?Math.max(0.5,size*0.045):0,opacity:alpha(item.opacity),borderOpacity:alpha(item.opacity)};
            if(marker.type==="arrow"||marker.type==="symbol") page.drawCircle({x:box.center.x,y:box.center.y,size:size/2,...options});
            else page.drawRectangle({x:box.center.x-mw/2,y:box.center.y-size/2,width:mw,height:size,...options});
          }
          if(marker.type==="symbol") glyph(page,marker.glyph,box.center,size*0.65,foreground,item.opacity);
          else if(marker.type==="arrow") {
            const c=box.center,d=size*0.24;
            page.pushOperators(pushGraphicsState(),graphicsState(page,item.opacity),setStrokingColor(color(foreground)),setLineWidth(size*0.08),setLineCap(LineCapStyle.Round),setLineJoin(LineJoinStyle.Round),moveTo(c.x-d,c.y),lineTo(c.x+d,c.y),moveTo(c.x+d/3,c.y+d*0.65),lineTo(c.x+d,c.y),lineTo(c.x+d/3,c.y-d*0.65),stroke(),popGraphicsState());
          } else {
            const label=getLinkMarkerLabel(marker,item.targetPageIndex);
            const font=fonts.system;
            const fs=Math.min(size*0.58,(mw-size*0.18)/Math.max(1,font.widthOfTextAtSize(label,1)));
            drawText(page,font,label,box.center,fs,mw,foreground,item.opacity);
          }
        }
        const target=pages[item.targetPageIndex-sourceOffset];
        if(target) addLink(page,item,box,g,target);
      }
    }
    }
    page.pushOperators(popGraphicsState());
  }
}
