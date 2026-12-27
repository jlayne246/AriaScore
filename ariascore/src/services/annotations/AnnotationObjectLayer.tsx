import React from "react";
import { Platform, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useFonts } from "expo-font";
import { symbolsById } from "./symbols";
import type { AnnotationObject, AnnotationPoint, LinkAnnotation } from "./types";

import LinkMarkerView, {
  getLinkMarkerDimensions,
} from "./LinkMarkerView";

import MusicalGlyph, { SpanGraphic } from "./MusicalGlyph";
import { isEditableSpan, spanGeometry, spanResizeHandles } from "./musicalSpans";
import Svg, { Path } from "react-native-svg";
import { hairpinForResize, hairpinGeometry, isStretchableHairpin } from "./hairpins";

export type ReaderTapRef = React.RefObject<ReturnType<typeof Gesture.Tap> | undefined>;

function LinkButton({ link, style, children, onFollow, readerTaps }: {
  link: LinkAnnotation;
  style: ViewStyle;
  children: React.ReactNode;
  onFollow: (link: LinkAnnotation) => void;
  readerTaps: ReaderTapRef[];
}) {
  const follow = () => onFollow(link);
  const tap = Gesture.Tap().runOnJS(true).blocksExternalGesture(...readerTaps)
    .onEnd((_event, success) => { if (success) follow(); });
  return <GestureDetector gesture={tap}>
    <View collapsable={false} accessible accessibilityRole="link"
      accessibilityLabel={"Go to page " + (link.targetPageIndex + 1)}
      accessibilityActions={[{ name: "activate" }]} onAccessibilityTap={follow}
      onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === "activate") follow(); }}
      style={style}>{children}</View>
  </GestureDetector>;
}


export function objectBounds(
  object: AnnotationObject,
  width: number,
  height: number
) {
  if (isEditableSpan(object)) return spanGeometry(object, width, height).bounds;
  if (isStretchableHairpin(object)) {
    const g = hairpinGeometry(object, width, height);
    const boxHeight = Math.min(height, Math.max(24, g.opening + g.strokeWidth));
    return { left: g.left, top: Math.max(0, Math.min(height - boxHeight, g.centerY - boxHeight / 2)), width: g.right - g.left, height: boxHeight };
  }
  const size = object.size * width;

  const linkDimensions =
    object.type === "link"
      ? getLinkMarkerDimensions(
          object.marker,
          object.appearance,
          size,
          object.targetPageIndex ||
          object.updatedAt !== object.createdAt
            ? object.targetPageIndex
            : undefined
        )
      : undefined;

  const boxWidth = Math.min(
    width,
    Math.max(
      24,

      linkDimensions
        ? linkDimensions.width * 1.1
        : object.type === "text"
          ? Math.min(
              width * 0.65,
              size *
                Math.max(
                  3,
                  object.text.length * 0.6
                )
            )
          : size * 1.3
    )
  );

  const charsPerLine = Math.max(
    1,
    Math.floor(boxWidth / (size * 0.6))
  );

  const lines =
    object.type === "text"
      ? object.text
          .split("\n")
          .reduce(
            (count, line) =>
              count +
              Math.max(
                1,
                Math.ceil(
                  line.length / charsPerLine
                )
              ),
            0
          )
      : 1;

  const boxHeight = Math.min(
    height,
    Math.max(
      24,

      linkDimensions
        ? linkDimensions.height * 1.1
        : size * 1.32 * lines
    )
  );

  return {
    left: Math.max(
      0,
      Math.min(
        width - boxWidth,
        object.position.x * width -
          boxWidth / 2
      )
    ),

    top: Math.max(
      0,
      Math.min(
        height - boxHeight,
        object.position.y * height -
          boxHeight / 2
      )
    ),

    width: boxWidth,
    height: boxHeight,
  };
}


// Legacy stamps retain their displayed glyph and get length handles only while selected.
export function hairpinResizeTarget(object: AnnotationObject, width: number, height: number) {
  const bounds = objectBounds(object,width,height);
  return hairpinForResize(object,{x:(bounds.left+bounds.width/2)/width,y:(bounds.top+bounds.height/2)/height});
}

export function objectHit(object: AnnotationObject, point: AnnotationPoint, width: number, height: number, extra = 0) {
  const bounds = objectBounds(object, width, height);
  const x = point.x * width;
  const y = point.y * height;
  return x >= bounds.left - extra && x <= bounds.left + bounds.width + extra &&
    y >= bounds.top - extra && y <= bounds.top + bounds.height + extra;
}

