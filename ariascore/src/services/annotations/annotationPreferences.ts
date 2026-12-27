import { openDatabase } from "../../../utils/database";
import { symbolsById } from "./symbols";
import { configuredHairpinLength } from "./hairpins";
import { configuredSpanLength, isSpanGlyph } from "./musicalSpans";
import type { AnnotationTool, DrawingSettings } from "./types";

import {
  defaultLinkMarker,
  normalizeLinkMarker,
} from "./linkMarkers";

export const annotationColorSwatches = ["#272727", "#E04545", "#337CCF", "#E7B92B", "#258866", "#BB42D8", "#FFFFFF"];

const settingKey = "annotationPreferences";
export type ToolOptions = Omit<DrawingSettings, "tool" | "inputMode" | "palmRejectionEnabled">;
export type ToolSettings = Record<AnnotationTool, ToolOptions>;
export const defaultToolSettings: ToolSettings = {
  pen: { color: "#E04545", width: 3, opacity: 1 },
  highlighter: { color: "#E7B92B", width: 14, opacity: 0.35 },
  eraser: { color: "#272727", width: 12, opacity: 1, eraserBehavior: "strokes" },
  symbol: { color: "#272727", width: 28, opacity: 1 },
  text: { color: "#272727", width: 18, opacity: 1, font: "system" },
  link: { color: "#337CCF", width: 28, opacity: 1, linkAppearance: "marker", linkMarker: { ...defaultLinkMarker } },
};

export interface AnnotationPreferences {
  version: 1;
  activeTool: AnnotationTool;
  tools: ToolSettings;
  customColors: string[];
  recentSymbols: string[];
  favoriteSymbols: string[];
  palmRejectionEnabled: boolean;
}

export const defaultAnnotationPreferences: AnnotationPreferences = {
  version: 1,
  activeTool: "pen",
  tools: defaultToolSettings,
  customColors: [],
  recentSymbols: [],
  favoriteSymbols: [],
  palmRejectionEnabled: false,
};

const toolIds = Object.keys(defaultToolSettings) as AnnotationTool[];
const isColor = (color: unknown): color is string => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);
const bounded = (number: unknown, minimum: number, maximum: number, fallback: number) =>
  typeof number === "number" && Number.isFinite(number) ? Math.max(minimum, Math.min(maximum, number)) : fallback;
const knownSymbols = (value: unknown, limit: number) => Array.isArray(value)
  ? [...new Set(value.filter((id): id is string => typeof id === "string" && symbolsById.has(id)))].slice(0, limit) : [];

export function normalizeAnnotationPreferences(value: unknown): AnnotationPreferences {
  if (typeof value !== "object" || !value || !("version" in value) || value.version !== 1) {
    return defaultAnnotationPreferences;
  }
  const input = value as Partial<AnnotationPreferences>;
  const tools = { ...defaultToolSettings };
  for (const key of toolIds) {
    const defaults = tools[key];
    const ink = input.tools?.[key];
    tools[key] = {
      color: isColor(ink?.color) ? ink.color.toUpperCase() : defaults.color,
      width: bounded(ink?.width, 1, key === "symbol" || key === "text" ? 72 : 32, defaults.width),
      opacity: bounded(ink?.opacity, 0.1, 1, defaults.opacity),
    };
  }
  const eraser = input.tools?.eraser?.eraserBehavior;
  tools.eraser.eraserBehavior = eraser === "all" || eraser === "objects" ? eraser : "strokes";
  const glyph = input.tools?.symbol?.glyph;
  if (glyph && symbolsById.has(glyph)) tools.symbol.glyph = glyph;
  if (typeof input.tools?.symbol?.hairpinLength === "number") tools.symbol.hairpinLength = configuredHairpinLength(input.tools.symbol.hairpinLength);
  if (glyph && isSpanGlyph(glyph) && typeof input.tools?.symbol?.spanLength === "number") tools.symbol.spanLength = configuredSpanLength(glyph, input.tools.symbol.spanLength);
  const font = input.tools?.text?.font;
  tools.text.font = font === "serif" || font === "monospace" ? font : "system";
  tools.link.linkAppearance = input.tools?.link?.linkAppearance === "hotspot" ? "hotspot" : "marker";
  tools.link.linkMarker =
    normalizeLinkMarker(
      input.tools?.link?.linkMarker
    );
  return {
    version: 1,
    activeTool: input.activeTool && toolIds.includes(input.activeTool) ? input.activeTool : "pen",
    tools,
    customColors: Array.isArray(input.customColors) ? [...new Set(input.customColors.filter(isColor).map((color) => color.toUpperCase()))].slice(0, 6) : [],
    recentSymbols: knownSymbols(input.recentSymbols, 12),
    favoriteSymbols: knownSymbols(input.favoriteSymbols, symbolsById.size),
    palmRejectionEnabled: typeof input.palmRejectionEnabled === "boolean" ? input.palmRejectionEnabled : defaultAnnotationPreferences.palmRejectionEnabled,
  };
}

// Update a tool's remembered options without switching the active tool.
export function rememberToolPreferences(previous: AnnotationPreferences, settings: DrawingSettings): AnnotationPreferences {
  const { tool, inputMode: _inputMode, palmRejectionEnabled: _palmRejectionEnabled, text: _text, ...options } = settings;
  const color = settings.color;
  return {
    ...previous,
    tools: { ...previous.tools, [tool]: options },
    customColors: tool !== "eraser" && !annotationColorSwatches.includes(color)
      ? [color, ...previous.customColors.filter(item => item !== color)].slice(0, 6)
      : previous.customColors,
  };
}

export async function loadAnnotationPreferences(): Promise<AnnotationPreferences> {
  const db = await openDatabase();
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM reader_settings WHERE key = ?", settingKey);
  try {
    return normalizeAnnotationPreferences(row ? JSON.parse(row.value) : undefined);
  } catch {
    return defaultAnnotationPreferences;
  }
}

let pendingWrite: Promise<void> = Promise.resolve();
export function saveAnnotationPreferences(preferences: AnnotationPreferences): Promise<void> {
  const value = JSON.stringify(preferences);
  pendingWrite = pendingWrite.catch(() => undefined).then(async () => {
    const db = await openDatabase();
    await db.runAsync(
      "INSERT INTO reader_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      settingKey, value,
    );
  });
  return pendingWrite;
}
