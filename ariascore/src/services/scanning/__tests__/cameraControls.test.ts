import { isCameraTransitionError, nextCameraZoom } from "../cameraControls";

test("classifies lifecycle cancellation separately from genuine camera errors",()=>{
  expect(isCameraTransitionError(new Error("androidx.camera.core.CameraControl\$OperationCanceledException: Camera is not active.\n at ..."))).toBe(true);
  expect(isCameraTransitionError("Camera is not yet ready!")).toBe(true);
  expect(isCameraTransitionError(new Error("Camera permission denied"))).toBe(false);
});
test("zoom steps respect both camera and scanner limits",()=>{
  expect(nextCameraZoom(1,0.5,8,-1)).toBe(.5);
  expect(nextCameraZoom(2.8,1,8,1)).toBe(3);
  expect(nextCameraZoom(1,1,1.2,1)).toBe(1.2);
  expect(nextCameraZoom(1,1,8,-1)).toBe(1);
});