export function AnnotationObjectLayer({
  objects, width, height, editing, selectedId, onFollowLink, readerTaps = [],
}: {
  objects: AnnotationObject[];
  width: number;
  height: number;
  editing: boolean;
  selectedId?: string;
  readerTaps?: ReaderTapRef[];
  onFollowLink?: (link: LinkAnnotation) => void;
}) {
  const [fontReady] = useFonts({ Bravura: require("../../../assets/fonts/Bravura.otf") });
  return <View pointerEvents={editing ? "none" : "box-none"} style={StyleSheet.absoluteFill}>
    {objects.map((object) => {
      const size = object.size * width;
      const bounds = objectBounds(object, width, height);
      const selected = editing && object.id === selectedId;
      const style = {
        ...styles.object, ...bounds,
        ...(selected ? { borderWidth: 1, borderStyle: "dashed" as const, borderColor: "#337CCF" } : {}),
      };
      const resizeHandle = selected && <View style={styles.resizeHandle} />;
      const hairpinTarget = selected ? hairpinResizeTarget(object,width,height) : undefined;
      const horizontalHandles = hairpinTarget ? (() => {
        const g = hairpinGeometry(hairpinTarget,width,height);
        return [g.left,g.right].map((x,i) => <View key={i} style={[styles.hairpinLengthHandle,{left:x-bounds.left-8,top:g.centerY-bounds.top-8}]}/>);
      })() : null;
      
      if (object.type === "link") {
        const marker = (
          <LinkMarkerView
            marker={object.marker}

            appearance={object.appearance}

            color={object.color}

            opacity={object.opacity}

            size={Math.min(size, bounds.height)}

            maxWidth={bounds.width}

            targetPageIndex={
              object.targetPageIndex
            }

            editing={editing}

            fontReady={fontReady}
          />
        );

        return onFollowLink && !editing ? (
          <LinkButton
            key={object.id}

            link={object}

            style={style}

            readerTaps={readerTaps}

            onFollow={onFollowLink}
          >
            {marker}
          </LinkButton>
        ) : (
          <View
            key={object.id}

            pointerEvents="none"

            style={style}
          >
            {marker}

            {resizeHandle}
          </View>
        );
      }

      if (isEditableSpan(object)) {
        const g = spanGeometry(object, width, height);
        return <View key={object.id} pointerEvents="none" style={style}>
          <View style={StyleSheet.absoluteFill}>
            <SpanGraphic geometry={g} width={bounds.width} height={bounds.height} color={object.color} opacity={object.opacity}/>
          </View>
          {selected && spanResizeHandles(object, width, height).map(({point: p, edge}) => <View key={edge} style={[styles.hairpinHandle, {left: p.x - bounds.left - 5, top: p.y - bounds.top - 5}]}/>)}
        </View>;
      }

      if (isStretchableHairpin(object)) {
        const g = hairpinGeometry(object, width, height);
        const local = (p: AnnotationPoint) => `${p.x - bounds.left} ${p.y - bounds.top}`;
        return <View key={object.id} pointerEvents="none" style={style}>
          <Svg width={bounds.width} height={bounds.height} style={StyleSheet.absoluteFill}>
            <Path d={`M${local(g.upper)} L${local(g.tip)} L${local(g.lower)}`} stroke={object.color}
              strokeWidth={g.strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={object.opacity}/>
          </Svg>
          {horizontalHandles}
        </View>;
      }

      if (object.type === "symbol") {
        return (
          <View
            key={object.id}
            pointerEvents="none"
            style={style}
          >
            <MusicalGlyph
              glyph={object.glyph}
              size={size}
              color={object.color}
              opacity={object.opacity}
            />

            {hairpinTarget ? horizontalHandles : resizeHandle}
          </View>
        );
      }
      
      const fontFamily =
        object.font === "system"
          ? undefined
          : Platform.select({
              ios:
                object.font === "serif"
                  ? "Georgia"
                  : "Menlo",
              default: object.font,
            });

      return (
        <View
          key={object.id}
          pointerEvents="none"
          style={style}
        >
          <Text
            style={{
              color: object.color,
              opacity: object.opacity,
              fontFamily,
              fontSize: size,
            }}
          >
            {object.text}
          </Text>

          {resizeHandle}
        </View>
      );
    })}
  </View>;
}

const styles = StyleSheet.create({
  hairpinLengthHandle: { position:"absolute", width:16, height:16, borderRadius:8, borderWidth:2, borderColor:"#337CCF", backgroundColor:"#FFFFFF" },
  hairpinHandle: { position: "absolute", width: 10, height: 10, borderRadius: 5, backgroundColor: "#337CCF" },
  resizeHandle: { position: "absolute", right: -4, bottom: -4, width: 9, height: 9, borderRadius: 5, backgroundColor: "#337CCF" },
  marker: { alignItems: "center", justifyContent: "center" },
  object: { position: "absolute", alignItems: "center", justifyContent: "center" },
});
