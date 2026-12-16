import type { ViewInstance } from "react-native";

import React, {
  useEffect,
  useRef,
  useState,
} from "react";

import { Ionicons } from "@expo/vector-icons";

import {
  BackHandler,
  Keyboard,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  Menu,
  MenuOptions,
  MenuTrigger,
  renderers,
} from "react-native-popup-menu";

import {
  useFonts,
} from "expo-font";

import {
  useAppTheme,
} from "../../utils/theme/useAppTheme";

import {
  annotationColorSwatches,
  defaultToolSettings,
  type ToolSettings,
} from "../../src/services/annotations/annotationPreferences";

import {
  symbolsById,
} from "../../src/services/annotations/symbols";

import type {
  AnnotationObject,
  AnnotationLayer,
  DrawingSettings,
  AnnotationTool,
  LinkAnnotation,
} from "../../src/services/annotations/types";

import {
  getAnnotationTool,
} from "./annotations/constants";

import AnnotationToolTrigger
  from "./annotations/AnnotationToolTrigger";

import AnnotationMenuHeader
  from "./annotations/AnnotationMenuHeader";

import AnnotationToolList
  from "./annotations/AnnotationToolList";

import DrawingSettingsMenu
  from "./annotations/DrawingSettingsMenu";

import SymbolSettingsMenu
  from "./annotations/SymbolSettingsMenu";

import TextSettingsMenu
  from "./annotations/TextSettingsMenu";

import LinkSettingsMenu
  from "./annotations/LinkSettingsMenu";

import LinkManagementMenu
  from "./annotations/LinkManagementMenu";

import type {
  SymbolDragPreview,
} from "./annotations/SymbolPalette";

import {
  normalizeLinkMarker,
  isValidLinkMarker,
} from "../../src/services/annotations/linkMarkers";

import {
  useSharedValue,
} from "react-native-reanimated";

import MusicalGlyph
  from "../../src/services/annotations/MusicalGlyph";

import SymbolDragOverlay
  from "./annotations/SymbolDragOverlay";

const { Popover } = renderers;

const isDrawingConfiguration = (
  tool: AnnotationTool
): boolean =>
  tool === "pen" ||
  tool === "highlighter" ||
  tool === "eraser";

export interface ReaderAnnotationsMenuProps {
  layers?: AnnotationLayer[];
  activeLayerId?: string;
  layerCounts?: Record<string, number>;
  onChangeLayers?: (layers: AnnotationLayer[], activeId: string) => void | Promise<void>;
  disabled?: boolean;

  editing?: boolean;

  onOpen?: () => void;
  onClose?: () => void;

  onActivate?: (
    settings: DrawingSettings
  ) => void;

  settings: DrawingSettings;

  onChange: (
    settings: DrawingSettings
  ) => void;

  visible?: boolean;

  onToggleVisibility?: () => void;

  rememberedSettings?: ToolSettings;

  colorPresets?: string[];

  recentSymbols?: string[];

  favoriteSymbols?: string[];

  onToggleFavorite?: (
    glyph: string
  ) => void;

  selected?: AnnotationObject;

  onUpdateSelected?: (
    options: DrawingSettings
  ) => void;

  links?: LinkAnnotation[];

  onChooseLink?: (
    link: LinkAnnotation
  ) => void;

  onDropSymbol?: (
    x: number,
    y: number,
    options: DrawingSettings
  ) => Promise<
    (() => void) | undefined
  >;
}

