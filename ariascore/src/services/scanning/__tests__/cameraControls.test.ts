import { isCameraTransitionError, nextCameraZoom, fitScannerPreview } from "../cameraControls";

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
test("fits a 4:3 sensor into the portrait tablet viewport without cropping",()=>{
  const fit=fitScannerPreview({width:960,height:1105},{width:1920,height:1440},false);
  expect(fit.width).toBeCloseTo(828.75);
  expect(fit.height).toBeCloseTo(1105);
});
test("fits a landscape camera into a wide or narrow pane without stretching",()=>{
  expect(fitScannerPreview({width:1200,height:600},{width:1440,height:1920},true)).toEqual({width:800,height:600});
  expect(fitScannerPreview({width:500,height:700},{width:1920,height:1440},true)).toEqual({width:500,height:375});
});
test("leaves the preview full-size until a valid stream resolution is available",()=>{
  const bounds={width:600,height:800};
  expect(fitScannerPreview(bounds,undefined,false)).toEqual(bounds);
  expect(fitScannerPreview(bounds,{width:0,height:0},false)).toEqual(bounds);
  expect(fitScannerPreview(bounds,{width:NaN,height:1},false)).toEqual(bounds);
});
