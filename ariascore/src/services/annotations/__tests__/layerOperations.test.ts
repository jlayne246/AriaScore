import { applyLayerOperation, orderedVisibleAnnotations, groupAnnotationsByLayer } from "../layerOperations";
import type { Annotation, AnnotationLayer } from "../types";
const layers: AnnotationLayer[] = [{id:"default",name:"Default",visible:true,locked:false},{id:"b",name:"Practice",visible:false,locked:false}];
const pen: Annotation = {id:"a",type:"pen",pageIndex:0,color:"#000000",opacity:1,strokeWidth:0.01,points:[{x:0,y:0}],createdAt:1,updatedAt:1};
const other: Annotation = {...pen,id:"b",layerId:"b"};
test("visibility and order preserve underlying annotations",()=>{
  expect(orderedVisibleAnnotations([other,pen],layers)).toEqual([pen]);
  expect(orderedVisibleAnnotations([pen,other],[{...layers[1],visible:true},layers[0]])).toEqual([pen,other]);
});
test("duplicate creates unique IDs and preserves originals",()=>{
  expect(applyLayerOperation([pen,other],{type:"duplicate",sourceId:"default",destinationId:"copy"},()=>"new")).toEqual([pen,other,{...pen,id:"new",layerId:"copy"}]);
});
test("move and delete only affect the specified layer",()=>{
  expect(applyLayerOperation([pen,other],{type:"move",sourceId:"default",destinationId:"b"},()=>"unused")).toEqual([{...pen,layerId:"b"},other]);
  expect(applyLayerOperation([pen,other],{type:"delete",sourceId:"default"},()=>"unused")).toEqual([other]);
});

test("topmost listed layer paints last, including mixed annotation types",()=>{
  const text: Annotation={id:"text",type:"text",pageIndex:0,color:"#000000",opacity:1,createdAt:1,updatedAt:1,position:{x:0,y:0},size:0.02,text:"Test",font:"system",layerId:"b"};
  const ordered=orderedVisibleAnnotations([pen,text,other],[layers[0],{...layers[1],visible:true}]);
  expect(groupAnnotationsByLayer(ordered)).toEqual([[text,other],[pen]]);
});
