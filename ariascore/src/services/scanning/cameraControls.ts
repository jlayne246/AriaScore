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

// CameraX reports sensor-native dimensions. Fit its oriented stream into the
// available UI rectangle instead of letting the native preview letterbox it.
export type PreviewSize={width:number;height:number};
export function fitScannerPreview(bounds:PreviewSize,resolution:PreviewSize|undefined,landscape:boolean):PreviewSize {
  const valid=(s:PreviewSize)=>Number.isFinite(s.width)&&Number.isFinite(s.height)&&s.width>0&&s.height>0;
  if(!resolution||!valid(resolution)||!valid(bounds))return bounds;
  const long=Math.max(resolution.width,resolution.height),short=Math.min(resolution.width,resolution.height);
  const aspect=landscape?long/short:short/long;
  const width=Math.min(bounds.width,bounds.height*aspect);
  return {width,height:width/aspect};
}
