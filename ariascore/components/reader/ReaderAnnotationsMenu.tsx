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

import SetlistDialog from "../setlists/SetlistDialog";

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

import type { LayerOperation } from "../../src/services/annotations/layerOperations";

const { Popover } = renderers;

const isDrawingConfiguration = (
  tool: AnnotationTool
): boolean =>
  tool === "pen" ||
  tool === "highlighter" ||
  tool === "eraser";

export interface ReaderAnnotationsMenuProps {
  layersOnly?: boolean;
  layers?: AnnotationLayer[];
  activeLayerId?: string;
  layerCounts?: Record<string, number>;
  onChangeLayers?: (layers: AnnotationLayer[], activeId: string, operation?: LayerOperation) => void | Promise<void>;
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
  layersOnly = false, layers, activeLayerId, layerCounts, onChangeLayers,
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

  const [managingLayers, setManagingLayers] = useState(layersOnly);
  const [layerName, setLayerName] = useState("");
  const [renamingId, setRenamingId] = useState<string>();
  const [movingId, setMovingId] = useState<string>();
  const [transferMode, setTransferMode] = useState<"move" | "copy">("move");
  const [layerActionsId, setLayerActionsId] = useState<string>();
  const [deleteLayerId, setDeleteLayerId] = useState<string>();
  const deletingLayer = layers?.find(layer => layer.id === deleteLayerId);
  const [editingLayerName, setEditingLayerName] = useState(false);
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
    setManagingLayers(layersOnly);
    setLayerName(""); setRenamingId(undefined); setMovingId(undefined); setLayerActionsId(undefined); setEditingLayerName(false);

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

