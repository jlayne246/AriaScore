export type DrawingTool = "pen" | "highlighter" | "eraser";
export type AnnotationTool = DrawingTool | "symbol" | "text" | "link";
export function isDrawingTool(tool: AnnotationTool): tool is DrawingTool {
  return tool === "pen" || tool === "highlighter" || tool === "eraser";
}

export type InputMode = "stylus" | "touch" | "auto";
export type TextFont = "system" | "serif" | "monospace";
export type LinkAppearance = "marker" | "hotspot";
export type EraserBehavior = "strokes" | "objects" | "all";

export type LinkMarkerStyle =
  | "filled"
  | "outlined"
  | "plain";

export type LinkMarker =
  (
    | {
        type: "arrow";
      }
    | {
        type: "page";
        showPrefix: boolean;
        labelOverride?: string;
      }
    | {
        type: "text";
        text: string;
      }
    | {
        type: "symbol";
        glyph: string;
      }
  ) & {
    style: LinkMarkerStyle;
  };

export interface AnnotationPoint {
  x: number;
  y: number;
  pressure?: number;
}

export interface AnnotationLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
}

export const DEFAULT_LAYER_ID = "default";
export const defaultAnnotationLayers = (): AnnotationLayer[] => [{ id: DEFAULT_LAYER_ID, name: "Default", visible: true, locked: false }];
export const annotationLayerId = (annotation: { layerId?: string }): string => annotation.layerId ?? DEFAULT_LAYER_ID;

interface AnnotationBase {
  layerId?: string;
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
  // Optional normalized horizontal length for new editable hairpins.
  hairpinLength?: number;
  // Normalized primary-axis length for editable musical lines and staves.
  spanLength?: number;
}

export interface LinkAnnotation
  extends PositionedAnnotation {
  type: "link";

  appearance: LinkAppearance;

  marker?: LinkMarker;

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
  // Explicit hairpin length as a fraction of the page width.
  hairpinLength?: number;
  // Explicit primary-axis length, relative to page width or height.
  spanLength?: number;
  text?: string;
  font?: TextFont;
  linkAppearance?: LinkAppearance;
  linkMarker?: LinkMarker;
}
