
import React from "react";

import AnnotationEditingHeader, {
  type AnnotationEditingHeaderProps,
} from "../../../components/reader/annotations/AnnotationEditingHeader";

export function AnnotationToolbar(
  props: AnnotationEditingHeaderProps
) {
  return (
    <AnnotationEditingHeader
      {...props}
    />
  );
}
