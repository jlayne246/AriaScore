import React from "react";
import Svg, { Path } from "react-native-svg";

interface Props {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export default function MusicStandIcon({
  size = 24,
  color = "currentColor",
  strokeWidth = 1.6,
}: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
    >
      <Path
        d="
          M4 3.5 H20 L18 12.5 H6 Z
          M5 12.5 H19
          M8 6.5 H16
          M9 9.5 H15
          M12 12.5 V20.5
          M7 22 L12 19 L17 22
        "
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}