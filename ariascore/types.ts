export type RootStackParamList = {
  Library: {
    pendingImport?: {
      uri: string;
      originalFilename: string;
    };

    initialFilter?: LibraryFilter;
    initialScanMode?: 'camera' | 'photos';
  };
  Practice: { addSetlistId?: number; eventDay?: string; eventId?: string; reminderOverview?: boolean } | undefined;
  PracticeSettings: undefined;
  PracticeProfile: { targetId: string };
  PracticeReview: { sessionId: string; nextTargetId?: string };
  Reader: {
    uri: string;
    musicId: number;
    context?: ReaderContext;
    startPage?: number;
    origin: "library" | "setlist";

    sessionOverrides?: ReaderSessionOverrides;
    practiceSessionId?: string;
  };
  Dashboard: undefined;
  Setlists: undefined;
  SetlistDetail: {
    setlistId: number;
    startPerformance?: boolean;
  };
  Settings: undefined;
  SetlistSettings: {
    setlistId: number;
  }
  MusicSettings: {
    musicId: number;
    setlistId?: number;
  };
  Metadata: {
    mode: "add" | "edit" | "view";
    musicId?: number;
    pdfUri?: string;
    initialTitle?: string;
    originalFilename?: string;
  };
  About: undefined;
  Backups: undefined;
  OpenSourceLicenses: undefined;
  FaceGestureDebug: undefined;
  FaceGestureCalibration: undefined;
  AnnotationTest: undefined;
};

// Define types for music items
export interface MusicItem {
  id?: number;
  title: string;
  uri: string;
  original_filename: string;
  created_at: string;
  last_opened_at?: string | null;
  is_favourite: 0 | 1;
}

// Define types for music item metadata
export interface MusicMetadata {
  id?: number;
  title: string;
  document_type: string;
  composer: string;
  arranger: string;
  editor: string;
  publisher: string;
  genre: string;
  key_signature: string;
  time_signature: string;
  page_count: number;
  created_at: string;
  updated_at: string;
}

// Define types for labels
export interface Label {
  id: number;
  name: string;
  colour?: string;
}

export interface MusicMetadataWithLabels extends MusicMetadata {
  labels: string[];
  // setlists: string[];
}

export type MusicItemWithAllData = MusicItem & {
  cloud?: import("./utils/library/cloudCatalogue").LibraryCloudInfo;
  setlists: string[];
  metadata?: MusicMetadataWithLabels | null;
};

// Define types for the setlists
export interface Setlist {
  id: number;
  name: string;
  description?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  last_opened_at?: string | null;
}

// Updated interface to include all metadata
// export interface MetadataFormData {
//   title: string;
//   setlists: string[];
//   // Add all the metadata fields
//   composer?: string;
//   arranger?: string;
//   editor?: string;
//   publisher?: string;
//   document_type: string;
//   genre?: string;
//   key_signature?: string;
//   time_signature?: string;
//   page_count?: number;
//   labels?: string[];
// }

export type Bookmark = {
  id: number;
  page_number: number;
  label?: string;
};

export type ScoreInfo = {
  id?: number;
  title?: string;
  composer?: string;
  arranger?: string;
  publisher?: string;
  category?: string;
  notes?: string;
  labels?: string[];
  setlists?: string[];
};

export const DOCUMENT_TYPES = [
  "Single Work",
  "Collection",
  "Service Book",
  "Hymnal",
  "Method Book",
];

export type ScoreMetadata = {
  title: string;
  document_type: string;
  composer?: string;
  editor?: string;
  arranger?: string;
  publisher?: string;
  key_signature?: string;
  time_signature?: string;
  notes?: string;
  labels?: string[];
};

export type ReaderContext = {
  setlistId: number;
  setlistName: string;
  setlistDescription?: string;

  setlistNotes?: string | null;

  currentIndex: number;
  totalItems: number;

  entries: SetlistEntry[];
};

export type LibraryFilter =
  | "all"
  | "favourites"
  | "recent";

export interface SetlistFolder {
  id: number;
  name: string;

  parent_id: number | null;

  created_at?: string | null;
  updated_at?: string | null;
}

export interface SetlistFolderSummary
  extends SetlistFolder {
  setlist_count: number;
  folder_count: number;
}

export interface SetlistFolderMembership {
  folder_id: number;
  setlist_id: number;
}

export interface KeyboardSessionPreferences {
  a4: number;
  volume: number;
  keyWidth: number;
  keyHeight: number;
  center: number;
  locked: boolean;
  sustain: boolean;
}

export interface ReaderSessionOverrides {
  keyboardDock?: {
    setlistId: number;
    height: number;
    preferences?: KeyboardSessionPreferences;
  };
  performanceMode?: boolean;
  facialGestures?: boolean;
  keepScreenAwake?: boolean;
}

export const ACCENT_COLOR = '#2563EB';

export const COLORS = {
  accent: ACCENT_COLOR,
  accentLight: "#93C5FD",
  accentVeryLight: "#DBEAFE",

  text: "#111827",
  secondaryText: "#6B7280",

  border: "#E5E7EB",
  background: "#FFFFFF",
  pageBackground: "#F9FAFB",
};

export const GENRE_OPTIONS = [
  "Organ",
  "Hymn",
  "Psalm",
  "Choral Anthem",
  "Carol",
  "Canticle",
  "Service Music",
  "Mass Setting",
  "Motet",
  "Oratorio",
  "Sacred Solo",
  "Instrumental",
  "Contemporary Worship",
  "General Sacred",
  "Psalm Chant",
  "Hymn Reharmonisation"
];

export type SetlistSummary = {
  id: number;
  name: string;
  description?: string | null;
  item_count: number;
  total_pages: number;
  created_at?: string | null;
  updated_at?: string | null;
  last_opened_at?: string | null;
};

export type SetlistEntry = {
  id: number;
  setlist_id: number;
  music_id: number;
  position: number;

  entry_title: string | null;
  section_name?: string | null;

  notes?: string | null;

  start_page: number | null;
  end_page: number | null;
};

export type SetlistEntryWithMusic = SetlistEntry & {
  music: MusicItemWithAllData;
};

export const qualityScaleMap = {
    standard: 2.0,
    high: 2.5,
    ultra: 3.0,
};

export const maxRenderSizeCap = {
    standard: {
      width: 1800,
      height: 2500
    },
    high: {
      width: 2400,
      height: 3300
    },
    ultra: {
      width: 2800,
      height: 3900
    },
};

// export const qualityConfig = {
//   standard: { scale: 1.6, maxWidth: 1800 },
//   high: { scale: 2.1, maxWidth: 2400 },
//   ultra: { scale: 2.5, maxWidth: 3000 },
// } as const;