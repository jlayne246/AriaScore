
import type { MaterialCommunityIcons } from "@expo/vector-icons";

import type {
  AnnotationTool,
} from "../../../src/services/annotations/types";

export type AnnotationIcon =
  keyof typeof MaterialCommunityIcons.glyphMap;

export interface AnnotationToolDefinition {
  id: AnnotationTool;
  icon: AnnotationIcon;
  label: string;
  description: string;
  group: "drawing" | "markup";
}

export const ANNOTATION_TOOLS:
  AnnotationToolDefinition[] = [
    {
      id: "pen",
      icon: "pen",
      label: "Pen",
      description: "Freehand annotations",
      group: "drawing",
    },
    {
      id: "highlighter",
      icon: "marker",
      label: "Highlighter",
      description: "Highlight passages",
      group: "drawing",
    },
    {
      id: "eraser",
      icon: "eraser",
      label: "Eraser",
      description: "Remove annotations",
      group: "drawing",
    },
    {
      id: "symbol",
      icon: "music-note",
      label: "Musical Symbols",
      description: "Place musical markings",
      group: "markup",
    },
    {
      id: "text",
      icon: "format-text",
      label: "Text",
      description: "Add written instructions",
      group: "markup",
    },
    {
      id: "link",
      icon: "link-variant",
      label: "Links",
      description: "Jump between passages",
      group: "markup",
    },
  ];

export function getAnnotationTool(
  tool: AnnotationTool
): AnnotationToolDefinition {
  return (
    ANNOTATION_TOOLS.find(
      item => item.id === tool
    ) ?? ANNOTATION_TOOLS[0]
  );
}
