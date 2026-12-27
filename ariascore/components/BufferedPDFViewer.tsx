import MetronomePanel from "./reader/MetronomePanel";
import PitchKeyboardPanel from "./reader/PitchKeyboardPanel";
import ScoreAudioPanel from "./reader/ScoreAudioPanel";
import ScorePulseOverlay from "./reader/ScorePulseOverlay";
import { Animated, Easing } from "react-native";
import type { ViewInstance } from "react-native";
import { useAppTheme } from "../utils/theme/useAppTheme";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  runOnJS,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import {
  ActivityIndicator,
  Alert,
  Button,
  FlatList,
  PixelRatio,
  Platform,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
  BackHandler,
} from 'react-native';
import { Image as ExpoImage } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NavigationBar } from "expo-navigation-bar";
import { StatusBar } from "expo-status-bar";
import { AppState, AppStateStatus } from "react-native";
import {
  Menu,
  MenuOptions,
  MenuOption,
  MenuTrigger,
} from 'react-native-popup-menu';
import PagerView from 'react-native-pager-view';
import {
  Gesture,
  GestureDetector,
} from 'react-native-gesture-handler';
import {
  activateKeepAwakeAsync,
  deactivateKeepAwake,
} from "expo-keep-awake";
import AsyncStorage from '@react-native-async-storage/async-storage';
import AriaScorePdfRenderer from '../native/AriaScorePdfRenderer';
import {
  addBookmark,
  removeBookmark,
  isBookmarked,
  getBookmarksForScore,
  updateBookmarkLabel,
} from '../utils/database';
import { Ionicons } from '@expo/vector-icons';
import {
  Bookmark,
  // qualityConfig,
  qualityScaleMap,
  ReaderContext,
  RootStackParamList,
  ScoreMetadata,
} from '../types';
import ManageSetlistsModal from './ManageSetlistsModal';
import { saveSetlistProgress, isMusicFavourite,
toggleMusicFavourite, } from "../utils/database";
import { ReaderSettings } from '../utils/settings/types';
import * as ScreenOrientation from "expo-screen-orientation";
import {
  getTapZoneRatio,
  resolveTapAction,
} from "../utils/reader/readerGestures";
import {
  clampPage,
  getSpreadCount,
  physicalPageToSpreadIndex,
  spreadIndexToVisiblePages,
  type ReaderDisplayMode,
  type ReaderPaginationOptions,
} from "../utils/reader/readerPagination";
import { saveMusicReaderSetting } from '../utils/settings/repository';

import FaceGestureCamera from "./FaceGestureCamera";

import {
  faceGestureService,
} from "../src/services/face_gesture";
import { AnnotationCanvas } from '../src/services/annotations/AnnotationCanvas';
import { AnnotationToolbar }
  from "../src/services/annotations/AnnotationToolbar";
import { getContainedPageRect } from '../src/services/annotations/pageGeometry';
import type { ReaderTapRef } from "../src/services/annotations/AnnotationObjectLayer";
import { defaultSpanLength, isSpanGlyph, isVerticalSpan } from "../src/services/annotations/musicalSpans";
import { configuredHairpinLength, hairpinForResize, isHairpinGlyph } from "../src/services/annotations/hairpins";
import { annotationColorSwatches, defaultAnnotationPreferences, loadAnnotationPreferences, saveAnnotationPreferences } from "../src/services/annotations/annotationPreferences";
import { orderedVisibleAnnotations, applyLayerOperation, clearAnnotations, type LayerOperation } from "../src/services/annotations/layerOperations";
import { annotationLayerId, defaultAnnotationLayers, DEFAULT_LAYER_ID, type AnnotationLayer, isAnnotationObject, isDrawingTool, type Annotation, type AnnotationObject, type AnnotationPoint, type DrawingSettings, type LinkAnnotation, type StrokeAnnotation } from '../src/services/annotations/types';
import {
  loadAnnotationDocument,
  saveAnnotations,
} from "../src/services/annotations/annotationRepository";
import { ZoomablePage } from
  "../src/services/reader/ZoomablePage";
  import ReaderBottomBar from "./reader/ReaderBottomBar";
import ReaderAnnotationsMenu, { type ReaderAnnotationsMenuProps } from "./reader/ReaderAnnotationsMenu";
  import ReaderTopBar from "./reader/ReaderTopBar";
  import ReaderLibraryMenu from "./reader/ReaderLibraryMenu";

import type {
  MusicItemWithAllData,
} from "../types";

import ReaderSetlistMenu, {
  type SetlistSelection,
} from "./reader/ReaderSetlistMenu";


import ReaderToolsMenu, {
  type ReaderToolAction,
} from "./reader/ReaderToolsMenu";

import ReaderBookmarksMenu from "./reader/ReaderBookmarksMenu";

import ReaderScoreInfo from "./reader/ReaderScoreInfo";

import ReaderPageBrowser from "./reader/ReaderPageBrowser";

import ReaderMusicUtilitiesMenu, { type MusicUtilityAction } from "./reader/ReaderMusicUtilitiesMenu";

import ReaderPerformanceMenu from "./reader/ReaderPerformanceMenu";

import type {
  ReaderSessionOverrides,
  KeyboardSessionPreferences,
} from "../types";

import {
  normalizeLinkMarker,
} from "../src/services/annotations/linkMarkers";

import AnnotationChromeToggle
  from "./reader/annotations/AnnotationChromeToggle";

type ScoreNavigationCallback =
    () => Promise<void> | void;


interface BufferedPDFViewerProps {
  uri: string;
  musicId: number;

  score: ScoreMetadata;

  context?: ReaderContext;

  onPreviousScore?: ScoreNavigationCallback;
  onNextScore?: ScoreNavigationCallback;
  onPreviousScoreFromPageTurn?: ScoreNavigationCallback;
  onNextScoreFromPageTurn?: ScoreNavigationCallback;

  onPageChange?: () => void;

  initialPage?: number;

  settings: ReaderSettings;

  toastVisible?: boolean;
  toastMessage?: string;

  onSetlistChanged?: (
    setlistId: number
  ) => void | Promise<void>;

  sessionOverrides: ReaderSessionOverrides;

  onSessionOverridesChange: (
    updates: Partial<ReaderSessionOverrides>
  ) => void;

  getSessionOverrides: () => ReaderSessionOverrides;
}


const EMPTY_PAGE_STROKES: Annotation[] = [];

const THUMB_COLUMNS = 4;

const HANDS_FREE_GESTURES_AVAILABLE = false;

type PageImage = {
  uri: string;
  width: number;
  height: number;
  aspectRatio: number;
};

const getBuffer = (mode: ReaderDisplayMode) => {
  if (mode === "double") {
    return {
      behind: 4,
      ahead: 6,
    };
  }

  return {
    behind: 2,
    ahead: 4,
  };
};

type ScorePageLayout = {
  width: number;
  height: number;
  zoomScale: SharedValue<number>;
};

type RenderedPageProps = {
  image?: PageImage;
  pageNumber: number;

  annotationMode: boolean;
  editableLayerId?: string;
  layerPaintOrder?: string[];
  strokes: Annotation[];
  selectedId?: string;
  pendingLink?: LinkAnnotation;
  annotationTarget?: { point?: AnnotationPoint; scale: number };
  linkDestinations?: LinkAnnotation[];
  onSelectObject: (id?: string) => void;
  onPlaceObject: (pageIndex: number, point: AnnotationPoint, existing?: AnnotationObject, size?: number) => void;
  onFollowLink: (link: LinkAnnotation, scale: number) => void;
  readerTaps: ReaderTapRef[];
  registerAnnotationPage: (page: number, node: ViewInstance | null) => void;
  drawingSettings: DrawingSettings;

  onAddStroke: (stroke: StrokeAnnotation) => void;
  onEraseStrokes: (ids: string[]) => void;

  annotationSaving: boolean;

  layout: ScorePageLayout;
};



const RenderedPage = React.memo(
  function RenderedPage({
    image,
    pageNumber,

    annotationMode,
    editableLayerId,
    layerPaintOrder,
    strokes,

    selectedId,
    pendingLink,
    linkDestinations,

    onSelectObject,
    onPlaceObject,
    onFollowLink,

    registerAnnotationPage,
    readerTaps,

    drawingSettings,

    onAddStroke,
    onEraseStrokes,

    annotationSaving,

    layout,
  }: RenderedPageProps) {
    const { colors } = useAppTheme();

    const {
      width,
      height,
      zoomScale,
    } = layout;

    const followLink = useCallback(
      (link: LinkAnnotation) => {
        onFollowLink(
          link,
          zoomScale.value
        );
      },

      [onFollowLink, zoomScale]
    );

    const registerPage = useCallback(
      (node: ViewInstance | null) => {
        registerAnnotationPage(
          pageNumber,
          node
        );
      },

      [
        pageNumber,
        registerAnnotationPage,
      ]
    );

    const ink = useMemo(
      () =>
        strokes.filter(
          (
            item
          ): item is StrokeAnnotation =>
            !isAnnotationObject(item)
        ),

      [strokes]
    );

    const objects = useMemo(
      () => strokes.filter(isAnnotationObject),

      [strokes]
    );

    const pageRect = useMemo(() => {
      if (
        !image ||
        width <= 0 ||
        height <= 0
      ) {
        return null;
      }

      return getContainedPageRect(
        width,
        height,

        image.width,
        image.height
      );
    }, [
      image,
      width,
      height,
    ]);

    const ready =
      !!image &&
      !!pageRect &&
      pageRect.width > 0 &&
      pageRect.height > 0;

    return (
      <View
        collapsable={false}

        style={{
          width,
          height,

          backgroundColor:
            image
              ? "white"
              : colors.readerBackground,

          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {ready && image && pageRect ? (
          <View
            collapsable={false}

            style={{
              position: "relative",

              width: pageRect.width,
              height: pageRect.height,

              backgroundColor: "white",
            }}
          >
            <ExpoImage
              source={{
                uri: image.uri,
              }}

              contentFit="fill"

              style={{
                width: "100%",
                height: "100%",
              }}
            />

            <View
              ref={registerPage}

              collapsable={false}

              pointerEvents={
                annotationMode
                  ? "auto"
                  : "box-none"
              }

              style={{
                position: "absolute",

                top: 0,
                left: 0,
                right: 0,
                bottom: 0,

                zIndex: 10,
              }}
            >
              <AnnotationCanvas
                pageIndex={pageNumber - 1}

                width={pageRect.width}
                height={pageRect.height}

                editableLayerId={editableLayerId}
                layerPaintOrder={layerPaintOrder}
                strokes={ink}
                objects={objects}

                selectedId={selectedId}

                readerTaps={readerTaps}

                onSelectObject={
                  onSelectObject
                }

                onPlaceObject={
                  onPlaceObject
                }

                onFollowLink={
                  annotationMode
                    ? undefined
                    : followLink
                }

                pendingLink={pendingLink}

                linkDestinations={
                  annotationMode
                    ? linkDestinations
                    : undefined
                }

                settings={drawingSettings}

                readOnly={
                  !annotationMode ||
                  !editableLayerId ||
                  annotationSaving
                }

                onAddStroke={onAddStroke}

                onEraseStrokes={
                  onEraseStrokes
                }
              />
            </View>
          </View>
        ) : (
          <View
            style={{
              alignItems: "center",
              justifyContent: "center",

              gap: 8,
            }}
          >
            <ActivityIndicator
              color={colors.accent}
            />

            <Text
              style={{
                color: colors.accent,
              }}
            >
              Rendering page {pageNumber}…
            </Text>
          </View>
        )}
      </View>
    );
  }
);



interface RenderedSpreadProps {
  left?: RenderedPageProps;
  right?: RenderedPageProps;

  resetKey: string | number;

  annotationMode: boolean;

  drawingSettings: DrawingSettings;

  placingLinkDestination?: boolean;

  singlePage?: boolean;
}


type ScoreViewportPage = Omit<
  RenderedPageProps,
  "layout"
>;

interface RenderedScoreViewportProps {
  dockViewport?: {width:number;height:number};
  pulseOpacity?: Animated.Value;
  left?: ScoreViewportPage;

  centre?: ScoreViewportPage;

  right?: ScoreViewportPage;

  resetKey: string | number;

  annotationMode: boolean;

  drawingSettings: DrawingSettings;

  placingLinkDestination?: boolean;
}

const RenderedScoreViewport = React.memo(
  function RenderedScoreViewport({
    dockViewport,
    pulseOpacity,
    left,
    centre,
    right,

    resetKey,

    annotationMode,
    drawingSettings,

    placingLinkDestination,
  }: RenderedScoreViewportProps) {
    const { colors } = useAppTheme();

    // VIEWPORT GEOMETRY

    const [
      containerSize,
      setContainerSize,
    ] = useState({
      width: 0,
      height: 0,
    });

    const viewportWidth =
      dockViewport?.width ?? containerSize.width;

    const viewportHeight =
      dockViewport?.height ?? containerSize.height;

    const singlePage =
      centre !== undefined;

    const slotWidth =
      singlePage
        ? viewportWidth
        : viewportWidth / 2;

    // SHARED ZOOM STATE

    const zoomScale =
      useSharedValue(1);

    const pageLayout =
      useMemo<ScorePageLayout>(
        () => ({
          width: slotWidth,
          height: viewportHeight,

          zoomScale,
        }),

        [
          slotWidth,
          viewportHeight,
          zoomScale,
        ]
      );

    // LINK DESTINATION FOCUS

    const leftTarget =
      left?.annotationTarget;

    const centreTarget =
      centre?.annotationTarget;

    const rightTarget =
      right?.annotationTarget;

    const leftImage =
      left?.image;

    const centreImage =
      centre?.image;

    const rightImage =
      right?.image;

    const focusTarget = useMemo(() => {
      if (
        viewportWidth <= 0 ||
        viewportHeight <= 0
      ) {
        return undefined;
      }

      let target:
        | ScoreViewportPage["annotationTarget"];

      let image:
        | PageImage
        | undefined;

      let slotLeft = 0;

      if (singlePage) {
        target = centreTarget;
        image = centreImage;
      } else if (leftTarget) {
        target = leftTarget;
        image = leftImage;
      } else {
        target = rightTarget;
        image = rightImage;

        slotLeft = slotWidth;
      }

      if (!target || !image) {
        return undefined;
      }

      const rect =
        getContainedPageRect(
          slotWidth,
          viewportHeight,

          image.width,
          image.height
        );

      if (
        !rect ||
        rect.width <= 0 ||
        rect.height <= 0
      ) {
        return undefined;
      }

      // Actual page position inside
      // the full zoomable canvas.

      const pageLeft =
        slotLeft +
        (slotWidth - rect.width) / 2;

      const pageTop =
        (viewportHeight -
          rect.height) / 2;

      const targetX =
        target.point?.x ?? 0.5;

      const targetY =
        target.point?.y ?? 0.5;

      return {
        point: {
          x:
            (
              pageLeft +
              targetX * rect.width
            ) / viewportWidth,

          y:
            (
              pageTop +
              targetY * rect.height
            ) / viewportHeight,
        },

        scale: target.scale,
      };
    }, [
      singlePage,

      leftTarget,
      centreTarget,
      rightTarget,

      leftImage,
      centreImage,
      rightImage,

      slotWidth,
      viewportWidth,
      viewportHeight,
    ]);

    // PAGE SLOT RENDERING

    const renderSlot = (
      page?: ScoreViewportPage
    ) => {
      if (!page) {
        return (
          <View
            collapsable={false}

            style={{
              width: slotWidth,
              height: viewportHeight,

              backgroundColor: "white",
            }}
          />
        );
      }

      return (
        <RenderedPage
          {...page}

          layout={pageLayout}
        />
      );
    };

    // SHARED VIEWPORT

    return (
      <View
        collapsable={false}

        style={{
          flex: 1,

          backgroundColor:
            "white",
        }}

        onLayout={event => {
          if(dockViewport)return;
          const {
            width,
            height,
          } = event.nativeEvent.layout;

          setContainerSize(previous =>
            previous.width === width &&
            previous.height === height
              ? previous
              : { width, height }
          );
        }}
      >
        {viewportWidth > 0 &&
          viewportHeight > 0 && (
            <ZoomablePage
              viewportWidth={
                viewportWidth
              }

              viewportHeight={
                viewportHeight
              }

              pageWidth={
                viewportWidth
              }

              pageHeight={
                viewportHeight
              }

              viewportOverlay={pulseOpacity ? <ScorePulseOverlay opacity={pulseOpacity} width={viewportWidth} height={viewportHeight} /> : undefined}

              maxScale={3}

              resetKey={resetKey}

              zoomScale={zoomScale}

              focusTarget={focusTarget}

              placingLinkDestination={
                placingLinkDestination
              }

              annotationMode={
                annotationMode
              }

              palmRejectionEnabled={
                isDrawingTool(
                  drawingSettings.tool
                ) &&
                drawingSettings.palmRejectionEnabled
              }
            >
              <View
                collapsable={false}

                style={{
                  flexDirection: "row",

                  width: viewportWidth,
                  height: viewportHeight,

                  alignItems: "center",
                  justifyContent: "center",

                  backgroundColor:
                    "white",
                }}
              >
                {singlePage ? (
                  renderSlot(centre)
                ) : (
                  <>
                    {renderSlot(left)}

                    {renderSlot(right)}
                  </>
                )}
              </View>
            </ZoomablePage>
          )}
      </View>
    );
  }
);



  function InfoRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderBottomColor: colors.separator,
        paddingVertical: 8,
      }}
    >
      <Text style={{ color: colors.secondaryText, fontSize: 15 }}>
        {label}
      </Text>

      <Text style={{ fontWeight: '600', fontSize: 15, color: colors.text }}>
        {value}
      </Text>
    </View>
  );
}

function InfoSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: colors.separator,
        paddingTop: 12,
        marginTop: 12,
      }}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: '700',
          color: colors.text,
          marginBottom: 6,
          textTransform: 'uppercase',
        }}
      >
        {title}
      </Text>

      {children}
    </View>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <TouchableOpacity
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 9,
      }}
      onPress={onPress}
    >
      <Ionicons name={icon} size={19} color={colors.accent} />
      <Text style={{ fontSize: 15, color: colors.text }}>{label}</Text>
    </TouchableOpacity>
  );
}

const BufferedPDFViewer = ({ uri, musicId, score, context, initialPage, settings, toastVisible, toastMessage, onNextScore, onPreviousScore, onNextScoreFromPageTurn, onPreviousScoreFromPageTurn, onSetlistChanged, sessionOverrides, onSessionOverridesChange, getSessionOverrides }: BufferedPDFViewerProps) => {
  const { colors } = useAppTheme();
  const pagerRef = useRef<PagerView>(null);
  // const renderingPages = useRef<Set<number>>(new Set());

  const pageImagesRef = useRef<Record<number, PageImage>>({});
  const publishedPageImagesRef =
    useRef<Record<number, PageImage>>(
      pageImagesRef.current
    );
  const [pageImages, setPageImages] = useState<Record<number, PageImage>>({});
  // const renderingThumbnails = useRef<Set<number>>(new Set());
  const changingScoreRef = useRef(false);
  
  const readyUriRef = useRef<string | null>(null);

  const thumbnailViewportRequestRef = useRef(0);

  const [metronomeOpen, setMetronomeOpen] = useState(false);
  const [pitchOpen,setPitchOpen] = useState(false);
  // Route replacement deliberately remounts score-specific state. Carry only
  // the dock from the same setlist, not from another setlist or the library.
  const initialKeyboardDock = useRef(
    context?.setlistId && sessionOverrides.keyboardDock?.setlistId === context.setlistId
      ? sessionOverrides.keyboardDock : undefined
  ).current;
  const initialDockHeight = initialKeyboardDock?.height ?? 0;
  const keyboardSessionPreferences = useRef(initialKeyboardDock?.preferences);
  const [keyboardOpen,setKeyboardOpen] = useState(!!initialKeyboardDock);
  const [audioMode,setAudioMode]=useState<"playback"|"recording"|null>(null);
  const [keyboardHeight,setKeyboardHeight] = useState(initialDockHeight);
  const [keyboardMounted,setKeyboardMounted] = useState(!!initialKeyboardDock);
  const showKeyboardDock=keyboardOpen||keyboardMounted;
  const dockHeight = useRef(new Animated.Value(initialDockHeight)).current;
  const dockSettledRef=useRef(initialDockHeight>0);
  const [dockSettled,setDockSettled]=useState(initialDockHeight>0);
  const handleDockHeight=useCallback((height:number)=>{
    setKeyboardHeight(height);
    // Once open, resizing is direct manipulation, not another reveal animation.
    if(keyboardOpen&&dockSettledRef.current)dockHeight.setValue(height);
  },[keyboardOpen,dockHeight]);
  const [readerSize,setReaderSize]=useState({width:0,height:0});
  const [reservedDockHeight,setReservedDockHeight]=useState(initialDockHeight);
  const setlistIdForDock = context?.setlistId;
  useLayoutEffect(()=>{
    onSessionOverridesChange({keyboardDock: keyboardOpen && setlistIdForDock
      ? {setlistId:setlistIdForDock,height:keyboardHeight,preferences:keyboardSessionPreferences.current}
      : undefined});
  },[keyboardOpen,keyboardHeight,setlistIdForDock,onSessionOverridesChange]);
  const captureKeyboardPreferences=useCallback((preferences:KeyboardSessionPreferences)=>{
    keyboardSessionPreferences.current=preferences;
    if(keyboardOpen&&setlistIdForDock){
      onSessionOverridesChange({keyboardDock:{setlistId:setlistIdForDock,height:keyboardHeight,preferences}});
    }
  },[keyboardOpen,keyboardHeight,setlistIdForDock,onSessionOverridesChange]);
  useEffect(()=>{
    const listener=dockHeight.addListener(({value})=>setReservedDockHeight(Math.max(0,value)));
    return()=>{dockHeight.removeListener(listener);dockHeight.stopAnimation();};
  },[dockHeight]);
  // Compute the PDF geometry and its container from the same frame, rather
  // than waiting for a second native onLayout event from each pager child.
  const dockViewport=useMemo(()=>readerSize.width>0&&readerSize.height>0
    ? {width:readerSize.width,height:Math.max(1,readerSize.height-reservedDockHeight)}
    : undefined,[readerSize,reservedDockHeight]);
  useEffect(()=>{
    if(keyboardOpen)setKeyboardMounted(true);
    if(keyboardOpen&&keyboardHeight<=0)return;
    if(keyboardOpen&&dockSettledRef.current){dockHeight.setValue(keyboardHeight);return;}
    if(!keyboardOpen){dockSettledRef.current=false;setDockSettled(false);}
    let cancelled=false;
    const animation=Animated.timing(dockHeight,{
      toValue:keyboardOpen?keyboardHeight:0,
      duration:240,easing:Easing.inOut(Easing.cubic),useNativeDriver:false,
    });
    animation.start(({finished})=>{
      if(!finished||cancelled)return;
      if(keyboardOpen){dockSettledRef.current=true;setDockSettled(true);}
      else{setKeyboardMounted(false);setKeyboardHeight(0);}
    });
    return()=>{cancelled=true;animation.stop();};
  },[dockHeight,keyboardOpen,keyboardHeight]);
  const pulseOpacity = useRef(new Animated.Value(0)).current;
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // FAVOURITE STATE

  const [favouriteState, setFavouriteState] =
    useState<{
      musicId: number;
      value: boolean;
    } | null>(null);

  const [favouriteBusy, setFavouriteBusy] =
    useState(false);

  const favouriteBusyRef = useRef(false);

  const isFavourite =
    favouriteState?.musicId === musicId &&
    favouriteState.value;

  const favouriteReady =
    favouriteState?.musicId === musicId;


  // ANNOTATION STATE

  const [annotationMode, setAnnotationMode] =
    useState(false);

  const [annotationSaving, setAnnotationSaving] =
    useState(false);

  const [
    annotationChromeVisible,
    setAnnotationChromeVisible,
  ] = useState(true);

  const annotationSavingRef = useRef(false);

  type AnnotationHistoryState = {
    entries: Annotation[][];
    index: number;
  };

  const [annotationState, setAnnotationState] =
    useState<AnnotationHistoryState>({
      entries: [[]],
      index: 0,
    });

  const annotationSnapshotRef =
    useRef<Annotation[]>([]);

  const annotations =
    annotationState.entries[annotationState.index] ?? [];

  const [layers, setLayers] = useState<AnnotationLayer[]>(defaultAnnotationLayers);
  const [activeLayerId, setActiveLayerId] = useState(DEFAULT_LAYER_ID);
  const layerSnapshotRef = useRef<AnnotationLayer[]>(defaultAnnotationLayers());
  const activeLayerSnapshotRef = useRef(DEFAULT_LAYER_ID);
  const activeLayer = layers.find(layer => layer.id === activeLayerId);
  const editableLayerId = activeLayer?.visible && !activeLayer.locked ? activeLayerId : undefined;
  const layerPaintOrder = useMemo(() => [...layers].reverse().map(layer => layer.id), [layers]);
  const visibleAnnotations = useMemo(() => orderedVisibleAnnotations(annotations, layers), [annotations, layers]);
  const annotationPageViews = useRef(new Map<number, ViewInstance>());
  const registerAnnotationPage = useCallback((page: number, node: ViewInstance | null) => {
    if (node) annotationPageViews.current.set(page, node);
    else annotationPageViews.current.delete(page);
  }, []);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string>();
  const [pendingLink, setPendingLink] = useState<LinkAnnotation>();
  const [linkTarget, setLinkTarget] = useState<{ pageIndex: number; point?: AnnotationPoint; scale: number }>();
  const linkDestinationsByPage = useMemo(() => {
    const destinations = new Map<number, LinkAnnotation[]>();
    for (const annotation of visibleAnnotations) {
      if (annotation.type !== "link" || !annotation.targetPosition) continue;
      const links = destinations.get(annotation.targetPageIndex);
      if (links) links.push(annotation);
      else destinations.set(annotation.targetPageIndex, [annotation]);
    }
    return destinations;
  }, [visibleAnnotations]);
  const [annotationText, setAnnotationText] = useState("");
  const selectedAnnotation = visibleAnnotations.find((item): item is AnnotationObject => item.id === selectedAnnotationId && annotationLayerId(item) === editableLayerId && isAnnotationObject(item));
  const [annotationsVisible, setAnnotationsVisible] = useState(true);

  const [loadedAnnotationMusicId, setLoadedAnnotationMusicId] =
    useState<number | null>(null);

  const annotationsReady =
    loadedAnnotationMusicId === musicId;

  
  const previousPageStrokesRef = useRef<
    Map<number, Annotation[]>
  >(new Map());

  const strokesByPage = useMemo(() => {
    if (!annotationsReady) {
      previousPageStrokesRef.current = new Map();
      return new Map<number, Annotation[]>();
    }

    const grouped = new Map<number, Annotation[]>();

    for (const stroke of visibleAnnotations) {
      const page = stroke.pageIndex;

      const existing = grouped.get(page);

      if (existing) {
        existing.push(stroke);
      } else {
        grouped.set(page, [stroke]);
      }
    }

    const previous = previousPageStrokesRef.current;
    const result = new Map<number, Annotation[]>();

    for (const [page, strokes] of grouped) {
      const oldStrokes = previous.get(page);

      const unchanged =
        oldStrokes !== undefined &&
        oldStrokes.length === strokes.length &&
        oldStrokes.every(
          (stroke, index) =>
            stroke === strokes[index]
        );

      result.set(
        page,
        unchanged ? oldStrokes : strokes
      );
    }

    previousPageStrokesRef.current = result;

    return result;
  }, [visibleAnnotations, annotationsReady]);

  const getPageStrokes = useCallback(
    (pageIndex: number) =>
      strokesByPage.get(pageIndex) ??
      EMPTY_PAGE_STROKES,
    [strokesByPage]
  );


  const [annotationPreferences, setAnnotationPreferences] = useState(defaultAnnotationPreferences);
  const [annotationPreferencesReady, setAnnotationPreferencesReady] = useState(false);
  const preferencesRef = useRef(defaultAnnotationPreferences);

  useEffect(() => {
    let mounted = true;
    void loadAnnotationPreferences().then((preferences) => {
      if (!mounted) return;
      preferencesRef.current = preferences;
      setAnnotationPreferences(preferences);
    }).catch((error) => console.warn("[Annotations] Unable to load preferences:", error))
      .finally(() => { if (mounted) setAnnotationPreferencesReady(true); });
    return () => { mounted = false; };
  }, []);

  const drawingSettings = useMemo<DrawingSettings>(() => ({
    ...annotationPreferences.tools[annotationPreferences.activeTool],
    tool: annotationPreferences.activeTool,
    text: annotationText,
    inputMode: annotationPreferences.palmRejectionEnabled ? "stylus" : "auto",
    palmRejectionEnabled: annotationPreferences.palmRejectionEnabled,
  }), [annotationPreferences, annotationText]);

  const updateAnnotationPreferences = (next: typeof defaultAnnotationPreferences) => {
    preferencesRef.current = next;
    setAnnotationPreferences(next);
    void saveAnnotationPreferences(next).catch((error) => console.warn("[Annotations] Unable to save preferences:", error));
  };
  const changeDrawingSettings = (settings: DrawingSettings) => {
    const previous = preferencesRef.current;
    const { tool, inputMode: _inputMode, palmRejectionEnabled, text, ...options } = settings;
    if (tool === "text" && text !== undefined) setAnnotationText(text);
    if (tool !== previous.activeTool) {
      setSelectedAnnotationId(undefined);
      if (tool !== "link") setPendingLink(undefined);
    }

    const color = settings.color;
    const next = {
      ...previous,
      activeTool: settings.tool,
      palmRejectionEnabled: settings.palmRejectionEnabled,
      tools: { ...previous.tools, [tool]: options },
      customColors: settings.tool !== "eraser" && !annotationColorSwatches.includes(color)
        ? [color, ...previous.customColors.filter((item) => item !== color)].slice(0, 6)
        : previous.customColors,
    };
    updateAnnotationPreferences(next);
  };

  // const [pageImages, setPageImages] = useState<Record<number, string>>({});
  const [thumbnailImages, setThumbnailImages] =
    useState<Record<number, string>>({});
  const thumbnailImagesRef =
    useRef<Record<number, string>>({});
  const [jumpOverlayVisible, setJumpOverlayVisible] = useState(false);
  const [displayMode, setDisplayMode] =
    useState<ReaderDisplayMode>(settings.viewMode as ReaderDisplayMode);

  const [coverOffset, setCoverOffset] =
    useState(settings.coverOffset);
  const [chromeVisible, setChromeVisible] = useState(false);
  const [guideStep, setGuideStep] = useState<number | null>(null);
  const guideRoot = useRef<React.ComponentRef<typeof View>>(null);
  const [guideRect,setGuideRect] = useState<{x:number;y:number;width:number;height:number;step:number}|null>(null);
  const guideSteps = context ? [{title:"Navigate your setlist",body:"Use the setlist menu to jump between scores. At the end of a score, advance to the next entry in your performance order.",region:"setlist"}] : [
    {title:"Turn pages",body:"Tap the left or right edge when Tap Zones is enabled.",region:"edges"},
    {title:"Show or hide controls",body:"Tap the centre of the score to reveal or hide the reader controls.",region:"centre"},
    {title:"Browse your library",body:"Open another score from your library.",region:"library"},
    {title:"Bookmark your place",body:"Open the bookmarks menu to save or revisit a page.",region:"bookmarks"},
    {title:"Score information",body:"Tap the score title to view its details and edit its metadata.",region:"scoreInfo"},
    {title:"Annotate your score",body:"Open the annotation menu in the toolbar to mark your music.",region:"annotations"},
    {title:"Musical tools",body:"Open the musical utilities or tools menu for the metronome and pitch tools.",region:"utilities"},
    {title:"Performance mode",body:"Use the performance menu to configure reading behaviour for playing.",region:"performance"},
    {title:"Reader tools",body:"Open additional display and navigation options.",region:"tools"},
  ];

  const [overflowMenuOpen, setOverflowMenuOpen] = useState(false);
  const chromeHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [readerReady, setReaderReady] = useState(false);
  const [initialPagerIndex, setInitialPagerIndex] = useState(0);
  // const [bookmarked, setBookmarked] = useState(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [scoreInfoVisible, setScoreInfoVisible] = useState(false);
  const [manageSetlistsVisible, setManageSetlistsVisible] = useState(false);

  const pageTurnInProgressRef = useRef(false);

  const renderingPages = useRef<
    Map<number, Promise<void>>
  >(new Map());

  const renderGenerationRef = useRef(0);

  const renderingThumbnails = useRef<Set<number>>(
    new Set(),
  );

  const thumbnailGenerationRef = useRef(0);

  const bufferRequestRef = useRef(0);

  type OrientationLockMode = "auto" | "portrait" | "landscape";

  const [orientationLock, setOrientationLock] =
    useState<OrientationLockMode>("auto");

  const [
    faceGesturesRunning,
    setFaceGesturesRunning,
  ] = useState(false);

  const pendingAnchorPageRef =
  useRef<number | null>(null);

  const effectivePerformanceMode =
    sessionOverrides.performanceMode ??
    settings.performanceMode;

  const effectiveFacialGestures =
    HANDS_FREE_GESTURES_AVAILABLE &&
    (
      sessionOverrides.facialGestures ??
      settings.facialGestures
    );

  const effectiveKeepScreenAwake =
    effectivePerformanceMode ||
    (
      sessionOverrides.keepScreenAwake ??
      settings.keepScreenAwake
    );

  const insets = useSafeAreaInsets();
  // ReaderScreen already places the score inside the safe area on iOS.
  // Only the chrome overlay extends back to the window edges.
  const scoreUsesSafeArea = Platform.OS === "ios";

  const isFocused =
    useIsFocused();

  // Scope immersive system bars to the focused Android performance reader.
  // Unmounting the declarations restores the normal app/system bar settings.
  const immersivePerformanceMode =
    Platform.OS === "android" && isFocused && effectivePerformanceMode && !annotationMode;

  const shouldRunFaceGestures =
    effectiveFacialGestures &&
    isFocused;

  useEffect(() => {
  console.log(
    "[Performance Face State]",
    {
      settingsPerformanceMode:
        settings.performanceMode,

      effectivePerformanceMode,

      facialGesturesSetting:
        settings.facialGestures,

      effectiveFacialGestures,

      isFocused,

      shouldRunFaceGestures,
    },
  );
}, [
  settings.performanceMode,
  effectivePerformanceMode,
  settings.facialGestures,
  effectiveFacialGestures,
  isFocused,
  shouldRunFaceGestures,
]);


  // const effectiveAutoHideControls =
  // effectivePerformanceMode ? true : settings.autoHideControls;

  // const effectiveTapZones =
  //   effectivePerformanceMode ? true : settings.tapZones;

  // const effectiveFacialGestures =
  //   effectivePerformanceMode ? settings.facialGestures : false;

  useEffect(() => {
    let cancelled = false;

    const startFaceGestures =
      async () => {
        if (!shouldRunFaceGestures) {
          faceGestureService.stop();
          setFaceGesturesRunning(false);

          return;
        }

        const restored =
          await faceGestureService
            .loadSavedCalibration();

        if (cancelled) {
          return;
        }

        if (!restored) {
          console.warn(
            "[Reader] Facial gestures enabled but no saved calibration is available.",
          );

          setFaceGesturesRunning(false);

          return;
        }

        faceGestureService.start();

        setFaceGesturesRunning(true);
      };

    void startFaceGestures();

    return () => {
      cancelled = true;

      faceGestureService.stop();

      setFaceGesturesRunning(false);
    };
  }, [
    shouldRunFaceGestures,
  ]);

  useEffect(() => {
    // console.log("[PAGE CACHE RESET] uri", {
    //   uri,
    //   generation: renderGenerationRef.current + 1,
    // });

    renderGenerationRef.current += 1;
    thumbnailGenerationRef.current += 1;

    // pageImagesRef.current = {};
    // setPageImages({});

    const hadPublishedPages =
      Object.keys(
        publishedPageImagesRef.current
      ).length > 0;

    const emptyPageImages:
      Record<number, PageImage> = {};

    pageImagesRef.current =
      emptyPageImages;

    publishedPageImagesRef.current =
      emptyPageImages;

    if (hadPublishedPages) {
      setPageImages(emptyPageImages);
    }

    renderingPages.current.clear();

    const hadThumbnailImages =
      Object.keys(thumbnailImagesRef.current).length > 0;

    const emptyThumbnailImages:
      Record<number, string> = {};

    thumbnailImagesRef.current =
      emptyThumbnailImages;

    if (hadThumbnailImages) {
      setThumbnailImages(
        emptyThumbnailImages
      );
    }

    renderingThumbnails.current.clear();

    pendingAnchorPageRef.current = null;

    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
      chromeHideTimer.current = null;
    }
  }, [uri]);

  const progressRef = useRef({
    setlistId: context?.setlistId,
    entryId:
      context?.entries?.[
        context.currentIndex - 1
      ]?.id,
    currentPage,
  });

  useEffect(() => {
    if (!jumpOverlayVisible) {
      thumbnailViewportRequestRef.current += 1;
    }
  }, [jumpOverlayVisible]);

  useEffect(() => {
    progressRef.current = {
      setlistId: context?.setlistId,
      entryId:
        context?.entries?.[
          context.currentIndex - 1
        ]?.id,
      currentPage,
    };
  }, [
    context?.setlistId,
    context?.currentIndex,
    context?.entries,
    currentPage,
  ]);

  useEffect(() => {
    let cancelled = false;

    setFavouriteState(null);

    if (musicId == null) return;

    const loadFavourite = async () => {
      try {
        const value = await isMusicFavourite(musicId);

        if (!cancelled) {
          setFavouriteState({
            musicId,
            value,
          });
        }
      } catch (error) {
        console.error(
          "Failed to load favourite status:",
          error
        );
      }
  };

  void loadFavourite();

  return () => {
    cancelled = true;
  };
}, [musicId]);

  const effectiveSettings = useMemo(() => {
    if (!effectivePerformanceMode) {
      return {
        ...settings,

        keepScreenAwake:
          effectiveKeepScreenAwake,

        facialGestures:
          effectiveFacialGestures,
      };
    }

    return {
      ...settings,

      autoHideControls: true,
      tapZones: true,
      keepScreenAwake:
        effectiveKeepScreenAwake,
      resumeLastPage: settings.resumeLastPage,
      pageRenderQuality:
        effectivePerformanceMode
            ? "high"
            : settings.pageRenderQuality,

      // Leave these alone
      facialGestures:
        effectiveFacialGestures,
      swipeNavigation: settings.swipeNavigation,
      pageAnimation: settings.pageAnimation,

      // anything else you want Performance Mode to force
    };
  }, [
    settings,
    effectivePerformanceMode,
    effectiveKeepScreenAwake,
    effectiveFacialGestures,
  ]);

  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const zoneRatio = getTapZoneRatio({
    isLandscape,
    isPerformanceMode: effectivePerformanceMode,
  });

  

  const attribution =
  score.document_type === "Single Work"
    ? [
        score.composer,
        score.arranger && `(Arr. ${score.arranger})`,
      ]
        .filter(Boolean)
        .join(" ")
    : score.editor;

  const effectiveDisplayMode: ReaderDisplayMode =
    isLandscape ? displayMode : "single";

  const paginationConfigRef = useRef({
    effectiveDisplayMode,
    coverOffset,
  });

  useEffect(() => {
    paginationConfigRef.current = {
      effectiveDisplayMode,
      coverOffset,
    };
  }, [
    effectiveDisplayMode,
    coverOffset,
  ]);

  const paginationOptions = useMemo<ReaderPaginationOptions>(
    () => ({
      displayMode: effectiveDisplayMode,
      coverOffset,
      totalPages,
    }),
    [
      effectiveDisplayMode,
      coverOffset,
      totalPages,
    ]
  );
  
  const activeEntry =
  context?.entries?.[
    context.currentIndex - 1
  ];

  const minimumPage =
    activeEntry?.start_page ?? 1;

  const maximumPage =
    activeEntry?.end_page ?? totalPages;

  const currentSpread = useMemo(() => {
    if (totalPages <= 0) {
      return null;
    }

    const spreadIndex =
      physicalPageToSpreadIndex(
        currentPage,
        paginationOptions,
      );

    return spreadIndexToVisiblePages(
      spreadIndex,
      paginationOptions,
    );
  }, [
    currentPage,
    paginationOptions,
    totalPages,
  ]);

  const currentPageLabel = useMemo(() => {
    const pages =
      currentSpread?.pages.filter(
        page =>
          page >= minimumPage &&
          page <= maximumPage
      ) ?? [];

    if (pages.length === 0) {
      return `Page 0 of ${totalPages}`;
    }

    if (pages.length === 1) {
      return `Page ${pages[0]} of ${totalPages}`;
    }

    return `Pages ${pages[0]}–${
      pages[pages.length - 1]
    } of ${totalPages}`;
  }, [
    currentSpread,
    minimumPage,
    maximumPage,
    totalPages,
  ]);

  // HOOKS
  const sliderThumbnailImages = useMemo(() => {
    const images: Record<number, string> = {};

    for (const [page, image] of Object.entries(pageImages)) {
      if (image?.uri) {
        images[Number(page)] = image.uri;
      }
    }

    return {
      ...images,
      ...thumbnailImages,
    };
  }, [pageImages, thumbnailImages]);

  // CALLBACKS
  const handleReaderBack = () => {
    if (annotationSavingRef.current) {
      return;
    }

    if (annotationMode) {
      cancelAnnotationSession();
      return;
    }

    navigation.goBack();
  };

  const handleEditScoreMetadata = () => {
    navigation.navigate("Metadata", {
      mode: "edit",
      musicId,
      pdfUri: uri,
    });
  };

  const handleOpenJump = () => {
    setJumpOverlayVisible(true);
  };

  const handleClosePageBrowser = () => {
    setJumpOverlayVisible(false);
    showChromeTemporarily();
  };

  const handleTogglePerformanceMode = () => {
    onSessionOverridesChange({
      performanceMode:
        !effectivePerformanceMode,
    });

    setChromeVisible(false);
  };

  const handleChangeHandsFreeGestures = (
    enabled: boolean
  ) => {
    if (!HANDS_FREE_GESTURES_AVAILABLE) {
      return;
    }

    onSessionOverridesChange({
      facialGestures: enabled,
    });
  };

  const handleChangeKeepScreenAwake = (
    enabled: boolean
  ) => {
    onSessionOverridesChange({
      keepScreenAwake: enabled,
    });
  };

  const handlePreviousNavigation = async () => {
    if (context?.setlistId) {
      await saveCurrentSetlistProgress();
      await onPreviousScore?.();
    } else {
      turnPreviousPage();
    }
  };

  const handleNextNavigation = async () => {
    if (context?.setlistId) {
      await saveCurrentSetlistProgress();
      await onNextScore?.();
    } else {
      turnNextPage();
    }
  };

  const handleSliderInteractionStart = () => {
    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
      chromeHideTimer.current = null;
    }

    setChromeVisible(true);
  };

  const handleSliderInteractionEnd = () => {
    showChromeTemporarily();
  };

  const readerMenuOpenRef = useRef(false);

  const handleReaderMenuOpen = () => {
  readerMenuOpenRef.current = true;
  setOverflowMenuOpen(true);

  if (chromeHideTimer.current) {
    clearTimeout(chromeHideTimer.current);
    chromeHideTimer.current = null;
  }
};

