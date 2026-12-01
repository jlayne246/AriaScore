
import type { LinkMarker } from "./types";
import { symbolsById } from "./symbols";

export const defaultLinkMarker: LinkMarker = {
  type: "arrow",
  style: "filled",
};

export const MAX_LINK_LABEL_LENGTH = 24;

export function normalizeLinkMarker(
  value: unknown
): LinkMarker {
  if (
    !value ||
    typeof value !== "object"
  ) {
    return { ...defaultLinkMarker };
  }

  const input =
    value as Record<string, unknown>;

  const style =
    input.style === "outlined" ||
    input.style === "plain"
      ? input.style
      : "filled";

  switch (input.type) {
    case "page":
      return {
        type: "page",
        style,

        showPrefix:
          input.showPrefix !== false,

        labelOverride:
          typeof input.labelOverride === "string"
            ? input.labelOverride
                .trim()
                .slice(0, MAX_LINK_LABEL_LENGTH)
            : undefined,
      };

    case "text":
      return {
        type: "text",
        style,

        text:
          typeof input.text === "string"
            ? input.text
                .trim()
                .slice(0, MAX_LINK_LABEL_LENGTH)
            : "",
      };

    case "symbol":
      if (
        typeof input.glyph === "string" &&
        symbolsById.has(input.glyph)
      ) {
        return {
          type: "symbol",
          style,
          glyph: input.glyph,
        };
      }

      return {
        type: "arrow",
        style,
      };

    default:
      return {
        type: "arrow",
        style,
      };
  }
}

export function getLinkMarkerLabel(
  marker: LinkMarker | undefined,
  targetPageIndex?: number
): string {
  const resolved = normalizeLinkMarker(marker);

  switch (resolved.type) {
    case "arrow":
      return "→";

    case "page": {
      const page =
        resolved.labelOverride ||
        (
          targetPageIndex === undefined
            ? "?"
            : String(targetPageIndex + 1)
        );

      return resolved.showPrefix
        ? `p. ${page}`
        : page;
    }

    case "text":
      return resolved.text || "Link";

    case "symbol":
      return (
        symbolsById.get(resolved.glyph)
          ?.character ?? "→"
      );
  }
}

export function isValidLinkMarker(
  marker: LinkMarker | undefined
): boolean {
  if (!marker) return true;

  switch (marker.type) {
    case "text":
      return !!marker.text.trim();

    case "symbol":
      return symbolsById.has(marker.glyph);

    default:
      return true;
  }
}
