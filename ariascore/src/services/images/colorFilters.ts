export type ScanFilter = "original" | "grayscale" | "enhanced" | "blackWhite" | "music" | "shadows";
export type ReaderPageColorMode = "normal" | "sepia" | "inverted";
export const scanFilters: { value: ScanFilter; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "grayscale", label: "Grayscale (legacy)" },
  { value: "enhanced", label: "Enhanced (legacy)" },
  { value: "blackWhite", label: "Black & white" },
  { value: "music", label: "Grayscale" },
  { value: "shadows", label: "Colour" },
];
// Keep old IDs/rendering for existing scan sessions. New choices expose
// only four distinct results; show a legacy selection only if already active.
export function visibleScanFilters(active:ScanFilter="original"){
  const order:ScanFilter[]=["original","shadows","music","blackWhite"];
  if(!order.includes(active))order.push(active);
  return order.map(value=>scanFilters.find(item=>item.value===value)!);
}
export const readerColorModes: { value: ReaderPageColorMode; label: string; paper: string }[] = [
  { value: "normal", label: "Original", paper: "#ffffff" },
  { value: "sepia", label: "Sepia", paper: "#f8f0df" },
  { value: "inverted", label: "Inverted", paper: "#000000" },
];
const identity = [1,0,0,0,0, 0,1,0,0,0, 0,0,1,0,0, 0,0,0,1,0];
const luminance = [0.2126,0.7152,0.0722];
const mono = (contrast: number, offset: number) => [
  ...luminance.map(v=>v*contrast),0,offset,
  ...luminance.map(v=>v*contrast),0,offset,
  ...luminance.map(v=>v*contrast),0,offset,
  0,0,0,1,0,
];
export const usesShadowCorrection=(filter:ScanFilter)=>filter==="blackWhite"||filter==="music"||filter==="shadows";
export function defaultScanFilterStrength(filter: ScanFilter): number {
  return filter === "enhanced" ? 0.55 : filter === "blackWhite" ? 0.5 : filter === "music" ? 0.65 : 1;
}
export function scanFilterMatrix(filter: ScanFilter = "original", intensity = 1): number[] {
  const t = Number.isFinite(intensity) ? Math.max(0,Math.min(1,intensity)) : 1;
  const target = filter === "grayscale" ? mono(1,0)
    : filter === "blackWhite" ? mono(2.2,-0.97)
    : filter === "music" ? mono(1.35,-0.29)
    : filter === "enhanced" ? [1.65,0,0,0,-0.24, 0,1.65,0,0,-0.24, 0,0,1.65,0,-0.24, 0,0,0,1,0]
    : identity;
  // Monochrome strength adjusts contrast, never saturation. At zero strength
  // these presets still produce grayscale; Original is a separate comparison.
  const base = filter === "grayscale" || filter === "blackWhite" || filter === "music" ? mono(1,0) : identity;
  return base.map((v,i)=>v+(target[i]-v)*t);
}
export function readerColorMatrix(mode: ReaderPageColorMode): number[] {
  if(mode === "sepia") return [248/255,0,0,0,0, 0,240/255,0,0,0, 0,0,223/255,0,0, 0,0,0,1,0];
  if(mode === "inverted") return [-1,0,0,0,1, 0,-1,0,0,1, 0,0,-1,0,1, 0,0,0,1,0];
  return [...identity];
}
export function readerPaper(mode: ReaderPageColorMode) {
  return readerColorModes.find(item=>item.value===mode)?.paper ?? "#ffffff";
}

// Keep dark pen marks readable against inverted paper without changing stored ink.
export function invertedInk(color: string): string {
  const match = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(color);
  if (!match) return color === "black" ? "#ffffff" : color;
  const hex = match[1].length===3 ? [...match[1]].map(c=>c+c).join("") : match[1];
  const rgb = [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
  if (rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722>=100) return color;
  return "#"+rgb.map(v=>Math.round(v+(255-v)*0.72).toString(16).padStart(2,"0")).join("");
}