const handleReaderMenuClose = () => {
  readerMenuOpenRef.current = false;
  setOverflowMenuOpen(false);

  if (!scoreSwitchingRef.current) {
    showChromeTemporarily();
  }
};


//   const renderDebugRef = useRef<{
//     currentPage: number;
//     totalPages: number;
//     readerReady: boolean;
//     chromeVisible: boolean;
//     // bookmarked: boolean;
//     bookmarksCount: number;
//     initialPagerIndex: number;
//   } | null>(null);

//   const currentRenderDebug = {
//     currentPage,
//     totalPages,
//     readerReady,
//     chromeVisible,
//     // bookmarked,
//     bookmarksCount: bookmarks.length,
//     initialPagerIndex,
//   };

//   const previousRenderDebug =
//     renderDebugRef.current;

//   if (previousRenderDebug) {
//     const changes = Object.entries(
//       currentRenderDebug
//     ).filter(([key, value]) => {
//       return (
//         previousRenderDebug[
//           key as keyof typeof currentRenderDebug
//         ] !== value
//       );
//     });

//     if (changes.length > 0) {
//       console.log(
//         "[BufferedPDFViewer] STATE CHANGES",
//         Object.fromEntries(
//           changes.map(([key, value]) => [
//             key,
//             {
//               from:
//                 previousRenderDebug[
//                   key as keyof typeof currentRenderDebug
//                 ],
//               to: value,
//             },
//           ])
//         )
//       );
//     } else {
//       console.log(
//         "[BufferedPDFViewer] RENDER with no tracked state change"
//       );
//     }
//   }

//   const previousIdentityRef = useRef<{
//   pageImages: typeof pageImages;
//   bookmarks: typeof bookmarks;
//   settings: typeof settings;
//   score: typeof score;
// } | null>(null);

// const previousIdentity =
//   previousIdentityRef.current;

// if (previousIdentity) {
//   const identityChanges: string[] = [];

//   if (previousIdentity.pageImages !== pageImages) {
//     identityChanges.push("pageImages");
//   }

//   if (previousIdentity.bookmarks !== bookmarks) {
//     identityChanges.push("bookmarks");
//   }

//   if (previousIdentity.settings !== settings) {
//     identityChanges.push("settings prop");
//   }

//   if (previousIdentity.score !== score) {
//     identityChanges.push("score prop");
//   }

//   if (identityChanges.length > 0) {
//     console.log(
//       "[BufferedPDFViewer] IDENTITY CHANGES",
//       identityChanges
//     );
//   }
// }

// previousIdentityRef.current = {
//   pageImages,
//   bookmarks,
//   settings,
//   score,
// };

// const previousPropsRef = useRef<{
//   onNextScore?: ScoreNavigationCallback;
//   onPreviousScore?: ScoreNavigationCallback;
//   onNextScoreFromPageTurn?: ScoreNavigationCallback;
//   onPreviousScoreFromPageTurn?: ScoreNavigationCallback;
//   onMetadataUpdated?: BufferedPDFViewerProps["onMetadataUpdated"];
// } | null>(null);

// const previousProps = previousPropsRef.current;

// if (previousProps) {
//   const changed: string[] = [];

//   if (previousProps.onNextScore !== onNextScore) {
//     changed.push("onNextScore");
//   }

//   if (previousProps.onPreviousScore !== onPreviousScore) {
//     changed.push("onPreviousScore");
//   }

//   if (
//     previousProps.onNextScoreFromPageTurn !==
//     onNextScoreFromPageTurn
//   ) {
//     changed.push("onNextScoreFromPageTurn");
//   }

//   if (
//     previousProps.onPreviousScoreFromPageTurn !==
//     onPreviousScoreFromPageTurn
//   ) {
//     changed.push("onPreviousScoreFromPageTurn");
//   }

//   if (
//     previousProps.onMetadataUpdated !==
//     onMetadataUpdated
//   ) {
//     changed.push("onMetadataUpdated");
//   }

//   if (changed.length > 0) {
//     console.log(
//       "[BufferedPDFViewer] PROP IDENTITY CHANGES",
//       changed
//     );
//   }
// }

// previousPropsRef.current = {
//   onNextScore,
//   onPreviousScore,
//   onNextScoreFromPageTurn,
//   onPreviousScoreFromPageTurn,
//   onMetadataUpdated,
// };

//   renderDebugRef.current =
//     currentRenderDebug;

//   const renderCountRef = useRef(0);
//   renderCountRef.current += 1;

