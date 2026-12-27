import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Canvas,
  Path,
  Skia,
} from "@shopify/react-native-skia";
import {
  Gesture,
  GestureDetector,
  PointerType,
} from "react-native-gesture-handler";

import {
  annotationLayerId,
  isDrawingTool,
  AnnotationObject,
  AnnotationPoint,
  LinkAnnotation,
  DrawingSettings,
  StrokeAnnotation,
} from "./types";

import {
  useZoomPinchGesture,
  useZoomSinglePanGesture,
} from "../reader/ZoomablePage";

import { AnnotationObjectLayer, objectBounds, objectHit, type ReaderTapRef } from "./AnnotationObjectLayer";
import { isEditableSpan, resizeSpan, spanGeometry, type SpanEdge } from "./musicalSpans";
import { hairpinGeometry, isStretchableHairpin, resizeHairpin, type HairpinEdge } from "./hairpins";

interface Props {
  pageIndex: number;
  width: number;
  height: number;
  strokes: StrokeAnnotation[];
  editableLayerId?: string;
  layerPaintOrder?: string[];
  objects?: AnnotationObject[];
  selectedId?: string;
  readerTaps?: ReaderTapRef[];
  pendingLink?: LinkAnnotation;
  linkDestinations?: LinkAnnotation[];
  onSelectObject?: (id?: string) => void;
  onPlaceObject?: (pageIndex: number, point: AnnotationPoint, existing?: AnnotationObject, size?: number) => void;
  onFollowLink?: (link: LinkAnnotation) => void;
  settings: DrawingSettings;

  readOnly?: boolean;

  onAddStroke: (stroke: StrokeAnnotation) => void;
  onEraseStrokes: (ids: string[]) => void;
}

function DestinationCrosshair({ point, width, height, active = false }: {
  point: AnnotationPoint;
  width: number;
  height: number;
  active?: boolean;
}) {
  const color = active ? "#005FCC" : "#46556B";
  return (
    <View
      style={{
        position: "absolute",
        left: point.x * width - 12,
        top: point.y * height - 12,
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: color,
        backgroundColor: "rgba(255, 255, 255, 0.8)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View style={{ position: "absolute", width: 16, height: 2, backgroundColor: color }} />
      <View style={{ position: "absolute", width: 2, height: 16, backgroundColor: color }} />
    </View>
  );
}

const clamp = (value: number) =>
  Math.max(0, Math.min(1, value));

function buildPath(
  points: AnnotationPoint[],
  width: number,
  height: number
) {
  const path = Skia.PathBuilder.Make();

  if (points.length === 0) return path.build();

  const first = points[0];

  path.moveTo(
    first.x * width,
    first.y * height
  );

  if (points.length === 1) {
    // Render a tiny segment for a single tap.
    path.lineTo(
      first.x * width + 0.01,
      first.y * height
    );
  }

  for (let i = 1; i < points.length; i++) {
    path.lineTo(
      points[i].x * width,
      points[i].y * height
    );
  }

  return path.build();
}

function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;

  if (length === 0) {
    return Math.hypot(px - ax, py - ay);
  }

  const t = Math.max(
    0,
    Math.min(
      1,
      ((px - ax) * dx + (py - ay) * dy) / length
    )
  );

  return Math.hypot(
    px - (ax + t * dx),
    py - (ay + t * dy)
  );
}

function isStrokeHitAlongMovement(
  stroke: StrokeAnnotation,
  from: AnnotationPoint,
  to: AnnotationPoint,
  width: number,
  height: number,
  eraserWidth: number
): boolean {
  const distance = Math.hypot(
    (to.x - from.x) * width,
    (to.y - from.y) * height
  );

  // Test intermediate points so fast movements
  // cannot jump over narrow strokes.
  const steps = Math.max(
    1,
    Math.ceil(distance / 5)
  );

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;

    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;

    if (
      isStrokeHit(
        stroke,
        x,
        y,
        width,
        height,
        eraserWidth
      )
    ) {
      return true;
    }
  }

  return false;
}

function isStrokeHit(
  stroke: StrokeAnnotation,
  x: number,
  y: number,
  width: number,
  height: number,
  eraserWidth: number
): boolean {
  const points = stroke.points;
  if (!points.length) return false;

  const px = x * width;
  const py = y * height;

  const radius = Math.max(
    1,
    (stroke.strokeWidth * width) / 2 + eraserWidth / 2
  );

  if (points.length === 1) {
    return (
      Math.hypot(
        px - points[0].x * width,
        py - points[0].y * height
      ) <= radius
    );
  }

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];

    if (
      distanceToSegment(
        px,
        py,
        a.x * width,
        a.y * height,
        b.x * width,
        b.y * height
      ) <= radius
    ) {
      return true;
    }
  }

  return false;
}

