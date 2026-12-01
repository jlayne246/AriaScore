
import React from "react";

import Svg, {
  G,
  Path,
} from "react-native-svg";

import {
  musicalGlyphPaths,
} from "./musicalGlyphPaths";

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