//   console.log(
//     `[BufferedPDFViewer] RENDER #${renderCountRef.current} currentPage=${currentPage}`
//   );

  const pageStep =
    effectiveDisplayMode === "double" ? 2 : 1;

  const performanceModeClosingRef = useRef(false);

  // const [coverOffset, setCoverOffset] = useState(false);

  // const pageStep =
  //   effectiveDisplayMode === 'double' ? 2 : 1;

  type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

  const navigation = useNavigation<NavigationProp>();

  const pagerPageCount =
    getSpreadCount(paginationOptions);

  const canUseReaderGestures =
    readerReady &&
    !jumpOverlayVisible &&
    !scoreInfoVisible &&
    !manageSetlistsVisible &&
    !overflowMenuOpen;

  const PAGE_ASPECT_RATIO = 1.414;

  const qualityConfig = {
    standard: { scale: 1.0, maxWidth: 2200, minWidth: 1600 },
    high: { scale: 1.25, maxWidth: 3000, minWidth: 2200 },
    ultra: { scale: 1.5, maxWidth: 3800, minWidth: 2800 },
  } as const;

  const BOTTOM_CHROME_MIN_HEIGHT = 60;
  const TOAST_CHROME_GAP = 16;

  const toastBottom = chromeVisible
    ? insets.bottom +
      BOTTOM_CHROME_MIN_HEIGHT +
      TOAST_CHROME_GAP
    : insets.bottom + 24;

  const getRenderSize = (
    widthDp: number,
    heightDp: number,
    quality: ReaderSettings["pageRenderQuality"]
  ) => {
    const config = qualityConfig[quality];

    const pixelRatio = PixelRatio.get();
    const longSidePx = Math.max(widthDp, heightDp) * PixelRatio.get();

    const renderHeight = Math.min(
      Math.max(Math.round(longSidePx * config.scale), config.minWidth),
      config.maxWidth
    );

    const renderWidth = Math.round(renderHeight / PAGE_ASPECT_RATIO);

    return {
      width: renderWidth,
      height: renderHeight,
    };
  };

  const renderSize = useMemo(
    () => getRenderSize(width, height, effectiveSettings.pageRenderQuality),
    [width, height, effectiveSettings.pageRenderQuality]
  );

  const initialThumbnailIndex =
  Math.floor((currentPage - 1) / THUMB_COLUMNS) * THUMB_COLUMNS;

  // console.log("BufferedPDFViewer onNextScore exists:", !!onNextScore);
  // console.log("BufferedPDFViewer context:", context);
  // const buffer = getBuffer(effectiveDisplayMode);

  // useEffect(() => {
  //   console.log("[BufferedPDFViewer] MOUNT");

  //   return () => {
  //     console.log("[BufferedPDFViewer] UNMOUNT");
  //   };
  // }, []);

  const saveCurrentSetlistProgress =
    useCallback(async () => {
      if (
        !context?.setlistId ||
        !activeEntry?.id
      ) {
        return;
      }

      await saveSetlistProgress(
        context.setlistId,
        activeEntry.id,
        currentPage
      );
    }, [
      context?.setlistId,
      activeEntry?.id,
      currentPage,
    ]);

  const getPreviousPage = useCallback(
    (page: number): number | null => {
      const currentIndex =
        physicalPageToSpreadIndex(
          page,
          paginationOptions,
        );

      if (currentIndex <= 0) {
        return null;
      }

      const previousSpread =
        spreadIndexToVisiblePages(
          currentIndex - 1,
          paginationOptions,
        );

      return previousSpread.anchorPage;
    },
    [paginationOptions]
  );

  const getNextPage = useCallback(
    (page: number): number | null => {
      const currentIndex =
        physicalPageToSpreadIndex(
          page,
          paginationOptions,
        );

      const spreadCount =
        getSpreadCount(paginationOptions);

      if (currentIndex >= spreadCount - 1) {
        return null;
      }

      const nextSpread =
        spreadIndexToVisiblePages(
          currentIndex + 1,
          paginationOptions,
        );

      return nextSpread.anchorPage;
    },
    [paginationOptions]
  );

  const runPageTurn = useCallback(
    async (action: () => Promise<void> | void) => {
      if (pageTurnInProgressRef.current) return;

      pageTurnInProgressRef.current = true;

      try {
        await action();
      } finally {
        setTimeout(() => {
          pageTurnInProgressRef.current = false;
        }, 180);
      }
    },
    [],
  );

  const publishCountRef = useRef(0);

  const publishPageImages = useCallback(
    (reason: string) => {
      if (
        publishedPageImagesRef.current ===
        pageImagesRef.current
      ) {
        return;
      }

      publishCountRef.current += 1;

      // console.log(
      //   `[pageImages] PUBLISH #${publishCountRef.current}` +
      //   ` count=${Object.keys(pageImagesRef.current).length}` +
      //   ` reason=${reason}`
      // );

      publishedPageImagesRef.current =
        pageImagesRef.current;

      setPageImages(pageImagesRef.current);
    },
    [],
  );

  const renderPage = useCallback(
  (
    page: number,
    publish = true,
  ): Promise<void> => {
      if (page < 1 || page > totalPages) {
        return Promise.resolve();
      }

      if (pageImagesRef.current[page]) {
        const isAlreadyPublished =
          !!publishedPageImagesRef.current[page];

        if (
          publish &&
          !isAlreadyPublished
        ) {
          publishPageImages(
            `cached-visible page=${page}`
          );
        }

        return Promise.resolve();
      }

      const existing =
        renderingPages.current.get(page);

      if (existing) {
        if (!publish) {
          return existing;
        }

        return existing.then(() => {
          if (
            pageImagesRef.current[page] &&
            !publishedPageImagesRef.current[page]
          ) {
            publishPageImages(
              `inflight-promoted page=${page}`
            );
          }
        });
      }

      const generation =
        renderGenerationRef.current;

      const promise = (async () => {
        try {
          const result =
            await AriaScorePdfRenderer.renderPage({
              pdfPath: uri,
              page,
              width: renderSize.width,
              height: renderSize.height,
            });

          if (
            generation !==
            renderGenerationRef.current
          ) {
            return;
          }

          pageImagesRef.current = {
            ...pageImagesRef.current,
            [page]: {
              uri: result.uri,
              width: result.width,
              height: result.height,
              aspectRatio: result.aspectRatio,
            },
          };

          // console.log(
          //   `[pageImages] CACHE page=${page} publish=${publish}`
          // );

          if (publish) {
            publishPageImages(
              `render-complete page=${page}`
            );
          }
        } catch (error) {
          if (
            generation ===
            renderGenerationRef.current
          ) {
            console.error(
              `Failed to render page ${page}`,
              error,
            );
          }
        } finally {
          if (
            generation ===
            renderGenerationRef.current
          ) {
            renderingPages.current.delete(page);
          }
        }
      })();

      renderingPages.current.set(
        page,
        promise,
      );

      return promise;
    },
    [
      uri,
      totalPages,
      renderSize.width,
      renderSize.height,
      publishPageImages
    ],
  );

  const renderThumbnail = useCallback(
    async (page: number) => {
      if (page < 1 || page > totalPages) return;
      if (publishedPageImagesRef.current[page]) return;
      if (thumbnailImagesRef.current[page]) return;
      if (renderingThumbnails.current.has(page)) return;

      const generation =
        thumbnailGenerationRef.current;

      renderingThumbnails.current.add(page);

      try {
        const result =
          await AriaScorePdfRenderer.renderPage({
            pdfPath: uri,
            page,
            width: 180,
            height: 252,
          });

        if (
          generation !==
          thumbnailGenerationRef.current
        ) {
          return;
        }

        thumbnailImagesRef.current = {
          ...thumbnailImagesRef.current,
          [page]: result.uri,
        };

        setThumbnailImages(
          thumbnailImagesRef.current,
        );
      } catch (error) {
        if (
          generation ===
          thumbnailGenerationRef.current
        ) {
          console.error(
            `Failed to render thumbnail ${page}`,
            error,
          );
        }
      } finally {
        if (
          generation ===
          thumbnailGenerationRef.current
        ) {
          renderingThumbnails.current.delete(page);
        }
      }
    },
    [
      uri,
      totalPages,
    ],
  );


//   useEffect(() => {
//   if (!jumpOverlayVisible) return;

//   thumbnailBatchCancelled.current = false;

//   const renderProgressively = async () => {
//     const pages: number[] = [];

//     // Prioritize current area first.
//     const startNearCurrent = Math.max(1, currentPage - 6);
//     const endNearCurrent = Math.min(totalPages, currentPage + 12);

//     for (let p = startNearCurrent; p <= endNearCurrent; p++) {
//       pages.push(p);
//     }

//     // Then render the rest from the beginning.
//     for (let p = 1; p <= totalPages; p++) {
//       if (!pages.includes(p)) {
//         pages.push(p);
//       }
//     }

//     const batchSize = 6;

//     for (let i = 0; i < pages.length; i += batchSize) {
//       if (thumbnailBatchCancelled.current) return;

//       const batch = pages.slice(i, i + batchSize);

//       await Promise.all(batch.map((p) => renderThumbnail(p)));

//       // Let UI breathe between batches.
//       await new Promise((resolve) => setTimeout(resolve, 50));
//     }
//   };

//   renderProgressively();

//   return () => {
//     thumbnailBatchCancelled.current = true;
//   };
// }, [jumpOverlayVisible, totalPages, currentPage, renderThumbnail]);

