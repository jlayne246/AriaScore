export function scoreExportFilename(title: string): string {
  const stem = Array.from(title.trim().replace(/\.pdf$/i, "").replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "_").replace(/[.\s]+$/g, "").trim()).slice(0, 60).join("").replace(/[.\s]+$/g, "");
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? "_" + stem : stem;
  return (safe || "Score") + ".pdf";
}

export function setlistExportFilename(title: string, annotated: boolean, container: "pdf" | "zip"): string {
  const suffix = annotated ? " - Annotated" : "";
  const stem = Array.from(scoreExportFilename(title).slice(0, -4)).slice(0, 60 - suffix.length).join("").trimEnd();
  return stem + suffix + "." + container;
}

export function setlistEntryFilename(title: string, index: number, total: number): string {
  return String(index + 1).padStart(Math.max(2, String(total).length), "0") + " - " + scoreExportFilename(title);
}