    if (managingLayers) {
      if (editingLayerName || movingId || layerActionsId) { setEditingLayerName(false); setRenamingId(undefined); setMovingId(undefined); setLayerActionsId(undefined); Keyboard.dismiss(); return; }
      setManagingLayers(false); return;
    }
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
      const update = (next: AnnotationLayer[], active = activeLayerId ?? next[0].id, operation?: LayerOperation) => {
        if (!disabled) void onChangeLayers(next, active, operation);
      };
      const iconButton = (icon: keyof typeof Ionicons.glyphMap, label: string, action: () => void, unavailable = false) => (
        <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || unavailable}
          onPress={action} style={[styles.layerIcon, (disabled || unavailable) && styles.disabledTrigger]}>
          <Ionicons name={icon} size={21} color={colors.accent}/>
        </Pressable>
      );
      const actionRow = (icon: keyof typeof Ionicons.glyphMap, label: string, action: () => void, unavailable = false, destructive = false, description?: string) => (
        <Pressable accessibilityRole="button" disabled={disabled || unavailable} onPress={action}
          style={[styles.layerAction, (disabled || unavailable) && styles.disabledTrigger]}>
          <Ionicons name={icon} size={20} color={destructive ? colors.danger : colors.accent}/>
          <View style={styles.layerActionDetails}>
            <Text style={[description && styles.layerActionTitle,{color:destructive ? colors.danger : colors.text}]}>{label}</Text>
            {!!description && <Text numberOfLines={2} style={[styles.layersEntryDescription,{color:colors.secondaryText}]}>{description}</Text>}
          </View>
        </Pressable>
      );
      const beginName = (layer?: AnnotationLayer) => {
        setLayerActionsId(undefined); setMovingId(undefined); setRenamingId(layer?.id);
        setLayerName(layer?.name ?? ""); setEditingLayerName(true);
      };
      const saveName = () => {
        const name = layerName.trim(); if (!name || disabled) return;
        if (renamingId) update(layers.map(layer => layer.id === renamingId ? {...layer, name} : layer));
        else {
          const id = Date.now() + "-" + Math.random().toString(36).slice(2);
          update([...layers, {id, name, visible:true, locked:false}], id);
        }
        setEditingLayerName(false); setRenamingId(undefined); setLayerName(""); Keyboard.dismiss();
      };
      if (editingLayerName) return (
        <View style={styles.layerPanel}>
          <Text style={{color:colors.secondaryText}}>{renamingId ? "Rename layer" : "New layer"}</Text>
          <TextInput autoFocus accessibilityLabel="Layer name" placeholder="Layer name" placeholderTextColor={colors.secondaryText}
            value={layerName} onChangeText={setLayerName} maxLength={80} returnKeyType="done" onSubmitEditing={saveName}
            style={[styles.layerInput,{color:colors.text,borderColor:colors.separator,backgroundColor:colors.surfaceSecondary}]}/>
          <View style={styles.layerEditorActions}>
            {actionRow("close-outline","Cancel",()=>{setEditingLayerName(false);setRenamingId(undefined);Keyboard.dismiss();})}
            {actionRow("checkmark-outline","Save",saveName,!layerName.trim())}
          </View>
        </View>
      );
      if (movingId) return (
        <View style={styles.layerPanel}>
          <Text style={{color:colors.secondaryText}}>{transferMode === "copy" ? "Copy all markings to:" : "Move all markings to:"}</Text>
          {layers.filter(item=>item.id!==movingId && item.visible && !item.locked).map(item=>
            <View key={item.id}>{actionRow("layers-outline",item.name,()=>{update(layers,item.id,{type:transferMode,sourceId:movingId,destinationId:item.id});setMovingId(undefined);})}</View>)}
          {actionRow("close-outline","Cancel",()=>setMovingId(undefined))}
        </View>
      );
      const reorder = (index: number, delta: number) => {
        const next = [...layers];
        const destination = index + delta;
        if (destination < 0 || destination >= next.length) return;
        [next[index], next[destination]] = [next[destination], next[index]];
        update(next);
      };
      const target = layers.find(layer=>layer.id===layerActionsId);
      if (target) {
        const index = layers.indexOf(target);
        return <View style={styles.layerPanel}>
          {actionRow("pencil-outline","Rename",()=>beginName(target),false,false,"Change layer name")}
          {actionRow("copy-outline","Duplicate",()=>{
            const id=Date.now()+"-"+Math.random().toString(36).slice(2);
            const next=[...layers];next.splice(index+1,0,{...target,id,name:target.name.slice(0,70)+" copy",locked:false});
            update(next,id,{type:"duplicate",sourceId:target.id,destinationId:id});setLayerActionsId(undefined);
          },false,false,"Create an independent copy")}
          {actionRow("swap-horizontal-outline","Move markings",()=>{setTransferMode("move");setLayerActionsId(undefined);setMovingId(target.id);},target.locked||!layers.some(item=>item.id!==target.id&&item.visible&&!item.locked),false,"Transfer annotations to another layer")}
          {actionRow("copy-outline","Copy markings",()=>{setTransferMode("copy");setLayerActionsId(undefined);setMovingId(target.id);},!layers.some(item=>item.id!==target.id&&item.visible&&!item.locked),false,"Copy annotations to another existing layer")}
          <View style={[styles.layersEntryDivider,{backgroundColor:colors.separator}]}/>
          {actionRow("trash-outline","Delete layer",()=>setDeleteLayerId(target.id),layers.length===1||target.locked,true,"Remove layer and its annotations")}
        </View>;
      }
      const renderLayer = (layer: AnnotationLayer, index: number) => {
        const active=layer.id===activeLayerId;
        const count=layerCounts?.[layer.id]??0;
        return <View key={layer.id} style={[styles.layerRow,{backgroundColor:active?colors.selectedBackground:colors.elevated,borderColor:colors.separator}]}>
          {iconButton(layer.visible?"eye-outline":"eye-off-outline",(layer.visible?"Hide ":"Show ")+layer.name,()=>update(layers.map(item=>item.id===layer.id?{...item,visible:!item.visible}:item)))}
          <Pressable accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={"Select "+layer.name} disabled={disabled}
            onPress={()=>update(layers,layer.id)} style={styles.layerTitle}>
            <View style={{flexDirection:"row",alignItems:"center",gap:4}}>
              <Text numberOfLines={1} style={{color:colors.text,fontWeight:active?"700":"500",flexShrink:1}}>{layer.name}</Text>
              {active&&<Ionicons name="checkmark" size={16} color={colors.accent}/>}
            </View>
            <Text numberOfLines={1} style={{color:colors.secondaryText,fontSize:11}}>{count} {count===1?"annotation":"annotations"}{!layer.visible?" · Hidden":""}</Text>
          </Pressable>
          {iconButton(layer.locked?"lock-closed-outline":"lock-open-outline",(layer.locked?"Unlock ":"Lock ")+layer.name,()=>update(layers.map(item=>item.id===layer.id?{...item,locked:!item.locked}:item)))}
          {iconButton("ellipsis-vertical","Actions for "+layer.name,()=>setLayerActionsId(layer.id))}
          {layers.length > 1 && <View style={styles.layerOrderControls}>
            {index > 0 ? iconButton("chevron-up","Move "+layer.name+" up",()=>reorder(index,-1)) : null}
            {index < layers.length-1 ? iconButton("chevron-down","Move "+layer.name+" down",()=>reorder(index,1)) : null}
          </View>}
        </View>;
      };
      return <View style={styles.layerPanel}>
        <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={{maxHeight:Math.max(90,menuMaxHeight-125)}}>
          {layers.map(renderLayer)}
        </ScrollView>
        {actionRow("add-circle-outline","Add layer",()=>beginName())}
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
    layersOnly ? "Annotation layers" : editingSelected
      ? "Edit selected annotation"
      : editing
        ? `${activeTool.label}, annotation tools`
        : "Annotations";

  const actionLayer = managingLayers ? layers?.find(layer => layer.id === layerActionsId) : undefined;
  const panelTitle =
    managingLayers ? (editingLayerName ? (renamingId ? "Rename layer" : "New layer") : movingId ? (transferMode === "copy" ? "Copy markings" : "Move markings") : actionLayer ? actionLayer.name : "Layers") : managingLinks
      ? "Manage Links"
      : category ??
        configuredTool?.label ??
        "Annotations";

  const canGoBack =
    (managingLayers && (!layersOnly || editingLayerName || !!movingId || !!layerActionsId)) || !layersOnly && !!draft &&
    (
      !editingSelected ||
      !!category ||
      managingLinks
    );

  const backLabel =
    managingLayers ? "Back to layers" : managingLinks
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

            triggerWrapper: editing && !layersOnly
              ? [disabled && styles.disabledTrigger]
              : {
                  ...styles.readerTrigger,
                  opacity: disabled ? 0.35 : 1,
                },
          }}
        >
          {layersOnly ? <Ionicons name="layers-outline" size={24} color={colors.accent} accessibilityLabel={triggerLabel}/> : editing ? (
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
              subtitle={actionLayer ? "Layer actions" : undefined}

              icon={
                managingLayers ? "layers-outline" : configuredTool?.icon ??
                "pencil-outline"
              }

              onAdd={managingLayers && !editingLayerName && !movingId && !layerActionsId ? () => {setRenamingId(undefined);setLayerName("");setEditingLayerName(true);} : undefined}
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

            {managingLayers ? (editingLayerName || movingId || layerActionsId ? <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>{renderContent()}</ScrollView> : <View style={styles.scroll}>{renderContent()}</View>) : <ScrollView
              key={contentKey}

              keyboardShouldPersistTaps="handled"

              showsVerticalScrollIndicator

              style={styles.scroll}
            >
              {!layersOnly && !managingLayers && !!onChangeLayers && !editingSelected && (
                <View style={styles.layersEntryContainer}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Layers, active layer: ${layers?.find(layer => layer.id === activeLayerId)?.name ?? "Default"}`}
                    onPress={() => { pendingDrawingToolRef.current = undefined; setManagingLayers(true); }}
                    style={styles.layersEntry}
                  >
                    <Ionicons name="layers-outline" size={23} color={colors.accent}/>
                    <View style={styles.layersEntryDetails}>
                      <Text style={[styles.layersEntryTitle, {color: colors.text}]}>Layers</Text>
                      <Text numberOfLines={2} style={[styles.layersEntryDescription, {color: colors.secondaryText}]}>
                        Active layer: {layers?.find(layer => layer.id === activeLayerId)?.name ?? "Default"}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.secondaryText}/>
                  </Pressable>
                  <View style={[styles.layersEntryDivider, {backgroundColor: colors.separator}]}/>
                </View>
              )}
              {renderContent()}
            </ScrollView>}
          </View>
        </MenuOptions>
      </Menu>

      {deletingLayer && layers && onChangeLayers && (
        <SetlistDialog
          title={`Delete “${deletingLayer.name}”?`}
          description={`This will ${editing ? "remove" : "permanently remove"} this layer and all its annotations.${editing ? " The current annotation session's undo history will be cleared. Cancelling the entire session will restore the layer." : ""}`}
          destructive
          confirmLabel="Delete"
          confirmDisabled={disabled || deletingLayer.locked || layers.length <= 1}
          onCancel={() => setDeleteLayerId(undefined)}
          onConfirm={async () => {
            if (disabled || deletingLayer.locked || layers.length <= 1) return;
            const next = layers.filter(item => item.id !== deletingLayer.id);
            const active = activeLayerId === deletingLayer.id
              ? (next.find(item => item.visible && !item.locked) ?? next[0]).id
              : activeLayerId ?? next[0].id;
            await onChangeLayers(next, active, {type:"delete",sourceId:deletingLayer.id});
            setLayerActionsId(undefined);
          }}
        >
          {null}
        </SetlistDialog>
      )}
      <SymbolDragOverlay
        preview={draggedSymbol}
        x={dragX}
        y={dragY}
      />
    </>
  );
}

const styles = StyleSheet.create({
  layersEntryContainer: {paddingHorizontal:8,paddingTop:8},
  layersEntry: {width:"100%",flexDirection:"row",alignItems:"center",minHeight:56,paddingHorizontal:10,paddingVertical:8,borderRadius:8,gap:10},
  layersEntryDetails: {flex:1,gap:3},
  layersEntryTitle: {fontSize:14,fontWeight:"600"},
  layersEntryDescription: {fontSize:11,lineHeight:15},
  layersEntryDivider: {height:StyleSheet.hairlineWidth,marginHorizontal:10,marginTop:6},
  layerPanel: {padding:8,gap:6},
  layerRow: {flexDirection:"row",alignItems:"center",minHeight:58,borderRadius:9,borderBottomWidth:StyleSheet.hairlineWidth,paddingHorizontal:2},
  layerIcon: {width:38,height:44,alignItems:"center",justifyContent:"center"},
  layerTitle: {flex:1,minWidth:0,paddingVertical:8,gap:3},
  layerOrderControls: {flexDirection:"row",alignItems:"center"},
  layerActionDetails: {flex:1,minWidth:0,gap:3},
  layerActionTitle: {fontSize:14,fontWeight:"600"},
  layerAction: {flexDirection:"row",alignItems:"center",gap:10,minHeight:44,paddingHorizontal:10,paddingVertical:8,borderRadius:8},
  layerInput: {borderWidth:1,borderRadius:8,padding:12,fontSize:15},
  layerEditorActions: {flexDirection:"row",justifyContent:"flex-end",gap:6},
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
