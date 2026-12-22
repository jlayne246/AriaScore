import type { ReaderPageColorMode } from "../../src/services/images/colorFilters";

export interface ReaderSettings {

    pageColorMode: ReaderPageColorMode;

    keepScreenAwake: boolean;

    autoHideControls: boolean;

    tapZones: boolean;

    pageAnimation:
        | "slide"
        | "fade"
        | "none";

    viewMode:
        | "single"
        | "double";

    performanceMode: boolean;

    gestureControls: boolean;

    // restoreLastPage: boolean;

    swipeNavigation: boolean;

    facialGestures: boolean;

    resumeLastPage: boolean;

    coverOffset: boolean;

    pageRenderQuality:
    | "standard"
    | "high"
    | "ultra";
}