// console.log("Context, ", context)

  const renderBufferAround = useCallback(
    async (page: number) => {
      const requestId = ++bufferRequestRef.current;
      const generation = renderGenerationRef.current;
      const valid = () => requestId === bufferRequestRef.current &&
        generation === renderGenerationRef.current;
      const spread = spreadIndexToVisiblePages(
        physicalPageToSpreadIndex(page, paginationOptions), paginationOptions
      );
      const visible = spread.pages.filter(p => p >= minimumPage && p <= maximumPage);
      for (const p of visible) {
        if (!valid()) return;
        await renderPage(p, true);
      }
      if (!valid()) return;

      const buffer = getBuffer(effectiveDisplayMode);
      const first = Math.min(page, ...visible);
      const last = Math.max(page, ...visible);
      // Fill forward first. Backward pages are normally already cached.
      const pages: number[] = [];
      for (let p = last + 1; p <= Math.min(maximumPage, last + buffer.ahead); p++) pages.push(p);
      for (let p = first - 1; p >= Math.max(minimumPage, first - buffer.behind); p--) pages.push(p);
      // Keep speculative images in the ref cache. Visible-page requests
      // promote them when needed, without rerendering the entire pager
      // during background prefetch.
      for (const p of pages) {
        if (!valid()) return;
        await renderPage(p, false);
      }
    },
    [effectiveDisplayMode, renderPage, paginationOptions, minimumPage, maximumPage],
  );

  useEffect(() => () => {
    bufferRequestRef.current++;
    renderGenerationRef.current++;
    thumbnailGenerationRef.current++;
  }, []);

  useEffect(() => {
    let cancelled = false;

    setLoadedAnnotationMusicId(null);
    setLinkTarget(undefined);
    setAnnotationText("");
    setAnnotationMode(false);
    setSelectedAnnotationId(undefined);
    setPendingLink(undefined);

    annotationSnapshotRef.current = [];
    setLayers(defaultAnnotationLayers());
    setActiveLayerId(DEFAULT_LAYER_ID);

    setAnnotationState({
      entries: [[]],
      index: 0,
    });

    const initialiseAnnotations = async () => {
      try {
        const document = await loadAnnotationDocument(musicId);
        const saved = document.annotations;

        if (cancelled) return;

        annotationSnapshotRef.current = saved;
        setLayers(document.layers);
        setActiveLayerId(document.layers.find(layer => layer.visible && !layer.locked)?.id ?? document.layers[0].id);

        setAnnotationState({
            entries: [saved],
            index: 0,
          });
        setLoadedAnnotationMusicId(musicId);

        console.log(
          `[Annotations] Loaded ${saved.length} strokes for music ${musicId}`
        );
      } catch (error) {
        if (cancelled) return;

        console.error(
          "[Annotations] Failed to load:",
          error
        );

        // Leave annotationsReady false so we do
        // not overwrite the existing database record.
      }
    };

    void initialiseAnnotations();

    return () => {
      cancelled = true;
    };
  }, [musicId, uri]);

  useEffect(() => {
    if (!annotationMode) return;

    setChromeVisible(true);

    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
      chromeHideTimer.current = null;
    }
  }, [annotationMode]);

  // useEffect(() => {
  //   if (!annotationsReady) return;

  //   void saveAnnotations(
  //     musicId,
  //     annotations
  //   ).catch((error) => {
  //     console.error(
  //       "[Annotations] Failed to save:",
  //       error
  //     );
  //   });
  // }, [
  //   annotationsReady,
  //   musicId,
  //   annotationState,
  // ])

  
  const commitAnnotations = useCallback(
    (
      update: (
        current: Annotation[]
      ) => Annotation[]
    ) => {
      if (annotationSavingRef.current) return;

      setAnnotationState((previous) => {
        if (annotationSavingRef.current) {
          return previous;
        }

        const current =
          previous.entries[previous.index] ?? [];

        const next = update(current);

        if (next === current) return previous;

        const entries = [
          ...previous.entries.slice(
            0,
            previous.index + 1
          ),
          next,
        ];

        return {
          entries,
          index: entries.length - 1,
        };
      });
    },
    []
  );


  const handleAddStroke = useCallback(
    (stroke: StrokeAnnotation) => {
      if (!editableLayerId) return;
      console.log("[Annotation] Adding stroke:", {
        id: stroke.id,
        pageIndex: stroke.pageIndex,
        points: stroke.points.length,
      });

      commitAnnotations((current) => {
        if (current.some((s) => s.id === stroke.id)) {
          return current;
        }

        return [...current, { ...stroke, layerId: editableLayerId }];
      });
    },
    [commitAnnotations, editableLayerId]
  );

  const handleEraseStrokes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0 || !editableLayerId) return;

      const removedIds = new Set(ids);

      commitAnnotations((current) => {
        const next = current.filter(
          (stroke) => annotationLayerId(stroke) !== editableLayerId || !removedIds.has(stroke.id)
        );

        // Avoid creating an empty history operation
        // if none of these IDs exists anymore.
        return next.length === current.length
          ? current
          : next;
      });
    },
    [commitAnnotations, editableLayerId]
  );

  const commitObject = useCallback(
    (object: AnnotationObject, replace = false) => {
      if (!editableLayerId) return;
      commitAnnotations((current) =>
        replace
          ? current.map((item) =>
              item.id === object.id && annotationLayerId(item) === editableLayerId ? { ...object, layerId: editableLayerId } : item
            )
          : [...current, { ...object, layerId: editableLayerId }]
      );

      if (!replace) {
        setSelectedAnnotationId(object.id);
      }
    },
    [commitAnnotations, editableLayerId]
  );

  const finishLink = useCallback((pageIndex: number, point?: AnnotationPoint) => {
    if (!pendingLink || annotationSavingRef.current) return;
    commitObject({ ...pendingLink, targetPageIndex: pageIndex, targetPosition: point, updatedAt: Date.now() });
    setPendingLink(undefined);
  }, [commitObject, pendingLink]);

  const placeAnnotationObject = useCallback((pageIndex: number, position: AnnotationPoint, existing?: AnnotationObject, size?: number, options?: DrawingSettings) => {
    if ((!annotationMode && !options) || annotationSavingRef.current || !editableLayerId) return;
    const now = Date.now();
    if (existing) {
      commitObject({ ...existing, position, size: size ?? existing.size, updatedAt: now }, true);
      return;
    }
    const settings = options ?? drawingSettings;
    const base = {
      id: now + "-" + Math.random().toString(36).slice(2),
      pageIndex, position, size: settings.width / 500, color: settings.color,
      opacity: settings.opacity, createdAt: now, updatedAt: now,
    };
    if (settings.tool === "symbol" && settings.glyph) {
      commitObject({ ...base, type: "symbol", glyph: settings.glyph, ...(isHairpinGlyph(settings.glyph) ? { hairpinLength: configuredHairpinLength(settings.hairpinLength) } : {}), ...(isSpanGlyph(settings.glyph) ? { spanLength: defaultSpanLength(settings.glyph, base.size) } : {}) });
      const previous = preferencesRef.current;
      const glyph = settings.glyph;
      updateAnnotationPreferences({
        ...previous, recentSymbols: [glyph, ...previous.recentSymbols.filter((item) => item !== glyph)].slice(0, 12),
      });
    } else if (settings.tool === "text" && settings.text?.trim()) {
      commitObject({ ...base, type: "text", text: settings.text.trim(), font: settings.font ?? "system" });
    } else if (settings.tool === "link") {
      setPendingLink((link) =>
        link
          ? {
              ...link,
              targetPageIndex: pageIndex,
              targetPosition: position,
            }
          : {
              ...base,
              type: "link",

              appearance:
                settings.linkAppearance ?? "marker",

              marker:
                normalizeLinkMarker(settings.linkMarker),

              targetPageIndex: pageIndex,
            }
      );
    }
  }, [annotationMode, commitObject, drawingSettings, editableLayerId]);

  const updateSelectedAnnotation = (settings: DrawingSettings) => {
    if (!selectedAnnotation) return;
    const preferences = preferencesRef.current;
    if (!annotationColorSwatches.includes(settings.color) && !preferences.customColors.includes(settings.color)) {
      updateAnnotationPreferences({ ...preferences, customColors: [settings.color, ...preferences.customColors].slice(0, 6) });
    }
    const base = { ...selectedAnnotation, color: settings.color, opacity: settings.opacity, size: settings.width / 500, updatedAt: Date.now() };
    if (selectedAnnotation.type === "symbol") {
      const glyph = settings.glyph ?? selectedAnnotation.glyph;
      const hairpinLength = isHairpinGlyph(glyph) ? configuredHairpinLength(settings.hairpinLength ?? hairpinForResize(selectedAnnotation)?.hairpinLength) : undefined;
      const spanLength = isSpanGlyph(glyph) ? (
        selectedAnnotation.spanLength !== undefined && isVerticalSpan(glyph) === isVerticalSpan(selectedAnnotation.glyph)
          ? selectedAnnotation.spanLength : defaultSpanLength(glyph, base.size)
      ) : undefined;
      commitObject({ ...base, type: "symbol", glyph, hairpinLength, spanLength }, true);
    } else if (selectedAnnotation.type === "text") {
      commitObject({ ...base, type: "text", text: settings.text?.trim() || selectedAnnotation.text, font: settings.font ?? selectedAnnotation.font }, true);
    } else {
      commitObject(
        {
          ...selectedAnnotation,
          ...base,
          type: "link",

          appearance:
            settings.linkAppearance ??
            selectedAnnotation.appearance,

          marker: normalizeLinkMarker(
            settings.linkMarker ??
            selectedAnnotation.marker
          ),
        },
        true
      );
    }
  };

  const handleUndoAnnotation = useCallback(() => {
    if (annotationSavingRef.current) return;

    setAnnotationState((previous) => {
      if (annotationSavingRef.current) return previous;
      if (previous.index <= 0) return previous;

      return {
        ...previous,
        index: previous.index - 1,
      };
    });
  }, []);

  const handleRedoAnnotation = useCallback(() => {
    if (annotationSavingRef.current) return;

    setAnnotationState((previous) => {
      if (annotationSavingRef.current) return previous;

      if (
        previous.index >=
        previous.entries.length - 1
      ) {
        return previous;
      }

      return {
        ...previous,
        index: previous.index + 1,
      };
    });
  }, []);

  
  const enterAnnotationMode = () => {
    if (!annotationsReady || !annotationPreferencesReady || annotationMode) return;

    // Capture the saved state before editing.
    annotationSnapshotRef.current = annotations;
    layerSnapshotRef.current = layers;
    activeLayerSnapshotRef.current = activeLayerId;

    // Start a fresh undo/redo history for this session.
    setAnnotationState({
      entries: [annotations],
      index: 0,
    });

    setAnnotationChromeVisible(true);
    setAnnotationMode(true);
  };

  const activateAnnotationTool = (options: DrawingSettings) => {
    if (!annotationsReady || !annotationPreferencesReady || annotationSavingRef.current) return;
    if (!editableLayerId) { Alert.alert("Choose a layer", "Select a visible, unlocked layer before annotating."); return; }
    setAnnotationsVisible(true);
    changeDrawingSettings(options);
    if (!annotationMode) {
      enterAnnotationMode();
      setChromeVisible(true);
    }
  };

  const cancelAnnotationSession = () => {
    if (
      !annotationMode ||
      annotationSavingRef.current
    ) {
      return;
    }

    setAnnotationState({
      entries: [annotationSnapshotRef.current],
      index: 0,
    });
    setLayers(layerSnapshotRef.current);
    setActiveLayerId(activeLayerSnapshotRef.current);

    setAnnotationMode(false);
    setSelectedAnnotationId(undefined);
    setPendingLink(undefined);
  };

  
  const commitAnnotationSession = async () => {
    if (
      !annotationsReady ||
      !annotationMode ||
      annotationSavingRef.current
    ) {
      return;
    }

    annotationSavingRef.current = true;
    setAnnotationSaving(true);

    const savedSnapshot = annotations;
    const savingMusicId = musicId;

    try {
      await saveAnnotations(
        savingMusicId,
        savedSnapshot,
        layers
      );

      annotationSnapshotRef.current =
        savedSnapshot;

      setAnnotationState({
        entries: [savedSnapshot],
        index: 0,
      });

      setAnnotationMode(false);
      setSelectedAnnotationId(undefined);
      setPendingLink(undefined);
    } catch (error) {
      console.error(
        "[Annotations] Failed to commit session:",
        error
      );

      Alert.alert(
        "Unable to save annotations",
        "Your changes have not been saved. " +
          "You can retry or cancel the session."
      );
    } finally {
      annotationSavingRef.current = false;
      setAnnotationSaving(false);
    }
  };


  useEffect(() => {
    if (!annotationMode) return;

    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (!annotationSavingRef.current) {
          cancelAnnotationSession();
        }
        return true;
      }
    );

    return () => subscription.remove();
  }, [annotationMode]);

  // const singleTap = Gesture.Tap()
  // const doubleTap = Gesture.Tap().numberOfTaps(2)
  // const pinch = Gesture.Pinch()
  // const longPress = Gesture.LongPress()

  // const gesture = Gesture.Simultaneous(
  //   singleTap,
  //   doubleTap,
  //   pinch,
  //   longPress
  // );

  const isCurrentDocumentReady =
    readerReady &&
    readyUriRef.current === uri;

  const previousPaginationRef = useRef({
    displayMode: effectiveDisplayMode,
    coverOffset,
  });

  useEffect(() => {
    const previous =
      previousPaginationRef.current;

    const paginationChanged =
      previous.displayMode !== effectiveDisplayMode ||
      previous.coverOffset !== coverOffset;

    previousPaginationRef.current = {
      displayMode: effectiveDisplayMode,
      coverOffset,
    };

    if (
      !readerReady ||
      !paginationChanged ||
      totalPages <= 0
    ) {
      return;
    }

    const anchorPage =
      pendingAnchorPageRef.current ?? currentPage;

    const nextIndex =
      physicalPageToSpreadIndex(
        anchorPage,
        paginationOptions,
      );

    pendingAnchorPageRef.current = anchorPage;

    const frame = requestAnimationFrame(() => {
      pagerRef.current?.setPageWithoutAnimation(
        nextIndex,
      );
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [
    readerReady,
    effectiveDisplayMode,
    coverOffset,
    currentPage,
    totalPages,
    paginationOptions,
  ]);

  const applyDisplayMode = useCallback(
    async (nextMode: ReaderDisplayMode) => {
      if (nextMode === displayMode) {
        return;
      }

      const previousMode = displayMode;
      const anchorPage = currentPage;

      pendingAnchorPageRef.current = anchorPage;
      setDisplayMode(nextMode);

      try {
        await saveMusicReaderSetting(
          musicId,
          "viewMode",
          nextMode,
        );
      } catch (error) {
        console.error(
          "Failed to save display mode:",
          error,
        );

        // Preserve the physical page while reverting.
        pendingAnchorPageRef.current = anchorPage;
        setDisplayMode(previousMode);
        return;
      }

      // renderBufferAround(anchorPage);
    },
    [
      currentPage,
      displayMode,
      musicId,
      // renderBufferAround,
    ],
  );

  const applyCoverOffset = useCallback(
    async (enabled: boolean) => {
      if (enabled === coverOffset) {
        return;
      }

      const previousValue = coverOffset;
      const anchorPage = currentPage;

      pendingAnchorPageRef.current = anchorPage;
      setCoverOffset(enabled);

      try {
        await saveMusicReaderSetting(
          musicId,
          "coverOffset",
          enabled,
        );
      } catch (error) {
        console.error(
          "Failed to save cover offset:",
          error,
        );

        pendingAnchorPageRef.current = anchorPage;
        setCoverOffset(previousValue);
        return;
      }

      // renderBufferAround(anchorPage);
    },
    [
      coverOffset,
      currentPage,
      musicId,
      // renderBufferAround,
    ],
  );

  const applyOrientationLock = useCallback(
    async (mode: OrientationLockMode) => {
      setOrientationLock(mode);

      if (mode === "portrait") {
        await ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.PORTRAIT_UP
        );
      } else if (mode === "landscape") {
        await ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.LANDSCAPE
        );
      } else {
        await ScreenOrientation.unlockAsync();
      }
    },
    []
  );

  const saveLatestSetlistProgress =
    useCallback(async () => {
      const {
        setlistId,
        entryId,
        currentPage: latestPage,
      } = progressRef.current;

      if (!setlistId || !entryId) {
        return;
      }

      await saveSetlistProgress(
        setlistId,
        entryId,
        latestPage
      );
  }, []);

  useEffect(() => {
    const subscription =
      AppState.addEventListener(
        "change",
        (nextState: AppStateStatus) => {
          if (nextState === "background") {
            void saveLatestSetlistProgress();
          }
        },
      );

    return () => subscription.remove();
  }, [saveLatestSetlistProgress]);

  useEffect(() => {
    return () => {
      void saveLatestSetlistProgress();
    };
  }, [saveLatestSetlistProgress]);

  useEffect(() => {
    if (!effectiveSettings.keepScreenAwake) return;

    activateKeepAwakeAsync();

    return () => {
      deactivateKeepAwake();
    };
  }, [effectiveSettings.keepScreenAwake]);

  useEffect(() => {
    renderGenerationRef.current += 1;

    const hadPublishedPages =
      Object.keys(
        publishedPageImagesRef.current
      ).length > 0;

    const emptyPageImages:
      Record<number, PageImage> = {};

    pageImagesRef.current =
      emptyPageImages;

    publishedPageImagesRef.current =
      emptyPageImages;

    if (hadPublishedPages) {
      setPageImages(emptyPageImages);
    }

    renderingPages.current.clear();
  }, [
    renderSize.width,
    renderSize.height,
  ]);

  // useEffect(() => {
  //   const checkBookmark = async () => {
  //     if (!musicId) return;

  //     const exists = await isBookmarked(musicId, currentPage);
  //     setBookmarked(exists);
  //   };

  //   checkBookmark();
  // }, [musicId, currentPage]);

  const loadBookmarks = useCallback(async () => {
    if (!musicId) return;

    const results =
      await getBookmarksForScore(musicId);

    setBookmarks((previous) => {
      const unchanged =
        previous.length === results.length &&
        previous.every((bookmark, index) => {
          const next = results[index];

          return (
            bookmark.id === next.id &&
            bookmark.page_number ===
              next.page_number &&
            bookmark.label === next.label
          );
        });

      return unchanged
        ? previous
        : results;
    });
  }, [musicId]);

  useEffect(() => {
    loadBookmarks();
  }, [loadBookmarks]);

  // useEffect(() => {
  //   const loadReaderDisplayMode = async () => {
  //     const saved = await AsyncStorage.getItem(
  //       "reader:displayMode"
  //     );

  //     if (
  //       saved === "single" ||
  //       saved === "double"
  //     ) {
  //       setDisplayMode(saved);
  //     }
  //   };

  //   loadReaderDisplayMode();
  // }, []);

  useEffect(() => {
    setDisplayMode(
      effectiveSettings.viewMode as ReaderDisplayMode,
    );

    setCoverOffset(
      effectiveSettings.coverOffset,
    );
  }, [
    effectiveSettings.viewMode,
    effectiveSettings.coverOffset,
  ]);

  // useEffect(() => {
  //   AsyncStorage.setItem(
  //     "reader:displayMode",
  //     displayMode
  //   );
  // }, [displayMode]);

  useEffect(() => {
    console.log(
      "[BufferedPDFViewer] MOUNT",
    );

    return () => {
      console.log(
        "[BufferedPDFViewer] UNMOUNT",
      );
    };
  }, []);

  const showChromeTemporarily = useCallback(() => {
    setChromeVisible(true);

    // if (!settings.autoHideControls) {
    //   return;
    // }

    if (!effectiveSettings.autoHideControls) {
      return;
    }

    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
    }

    chromeHideTimer.current = setTimeout(() => {
      if (
        !readerMenuOpenRef.current &&
        !annotationMode
      ) {
        setChromeVisible(false);
      }

      chromeHideTimer.current = null;
    }, 5000); 
  }, [overflowMenuOpen, effectiveSettings.autoHideControls]);

  const initialReaderConfigRef = useRef({
    resumeLastPage: effectiveSettings.resumeLastPage,
    viewMode: effectiveSettings.viewMode,
    coverOffset: effectiveSettings.coverOffset,
    autoHideControls: effectiveSettings.autoHideControls,
    performanceMode: effectivePerformanceMode,
    isLandscape,
  });

  useEffect(() => {
    initialReaderConfigRef.current = {
      resumeLastPage:
        effectiveSettings.resumeLastPage,

      viewMode:
        effectiveSettings.viewMode,

      coverOffset:
        effectiveSettings.coverOffset,

      autoHideControls:
        effectiveSettings.autoHideControls,

      performanceMode:
        effectivePerformanceMode,

      isLandscape,
    };
  }, [
    effectiveSettings.resumeLastPage,
    effectiveSettings.viewMode,
    effectiveSettings.coverOffset,
    effectiveSettings.autoHideControls,
    effectivePerformanceMode,
    isLandscape,
  ]);

  useEffect(() => {
    let cancelled = false;
    let frame: number | null = null;

    const initialiseDocument = async () => {
      const initialConfig =
        initialReaderConfigRef.current;

      setReaderReady(false);

      const detectedTotal =
        await AriaScorePdfRenderer.getPageCount(uri);

      if (cancelled) {
        return;
      }

      setTotalPages(detectedTotal);

      if (detectedTotal <= 0) {
        readyUriRef.current = uri;

        setCurrentPage(0);
        setInitialPagerIndex(0);
        setReaderReady(true);
        return;
      }

      let requestedPage = 1;

      if (initialPage != null) {
        requestedPage = initialPage;
      } else if (initialConfig.resumeLastPage) {
        const savedValue = await AsyncStorage.getItem(
          `pdf:lastPage:${uri}`,
        );

        if (cancelled) {
          return;
        }

        const parsedPage = Number(savedValue);

        requestedPage =
          savedValue !== null &&
          Number.isFinite(parsedPage)
            ? parsedPage
            : 1;
      }

      const initialMinimumPage = Math.min(
        detectedTotal,
        Math.max(
          1,
          activeEntry?.start_page ?? 1
        )
      );

      const initialMaximumPage = Math.min(
        detectedTotal,
        Math.max(
          initialMinimumPage,
          activeEntry?.end_page ??
            detectedTotal
        )
      );

      const safePage = Math.min(
        initialMaximumPage,
        Math.max(
          initialMinimumPage,
          clampPage(
            requestedPage,
            detectedTotal
          )
        )
      );

      const configuredInitialMode =
        initialConfig.viewMode as ReaderDisplayMode;

      const initialOptions: ReaderPaginationOptions = {
        displayMode: initialConfig.isLandscape
          ? configuredInitialMode
          : "single",
        coverOffset:
          initialConfig.coverOffset,
        totalPages: detectedTotal,
      };

      const initialIndex =
        physicalPageToSpreadIndex(
          safePage,
          initialOptions,
        );

      if (cancelled) {
        return;
      }

      readyUriRef.current = uri;

      setCurrentPage(safePage);
      setInitialPagerIndex(initialIndex);
      setReaderReady(true);

      if (chromeHideTimer.current) {
        clearTimeout(chromeHideTimer.current);
        chromeHideTimer.current = null;
      }

      const currentConfig =
        initialReaderConfigRef.current;

      setChromeVisible(
        !currentConfig.performanceMode
      );

      if (
        !currentConfig.performanceMode &&
        currentConfig.autoHideControls
      ) {
        chromeHideTimer.current = setTimeout(() => {
          setChromeVisible(false);
          chromeHideTimer.current = null;
        }, 5000);
      }

      frame = requestAnimationFrame(() => {
        if (cancelled) {
          return;
        }

        pagerRef.current?.setPageWithoutAnimation(
          initialIndex,
        );
      });
    };

    void initialiseDocument();

    return () => {
      cancelled = true;

      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
    };
  }, [
    uri,
    initialPage,
    activeEntry?.id,
    activeEntry?.start_page,
    activeEntry?.end_page,
  ]);

  useEffect(() => {
    if (
      !readerReady ||
      readyUriRef.current !== uri ||
      paginationOptions.totalPages <= 0
    ) {
      return;
    }

    renderBufferAround(currentPage);
  }, [
    uri,
    readerReady,
    currentPage,
    paginationOptions,
    renderBufferAround,
  ]);

  const goToPage = useCallback(
    (
      page: number,
      options?: {
        showChrome?: boolean;
        animated?: boolean;
      },
    ) => {
      setLinkTarget(undefined);
      const safePage = Math.min(
        maximumPage,
        Math.max(
          minimumPage,
          clampPage(page, totalPages)
        )
      );

      bufferRequestRef.current += 1;

      const nextIndex =
        physicalPageToSpreadIndex(
          safePage,
          paginationOptions,
        );

      pendingAnchorPageRef.current = safePage;
      setCurrentPage(safePage);

      if (options?.animated ?? effectiveSettings.pageAnimation) {
        pagerRef.current?.setPage(nextIndex);
      } else {
        pagerRef.current?.setPageWithoutAnimation(nextIndex);
      }

      if (effectiveSettings.resumeLastPage) {
        AsyncStorage.setItem(
          `pdf:lastPage:${uri}`,
          safePage.toString(),
        );
      }

      if (options?.showChrome !== false) {
        showChromeTemporarily();
      }

      renderPage(safePage);
      // renderBufferAround(safePage);
    },
    [
      totalPages,
      paginationOptions,
      effectiveSettings.resumeLastPage,
      effectiveSettings.pageAnimation,
      uri,
      renderPage,
      // renderBufferAround,
      showChromeTemporarily,
      minimumPage,
      maximumPage,
    ],
  );

  const thumbnailPages = Array.from(
    {
      length:
        maximumPage -
        minimumPage +
        1,
    },
    (_, index) =>
      minimumPage + index
  );

  const goToPreviousPage = useCallback(async () => {
    if (changingScoreRef.current) return;

    if (
      currentPage < 1 ||
      currentPage > totalPages
    ) {
      return;
    }

    const previousPage =
      getPreviousPage(currentPage);

    const reachedLogicalStart =
      previousPage === null ||
      previousPage < minimumPage;

    if (reachedLogicalStart) {
      if (!context?.setlistId) return;

      changingScoreRef.current = true;

      try {
        await saveCurrentSetlistProgress();

        await (
          onPreviousScoreFromPageTurn ??
          onPreviousScore
        )?.();
      } finally {
        changingScoreRef.current = false;
      }

      return;
    }

    goToPage(previousPage, {
      showChrome: false,
    });
  }, [
    currentPage,
    totalPages,
    minimumPage,
    context?.setlistId,
    onPreviousScore,
    getPreviousPage,
    saveCurrentSetlistProgress,
    onPreviousScoreFromPageTurn,
    goToPage,
  ]);

  const goToNextPage = useCallback(async () => {
    if (changingScoreRef.current) return;

    if (
      currentPage < 1 ||
      currentPage > totalPages
    ) {
      return;
    }

    const nextPage =
      getNextPage(currentPage);

    const reachedLogicalEnd =
      nextPage === null ||
      nextPage > maximumPage;

    if (reachedLogicalEnd) {
      if (!context?.setlistId) return;

      changingScoreRef.current = true;

      try {
        await saveCurrentSetlistProgress();

        await (
          onNextScoreFromPageTurn ??
          onNextScore
        )?.();
      } finally {
        changingScoreRef.current = false;
      }

      return;
    }

    goToPage(nextPage, {
      showChrome: false,
    });
  }, [
    currentPage,
    totalPages,
    maximumPage,
    context?.setlistId,
    onNextScore,
    getNextPage,
    saveCurrentSetlistProgress,
    onNextScoreFromPageTurn,
    goToPage,
  ]);

  const turnNextPage = useCallback(() => {
    void runPageTurn(goToNextPage);
  }, [runPageTurn, goToNextPage]);

  const followAnnotationLink = useCallback((link: LinkAnnotation, scale: number) => {
    const targetPage = link.targetPageIndex + 1;
    if (annotationMode || targetPage < minimumPage || targetPage > maximumPage || targetPage > totalPages) return;
    goToPage(targetPage, { showChrome: false, animated: false });
    setLinkTarget({ pageIndex: link.targetPageIndex, point: link.targetPosition, scale });
  }, [annotationMode, minimumPage, maximumPage, totalPages, goToPage]);

  const turnPreviousPage = useCallback(() => {
    void runPageTurn(goToPreviousPage);
  }, [runPageTurn, goToPreviousPage]);
  
  useEffect(() => {
    console.log(
      "[Reader Face] Subscription effect:",
      {
        faceGesturesRunning,
      },
    );

    if (!faceGesturesRunning) {
      return;
    }

    console.log(
      "[Reader Face] Subscribing to emitted gestures",
    );

    const unsubscribe =
      faceGestureService.subscribe(
        (event) => {
          console.log(
            "[Reader Face] EVENT:",
            event.type,
            event,
          );

          switch (event.type) {
            case "mouth-left":
              console.log(
                "[Reader Face] PREVIOUS PAGE",
              );

              turnPreviousPage();
              break;

            case "mouth-right":
              console.log(
                "[Reader Face] NEXT PAGE",
              );

              turnNextPage();
              break;
          }
        },
      );

    return () => {
      console.log(
        "[Reader Face] Unsubscribing",
      );

      unsubscribe();
    };
  }, [
    faceGesturesRunning,
    turnPreviousPage,
    turnNextPage,
  ]);

  // const toggleBookmark = useCallback(async () => {
  //   if (!musicId) return;

  //   if (bookmarked) {
  //     await removeBookmark(bookmarkId);
  //     setBookmarked(false);
  //   } else {
  //     await addBookmark(musicId, currentPage);
  //     setBookmarked(true);
  //   }

  //   await loadBookmarks();
  // }, [
  //   musicId,
  //   currentPage,
  //   bookmarked,
  //   loadBookmarks,
  // ]);

  const hideChrome = useCallback(() => {
    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
      chromeHideTimer.current = null;
    }

    setChromeVisible(false);
  }, []);

  const toggleChrome = useCallback(() => {
    setChromeVisible((visible) => {
      if (chromeHideTimer.current) {
        clearTimeout(chromeHideTimer.current);
        chromeHideTimer.current = null;
      }

      if (visible) {
        return false;
      }

      // if (settings.autoHideControls) {
      //   chromeHideTimer.current = setTimeout(() => {
      //     setChromeVisible(false);
      //     chromeHideTimer.current = null;
      //   }, 3500);
      // }

      if (effectiveSettings.autoHideControls) {
        chromeHideTimer.current = setTimeout(() => {
          setChromeVisible(false);
          chromeHideTimer.current = null;
        }, 3500);
      }

      return true;
    });
  }, [effectiveSettings.autoHideControls]);

  const handleTap = useCallback(
    (x: number) => {
      if (!effectiveSettings.tapZones) {
        toggleChrome();
        return;
      }

      const zoneRatio = getTapZoneRatio({
        isLandscape,
        isPerformanceMode: effectivePerformanceMode,
      });

      const action = resolveTapAction(
        x,
        width,
        zoneRatio,
        effectivePerformanceMode,
      );

      switch (action) {
        case "previous":
          turnPreviousPage();
          break;

        case "next":
          turnNextPage();
          break;

        case "toggleChrome":
          toggleChrome();
          break;

        case "none":
          break;
      }
    },
    [
      width,
      isLandscape,
      effectivePerformanceMode,
      effectiveSettings.tapZones,
      turnPreviousPage,
      turnNextPage,
      toggleChrome,
    ],
  );

  useEffect(() => {
    return () => {
      if (chromeHideTimer.current) {
        clearTimeout(chromeHideTimer.current);
      }
    };
  }, []);

  // const swipeDistanceThreshold = isLandscape ? 35 : 45;

  const SWIPE_DISTANCE_THRESHOLD =
    isLandscape ? 35 : 45;

  const SWIPE_VELOCITY_THRESHOLD = 400;

  const SWIPE_VERTICAL_TOLERANCE = 40;

  const swipeGesture = Gesture.Pan()
  .enabled(canUseReaderGestures && !annotationMode && effectiveSettings.swipeNavigation)
  .activeOffsetX([-10, 10])
  .failOffsetY([
    -SWIPE_VERTICAL_TOLERANCE,
    SWIPE_VERTICAL_TOLERANCE,
  ])
  .maxPointers(1)
  .onEnd((event) => {
    const movedFarEnough =
      Math.abs(event.translationX) >=
      SWIPE_DISTANCE_THRESHOLD;

    const movedFastEnough =
      Math.abs(event.velocityX) >=
      SWIPE_VELOCITY_THRESHOLD;

    if (!movedFarEnough && !movedFastEnough) {
      return;
    }

    const direction = movedFarEnough
      ? event.translationX
      : event.velocityX;

    if (direction < 0) {
      runOnJS(turnNextPage)();
    } else {
      runOnJS(turnPreviousPage)();
    }
  });

  const readerTap = useRef<ReturnType<typeof Gesture.Tap> | undefined>(undefined);
  const readerDoubleTap = useRef<ReturnType<typeof Gesture.Tap> | undefined>(undefined);
  const readerTaps = useMemo(() => [readerTap, readerDoubleTap], []);
  const tapGesture = Gesture.Tap().withRef(readerTap)
  .enabled(canUseReaderGestures && !annotationMode)
  .maxDuration(220)
  .maxDistance(6)
  .onEnd((event, success) => {
    if (!success) return;
    runOnJS(handleTap)(event.x);
  });

  const doubleTapGesture = Gesture.Tap().withRef(readerDoubleTap)
  .enabled(canUseReaderGestures && !annotationMode)
  .numberOfTaps(2)
  .maxDuration(300)
  .maxDistance(12)
  .enabled(effectivePerformanceMode)
  .onEnd((_event, success) => {
    if (success) {
      runOnJS(toggleChrome)();
    }
  });

  const readerGesture = Gesture.Exclusive(
    swipeGesture,
    doubleTapGesture,
    tapGesture,
  );

  const dropAnnotationSymbol = async (x: number, y: number, options: DrawingSettings) => {
    const spread = spreadIndexToVisiblePages(physicalPageToSpreadIndex(currentPage, paginationOptions), paginationOptions);
    const targets = await Promise.all(spread.pages.map((pageNumber) => new Promise<{
      pageNumber: number; left: number; top: number; width: number; height: number;
    } | null>((resolve) => {
      const view = annotationPageViews.current.get(pageNumber);
      if (!view) { resolve(null); return; }
      view.measureInWindow((left, top, width, height) => resolve({ pageNumber, left, top, width, height }));
    })));
    const target = targets.find((rect) => rect && rect.width > 0 && rect.height > 0 &&
      x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height);
    if (!target || !annotationsReady || !annotationPreferencesReady || annotationSavingRef.current) return;
    return () => {
      if (annotationSavingRef.current) return;
      activateAnnotationTool(options);
      placeAnnotationObject(target.pageNumber - 1, {
        x: (x - target.left) / target.width, y: (y - target.top) / target.height,
      }, undefined, undefined, options);
    };
  };

  const changeLayers = async (next: AnnotationLayer[], activeId: string, operation?: LayerOperation) => {
    if (!annotationsReady || annotationSavingRef.current) return;
    const updated = applyLayerOperation(annotations, operation, () => Date.now() + "-" + Math.random().toString(36).slice(2));
    if (annotationMode) {
      if (operation) setAnnotationState({ entries: [updated], index: 0 });
      setLayers(next); setActiveLayerId(activeId); setSelectedAnnotationId(undefined); setPendingLink(undefined); return;
    }
    annotationSavingRef.current = true; setAnnotationSaving(true);
    try {
      await saveAnnotations(musicId, updated, next);
      if (operation) setAnnotationState({ entries: [updated], index: 0 });
      setLayers(next); setActiveLayerId(activeId); setSelectedAnnotationId(undefined); setPendingLink(undefined);
    } catch (error) { Alert.alert("Unable to save layers", String(error)); }
    finally { annotationSavingRef.current = false; setAnnotationSaving(false); }
  };

  const clearScoreMarkings = async (pageIndex?: number) => {
    if (!annotationsReady || annotationSavingRef.current) throw new Error("Annotations are not ready.");
    const updated = clearAnnotations(annotations, layers, pageIndex);
    if (updated === annotations) return;
    if (annotationMode) {
      commitAnnotations(current => clearAnnotations(current, layers, pageIndex));
      setSelectedAnnotationId(undefined); setPendingLink(undefined);
      return;
    }
    annotationSavingRef.current = true; setAnnotationSaving(true);
    try {
      await saveAnnotations(musicId, updated, layers);
      setAnnotationState({entries:[updated],index:0});
      setSelectedAnnotationId(undefined); setPendingLink(undefined);
    } finally { annotationSavingRef.current = false; setAnnotationSaving(false); }
  };
  const annotationsMenuProps: ReaderAnnotationsMenuProps = {
    currentAnnotationPage: currentPage,
    clearPageCount: annotations.length - clearAnnotations(annotations,layers,currentPage-1).length,
    clearScoreCount: annotations.length - clearAnnotations(annotations,layers).length,
    onClearAnnotations: clearScoreMarkings,
    layers, activeLayerId,
    onChangeLayers: changeLayers,
    layerCounts: Object.fromEntries(layers.map(layer => [layer.id, annotations.filter(item => annotationLayerId(item) === layer.id).length])),
    settings: drawingSettings,
    disabled: !annotationsReady || !annotationPreferencesReady || annotationSaving,
    onOpen: handleReaderMenuOpen,
    onClose: handleReaderMenuClose,
    onChange: changeDrawingSettings,
    onActivate: activateAnnotationTool,
    visible: annotationsVisible,
    onToggleVisibility: () => setAnnotationsVisible((visible) => !visible),
    rememberedSettings: annotationPreferences.tools,
    colorPresets: annotationPreferences.customColors,
    recentSymbols: annotationPreferences.recentSymbols,
    favoriteSymbols: annotationPreferences.favoriteSymbols,
    onToggleFavorite: (glyph) => {
      const previous = preferencesRef.current;
      updateAnnotationPreferences({ ...previous, favoriteSymbols: previous.favoriteSymbols.includes(glyph)
        ? previous.favoriteSymbols.filter((item) => item !== glyph) : [...previous.favoriteSymbols, glyph] });
    },
    onDropSymbol: dropAnnotationSymbol,
    links: visibleAnnotations.filter((item): item is LinkAnnotation => item.type === "link" && annotationLayerId(item) === editableLayerId),
    onChooseLink: (link) => {
      activateAnnotationTool({ ...drawingSettings, ...annotationPreferences.tools.link, tool: "link" });
      goToPage(link.pageIndex + 1, { showChrome: false });
      setSelectedAnnotationId(link.id);
    },
  };

  const renderThumbnailViewport = useCallback(
    async (
      visiblePages: number[],
      requestId: number,
    ) => {
      if (visiblePages.length === 0) return;

      const uniqueVisiblePages = [
        ...new Set(visiblePages),
      ].sort((a, b) => a - b);

      const firstVisible = uniqueVisiblePages[0];
      const lastVisible =
        uniqueVisiblePages[uniqueVisiblePages.length - 1];

      // Only a small prefetch margin around what the user
      // can actually see.
      const start = Math.max(1, firstVisible - 2);
      const end = Math.min(totalPages, lastVisible + 2);

      const visibleSet = new Set(uniqueVisiblePages);

      const nearbyPages: number[] = [];

      for (let page = start; page <= end; page++) {
        if (!visibleSet.has(page)) {
          nearbyPages.push(page);
        }
      }

      // Visible thumbnails always come first.
      const pagesToRender = [
        ...uniqueVisiblePages,
        ...nearbyPages,
      ];

      for (const page of pagesToRender) {
        // User scrolled somewhere else or closed the overlay.
        if (
          requestId !==
          thumbnailViewportRequestRef.current
        ) {
          return;
        }

        // IMPORTANT:
        // Await one thumbnail at a time.
        //
        // Do not flood the native-module queue.
        await renderThumbnail(page);
      }
    },
    [
      totalPages,
      renderThumbnail,
    ],
  );

  const handleThumbnailViewableItemsChanged =
    useCallback(
      ({
        viewableItems,
      }: {
        viewableItems: Array<{ item: number }>;
      }) => {
        const visiblePages = viewableItems
          .map(({ item }) => item)
          .filter(
            (page): page is number =>
              typeof page === "number",
          );

        if (visiblePages.length === 0) {
          return;
        }

        const requestId =
          ++thumbnailViewportRequestRef.current;

        void renderThumbnailViewport(
          visiblePages,
          requestId,
        );
      },
      [renderThumbnailViewport],
  );

  const bookmarkedPages = useMemo(
    () =>
      new Set(
        bookmarks.map(
          bookmark => bookmark.page_number
        )
      ),
    [bookmarks],
  );

  const bookmarked =
    bookmarkedPages.has(currentPage);

  const browserThumbnailImages = useMemo(() => {
    const images: Record<number, string> = {};

    Object.entries(pageImages).forEach(
      ([page, image]) => {
        if (image?.uri) {
          images[Number(page)] = image.uri;
        }
      }
    );

    return {
      ...images,
      ...thumbnailImages,
    };
  }, [
    pageImages,
    thumbnailImages,
  ]);

  const handleBrowserVisiblePages = useCallback(
    (visiblePages: number[]) => {
      if (visiblePages.length === 0) {
        return;
      }

      const requestId =
        ++thumbnailViewportRequestRef.current;

      void renderThumbnailViewport(
        visiblePages,
        requestId
      );
    },
    [renderThumbnailViewport]
  );

  const handleThumbnailPress = useCallback(
    (pageNumber: number) => {
      goToPage(pageNumber);
      setJumpOverlayVisible(false);
      showChromeTemporarily();
    },
    [
      goToPage,
      showChromeTemporarily,
    ],
  );


