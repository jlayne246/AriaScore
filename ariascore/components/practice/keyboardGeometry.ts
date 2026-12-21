/** Coordinates are in the same window/screen space. Only compensate for the
 * portion of the keyboard that is still overlapping an already resized view. */
export function keyboardOverlap(viewBottom: number, keyboardTop: number | null) {
  return keyboardTop === null ? 0 : Math.max(0, viewBottom - keyboardTop);
}

/** Scroll just enough to reveal the focused input, not the entire form. */
export function revealScrollOffset(
  offset: number, fieldTop: number, fieldBottom: number,
  viewportTop: number, viewportBottom: number, clearance = 16,
) {
  const top = viewportTop + clearance, bottom = viewportBottom - clearance;
  if (bottom <= top) return offset;
  // Prefer the caret end of a large multiline input over its top edge.
  if (fieldBottom > bottom) return Math.max(0, offset + fieldBottom - bottom);
  if (fieldTop < top && fieldBottom - fieldTop <= bottom - top) {
    return Math.max(0, offset + fieldTop - top);
  }
  return offset;
}