export default function ReaderAnnotationsMenu({
  settings,
  layers, activeLayerId, layerCounts, onChangeLayers,
  onChange,
  onActivate,

  visible = true,
  onToggleVisibility,

  rememberedSettings,
  colorPresets,

  recentSymbols = [],
  favoriteSymbols = [],
  onToggleFavorite,

  selected,
  onUpdateSelected,

  links,
  onChooseLink,
  onDropSymbol,

  disabled = false,
  editing = false,

  onOpen,
  onClose,
}: ReaderAnnotationsMenuProps) {
  const { colors } = useAppTheme();

  const { width, height } =
    useWindowDimensions();

  const insets = useSafeAreaInsets();

  const [fontReady] = useFonts({
    Bravura: require(
      "../../assets/fonts/Bravura.otf"
    ),
  });

  // Menu references

  const menuRef =
    useRef<Menu>(null);

  const panelRef =
    useRef<ViewInstance>(null);

  const backSubscription =
    useRef<
      ReturnType<
        typeof BackHandler.addEventListener
      > | undefined
    >(undefined);

    const pendingDrawingToolRef =
      useRef<DrawingSettings | undefined>(
        undefined
      );

  // Local preference fallback

  const localSettings =
    useRef<ToolSettings>(
      defaultToolSettings
    );

  const remembered =
    rememberedSettings ??
    localSettings.current;

  const [
    customColors,
    setCustomColors,
  ] = useState<string[]>([]);

  // Navigation and draft state

  const [
    draft,
    setDraft,
  ] = useState<DrawingSettings | null>(
    null
  );

  const [
    category,
    setCategory,
  ] = useState<string>();

  const [managingLayers, setManagingLayers] = useState(false);
  const [layerName, setLayerName] = useState("");
  const [renamingId, setRenamingId] = useState<string>();
  const [
    managingLinks,
    setManagingLinks,
  ] = useState(false);

  const [
    panelVersion,
    setPanelVersion,
  ] = useState(0);

  const [
    draggedSymbol,
    setDraggedSymbol,
  ] = useState<
    SymbolDragPreview | undefined
  >();

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);

  const dragPreviewRef =
    useRef<SymbolDragPreview | undefined>(
      undefined
    );

  // Derived state

  const editingSelected =
    !!selected;

  const palmRejection =
    settings.inputMode === "stylus" ||
    settings.palmRejectionEnabled;

  const activeTool =
    getAnnotationTool(
      settings.tool
    );

  const configuredTool =
    draft
      ? getAnnotationTool(
          draft.tool
        )
      : undefined;

  const availableColours =
    colorPresets ?? customColors;

  const menuWidth = Math.min(
    340,

    width -
      insets.left -
      insets.right -
      24
  );

  const menuMaxHeight =
    Math.max(
      110,

      height -
        insets.top -
        insets.bottom -
        128
    );

  // Preference resolution

  const settingsFor = (
    tool: AnnotationTool
  ): DrawingSettings => {
    if (tool === settings.tool) {
      return {
        ...settings,
      };
    }

    return {
      ...remembered[tool],

      tool,

      inputMode:
        settings.inputMode,

      palmRejectionEnabled:
        settings.palmRejectionEnabled,
    };
  };

  const objectSettings = (
    object: AnnotationObject
  ): DrawingSettings => ({
    ...settingsFor(object.type),

    color: object.color,

    opacity: object.opacity,

    width: object.size * 500,

    ...(
      object.type === "text"
        ? {
            text: object.text,
            font: object.font,
          }
        : object.type === "symbol"
          ? {
              glyph: object.glyph,
            }
          : {
            linkAppearance: object.appearance,

            linkMarker: normalizeLinkMarker(
              object.marker
            ),
          }
    ),
  });

  const validTool = (
    next: DrawingSettings
  ): boolean => {
    if (next.tool === "symbol") {
      return (
        !!next.glyph &&
        symbolsById.has(next.glyph)
      );
    }

    if (next.tool === "text") {
      return !!next.text?.trim();
    }

    if (next.tool === "link") {
      return (
        next.linkAppearance === "hotspot" ||
        isValidLinkMarker(next.linkMarker)
      );
    }

    return true;
  };

  // Menu lifecycle

  const resetPanel = () => {
    handleSymbolPreviewChange(undefined);;
    setCategory(undefined);
    setManagingLinks(false);
    setManagingLayers(false);
    setLayerName(""); setRenamingId(undefined);

    setDraft(
      selected
        ? objectSettings(selected)
        : editing
          ? settingsFor(settings.tool)
          : null
    );

    setPanelVersion(
      previous => previous + 1
    );
  };

  useEffect(() => {
    return () => {
      backSubscription.current?.remove();
    };
  }, []);

  const handleOpen = () => {
    resetPanel();

    backSubscription.current?.remove();

    backSubscription.current =
      BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          const instance =
            menuRef.current;

          if (!instance?.isOpen()) {
            return false;
          }

          void instance.close();

          return true;
        }
      );

    onOpen?.();
  };

  const handleClose = () => {
    backSubscription.current?.remove();

    backSubscription.current = undefined;

    const pendingTool =
      pendingDrawingToolRef.current;

    pendingDrawingToolRef.current =
      undefined;

    resetPanel();

    onClose?.();

    if (pendingTool) {
      (onActivate ?? onChange)(
        pendingTool
      );
    }
  };

  const closeAndRun = (
    action: () => void
  ) => {
    const instance =
      menuRef.current;

    if (!instance?.isOpen()) {
      return;
    }

    void instance
      .close()
      .then(action);
  };

  // Tool activation

  const applyToolSettings = (
    next: DrawingSettings
  ) => {
    if (!validTool(next)) {
      return;
    }

    pendingDrawingToolRef.current =
      undefined;

    localSettings.current = {
      ...remembered,

      [next.tool]: next,
    };

    if (
      !colorPresets &&
      draft &&
      next.tool !== "eraser" &&
      !annotationColorSwatches.includes(
        next.color
      )
    ) {
      setCustomColors(previous => [
        next.color,

        ...previous.filter(
          color =>
            color !== next.color
        ),
      ].slice(0, 6));
    }

    if (next.tool === "text" || next.tool === "link") {
      Keyboard.dismiss();
    }

    closeAndRun(() => {
      if (editingSelected) {
        onUpdateSelected?.(next);
      } else {
        (onActivate ?? onChange)(
          next
        );
      }
    });
  };

  const configureTool = (
    tool: AnnotationTool
  ) => {
    setCategory(undefined);

    setManagingLinks(false);

    handleSymbolPreviewChange(undefined);

    const next = settingsFor(tool);

    if (
      !editingSelected &&
      isDrawingConfiguration(tool)
    ) {
      pendingDrawingToolRef.current = next;

      onChange(next);
    }

    setDraft(next);
  };

  const activateTool = (
    tool: AnnotationTool
  ) => {
    const next =
      settingsFor(tool);

    if (validTool(next)) {
      applyToolSettings(next);
      return;
    }

    configureTool(tool);
  };

  const applyDraft = () => {
    if (draft) {
      applyToolSettings(draft);
    }
  };

  // Submenu navigation

  const handleBack = () => {
    handleSymbolPreviewChange(undefined);;

    if (managingLayers) { setManagingLayers(false); return; }
    if (managingLinks) {
      setManagingLinks(false);
      return;
    }

    if (category) {
      setCategory(undefined);
      return;
    }

    if (!editingSelected) {
      pendingDrawingToolRef.current =
        undefined;

      setDraft(null);
    }
  };

  // Additional actions

  const handleToggleVisibility = () => {
    if (onToggleVisibility) {
      closeAndRun(
        onToggleVisibility
      );
    }
  };

  const handleTogglePalmRejection =
    () => {
      closeAndRun(() => {
        onChange({
          ...settings,

          inputMode:
            palmRejection
              ? "auto"
              : "stylus",

          palmRejectionEnabled:
            !palmRejection,
        });
      });
    };

  const handleChooseLink = (
    link: LinkAnnotation
  ) => {
    closeAndRun(() => {
      onChooseLink?.(link);
    });
  };

  const handleDropSymbol = async (
    x: number,
    y: number,
    options: DrawingSettings
  ) => {
    if (!onDropSymbol) {
      return;
    }

    try {
      const place =
        await onDropSymbol(
          x,
          y,
          options
        );

      if (place) {
        closeAndRun(place);
      }
    } catch (error) {
      console.error(
        "[Annotations] Symbol placement failed:",
        error
      );
    }
  };

  const handleSymbolPreviewChange = (
    preview: SymbolDragPreview | undefined
  ) => {
    if (!preview) {
      dragPreviewRef.current = undefined;
      setDraggedSymbol(undefined);
      return;
    }

    dragX.value = preview.x;
    dragY.value = preview.y;

    const previous =
      dragPreviewRef.current;

    if (
      !previous ||
      previous.glyph !== preview.glyph ||
      previous.size !== preview.size ||
      previous.color !== preview.color
    ) {
      dragPreviewRef.current = preview;

      setDraggedSymbol(preview);
    }
  };

  // Content rendering

  const handleDraftChange = (
    next: DrawingSettings
  ) => {
    setDraft(next);

    if (
      !editingSelected &&
      isDrawingConfiguration(next.tool)
    ) {
      pendingDrawingToolRef.current = next;

      localSettings.current = {
        ...remembered,
        [next.tool]: next,
      };

      onChange(next);
    }
  };

  const renderContent = () => {
    if (managingLayers && layers && onChangeLayers) {
      const update = (next: AnnotationLayer[], active = activeLayerId ?? next[0].id) => { void onChangeLayers(next, active); };
      const button = (label: string, action: () => void) => <Pressable accessibilityRole="button" onPress={action} style={{ padding: 10 }}><Text style={{ color: colors.accent }}>{label}</Text></Pressable>;
      return <View style={{ padding: 12, gap: 8 }}>
        {layers.map(layer => <View key={layer.id} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.separator, paddingBottom: 6 }}>
          <Pressable accessibilityRole="button" onPress={() => update(layers, layer.id)} style={{ paddingVertical: 8 }}><Text style={{ color: colors.text, fontWeight: layer.id === activeLayerId ? "bold" : "normal" }}>{layer.name}{layer.id === activeLayerId ? "  ✓" : ""}</Text><Text style={{ color: colors.secondaryText }}>{layerCounts?.[layer.id] ?? 0} annotations</Text></Pressable>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {button(layer.visible ? "Hide" : "Show", () => update(layers.map(item => item.id === layer.id ? { ...item, visible: !item.visible } : item)))}
            {button(layer.locked ? "Unlock" : "Lock", () => update(layers.map(item => item.id === layer.id ? { ...item, locked: !item.locked } : item)))}
            {button("Rename", () => { setRenamingId(layer.id); setLayerName(layer.name); })}
          </View>
        </View>)}
        <TextInput accessibilityLabel="Layer name" placeholder="Layer name" placeholderTextColor={colors.secondaryText} value={layerName} onChangeText={setLayerName} maxLength={80} style={{ color: colors.text, borderWidth: 1, borderColor: colors.separator, borderRadius: 6, padding: 10 }}/>
        {button(renamingId ? "Save name" : "Add layer", () => {
          const name = layerName.trim(); if (!name) return;
          if (renamingId) update(layers.map(layer => layer.id === renamingId ? { ...layer, name } : layer));
          else { const id = Date.now() + "-" + Math.random().toString(36).slice(2); update([...layers, { id, name, visible: true, locked: false }], id); }
          setRenamingId(undefined); setLayerName(""); Keyboard.dismiss();
        })}
      </View>;
    }
    if (managingLinks) {
      return (
        <LinkManagementMenu
          links={links ?? []}

          onSelect={
            handleChooseLink
          }
        />
      );
    }

    if (!draft) {
      return (
        <AnnotationToolList
          activeTool={
            settings.tool
          }

          editing={editing}

          visible={visible}

          palmRejection={
            palmRejection
          }

          onActivate={
            activateTool
          }

          onConfigure={
            configureTool
          }

          onToggleVisibility={
            onToggleVisibility
              ? handleToggleVisibility
              : undefined
          }

          onTogglePalmRejection={
            handleTogglePalmRejection
          }
        />
      );
    }

    const commonProps = {
      settings: draft,

      colorPresets: availableColours,

      editingSelected,

      onChange: handleDraftChange,
    };

    switch (draft.tool) {
      case "pen":
      case "highlighter":
      case "eraser":
        return (
          <DrawingSettingsMenu
            {...commonProps}
          />
        );

      case "symbol":
        return (
          <SymbolSettingsMenu
            {...commonProps}

            category={category}

            fontReady={fontReady}

            recentSymbols={
              recentSymbols
            }

            favoriteSymbols={
              favoriteSymbols
            }

            panelRef={panelRef}

            palmRejection={
              palmRejection
            }

            onSelectCategory={
              setCategory
            }

            onToggleFavorite={
              onToggleFavorite
            }

            onPreviewChange={
              handleSymbolPreviewChange
            }

            onDrop={
              onDropSymbol &&
              !editingSelected
                ? handleDropSymbol
                : undefined
            }
          />
        );

      case "text":
        return (
          <TextSettingsMenu
            {...commonProps}
          />
        );

      case "link":
        return (
          <LinkSettingsMenu
            {...commonProps}

            linkCount={
              links?.length
            }

            onManageLinks={
              links !== undefined
                ? () =>
                    setManagingLinks(
                      true
                    )
                : undefined
            }

            fontReady={fontReady}

            targetPageIndex={
              selected?.type === "link"
                ? selected.targetPageIndex
                : undefined
            }
          />
        );

      default:
        return null;
    }
  };

  // Menu presentation

  const triggerLabel =
    editingSelected
      ? "Edit selected annotation"
      : editing
        ? `${activeTool.label}, annotation tools`
        : "Annotations";

  const panelTitle =
    managingLayers ? "Layers" : managingLinks
      ? "Manage Links"
      : category ??
        configuredTool?.label ??
        "Annotations";

  const canGoBack =
    managingLayers || !!draft &&
    (
      !editingSelected ||
      !!category ||
      managingLinks
    );

  const backLabel =
    managingLinks
      ? "Back to link settings"
      : category
        ? "Back to symbol categories"
        : "Back to annotation tools";

  const contentKey = [
    panelVersion,

    draft?.tool ?? "main",

    category ?? "",

    managingLinks
      ? "links"
      : "",
  ].join(":");

  const requiresConfirmation =
    !!draft && !managingLinks && !managingLayers;

  const confirmLabel =
    editingSelected
      ? "Apply Changes"
      : draft?.tool === "link"
        ? "Create Link"
        : "Use Tool";

  return (
    <>
      <Menu
        ref={menuRef}

        renderer={Popover}

        rendererProps={{
          placement: "bottom",

          anchorStyle: {
            backgroundColor:
              colors.elevated,
          },
        }}

        onOpen={handleOpen}

        onClose={handleClose}
      >
        <MenuTrigger
          disabled={disabled}

          customStyles={{
            triggerTouchable: {
              accessibilityRole:
                "button",

              accessibilityLabel:
                triggerLabel,
            },

            triggerWrapper: editing
              ? [disabled && styles.disabledTrigger]
              : {
                  ...styles.readerTrigger,
                  opacity: disabled ? 0.35 : 1,
                },
          }}
        >
          {editing ? (
            <AnnotationToolTrigger
              settings={settings}
              editing={editing}
              editingSelected={editingSelected}
            />
          ) : (
            <Ionicons
              name="create-outline"
              size={24}
              color={colors.accent}
              accessibilityLabel={triggerLabel}
            />
          )}
        </MenuTrigger>

        <MenuOptions
          customStyles={{
            optionsContainer: {
              width: menuWidth,

              maxHeight:
                menuMaxHeight,

              backgroundColor:
                colors.elevated,

              borderRadius: 14,

              elevation: 10,

              overflow: "hidden",
            },
          }}
        >
          <View
            ref={panelRef}

            collapsable={false}

            style={styles.panel}
          >
            <AnnotationMenuHeader
              title={panelTitle}

              icon={
                configuredTool?.icon ??
                "pencil-outline"
              }

              backLabel={backLabel}

              onBack={
                canGoBack
                  ? handleBack
                  : undefined
              }

              onConfirm={
                requiresConfirmation
                  ? applyDraft
                  : undefined
              }

              confirmLabel={confirmLabel}

              confirmDisabled={
                !draft || !validTool(draft)
              }
            />

            <ScrollView
              key={contentKey}

              keyboardShouldPersistTaps="handled"

              showsVerticalScrollIndicator

              style={styles.scroll}
            >
              {!managingLayers && !!onChangeLayers && !editingSelected && <Pressable accessibilityRole="button" onPress={() => { pendingDrawingToolRef.current = undefined; setManagingLayers(true); }} style={{ flexDirection: "row", alignItems: "center", padding: 12, gap: 8 }}><Ionicons name="layers-outline" size={22} color={colors.accent}/><Text style={{ color: colors.text, flex: 1 }}>Layers · {layers?.find(layer => layer.id === activeLayerId)?.name ?? "Default"}</Text><Ionicons name="chevron-forward" size={18} color={colors.secondaryText}/></Pressable>}
              {renderContent()}
            </ScrollView>
          </View>
        </MenuOptions>
      </Menu>

      <SymbolDragOverlay
        preview={draggedSymbol}
        x={dragX}
        y={dragY}
      />
    </>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexShrink: 1,
    maxHeight: "100%",
    overflow: "hidden",
  },

  scroll: {
    flexShrink: 1,
    minHeight: 0,
  },

  readerTrigger: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },

  disabledTrigger: {
    opacity: 0.35,
  },

  dragPreview: {
    position: "absolute",

    left: -40,
    top: -40,

    width: 80,
    height: 80,

    zIndex: 100,

    alignItems: "center",
    justifyContent: "center",
  },
});