const scoreSwitchingRef = useRef(false);

const handleOpenLibraryScore = async (
  item: MusicItemWithAllData
) => {
  if (!item.id || !item.uri) {
    return;
  }

  if (item.id === musicId) {
    return;
  }

  if (
    annotationMode ||
    annotationSavingRef.current ||
    scoreSwitchingRef.current
  ) {
    return;
  }

  scoreSwitchingRef.current = true;

  try {
    // Preserve progress if leaving a setlist.
    await saveCurrentSetlistProgress();

    if (effectiveSettings.resumeLastPage) {
      await AsyncStorage.setItem(
        `pdf:lastPage:${uri}`,
        currentPage.toString()
      );
    }

    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
      chromeHideTimer.current = null;
    }

    setChromeVisible(false);

    navigation.replace("Reader", {
      uri: item.uri,
      musicId: item.id,
      origin: "library",
      sessionOverrides: getSessionOverrides(),
    });
  } catch (error) {
    console.error(
      "Failed to switch score:",
      error
    );

    Alert.alert(
      "Unable to open score",
      "The selected score could not be opened."
    );

    showChromeTemporarily();
  } finally {
    scoreSwitchingRef.current = false;
  }
};


const handleOpenSetlistEntry = async ({
  setlist,
  entries,
  index,
}: SetlistSelection) => {
  const entry = entries[index];

  if (!entry?.music?.uri) {
    return;
  }

  const currentEntry =
    context?.entries?.[
      context.currentIndex - 1
    ];

  const isCurrentEntry =
    context?.setlistId === setlist.id &&
    currentEntry?.id === entry.id;

  if (isCurrentEntry) {
    return;
  }

  if (
    annotationMode ||
    annotationSavingRef.current ||
    scoreSwitchingRef.current
  ) {
    return;
  }

  scoreSwitchingRef.current = true;

  try {
    await saveCurrentSetlistProgress();

    if (effectiveSettings.resumeLastPage) {
      await AsyncStorage.setItem(
        `pdf:lastPage:${uri}`,
        currentPage.toString()
      );
    }

    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
      chromeHideTimer.current = null;
    }

    setChromeVisible(false);

    navigation.replace("Reader", {
      uri: entry.music.uri,
      musicId: entry.music_id,

      startPage: entry.start_page ?? 1,

      origin: "setlist",

      sessionOverrides: getSessionOverrides(),

      context: {
        setlistId: setlist.id,
        setlistName: setlist.name,

        setlistDescription:
          setlist.description ?? undefined,

        currentIndex: index + 1,
        totalItems: entries.length,

        entries: entries.map(
          ({ music, ...entry }) => entry
        ),
      },
    });
  } catch (error) {
    console.error(
      "Failed to open setlist entry:",
      error
    );

    Alert.alert(
      "Unable to open score",
      "The selected setlist entry could not be opened."
    );

    showChromeTemporarily();
  } finally {
    scoreSwitchingRef.current = false;
  }
};

