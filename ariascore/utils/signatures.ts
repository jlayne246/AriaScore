// Keep the database and backup/cloud payload string-compatible. A semicolon
// separates entries; single signatures retain their historical representation.
export const parseSignatures = (value: string | null | undefined): string[] =>
  [...new Set((value ?? "").split(";").map(s => s.trim()).filter(Boolean))];
export const serializeSignatures = (values: string[]): string =>
  [...new Set(values.map(s => s.trim()).filter(Boolean))].join("; ");

export const KEY_NOTES = ["C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B", "Cb"];
export const KEY_MODES = ["major", "minor"];
export const NUMERATORS = Array.from({length:32}, (_,i)=>String(i+1));
export const DENOMINATORS = ["1","2","4","8","16","32","64"];
export function splitSignature(value:string, kind:"key"|"time"): [string,string] | undefined {
  const match = kind==="key" ? /^([A-G](?:#|b)?) (major|minor)$/i.exec(value.replace(/♯/g,"#").replace(/♭/g,"b")) : /^(\d+)\s*\/\s*(\d+)$/.exec(value);
  return match ? [match[1],match[2].toLowerCase()] : undefined;
}
export function nextSignature(values:string[], kind:"key"|"time"): string | undefined {
  const options = kind==="key" ? KEY_NOTES.flatMap(n=>KEY_MODES.map(m=>n+" "+m)) : ["4/4","3/4","6/8",...NUMERATORS.flatMap(n=>DENOMINATORS.map(d=>n+"/"+d))];
  return options.find(s=>!values.includes(s));
}
