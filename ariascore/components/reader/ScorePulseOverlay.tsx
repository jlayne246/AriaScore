import React from "react";
import { Animated } from "react-native";
import Svg, { Rect } from "react-native-svg";

// Paint one measured rectangle in the same clipped viewport as the score.
// Explicit dimensions avoid relying on native pager absolute-fill measurement.
export default function ScorePulseOverlay({opacity,width,height}: {
  opacity: Animated.Value;
  width: number;
  height: number;
}) {
  if (width <= 0 || height <= 0) return null;
  const stroke = 12;
  return (
    <Animated.View collapsable={false} pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{position:"absolute",left:0,top:0,width,height,zIndex:1000,elevation:24,shadowColor:"transparent",opacity}}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} pointerEvents="none">
        <Rect x={stroke/2} y={stroke/2} width={Math.max(0,width-stroke)} height={Math.max(0,height-stroke)}
          stroke="#225BD9" strokeWidth={stroke} fill="none"/>
      </Svg>
    </Animated.View>
  );
}