const handleToggleFavourite = async () => {
  if (
    musicId == null ||
    !favouriteReady ||
    favouriteBusyRef.current
  ) {
    return;
  }

  favouriteBusyRef.current = true;
    setFavouriteBusy(true);

    try {
      const value = await toggleMusicFavourite(
        musicId
      );

      setFavouriteState({
        musicId,
        value,
      });
    } catch (error) {
      console.error(
        "Failed to update favourite status:",
        error
      );

      Alert.alert(
        "Favourites",
        "Unable to update favourite status."
      );
    } finally {
      favouriteBusyRef.current = false;
      setFavouriteBusy(false);
    }
  };


const handleMusicUtilityAction = (action: MusicUtilityAction) => {
  setAudioMode(action === "audio-playback" ? "playback" : action === "audio-recording" ? "recording" : null);
  if(action === "audio-playback" || action === "audio-recording"){setMetronomeOpen(false);setPitchOpen(false);setKeyboardOpen(false);}
  if (action === "metronome") { setPitchOpen(false); setKeyboardOpen(false); setMetronomeOpen(true); }
  if (action === "pitch-tuner") { setMetronomeOpen(false); setKeyboardOpen(false); setPitchOpen(true); }
  if (action === "keyboard") { setMetronomeOpen(false); setPitchOpen(false); setKeyboardOpen(true); }
};

const handleReaderToolAction = (
  action: ReaderToolAction
) => {
  switch (action) {
    case "jump":
      handleOpenJump();
      break;

    case "score-settings":
      navigation.navigate("MusicSettings", {
        musicId,
        setlistId: context?.setlistId,
      });
      break;

    case "setlist-settings":
      if (context?.setlistId) {
        navigation.navigate("SetlistSettings", {
          setlistId: context.setlistId,
        });
      }
      break;

    case "global-settings":
      navigation.navigate("Settings");
      break;

    case "favorite":
      void handleToggleFavourite();
      break;

  }
};


const handleSelectBookmark = (
  bookmark: Bookmark
) => {
  if (
    bookmark.page_number < minimumPage ||
    bookmark.page_number > maximumPage
  ) {
    return;
  }

  goToPage(bookmark.page_number);

  showChromeTemporarily();
};

const handleAddBookmark = async (
  page: number,
  label: string
) => {
  await addBookmark(
    musicId,
    page,
    label
  );

  await loadBookmarks();
};

const handleRenameBookmark = async (
  bookmarkId: number,
  label: string
) => {
  await updateBookmarkLabel(
    bookmarkId,
    label
  );

  await loadBookmarks();
};

