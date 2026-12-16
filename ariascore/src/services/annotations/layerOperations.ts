import { annotationLayerId, type Annotation, type AnnotationLayer } from "./types";

export type LayerOperation = { type: "duplicate"; sourceId: string; destinationId: string } | { type: "delete"; sourceId: string } | { type: "move"; sourceId: string; destinationId: string };

export function orderedVisibleAnnotations(annotations: Annotation[], layers: AnnotationLayer[]): Annotation[] {
  const order = new Map(layers.map((layer, index) => [layer.id, index]));
  const visible = new Set(layers.filter(layer => layer.visible).map(layer => layer.id));
  return annotations.filter(item => visible.has(annotationLayerId(item))).sort((a,b) => order.get(annotationLayerId(a))! - order.get(annotationLayerId(b))!);
}

export function applyLayerOperation(annotations: Annotation[], operation: LayerOperation | undefined, idFactory: () => string): Annotation[] {
  if (!operation) return annotations;
  if (operation.type === "delete") return annotations.filter(item => annotationLayerId(item) !== operation.sourceId);
  if (operation.type === "move") return annotations.map(item => annotationLayerId(item) === operation.sourceId ? {...item, layerId: operation.destinationId} : item);
  return [...annotations, ...annotations.filter(item => annotationLayerId(item) === operation.sourceId).map(item => ({...item, id: idFactory(), layerId: operation.destinationId}))];
}
