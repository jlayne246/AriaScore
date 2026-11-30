export type DrawingTool = "pen" | "highlighter" | "eraser";
export type AnnotationTool = DrawingTool | "symbol" | "text" | "link";
export type InputMode = "stylus" | "touch" | "auto";
export type TextFont = "system" | "serif" | "monospace";
export type LinkAppearance = "marker" | "hotspot";
export type EraserBehavior = "strokes" | "objects" | "all";

export interface AnnotationPoint {
  x: number;
  y: number;
  pressure?: number;
}

interface AnnotationBase {
  id: string;
  pageIndex: number;
  color: string;
  opacity: number;
  createdAt: number;
  updatedAt: number;
}

export interface StrokeAnnotation extends AnnotationBase {
  type: "pen" | "highlighter";
  points: AnnotationPoint[];
  // Relative to the unrotated page width.
  strokeWidth: number;
}

interface PositionedAnnotation extends AnnotationBase {
  position: AnnotationPoint;
  // Relative to the unrotated page width.
  size: number;
}

export interface TextAnnotation extends PositionedAnnotation {
  type: "text";
  text: string;
  font: TextFont;
}

export interface SymbolAnnotation extends PositionedAnnotation {
  type: "symbol";
  glyph: string;
}

export interface LinkAnnotation extends PositionedAnnotation {
  type: "link";
  appearance: LinkAppearance;
  targetPageIndex: number;
  targetPosition?: AnnotationPoint;
}

export type AnnotationObject = TextAnnotation | SymbolAnnotation | LinkAnnotation;
export type Annotation = StrokeAnnotation | AnnotationObject;

export function isAnnotationObject(annotation: Annotation): annotation is AnnotationObject {
  return annotation.type === "symbol" || annotation.type === "text" || annotation.type === "link";
}

export interface AnnotationDocument {
  documentId: string;
  coordinateSystemVersion: 1;
  annotations: Annotation[];
}

export interface DrawingSettings {
  tool: AnnotationTool;
  color: string;
  width: number;
  opacity: number;
  inputMode: InputMode;
  palmRejectionEnabled: boolean;
  eraserBehavior?: EraserBehavior;
  glyph?: string;
  text?: string;
  font?: TextFont;
  linkAppearance?: LinkAppearance;
}
