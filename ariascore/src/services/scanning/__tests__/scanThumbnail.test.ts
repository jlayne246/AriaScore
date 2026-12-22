const mockBytes=jest.fn(async()=>Uint8Array.from([137,80,78,71]));
const mockDispose=jest.fn();
const mockDraw=jest.fn();
const mockMatrix=jest.fn(()=>({dispose:mockDispose}));
const mockSurface=jest.fn(()=>({
  getCanvas:()=>({clear:jest.fn(),drawImageRect:mockDraw}),
  makeImageSnapshot:()=>({encodeToBase64:()=> "dGh1bWI=",dispose:mockDispose}),
  dispose:mockDispose,
}));
jest.mock("expo-file-system",()=>({File:class {bytes(){return mockBytes();}}}));
jest.mock("@shopify/react-native-skia",()=>({Skia:{
  Data:{fromBytes:()=>({dispose:mockDispose})},
  Image:{MakeImageFromEncoded:()=>({width:()=>3000,height:()=>4000,dispose:mockDispose})},
  Surface:{Make:(...args:unknown[])=> (mockSurface as Function)(...args)},
  Paint:()=>({setColorFilter:jest.fn(),dispose:mockDispose}),
  ColorFilter:{MakeMatrix:(...args:unknown[])=> (mockMatrix as Function)(...args)},
  Color:()=>0,
},ImageFormat:{JPEG:0}}));
const mockCropPreview=jest.fn(async (..._args:unknown[])=>({uri:"data:image/jpeg;base64,Y3JvcA==",rotation:0}));
jest.mock("../scanCropRenderer",()=>({renderCropPreview:(...args:unknown[])=>mockCropPreview(...args)}));
import {fullCrop} from "../cropGeometry";
import {thumbnailDimensions,thumbnailFilter,enqueueScanThumbnail} from "../scanThumbnail";
import {scanFilterMatrix} from "../../images/colorFilters";

test("thumbnail dimensions fit a bounded surface without upscaling",()=>{
  expect(thumbnailDimensions(3000,4000)).toEqual({width:360,height:480});
  expect(thumbnailDimensions(4000,3000)).toEqual({width:480,height:360});
  expect(thumbnailDimensions(50,100)).toEqual({width:50,height:100});
  expect(()=>thumbnailDimensions(0,100)).toThrow();
});
test("grid processing matches the selected filter including zero-strength monochrome",()=>{
  expect(thumbnailFilter("original").processed).toBe(false);
  expect(thumbnailFilter("enhanced",0).processed).toBe(false);
  expect(thumbnailFilter("blackWhite",0)).toEqual({filter:"blackWhite",strength:0,processed:true});
  expect(thumbnailFilter("blackWhite")).toEqual({filter:"blackWhite",strength:0.5,processed:true});
});
test("filtered thumbnail renders the actual matrix into a small surface, then releases resources",async()=>{
  mockDispose.mockClear();
  const result=await enqueueScanThumbnail("file:///score.jpg","enhanced",.5,()=>false);
  expect(mockMatrix).toHaveBeenCalledWith(scanFilterMatrix("enhanced",.5));
  expect(mockSurface).toHaveBeenCalledWith(360,480);
  expect(mockDraw).toHaveBeenCalledWith(expect.anything(),{x:0,y:0,width:3000,height:4000},{x:0,y:0,width:360,height:480},expect.anything());
  expect(result).toEqual({uri:"data:image/jpeg;base64,dGh1bWI=",rotation:0});
  expect(mockDispose).toHaveBeenCalledTimes(6);
});
test("cancelled grid work skips decoding",async()=>{
  mockBytes.mockClear();
  expect(await enqueueScanThumbnail("file:///score.jpg","music",1,()=>true)).toBeUndefined();
  expect(mockBytes).not.toHaveBeenCalled();
});

test("cropped thumbnails and detailed previews render the corrected geometry even with Original selected",async()=>{
  const crop=fullCrop();
  expect(await enqueueScanThumbnail("file:///score.jpg","original",1,()=>false,crop,1800)).toEqual({uri:"data:image/jpeg;base64,Y3JvcA==",rotation:0});
  expect(mockCropPreview).toHaveBeenCalledWith("file:///score.jpg",crop,"original",1,1800);
});

test("full-page filtered review uses its own higher-resolution output",async()=>{
  await enqueueScanThumbnail("file:///score.jpg","enhanced",.5,()=>false,undefined,1800);
  expect(mockSurface).toHaveBeenLastCalledWith(1350,1800);
});

test("B&W uses the shadow-aware crop pipeline even without a custom crop",async()=>{
  await enqueueScanThumbnail("file:///score.jpg","blackWhite",.5,()=>false,undefined,1800);
  expect(mockCropPreview).toHaveBeenLastCalledWith("file:///score.jpg",fullCrop(),"blackWhite",.5,1800);
});