const handleDeleteBookmark = async (
  bookmarkId: number
) => {
  await removeBookmark(bookmarkId);

  await loadBookmarks();
};


  useEffect(() => {
    if (!isFocused || effectivePerformanceMode || annotationMode) {
      setGuideStep(null);
      return;
    }
    let active = true;
    void AsyncStorage.getItem(context ? "ariascore.readerGuide.setlist.v1" : "ariascore.readerGuide.v2").then(seen => {
      if (active && !seen) setGuideStep(0);
    }).catch(console.warn);
    return () => { active = false; };
  }, [isFocused, effectivePerformanceMode, annotationMode, context]);
  useEffect(() => {
    if (guideStep === null) return;
    setChromeVisible(true);
    if (chromeHideTimer.current) {
      clearTimeout(chromeHideTimer.current);
      chromeHideTimer.current = null;
    }
  }, [guideStep]);
  const finishGuide = () => {
    setGuideStep(null);
    void AsyncStorage.setItem(context ? "ariascore.readerGuide.setlist.v1" : "ariascore.readerGuide.v2","1").catch(console.warn);
    showChromeTemporarily();
  };
  const guideActive = guideStep !== null && isFocused && !effectivePerformanceMode && !annotationMode;
  // console.log("thumbnailPages:", thumbnailPages.length, "totalPages:", totalPages);

  return (
    <View ref={guideRoot} collapsable={false} onLayout={event=>{const {width,height}=event.nativeEvent.layout;setReaderSize(old=>old.width===width&&old.height===height?old:{width,height});}} style={{ flex: 1, backgroundColor: "white", overflow:"hidden" }}>
      {immersivePerformanceMode && (
        <>
          <NavigationBar hidden />
          <StatusBar hidden />
        </>
      )}
      
      {(
        annotationMode
          ? annotationChromeVisible
          : (chromeVisible || guideActive)
      ) && (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            top: scoreUsesSafeArea ? -insets.top : 0,
            bottom: scoreUsesSafeArea ? -insets.bottom : 0,
            left: scoreUsesSafeArea ? -insets.left : 0,
            right: scoreUsesSafeArea ? -insets.right : 0,
            zIndex: annotationMode ? 1400 : 1300,
          }}
        >
          {!annotationMode && <ReaderTopBar
            guideTarget={!guideActive ? undefined : guideSteps[guideStep].region}
            onGuideLayout={(x,y,width,height)=>{const step=guideStep;if(step===null)return;guideRoot.current?.measureInWindow((rx,ry)=>{const next={x:x-rx,y:y-ry,width,height,step};setGuideRect(old=>old&&old.x===next.x&&old.y===next.y&&old.width===width&&old.height===height&&old.step===step?old:next);});}}

            onBack={handleReaderBack}
          
            libraryMenu={
              <ReaderLibraryMenu
                currentMusicId={musicId}

                disabled={
                  annotationMode ||
                  annotationSaving
                }

                onOpen={handleReaderMenuOpen}
                onClose={handleReaderMenuClose}

                onSelectScore={handleOpenLibraryScore}
              />
            }

            setlistMenu={
              <ReaderSetlistMenu
                context={context}

                currentMusicId={musicId}
                currentScoreTitle={score.title}


                disabled={
                  annotationMode ||
                  annotationSaving
                }

                onOpen={handleReaderMenuOpen}
                onClose={handleReaderMenuClose}

                onSelectEntry={
                  handleOpenSetlistEntry
                }

                onManageSetlists={() => {
                  setManageSetlistsVisible(true);
                }}

                currentPage={currentPage}
                totalPages={totalPages}

                onSetlistChanged={onSetlistChanged}
              />
            }
          
            bookmarksMenu={
              <ReaderBookmarksMenu

                currentPage={currentPage}
                minimumPage={minimumPage}
                maximumPage={maximumPage}

                bookmarks={bookmarks}

                disabled={
                  annotationMode ||
                  annotationSaving
                }

                onOpen={handleReaderMenuOpen}
                onClose={handleReaderMenuClose}

                onSelectBookmark={
                  handleSelectBookmark
                }

                onAddBookmark={
                  handleAddBookmark
                }

                onRenameBookmark={
                  handleRenameBookmark
                }

                onDeleteBookmark={
                  handleDeleteBookmark
                }
              />
            }
          
            scoreInfoMenu={
              <ReaderScoreInfo
                score={score}
                context={context}

                totalPages={totalPages}

                thumbnailUri={
                  thumbnailImages[1] ??
                  pageImages[1]?.uri
                }


                disabled={
                  annotationMode ||
                  annotationSaving
                }

                onOpen={handleReaderMenuOpen}
                onClose={handleReaderMenuClose}

                onEditMetadata={
                  handleEditScoreMetadata
                }
              />
            }

            musicUtilitiesMenu={
              <ReaderMusicUtilitiesMenu
                onSelectAction={handleMusicUtilityAction}

                disabled={
                  annotationMode ||
                  annotationSaving
                }

                onOpen={handleReaderMenuOpen}
                onClose={handleReaderMenuClose}
              />
            }

            performanceMenu={
              <ReaderPerformanceMenu
                context={context}

                scoreTitle={score.title}

                performanceMode={
                  effectivePerformanceMode
                }

                handsFreeGestures={
                  effectiveFacialGestures
                }

                handsFreeAvailable={
                  HANDS_FREE_GESTURES_AVAILABLE
                }

                keepScreenAwake={
                  effectiveKeepScreenAwake
                }

                disabled={
                  annotationMode ||
                  annotationSaving
                }

                onTogglePerformanceMode={
                  handleTogglePerformanceMode
                }

                onChangeHandsFreeGestures={
                  handleChangeHandsFreeGestures
                }

                onChangeKeepScreenAwake={
                  handleChangeKeepScreenAwake
                }

                onOpen={
                  handleReaderMenuOpen
                }

                onClose={
                  handleReaderMenuClose
                }
              />
            }

            annotationsMenu={<ReaderAnnotationsMenu {...annotationsMenuProps} />}
          
            toolsMenu={
              <ReaderToolsMenu

                currentPage={currentPage}
                totalPages={totalPages}
                minimumPage={minimumPage}
                maximumPage={maximumPage}

                hasSetlist={Boolean(context?.setlistId)}

                disabled={
                  annotationMode ||
                  annotationSaving
                }

                onOpen={handleReaderMenuOpen}
                onClose={handleReaderMenuClose}

                scoreUri={uri}
                scoreTitle={score.title}
                scoreAttribution={attribution ?? undefined}
                scoreThumbnail={thumbnailImages[currentPage] ?? pageImages[currentPage]?.uri}
                requestScoreThumbnail={() => void renderThumbnail(currentPage)}
                scoreAnnotations={visibleAnnotations}
                scoreMusicId={musicId}
                onSelectAction={handleReaderToolAction}
                onSelectMusicUtility={handleMusicUtilityAction}

                onJumpToPage={(page) => {
                  goToPage(page);
                  showChromeTemporarily();
                }}

                displayMode={displayMode}
                coverOffset={coverOffset}
                orientationLock={orientationLock}

                onDisplayModeChange={applyDisplayMode}
                onCoverOffsetChange={applyCoverOffset}
                onOrientationChange={applyOrientationLock}

                isFavourite={isFavourite}

                favouriteBusy={
                  favouriteBusy || !favouriteReady
                }
              />
            }
          />}
          {annotationMode && (
            <View
              style={{
                paddingTop: insets.top + 6,
                paddingLeft: scoreUsesSafeArea ? insets.left : 0,
                paddingRight: scoreUsesSafeArea ? insets.right : 0,
                zIndex: 1400,
                backgroundColor: colors.readerChrome,
              }}
            >
              <View pointerEvents={annotationSaving ? "none" : "auto"}>
                <AnnotationToolbar
                  tool={drawingSettings.tool}
                  toolMenu={<ReaderAnnotationsMenu {...annotationsMenuProps} editing />}
                  layersMenu={<ReaderAnnotationsMenu {...annotationsMenuProps} editing layersOnly />}
                  selectedToolMenu={selectedAnnotation && <ReaderAnnotationsMenu
                    {...annotationsMenuProps} editing selected={selectedAnnotation} onUpdateSelected={updateSelectedAnnotation}
                  />}
                  onUndo={handleUndoAnnotation}
                  onRedo={handleRedoAnnotation}
                  onDone={commitAnnotationSession}
                  canUndo={annotationState.index > 0}
                  canRedo={
                    annotationState.index <
                    annotationState.entries.length - 1
                  }

                  onCancel={cancelAnnotationSession}
                  selected={selectedAnnotation}
                  onDeleteSelected={() => {
                    if (selectedAnnotation) handleEraseStrokes([selectedAnnotation.id]);
                    setSelectedAnnotationId(undefined);
                  }}
                  pendingLink={!!pendingLink}
                  onFinishPageLink={() => finishLink(currentPage - 1)}
                  onCancelLink={() => setPendingLink(undefined)}
                  page={currentPage}
                  totalPages={totalPages}
                />
                {pendingLink && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={!pendingLink.targetPosition || annotationSaving}
                    onPress={() => {
                      if (pendingLink.targetPosition) {
                        finishLink(pendingLink.targetPageIndex, pendingLink.targetPosition);
                      }
                    }}
                    style={{ alignSelf: "center", paddingVertical: 8, paddingHorizontal: 12 }}
                  >
                    <Text style={{ color: pendingLink.targetPosition ? colors.accent : colors.text }}>
                      {pendingLink.targetPosition
                        ? `Confirm destination · Page ${pendingLink.targetPageIndex + 1}`
                        : "Tap the score to place the destination"}
                    </Text>
                  </Pressable>
                )}
              </View>

              {annotationSaving && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    paddingVertical: 5,
                  }}
                >
                  <ActivityIndicator
                    size="small"
                    color={colors.accent}
                  />
                  <Text style={{ marginLeft: 8, color: colors.text }}>
                    Saving annotations…
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      )}


      {/* <GestureDetector gesture={gesture}> */}
        {isCurrentDocumentReady ? (
          <View style={{flex: dockViewport?0:1,height:dockViewport?.height,backgroundColor:"white",overflow:"hidden"}}>
          <GestureDetector gesture={readerGesture}>
            <PagerView
              // key={`${effectiveDisplayMode}-${coverOffset ? "cover" : "no-cover"}`}
              ref={pagerRef}
              style={{ flex: 1, backgroundColor:"white" }}
              initialPage={initialPagerIndex}
              offscreenPageLimit={2}
              scrollEnabled={false}
              onPageSelected={(event) => {
                const spread = spreadIndexToVisiblePages(
                event.nativeEvent.position,
                paginationOptions,
              );

              const logicalPages = spread.pages.filter(
                page =>
                  page >= minimumPage &&
                  page <= maximumPage
              );

              if (logicalPages.length === 0) {
                return;
              }

              const pendingAnchor =
                pendingAnchorPageRef.current;

              const selectedPhysicalPage =
                pendingAnchor !== null &&
                logicalPages.includes(pendingAnchor)
                  ? pendingAnchor
                  : logicalPages[0];

                pendingAnchorPageRef.current = null;

                // console.log("Reader persist", {
                //   pagerPosition: event.nativeEvent.position,
                //   physicalPage: selectedPhysicalPage,
                //   visiblePages: spread.pages,
                //   pendingAnchor,
                //   displayMode: effectiveDisplayMode,
                // });

                if (selectedPhysicalPage !== currentPage) {
                  setCurrentPage(selectedPhysicalPage);
                  if (linkTarget && !logicalPages.includes(linkTarget.pageIndex + 1)) {
                    setLinkTarget(undefined);
                  }
                }

                if (effectiveSettings.resumeLastPage) {
                  AsyncStorage.setItem(
                    `pdf:lastPage:${uri}`,
                    selectedPhysicalPage.toString(),
                  );
                }

                logicalPages.forEach((page) => {
                  void renderPage(page, true);
                });
                // renderBufferAround(selectedPhysicalPage);
              }}
            >
              {Array.from(
                {
                  length:
                    pagerPageCount,
                },
                (_, index) => {
                  const spread =
                    spreadIndexToVisiblePages(
                      index,
                      paginationOptions
                    );

                  if (spread.pages.length === 0) {
                    return null;
                  }

                  const [physicalLeftPage, physicalRightPage] =
                    spread.pages;

                  const leftPage =
                    physicalLeftPage != null &&
                    physicalLeftPage >= minimumPage &&
                    physicalLeftPage <= maximumPage
                      ? physicalLeftPage
                      : undefined;

                  const rightPage =
                    physicalRightPage != null &&
                    physicalRightPage >= minimumPage &&
                    physicalRightPage <= maximumPage
                      ? physicalRightPage
                      : undefined;

                  if (
                    leftPage === undefined &&
                    rightPage === undefined
                  ) {
                    return (
                      <View
                        key={`spread-${index}`}
                        style={{
                          flex: 1,
                          backgroundColor: "white",
                        }}
                      />
                    );
                  }

                  const isSinglePage =
                    effectiveDisplayMode === "single";

                  const isCoverSpread =
                    !isSinglePage &&
                    coverOffset &&
                    index === 0 &&
                    spread.pages.length === 1;

                  // Build common page properties.

                  const buildPageProps = (
                    pageNumber?: number
                  ): ScoreViewportPage | undefined => {
                    if (pageNumber === undefined) {
                      return undefined;
                    }

                    return {
                      image: pageImages[pageNumber],

                      pageNumber,

                      annotationMode:
                        annotationMode &&
                        annotationsReady,

                      strokes:
                        annotationsVisible
                          ? getPageStrokes(pageNumber - 1)
                          : EMPTY_PAGE_STROKES,

                      drawingSettings,
                      editableLayerId,
                      layerPaintOrder,

                      selectedId:
                        selectedAnnotationId,

                      pendingLink,

                      onSelectObject:
                        setSelectedAnnotationId,

                      onPlaceObject:
                        placeAnnotationObject,

                      onFollowLink:
                        followAnnotationLink,

                      registerAnnotationPage,

                      readerTaps,

                      annotationTarget:
                        linkTarget?.pageIndex ===
                        pageNumber - 1
                          ? linkTarget
                          : undefined,

                      linkDestinations:
                        linkDestinationsByPage.get(
                          pageNumber - 1
                        ),

                      onAddStroke:
                        handleAddStroke,

                      onEraseStrokes:
                        handleEraseStrokes,

                      annotationSaving,
                    };
                  };

                  // Determine the physical page slots.

                  const centrePage =
                    isSinglePage
                      ? leftPage ?? rightPage
                      : undefined;

                  const spreadLeftPage =
                    isSinglePage || isCoverSpread
                      ? undefined
                      : leftPage;

                  const spreadRightPage =
                    isSinglePage
                      ? undefined
                      : isCoverSpread
                        ? leftPage
                        : rightPage;

                  // Reset zoom when the displayed
                  // page arrangement changes.

                  const viewportKey =
                    `${uri}:${effectiveDisplayMode}:${index}:` +
                    `${spreadLeftPage ?? "blank"}:` +
                    `${centrePage ?? "blank"}:` +
                    `${spreadRightPage ?? "blank"}`;

                  return (
                    <View
                      key={`spread-${index}`}

                      collapsable={false}

                      style={{
                        flex: 1,
                        backgroundColor: "white",
                      }}
                    >
                      <RenderedScoreViewport
                        dockViewport={dockViewport}
                        pulseOpacity={spread.pages.includes(currentPage) ? pulseOpacity : undefined}
                        left={
                          buildPageProps(
                            spreadLeftPage
                          )
                        }

                        centre={
                          buildPageProps(
                            centrePage
                          )
                        }

                        right={
                          buildPageProps(
                            spreadRightPage
                          )
                        }

                        resetKey={viewportKey}

                        annotationMode={
                          annotationMode &&
                          annotationsReady
                        }

                        drawingSettings={
                          drawingSettings
                        }

                        placingLinkDestination={
                          !!pendingLink
                        }
                      />
                    </View>
                  );

                }
              )}
            </PagerView>
          </GestureDetector>
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.accent} />
            <Text style={{ color: colors.accent }}>
              Opening score…
            </Text>
          </View>
        )}
      {/* </GestureDetector> */}
      
      
      {/* {annotationMode && <View style={{
        position: "absolute",

        bottom: scoreUsesSafeArea
          ? -insets.bottom
          : 0,

        left: scoreUsesSafeArea
          ? -insets.left
          : 0,

        right: scoreUsesSafeArea
          ? -insets.right
          : 0,

        zIndex: 1400,

        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",

        minHeight:
          64 + insets.bottom +
          (scoreUsesSafeArea ? insets.bottom : 0),

        paddingTop: 4,

        paddingBottom:
          8 + insets.bottom +
          (scoreUsesSafeArea ? insets.bottom : 0),

        paddingLeft:
          16 + (scoreUsesSafeArea ? insets.left : 0),

        paddingRight:
          16 + (scoreUsesSafeArea ? insets.right : 0),

        backgroundColor: colors.readerChrome,

        borderTopWidth: 1,
        borderTopColor: colors.separator,
      }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous page" disabled={currentPage <= minimumPage || annotationSaving}
          onPress={() => goToPage(currentPage - 1, { showChrome: false })}
          style={{ padding: 10, opacity: currentPage <= minimumPage ? 0.35 : 1 }}>
          <Ionicons name="chevron-back" size={22} color={colors.accent} />
        </Pressable>
        <Text style={{ color: colors.secondaryText }}>{currentPage} / {totalPages}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next page" disabled={currentPage >= maximumPage || annotationSaving}
          onPress={() => goToPage(currentPage + 1, { showChrome: false })}
          style={{ padding: 10, opacity: currentPage >= maximumPage ? 0.35 : 1 }}>
          <Ionicons name="chevron-forward" size={22} color={colors.accent} />
        </Pressable>
      </View>} */}

      {(
        annotationMode
          ? annotationChromeVisible
          : chromeVisible
      ) && (
        <ReaderBottomBar
          bottomOffset={dockHeight}
          key={`${uri}:${minimumPage}:${maximumPage}`}

          currentPage={currentPage}
          totalPages={totalPages}

          minimumPage={minimumPage}
          maximumPage={maximumPage}

          thumbnails={sliderThumbnailImages}
          bookmarks={bookmarks}

          onRequestThumbnail={renderThumbnail}

          onPageChange={(page) => {
            goToPage(page, {
              showChrome: false,
            });
          }}

          onInteractionStart={handleSliderInteractionStart}
          onInteractionEnd={handleSliderInteractionEnd}
        />
      )}



      {jumpOverlayVisible && (
        <ReaderPageBrowser

          currentPage={currentPage}
          totalPages={totalPages}

          minimumPage={minimumPage}
          maximumPage={maximumPage}

          thumbnailImages={
            browserThumbnailImages
          }

          bookmarkedPages={
            bookmarkedPages
          }

          onClose={
            handleClosePageBrowser
          }

          onSelectPage={
            handleThumbnailPress
          }

          onVisiblePagesChanged={
            handleBrowserVisiblePages
          }
        />
      )}

      {toastVisible && toastMessage && toastMessage.length > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: toastBottom,
            zIndex: 1500,
            elevation: 1500,
            alignItems: "center",
            paddingHorizontal: 20,
          }}
        >
          <View
            style={{
              maxWidth: "90%",
              backgroundColor: colors.toastBackground,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 20,
            }}
          >
            <Text
              style={{
                color: colors.toastText,
                fontSize: 14,
                textAlign: "center",
              }}
            >
              {toastMessage}
            </Text>
          </View>
        </View>
      )}

      <FaceGestureCamera
        enabled={
          faceGesturesRunning
        }
        exposure={1}
        onFaceDetectedChange={(
          detected,
        ) => {
          console.log(
            "[Reader Face] Face detected:",
            detected,
          );
        }}
        onError={(
          error,
        ) => {
          console.error(
            "[Reader Face] Camera error:",
            error,
          );
        }}
      />


      <ManageSetlistsModal
        visible={manageSetlistsVisible}
        musicId={musicId}
        onClose={() => {
          setManageSetlistsVisible(false);
          showChromeTemporarily();
        }}
        onSaved={() => {
          setManageSetlistsVisible(false);
          showChromeTemporarily();
        }}
      />

      
      {annotationMode && (
        <AnnotationChromeToggle
          visible={annotationChromeVisible}

          onToggle={() =>
            setAnnotationChromeVisible(
              previous => !previous
            )
          }

          activeTool={drawingSettings.tool}

          canUndo={
            annotationState.index > 0
          }

          canRedo={
            annotationState.index <
            annotationState.entries.length - 1
          }

          onUndo={handleUndoAnnotation}

          onRedo={handleRedoAnnotation}

          onSelectTool={tool => {
            activateAnnotationTool({
              ...drawingSettings,

              ...preferencesRef.current.tools[tool],

              tool,
            });
          }}

          onMoreTools={() => {
            setAnnotationChromeVisible(true);
          }}
        />
      )}


      {/* {canUseReaderGestures && !annotationMode && ( // DEPRECATED
        <GestureDetector gesture={readerGesture}>
          <View
            collapsable={false}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              zIndex: 900,
              // backgroundColor: 'rgba(255, 153, 0, 0.12)',
            }}
          />
        </GestureDetector>
      )} */}

      {/* {annotationMode && (
        <AnnotationCanvas
          pageIndex={pageIndex}
          width={width}
          height={height}
          strokes={pageStrokes}
          settings={drawingSettings}
          onAddStroke={handleAddStroke}
          onEraseStrokes={handleEraseStrokes}
        />
      )} */}
      <MetronomePanel pulseOpacity={pulseOpacity} visible={metronomeOpen} focused={isFocused&&!audioMode} onOpen={() => { setAudioMode(null);setPitchOpen(false); setKeyboardOpen(false); setMetronomeOpen(true); }} onClose={() => setMetronomeOpen(false)} />
      {audioMode&&<ScoreAudioPanel key={musicId} musicId={musicId} mode={audioMode} focused={isFocused} onClose={()=>setAudioMode(null)}/>}
      <PitchKeyboardPanel visible={pitchOpen||showKeyboardDock} mode={showKeyboardDock?"keyboard":"pitch"} focused={isFocused&&(showKeyboardDock?keyboardOpen:pitchOpen)} dockHeight={dockHeight} dockInteractive={keyboardOpen} dockAnchored={keyboardOpen&&dockSettled} initialKeyboardPreferences={initialKeyboardDock?.preferences} onKeyboardPreferences={captureKeyboardPreferences} onDockHeight={handleDockHeight} onClose={()=>{setPitchOpen(false);setKeyboardOpen(false);}} />
      {guideActive && guideStep !== null && (
        <View accessibilityViewIsModal style={{position:"absolute",top:0,bottom:0,left:0,right:0,zIndex:3000,elevation:30,backgroundColor:"rgba(0,0,0,0.35)"}}>
          {guideSteps[guideStep].region === "edges" ? ["left","right"].map(side=><View key={side} pointerEvents="none" style={{position:"absolute",top:"18%",bottom:"18%",width:"15%",left:side==="left"?4:undefined,right:side==="right"?4:undefined,borderWidth:3,borderColor:colors.accent,borderRadius:12,backgroundColor:"rgba(100,150,255,0.15)"}}/>) :
          guideSteps[guideStep].region === "centre" ? <View pointerEvents="none" style={{position:"absolute",borderWidth:3,borderColor:colors.accent,borderRadius:10,top:"30%",height:"28%",left:"30%",width:"40%"}}/> :
          guideRect?.step === guideStep ? <View pointerEvents="none" style={{position:"absolute",borderWidth:3,borderColor:colors.accent,borderRadius:8,left:guideRect.x,top:guideRect.y,width:guideRect.width,height:guideRect.height}}/> : null}
          <View style={{position:"absolute",bottom:24,left:16,right:16,maxWidth:440,alignSelf:"center",padding:18,borderRadius:16,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,gap:12}}>
            <Text style={{color:colors.accent,fontWeight:"600"}}>Reader tour · {guideStep+1} of {guideSteps.length}</Text>
            <Text accessibilityRole="header" style={{color:colors.text,fontSize:21,fontWeight:"700"}}>{guideSteps[guideStep].title}</Text>
            <Text style={{color:colors.secondaryText,fontSize:16,lineHeight:23}}>{guideSteps[guideStep].body}</Text>
            <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
              <TouchableOpacity accessibilityRole="button" onPress={finishGuide} style={{padding:12}}><Text style={{color:colors.accent}}>Skip tour</Text></TouchableOpacity>
              {guideStep>0 && <TouchableOpacity accessibilityRole="button" onPress={()=>setGuideStep(guideStep-1)} style={{padding:12}}><Text style={{color:colors.accent}}>Back</Text></TouchableOpacity>}
              <TouchableOpacity accessibilityRole="button" onPress={()=>guideStep===guideSteps.length-1?finishGuide():setGuideStep(guideStep+1)} style={{padding:12,borderRadius:10,backgroundColor:colors.accent}}><Text style={{color:colors.onAccent,fontWeight:"600"}}>{guideStep===guideSteps.length-1?"Done":"Next"}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

export default BufferedPDFViewer;

