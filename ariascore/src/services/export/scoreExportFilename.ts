export function scoreExportFilename(title: string): string {
  const stem = Array.from(title.trim().replace(/\.pdf$/i, "").replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "_").replace(/[.\s]+$/g, "").trim()).slice(0, 60).join("").replace(/[.\s]+$/g, "");
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? "_" + stem : stem;
  return (safe || "Score") + ".pdf";
}
