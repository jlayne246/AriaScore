import type { AnnotationTool } from "./types";

// Tool picking and settings are distinct from modifying an existing annotation.
export function isQuickDrawingTool(tool: AnnotationTool): boolean {
  return tool === "pen" || tool === "highlighter" || tool === "eraser";
}

export function usesLiveToolSettings(tool: AnnotationTool, editingSelected: boolean): boolean {
  return !editingSelected && (isQuickDrawingTool(tool) || tool === "symbol");
}

export function requiresToolConfirmation(tool: AnnotationTool, editingSelected: boolean): boolean {
  return !usesLiveToolSettings(tool, editingSelected);
}
