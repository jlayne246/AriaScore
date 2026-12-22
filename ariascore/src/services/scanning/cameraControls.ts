// CameraX may reject a control operation while a preview is stopping or starting.
// Don't surface the native stack trace to the user.
export function isCameraTransitionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /camera is not active|camera is not yet ready|OperationCanceledException/i.test(message);
}

export function nextCameraZoom(current: number, min: number, max: number, direction: -1|1): number {
  const upper = Math.max(min, Math.min(max, 3));
  return Math.min(upper, Math.max(min, current + direction * 0.5));
}
