import React from "react";
import { Animated, StyleSheet, View } from "react-native";

// Mount inside the native pager's page, above the zoomable score.
// The viewport stays fixed while the music pans or zooms underneath.
export default function ScorePulseOverlay({opacity}: {opacity: Animated.Value}) {
  return (
    <View collapsable={false} pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" style={styles.overlay}>
      <Animated.View pointerEvents="none" style={[styles.strip,styles.top,{opacity}]}/>
      <Animated.View pointerEvents="none" style={[styles.strip,styles.bottom,{opacity}]}/>
      <Animated.View pointerEvents="none" style={[styles.strip,styles.left,{opacity}]}/>
      <Animated.View pointerEvents="none" style={[styles.strip,styles.right,{opacity}]}/>
    </View>
  );
}
const styles=StyleSheet.create({
  overlay:{...StyleSheet.absoluteFillObject,zIndex:100,elevation:16,shadowColor:"transparent"},
  strip:{position:"absolute",backgroundColor:"#225BD9"},
  top:{top:0,left:0,right:0,height:10},
  bottom:{bottom:0,left:0,right:0,height:10},
  left:{left:0,top:10,bottom:10,width:10},
  right:{right:0,top:10,bottom:10,width:10},
});
