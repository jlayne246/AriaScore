// The legacy ML Kit detector cannot link against Apple Silicon iOS simulators.
// This stub is intentionally limited to the isolated simulator release branch.
// Keep the interface so the reader and calibration routes still type-check.
interface FaceGestureCameraProps {
  enabled: boolean;
  showPreview?: boolean;
  exposure?: number;
  onFaceDetectedChange?: (detected: boolean) => void;
  onError?: (error: unknown) => void;
}

export default function FaceGestureCamera(_props: FaceGestureCameraProps) {
  return null;
}
