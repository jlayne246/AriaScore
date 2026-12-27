
import React from "react";

import { isSpanGlyph, spanPreviewGeometry, type SpanGeometry } from "./musicalSpans";
import Svg, {
  G,
  Path,
} from "react-native-svg";

import {
  musicalGlyphPaths,
} from "./musicalGlyphPaths";

// Both on-score spans and palette previews use these exact vectors.
export function SpanGraphic({ geometry, width, height, color, opacity = 1 }: {
  geometry: SpanGeometry; width: number; height: number; color: string; opacity?: number;
}) {
  const b = geometry.bounds;
  return <Svg width={width} height={height}
    viewBox={`${b.left} ${b.top} ${b.width} ${b.height}`}
    preserveAspectRatio="xMidYMid meet" pointerEvents="none" opacity={opacity}>
    {geometry.strokes.map((stroke, i) => <Path key={i}
      d={stroke.points.map((p, j) => `${j === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ")}
      stroke={color} strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" fill="none"/>)}
    {geometry.marks.map((mark, i) => {
      const def = musicalGlyphPaths[mark.glyph];
      if (!def) return null;
      const scale = mark.size / Math.max(def.width, def.height);
      return <G key={i} transform={`translate(${mark.x} ${mark.y}) scale(${scale} ${-scale}) translate(${-def.xMin - def.width / 2} ${-def.yMin - def.height / 2})`}>
        <Path d={def.path} fill={color}/>
      </G>;
    })}
  </Svg>;
}

interface Props {
  glyph: string;

  size: number;

  width?: number;
  height?: number;

  color: string;

  opacity?: number;
}

export default function MusicalGlyph({
  glyph,

  size,

  width = size,
  height = size,

  color,

  opacity = 1,
}: Props) {
  if (isSpanGlyph(glyph) && width > 0 && height > 0) {
    return <SpanGraphic geometry={spanPreviewGeometry(glyph)} width={width} height={height} color={color} opacity={opacity}/>;
  }
  const definition =
    musicalGlyphPaths[glyph];

  if (
    !definition ||
    definition.width <= 0 ||
    definition.height <= 0 ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  const {
    path,
    xMin,
    yMin,
    width: glyphWidth,
    height: glyphHeight,
  } = definition;

  return (
    <Svg
      width={width}
      height={height}

      viewBox={
        `0 0 ${glyphWidth} ${glyphHeight}`
      }

      preserveAspectRatio="xMidYMid meet"

      pointerEvents="none"

      opacity={opacity}
    >
      <G
        transform={
          `translate(${-xMin} ${yMin + glyphHeight}) scale(1 -1)`
        }
      >
        <Path
          d={path}
          fill={color}
        />
      </G>
    </Svg>
  );
}
