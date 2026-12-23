import { Skia, ImageFormat } from "@shopify/react-native-skia";
import { scanFilterMatrix, usesShadowCorrection, type ScanFilter } from "../images/colorFilters";
import {fullCrop} from "./cropGeometry";
import {renderScanCrop} from "./scanCropRenderer";
import { neutralizeJpegOrientation } from "./scanImage";

export async function renderScanFilter(bytes: Uint8Array, jpeg: boolean, filter: ScanFilter, intensity: number) {
  // EXIF rotation is applied by the PDF writer, not by the image decoder.
  if (jpeg) neutralizeJpegOrientation(bytes);
  // The uncropped PDF writer retains the original EXIF rotation. Use the same
  // shadow-aware pipeline with neutralized orientation and a full-image crop.
  if(usesShadowCorrection(filter))return renderScanCrop(bytes,jpeg,fullCrop(),filter,intensity);
  const data = Skia.Data.fromBytes(bytes);
  const image = Skia.Image.MakeImageFromEncoded(data);
  try {
    if (!image) throw new Error("Unable to decode this page for filtering.");
    const width = image.width(), height = image.height();
    if (width * height > 20_000_000) throw new Error("This page is too large to filter. Use a smaller image or Original.");
    const surface = Skia.Surface.Make(width,height);
    if (!surface) throw new Error("Insufficient memory to filter this page.");
    try {
      const paint = Skia.Paint();
      const colorFilter = Skia.ColorFilter.MakeMatrix(scanFilterMatrix(filter,intensity));
      try {
        paint.setColorFilter(colorFilter);
        const canvas = surface.getCanvas();
        canvas.clear(Skia.Color("white"));
        canvas.drawImage(image,0,0,paint);
        const snapshot = surface.makeImageSnapshot();
        try {
          const result = snapshot.encodeToBytes(jpeg ? ImageFormat.JPEG : ImageFormat.PNG,96);
          if (!result.length) throw new Error("Unable to encode filtered page.");
          return result;
        } finally { snapshot.dispose(); }
      } finally { paint.dispose(); colorFilter.dispose(); }
    } finally { surface.dispose(); }
  } finally { image?.dispose(); data.dispose(); }
}
