// JPEG EXIF orientation is not applied by pdf-lib. Handle ordinary rotations;
// reject mirrored images rather than silently changing their appearance.
function readOrientation(bytes: Uint8Array, normalize = false): number {
  if (bytes[0] !== 255 || bytes[1] !== 216) return 1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 2;
  while (p + 4 <= bytes.length && bytes[p] === 255) {
    const marker = bytes[p + 1];
    if (marker === 218 || marker === 217) break;
    const length = view.getUint16(p + 2);
    if (length < 2 || p + 2 + length > bytes.length) break;
    const start = p + 4;
    const end = p + 2 + length;
    if (marker === 225 && start + 14 <= end &&
        bytes[start] === 69 && bytes[start+1] === 120 && bytes[start+2] === 105 &&
        bytes[start+3] === 102 && bytes[start+4] === 0 && bytes[start+5] === 0) {
      const t = start + 6;
      const little = bytes[t] === 73 && bytes[t+1] === 73;
      if (!little && !(bytes[t] === 77 && bytes[t+1] === 77)) return 1;
      if (view.getUint16(t+2,little) !== 42) return 1;
      const first = t + view.getUint32(t+4,little);
      if (first < t || first + 2 > end) return 1;
      const count = view.getUint16(first,little);
      for (let i=0;i<count;i++) {
        const e=first+2+i*12;
        if (e+12>end) break;
        if (view.getUint16(e,little) === 274 && view.getUint16(e+2,little) === 3 && view.getUint32(e+4,little) === 1) {
          const value = view.getUint16(e+8,little);
          if (normalize) view.setUint16(e+8,1,little);
          return value;
        }
      }
    }
    p = end;
  }
  return 1;
}
export function pageRotation(orientation: number, extra: number): number {
  const rotation: Record<number,number> = {1:0,3:180,6:90,8:270};
  if (!(orientation in rotation)) throw new Error("Mirrored or unsupported image orientation. Retake this page.");
  return ((rotation[orientation]+extra)%360+360)%360;
}

export function jpegOrientation(bytes: Uint8Array) { return readOrientation(bytes); }
// Only call on an in-memory copy; the source file is never rewritten.
export function neutralizeJpegOrientation(bytes: Uint8Array) { return readOrientation(bytes, true); }