const emptyObjects: AnnotationObject[] = [];

export function AnnotationCanvas({
  pageIndex,
  width,
  height,
  strokes,
  editableLayerId,
  layerPaintOrder,
  objects = emptyObjects,
  selectedId,
  readerTaps,
  pendingLink,
  linkDestinations,
  onSelectObject,
  onPlaceObject,
  onFollowLink,
  settings,
  readOnly = false,
  onAddStroke,
  onEraseStrokes,
}: Props) {
  const [draft, setDraft] =
    useState<StrokeAnnotation | null>(null);

  const draftRef = useRef<StrokeAnnotation | null>(
    null
  );

  const acceptedRef = useRef(false);

  // Set only while a stylus stroke is in progress.
  const stylusActiveRef = useRef(false);

  const erasedIdsRef = useRef<Set<string>>(new Set());

  const lastEraserPointRef =
    useRef<AnnotationPoint | null>(null);

  const [pendingErasedIds, setPendingErasedIds] =
    useState<Set<string>>(() => new Set());

  const objectGesture = useRef<{ start: AnnotationPoint; existing?: AnnotationObject; resize?: boolean; hairpinEdge?: HairpinEdge; spanEdge?: SpanEdge } | null>(null);
  const [objectPreview, setObjectPreview] = useState<AnnotationObject | null>(null);
  const multiTouch = useRef(false);
  const zoomPinch = useZoomPinchGesture();
  const zoomSinglePan = useZoomSinglePanGesture();


  const toPoint = (
    x: number,
    y: number,
    pressure?: number
  ): AnnotationPoint => ({
    x: clamp(x / width),
    y: clamp(y / height),
    pressure,
  });

  const acceptsInput = (pointer: PointerType) => {
    const stylus = pointer === PointerType.STYLUS;
    const touch = pointer === PointerType.TOUCH;

    if (!isDrawingTool(settings.tool)) return stylus || touch;

    if (settings.inputMode === "stylus") {
      return stylus;
    }

    if (settings.inputMode === "touch") {
      return touch;
    }

    if (settings.palmRejectionEnabled && touch) {
      return false;
    }

    // Auto mode accepts either input type.
    return stylus || touch;
  };

  const eraseAlongPath = (
    point: AnnotationPoint
  ) => {
    const previous =
      lastEraserPointRef.current ?? point;

    const newlyErased: string[] = [];

    for (const stroke of settings.eraserBehavior === "objects" ? [] : strokes) {
      if (editableLayerId !== undefined && (stroke.layerId ?? "default") !== editableLayerId) continue;
      if (erasedIdsRef.current.has(stroke.id)) {
        continue;
      }

      if (
        isStrokeHitAlongMovement(
          stroke,
          previous,
          point,
          width,
          height,
          settings.width
        )
      ) {
        erasedIdsRef.current.add(stroke.id);
        newlyErased.push(stroke.id);
      }
    }

    if (settings.eraserBehavior === "objects" || settings.eraserBehavior === "all") {
      for (const object of objects) {
        if (editableLayerId !== undefined && (object.layerId ?? "default") !== editableLayerId) continue;
        if (erasedIdsRef.current.has(object.id)) continue;
        const steps = Math.max(1, Math.ceil(Math.hypot((point.x - previous.x) * width, (point.y - previous.y) * height) / 10));
        let hit = false;
        for (let step = 1; step <= steps && !hit; step++) {
          const t = step / steps;
          hit = objectHit(object, { x: previous.x + (point.x - previous.x) * t, y: previous.y + (point.y - previous.y) * t },
            width, height, settings.width / 2);
        }
        if (hit) {
          erasedIdsRef.current.add(object.id);
          newlyErased.push(object.id);
        }
      }
    }
    lastEraserPointRef.current = point;

    if (newlyErased.length > 0) {
      setPendingErasedIds(
        new Set(erasedIdsRef.current)
      );
    }
  };

  const start = (
    x: number,
    y: number,
    pointer: PointerType,
    pressure?: number
  ) => {
    acceptedRef.current = acceptsInput(pointer);
    if (!acceptedRef.current) return;

    stylusActiveRef.current =
      pointer === PointerType.STYLUS;

    const point = toPoint(x, y, pressure);

    if (settings.tool === "eraser") {
      erasedIdsRef.current = new Set();
      lastEraserPointRef.current = point;

      setPendingErasedIds(new Set());

      eraseAlongPath(point);
      return;
    }

    if (settings.tool !== "pen" && settings.tool !== "highlighter") {
      const selected = !pendingLink ? objects.find((object) => object.id === selectedId && (editableLayerId === undefined || annotationLayerId(object) === editableLayerId)) : undefined;
      const box = selected ? objectBounds(selected, width, height) : undefined;
      let hairpinEdge: HairpinEdge | undefined;
      let spanEdge: SpanEdge | undefined;
      if (selected && isEditableSpan(selected)) {
        const g = spanGeometry(selected, width, height);
        const start = Math.hypot(point.x * width - g.start.x, point.y * height - g.start.y);
        const end = Math.hypot(point.x * width - g.end.x, point.y * height - g.end.y);
        if (Math.min(start, end) <= 18) spanEdge = start <= end ? "start" : "end";
      }
      if (selected && isStretchableHairpin(selected)) {
        const g = hairpinGeometry(selected, width, height);
        const left = Math.hypot(point.x * width - g.left, point.y * height - g.centerY);
        const right = Math.hypot(point.x * width - g.right, point.y * height - g.centerY);
        if (Math.min(left, right) <= 18) hairpinEdge = left <= right ? "left" : "right";
      }
      const resize = !!spanEdge || !!hairpinEdge || (!!box && !(selected && (isStretchableHairpin(selected) || isEditableSpan(selected))) && Math.hypot(point.x * width - box.left - box.width, point.y * height - box.top - box.height) <= 14);
      const existing = resize ? selected : !pendingLink ? [...objects].reverse().find((object) => (editableLayerId === undefined || (object.layerId ?? "default") === editableLayerId) && objectHit(object, point, width, height)) : undefined;
      objectGesture.current = { start: point, existing, resize, hairpinEdge, spanEdge };
      return;
    }
    const now = Date.now();

    const stroke: StrokeAnnotation = {
      id: `${now}-${Math.random()
        .toString(36)
        .slice(2)}`,
      pageIndex,
      type: settings.tool,
      color: settings.color,
      opacity: settings.opacity,
      strokeWidth: settings.width / width,
      points: [point],
      createdAt: now,
      updatedAt: now,
    };

    draftRef.current = stroke;
    setDraft(stroke);
  };

  const transformObject = (gesture: NonNullable<typeof objectGesture.current>, point: AnnotationPoint) => {
    const object = gesture.existing;
    if (!object) return undefined;
    const dx = point.x - gesture.start.x;
    const dy = point.y - gesture.start.y;
    if (gesture.spanEdge && isEditableSpan(object)) return resizeSpan(object, gesture.spanEdge, spanGeometry(object, width, height).vertical ? dy : dx, width, height);
    if (gesture.hairpinEdge && isStretchableHairpin(object)) return resizeHairpin(object, gesture.hairpinEdge, dx, width, height);
    return gesture.resize ? { ...object, size: Math.max(0.008, Math.min(object.type === "link" ? 0.064 : 0.144, object.size + (dx + dy * height / width) / 2)) } :
      { ...object, position: { x: clamp(object.position.x + dx), y: clamp(object.position.y + dy) } };
  };

  const move = (
    x: number,
    y: number,
    pressure?: number
  ) => {
    if (!acceptedRef.current) return;

    if (settings.tool === "eraser") {
      const point = toPoint(x, y, pressure);
      eraseAlongPath(point);
      return;
    }

    const gesture = objectGesture.current;
    if (gesture) {
      const transformed = transformObject(gesture, toPoint(x, y));
      if (transformed) setObjectPreview(transformed);
      return;
    }
    const current = draftRef.current;
    if (!current) return;

    const point = toPoint(x, y, pressure);

    const updated: StrokeAnnotation = {
      ...current,
      points: [...current.points, point],
      updatedAt: Date.now(),
    };

    draftRef.current = updated;
    setDraft(updated);
  };

  const finish = (commit: boolean, point: AnnotationPoint) => {
    const gesture = objectGesture.current;
    if (gesture && commit && acceptedRef.current) {
      const existing = gesture.existing;
      if (!existing) {
        if (selectedId) {
          onSelectObject?.();
        } else {
          onPlaceObject?.(pageIndex, point);
        }
      } else {
        onSelectObject?.(existing.id);
        if (Math.hypot((point.x - gesture.start.x) * width, (point.y - gesture.start.y) * height) >= 3) {
          const transformed = transformObject(gesture, point);
          if (transformed) onPlaceObject?.(pageIndex, transformed.position, transformed, transformed.size);
        }
      }
    }
    objectGesture.current = null;
    setObjectPreview(null);
    if (settings.tool === "eraser") {
      const ids = [...erasedIdsRef.current];

      if (
        commit &&
        acceptedRef.current &&
        ids.length > 0
      ) {
        onEraseStrokes(ids);
      }

      erasedIdsRef.current = new Set();
      lastEraserPointRef.current = null;
      setPendingErasedIds(new Set());

    } else if (
      commit &&
      acceptedRef.current &&
      draftRef.current
    ) {
      onAddStroke(draftRef.current);
    }

    draftRef.current = null;
    acceptedRef.current = false;
    stylusActiveRef.current = false;

    setDraft(null);
  };

  const pan = Gesture.Pan()
    .minDistance(0)
    .maxPointers(1)
    .runOnJS(true)
    .onTouchesDown((event) => {
      multiTouch.current = event.numberOfTouches > 1;
    })
    .onBegin((event) => {
      if (event.numberOfPointers !== 1) return;

      start(
        event.x,
        event.y,
        event.pointerType,
        event.stylusData?.pressure
      );
    })
    .onUpdate((event) => {
      if (event.numberOfPointers !== 1) return;

      move(
        event.x,
        event.y,
        event.stylusData?.pressure
      );
    })
    .onFinalize((event, success) => {
      const placingSource = settings.tool === "link" && !objectGesture.current?.existing;
      const linkGestureValid = !multiTouch.current &&
        (!placingSource || Math.hypot(event.translationX, event.translationY) < 5);
      finish(success && (settings.tool !== "link" || linkGestureValid), toPoint(event.x, event.y));
    });

  if (zoomPinch) {
    pan.simultaneousWithExternalGesture(zoomPinch);
  }

  if (zoomSinglePan) {
    pan.simultaneousWithExternalGesture(zoomSinglePan);
  }

  const destinationTap = Gesture.Tap()
    .maxDistance(4)
    .runOnJS(true)
    .onTouchesDown((event) => {
      multiTouch.current = event.numberOfTouches > 1;
    })
    .onEnd((event, success) => {
      if (success && !multiTouch.current && acceptsInput(event.pointerType)) {
        onPlaceObject?.(pageIndex, toPoint(event.x, event.y));
      }
    });

  if (zoomPinch) destinationTap.simultaneousWithExternalGesture(zoomPinch);
  if (zoomSinglePan) destinationTap.simultaneousWithExternalGesture(zoomSinglePan);

  const remainingStrokes = strokes.filter(
    (stroke) => !pendingErasedIds.has(stroke.id)
  );

  const visible = draft
    ? [...remainingStrokes, { ...draft, layerId: editableLayerId }]
    : remainingStrokes;
  const visibleObjects = [...objects.filter(object => !pendingErasedIds.has(object.id))
    .map(object => object.id === objectPreview?.id ? objectPreview : object),
    ...(pendingLink?.pageIndex === pageIndex ? [{...pendingLink, layerId: editableLayerId}] : [])];
  const populatedIds = new Set([...visible, ...visibleObjects].map(annotationLayerId));
  const paintOrder = (layerPaintOrder ?? [...populatedIds]).filter(id => populatedIds.has(id));

  const canvasContent = (
    <View style={{width,height}} collapsable={false} pointerEvents={readOnly ? "box-none" : "auto"}>
      {paintOrder.map(id => (
        <View key={id} style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            {visible.filter(stroke => annotationLayerId(stroke) === id).map(stroke => (
              <Path key={stroke.id} path={buildPath(stroke.points,width,height)}
                color={stroke.color} style="stroke" strokeWidth={stroke.strokeWidth*width}
                strokeCap="round" strokeJoin="round" opacity={stroke.opacity}/>
            ))}
          </Canvas>
          <AnnotationObjectLayer objects={visibleObjects.filter(object => annotationLayerId(object) === id)}
            width={width} height={height} editing={!readOnly} selectedId={selectedId}
            onFollowLink={onFollowLink} readerTaps={readerTaps}/>
        </View>
      ))}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill,{zIndex:1}]}>
        {linkDestinations?.map(link => link.targetPosition && (
          <DestinationCrosshair key={link.id} point={link.targetPosition} width={width} height={height}/>
        ))}
        {pendingLink?.targetPageIndex === pageIndex && pendingLink.targetPosition && (
          <DestinationCrosshair point={pendingLink.targetPosition} width={width} height={height} active/>
        )}
      </View>
    </View>
  );

    if (readOnly) {
    return canvasContent;
    }

    return (
    <GestureDetector gesture={pendingLink ? destinationTap : pan}>
        {canvasContent}
    </GestureDetector>
    );
}