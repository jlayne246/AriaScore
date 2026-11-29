
import type {
  MusicItemWithAllData,
} from "../../types";

export type AttributionRole =
  | "composer"
  | "arranger"
  | "editor"
  | "publisher"
  | "unknown";

export interface ScoreAttribution {
  name: string;
  role: AttributionRole;
  displayName: string;
  sortName: string;
  isUnknown: boolean;
}

export const UNKNOWN_CREATOR =
  "Unknown Creator";

const cleanValue = (
  value?: string | null
): string => value?.trim() ?? "";

export const getScoreTitle = (
  item: MusicItemWithAllData
): string => {
  return (
    cleanValue(item.metadata?.title) ||
    cleanValue(item.title) ||
    "Untitled Score"
  );
};

export const getScoreAttribution = (
  item: MusicItemWithAllData
): ScoreAttribution => {
  const metadata = item.metadata;

  const composer =
    cleanValue(metadata?.composer);

  const arranger =
    cleanValue(metadata?.arranger);

  const editor =
    cleanValue(metadata?.editor);

  const publisher =
    cleanValue(metadata?.publisher);

  const documentType =
    cleanValue(metadata?.document_type);

  const candidates: {
    name: string;
    role: AttributionRole;
  }[] =
    documentType === "Single Work"
      ? [
          { name: composer, role: "composer" },
          { name: arranger, role: "arranger" },
          { name: editor, role: "editor" },
          { name: publisher, role: "publisher" },
        ]
      : documentType === "Method Book"
      ? [
          { name: composer, role: "composer" },
          { name: editor, role: "editor" },
          { name: arranger, role: "arranger" },
          { name: publisher, role: "publisher" },
        ]
      : [
          { name: editor, role: "editor" },
          { name: composer, role: "composer" },
          { name: arranger, role: "arranger" },
          { name: publisher, role: "publisher" },
        ];

  const primary = candidates.find(
    candidate => candidate.name.length > 0
  );

  if (!primary) {
    return {
      name: UNKNOWN_CREATOR,
      role: "unknown",
      displayName: UNKNOWN_CREATOR,
      sortName: UNKNOWN_CREATOR,
      isUnknown: true,
    };
  }

  const { name, role } = primary;

  let displayName = name;

  if (
    role === "composer" &&
    arranger &&
    arranger !== composer
  ) {
    displayName =
      `${name} (Arr. ${arranger})`;
  } else if (role === "arranger") {
    displayName = `Arr. ${name}`;
  } else if (role === "editor") {
    displayName = `Ed. ${name}`;
  }

  return {
    name,
    role,
    displayName,
    sortName: name,
    isUnknown: false,
  };
};

export const getScoreCreator = (
  item: MusicItemWithAllData
): string => {
  return getScoreAttribution(item).name;
};

export const getScoreCreatorDisplay = (
  item: MusicItemWithAllData
): string => {
  return getScoreAttribution(item).displayName;
};

export const getScoreCreatorSortName = (
  item: MusicItemWithAllData
): string => {
  return getScoreAttribution(item).sortName;
};

export const getScoreContributors = (
  item: MusicItemWithAllData
): string[] => {
  const metadata = item.metadata;

  const contributors = [
    metadata?.composer,
    metadata?.arranger,
    metadata?.editor,
    metadata?.publisher,
  ]
    .map(cleanValue)
    .filter(Boolean);

  return [...new Set(contributors)];
};

/**
 * Formats a compact score title for the Reader toolbar.
 */
export const getScoreToolbarTitle = (
  item: MusicItemWithAllData
): string => {
  const title = getScoreTitle(item);

  const { name, role } =
    getScoreAttribution(item);

  switch (role) {
    case "composer":
      return `${title} by ${name}`;

    case "editor":
      return `${title} (ed. ${name})`;

    case "arranger":
      return `${title} (arr. ${name})`;

    case "publisher":
    case "unknown":
    default:
      return title;
  }
};
