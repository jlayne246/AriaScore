import { annotationLayerId, type Annotation, type AnnotationLayer } from "./types";

export type LayerOperation = { type: "duplicate" | "copy"; sourceId: string; destinationId: string } | { type: "delete"; sourceId: string } | { type: "move"; sourceId: string; destinationId: string };

export function orderedVisibleAnnotations(annotations: Annotation[], layers: AnnotationLayer[]): Annotation[] {
  const order = new Map(layers.map((layer, index) => [layer.id, index]));
  const visible = new Set(layers.filter(layer => layer.visible).map(layer => layer.id));
  return annotations.filter(item => visible.has(annotationLayerId(item))).sort((a,b) => order.get(annotationLayerId(b))! - order.get(annotationLayerId(a))!);
}

// Input is back-to-front paint order. Preserve order within each layer.
export function groupAnnotationsByLayer<T extends {layerId?: string}>(annotations: T[]): T[][] {
  const groups = new Map<string,T[]>();
  for (const annotation of annotations) {
    const id = annotationLayerId(annotation);
    const group = groups.get(id) ?? [];
    group.push(annotation);
    groups.set(id,group);
  }
  return [...groups.values()];
}

export function applyLayerOperation(annotations: Annotation[], operation: LayerOperation | undefined, idFactory: () => string): Annotation[] {
  if (!operation) return annotations;
  if (operation.type === "delete") return annotations.filter(item => annotationLayerId(item) !== operation.sourceId);
  if (operation.type === "move") return annotations.map(item => annotationLayerId(item) === operation.sourceId ? {...item, layerId: operation.destinationId} : item);
  return [...annotations, ...annotations.filter(item => annotationLayerId(item) === operation.sourceId).map(item => ({...item, id: idFactory(), layerId: operation.destinationId}))];
}

/** Clear all unlocked markings in the score, or only on a specified physical page. Hidden unlocked layers are included. */
export function clearAnnotations(annotations: Annotation[], layers: AnnotationLayer[], pageIndex?: number): Annotation[] {
  const unlocked = new Set(layers.filter(layer => !layer.locked).map(layer => layer.id));
  const next = annotations.filter(item => !unlocked.has(annotationLayerId(item)) || (pageIndex !== undefined && item.pageIndex !== pageIndex));
  return next.length === annotations.length ? annotations : next;
}
