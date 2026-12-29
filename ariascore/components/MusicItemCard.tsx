import { useAppTheme } from "../utils/theme/useAppTheme";
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  type ViewStyle,
  Text,
  TouchableOpacity,
  Image,

} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import {
  Menu,
  MenuOption,
  MenuOptions,
  MenuTrigger,
} from "react-native-popup-menu";

import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import {
  MusicItemWithAllData,
  RootStackParamList,
  SetlistEntry,
} from "../types";

import {
  getScoreTitle,
  getScoreAttribution,
} from "../utils/library/attribution";

import AriaScorePdfRenderer
  from "../native/AriaScorePdfRenderer";

import DeleteModal from "./DeleteModal";

type ScorePickerAction = {
  label: string;
  accessibilityLabel?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
};

type Props = {
  item: MusicItemWithAllData;

  onShare?:
    (id: number | undefined) => void;

  onOpen?: () => void;
  onMoveToSection?: () => void;

  deleteTitle?: string;
  deleteMessage?: string;
  hideDelete?:boolean;

  displayTitle?: string;
  displaySubtitle?: string;
  displayPageCount?: number | null;

  deleteConfirmLabel?: string;

  onToggleFavourite?: () => void;
  favouriteBusy?: boolean;
  libraryHeight?: number;
  cloudStatus?: {label:string;icon:keyof typeof Ionicons.glyphMap};
  cloudActions?: {label:string;icon:keyof typeof Ionicons.glyphMap;onPress:()=>void;disabled?:boolean;destructive?:boolean}[];
  cloudOnly?:boolean;
  onCompleteMetadata?:()=>void;
  selectionMode?:boolean;
  selected?:boolean;
  onToggleSelection?:()=>void;
} & (
  | { onDelete: (id: number | undefined) => void; pickerAction?: never; practiceHeader?: never }
  | { onDelete?: never; practiceHeader?: never; pickerAction: ScorePickerAction & {
      embedded?: boolean;
      secondary?: ScorePickerAction;
      tertiary?: ScorePickerAction;
    } }
  | { onDelete?: never; pickerAction?: never; practiceHeader: true }
);


function MusicMenuItem({
  icon,
  iconColor,
  label,
  onPress,
  disabled = false,
  destructive = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <MenuOption onSelect={onPress} disabled={disabled}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <Ionicons
          name={icon}
          size={20}
          color={iconColor || (destructive ? colors.danger : colors.text)}
          style={{ width: 28 }}
        />

        <Text
          style={{
            marginLeft: 10,
            fontSize: 16,
            color: destructive ? colors.danger : colors.text,
          }}
        >
          {label}
        </Text>
      </View>
    </MenuOption>
  );
}

type NavigationProp =
  NativeStackNavigationProp<
    RootStackParamList
  >;

const MusicItemCard: React.FC<Props> = ({
  item,
  onDelete,
  pickerAction,
  practiceHeader,
  onShare,
  onOpen,
  onMoveToSection,
  deleteTitle,
  deleteMessage, hideDelete=false,
  displayTitle,
  displaySubtitle,
  displayPageCount,
  onToggleFavourite,
  favouriteBusy = false,
  libraryHeight,
  cloudStatus, cloudActions, onCompleteMetadata, cloudOnly=false, selectionMode=false, selected=false, onToggleSelection,
  deleteConfirmLabel = "Delete",
}) => {
  const { colors } = useAppTheme();
  const navigation =
    useNavigation<NavigationProp>();

  const [thumbnailUri, setThumbnailUri] = useState("");
  const pendingExport = useRef<(() => void) | null>(null);
  const exportFrame = useRef<number | null>(null);

  useEffect(() => () => {
    pendingExport.current = null;
    if (exportFrame.current !== null) cancelAnimationFrame(exportFrame.current);
  }, []);

  const handleMenuClose = () => {
    const action = pendingExport.current;
    pendingExport.current = null;
    if (!action) return;
    // Let the closing popup leave the render tree before mounting a native modal.
    exportFrame.current = requestAnimationFrame(() => {
      exportFrame.current = requestAnimationFrame(() => {
        exportFrame.current = null;
        action();
      });
    });
  };

  const [showDeleteConfirmation, setShowDeleteConfirmation] =
    useState(false);

  useEffect(() => {
    let alive = true;
    setThumbnailUri("");
    const loadDocumentData = async () => {
      if (!item.uri || cloudOnly) { setThumbnailUri(""); return; }

      try {
        const result = await AriaScorePdfRenderer.renderPage({
          pdfPath: item.uri,
          page: 1,
          width: 220,
          height: 300,
        });

        if (alive) setThumbnailUri(result.uri);
      } catch (error) {
        console.error("Failed to load PDF thumbnail:", error);
      }
    };

    loadDocumentData();
    return () => { alive = false; };
  }, [item.uri, cloudOnly]);

  const metadata = item.metadata;

  const documentType = item.metadata?.document_type ?? "Score";

  const creator = getScoreAttribution(item);

  const sourceTitle = getScoreTitle(item);

  const resolvedTitle =
    displayTitle?.trim() ||
    sourceTitle;

  const defaultSubtitle =
    creator.isUnknown ? "" : creator.displayName.trim();

  const resolvedSubtitle =
    displaySubtitle !== undefined
      ? displaySubtitle
      : defaultSubtitle;

  const resolvedPageCount =
    displayPageCount !== undefined
      ? displayPageCount
      : metadata?.page_count;

  const detailParts = [
    metadata?.document_type,
    resolvedPageCount != null
      ? `${resolvedPageCount} ${resolvedPageCount === 1 ? "page" : "pages"}`
      : null,
  ].filter(Boolean);

  const isFavourite =
    item.is_favourite === 1;
  const compact = !!practiceHeader || !!pickerAction?.embedded || !!pickerAction?.secondary;
  const libraryLayout = libraryHeight !== undefined || !!pickerAction || !!practiceHeader;
  const cardStyle: ViewStyle = {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderRadius: 14,
    marginBottom: libraryLayout ? 0 : 12,
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.separator,
    paddingVertical: 12,
    height: libraryHeight,
  };
  const chipGroupStyle: ViewStyle | undefined = libraryLayout
    ? { flexWrap: "nowrap", flexShrink: 1, minWidth: 0 }
    : undefined;
  const chipStyle: ViewStyle | undefined = libraryLayout
    ? { flexShrink: 1, minWidth: 0 }
    : undefined;

  const scoreContent = (
    <>
      {thumbnailUri ? (
        <Image
          source={{ uri: thumbnailUri }}
          style={{
            width: compact ? 60 : 82,
            height: compact ? 80 : 108,
            resizeMode: "contain",
            backgroundColor: colors.surfaceSecondary,
            marginRight: compact ? 10 : 14,
          }}
        />
      ) : (
        <View
          style={{
            width: compact ? 60 : 82,
            height: compact ? 80 : 108,
            backgroundColor: colors.surfaceSecondary,
            marginRight: compact ? 10 : 14,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name={cloudOnly?"cloud-download-outline":"document-outline"} size={26} color={cloudOnly?colors.accent:colors.tertiaryText} />
        </View>
      )}

      <View style={{ flex: 1 }}>
        <Text numberOfLines={libraryLayout ? 2 : undefined} style={{ fontSize: 17, fontWeight: "700", color: colors.text }}>
          {resolvedTitle}
        </Text>

        {!!resolvedSubtitle && (
          <Text numberOfLines={libraryLayout ? 1 : undefined} style={{ fontSize: 14, color: colors.secondaryText, marginTop: 4 }}>
            {resolvedSubtitle}
          </Text>
        )}

        {(!!cloudStatus || detailParts.length > 0) && <View style={{flexDirection:"row",alignItems:"center",gap:6,marginTop:4}}>
          {cloudStatus&&<Ionicons name={cloudStatus.icon} size={16} color={colors.accent} accessibilityLabel={cloudStatus.label}/>}
          <Text numberOfLines={libraryLayout?1:undefined} style={{flex:1,fontSize:13,color:colors.secondaryText}}>
            {[cloudStatus?.label,...detailParts].filter(Boolean).join(" • ")}
          </Text>
        </View>}

        {!!onCompleteMetadata&&<TouchableOpacity accessibilityRole="button" onPress={onCompleteMetadata} style={{flexDirection:"row",alignItems:"center",gap:5,marginTop:4}}><Ionicons name="alert-circle-outline" color={colors.warning} size={15}/><Text numberOfLines={1} style={{color:colors.warning,fontSize:12}}>Complete metadata</Text></TouchableOpacity>}
        <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-start',
        }}>
            {item.metadata?.genre ? (
                <View style={[{ flexDirection: "row", flexWrap: "wrap", marginTop: 8 }, chipGroupStyle]}>
                    <View
                        key={item.metadata?.genre}
                        style={[{
                        backgroundColor: colors.genreBackground,
                        borderRadius: 999,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        marginRight: 6,
                        marginBottom: 4,
                        }, chipStyle]}
                    >
                        <Text numberOfLines={libraryLayout ? 1 : undefined} style={{ color: colors.genreText, fontSize: 12 }}>{item.metadata?.genre}</Text>
                    </View>
                </View>
                ) : null}

                {item.metadata?.labels?.length ? (
                <View style={[{ flexDirection: "row", flexWrap: "wrap", marginTop: 8 }, chipGroupStyle]}>
                    {item.metadata.labels.slice(0, 3).map((label) => (
                    <View
                        key={label}
                        style={[{
                        backgroundColor: colors.labelBackground,
                        borderRadius: 999,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        marginRight: 6,
                        marginBottom: 4,
                        }, chipStyle]}
                    >
                        <Text numberOfLines={libraryLayout ? 1 : undefined} style={{ color: colors.labelText, fontSize: 12 }}>{label}</Text>
                    </View>
                    ))}
                </View>
                ) : null}
        </View>
        
      </View>


      {isFavourite && (
        <View
          accessibilityLabel="Favourite score"
          style={{
            marginRight: 6,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons
            name="star"
            size={20}
            color={colors.favourite}
          />
        </View>
      )}


    </>
  );

  if (practiceHeader) {
    return (
      <View style={[cardStyle, { backgroundColor: "transparent", borderBottomWidth: 0, paddingVertical: 0, minHeight: 80 }]}>
        {scoreContent}
      </View>
    );
  }

  // Independent actions keep the whole-score, excerpt and named-section paths on one card.
  if (pickerAction?.secondary) {
    const threeActions=!!pickerAction.tertiary;
    const renderAction = (action: ScorePickerAction, key: string) => (
      <TouchableOpacity key={key} accessibilityRole="button"
        accessibilityLabel={[action.accessibilityLabel ?? action.label, resolvedTitle].join(", ")}
        accessibilityState={{disabled: !!action.disabled}} disabled={action.disabled}
        onPress={action.onPress} activeOpacity={0.75}
        style={{flex:1,minWidth:0,minHeight:threeActions?60:44,flexDirection:threeActions?"column":"row",alignItems:"center",justifyContent:"center",gap:threeActions?4:6,paddingHorizontal:6,paddingVertical:9,borderWidth:1,borderColor:colors.border,borderRadius:8,opacity:action.disabled?0.5:1}}>
        <Ionicons name={action.icon} size={20} color={colors.accent}/>
        <Text numberOfLines={2} style={{flexShrink:1,fontSize:13,fontWeight:"600",color:colors.accent,textAlign:"center"}}>{action.label}</Text>
      </TouchableOpacity>
    );
    return (
      <View style={[cardStyle,{height:undefined,flexDirection:"column",alignItems:"stretch",borderWidth:1,borderColor:colors.separator,paddingHorizontal:10,paddingVertical:10,gap:10}]}>
        <View style={{flexDirection:"row",alignItems:"center"}}>{scoreContent}</View>
        <View style={{flexDirection:"row",gap:8}}>
          {renderAction(pickerAction,"primary")}
          {renderAction(pickerAction.secondary,"secondary")}
          {!!pickerAction.tertiary&&renderAction(pickerAction.tertiary,"tertiary")}
        </View>
      </View>
    );
  }

  // A picker selects a score; it never opens the library management menu.
  if (pickerAction) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={[
          pickerAction.accessibilityLabel ?? pickerAction.label,
          resolvedTitle, resolvedSubtitle, ...detailParts,
        ].filter(Boolean).join(", ")}
        accessibilityState={{ disabled: !!pickerAction.disabled }}
        disabled={pickerAction.disabled}
        onPress={pickerAction.onPress}
        activeOpacity={0.75}
        style={[cardStyle, {
          height: undefined,
          minHeight: pickerAction.embedded ? 80 : 132,
          backgroundColor: pickerAction.embedded ? "transparent" : colors.background,
          borderWidth: pickerAction.embedded ? 0 : 1,
          borderBottomWidth: pickerAction.embedded ? 0 : 1,
          borderColor: colors.separator,
          paddingHorizontal: pickerAction.embedded ? 0 : 10,
          paddingVertical: pickerAction.embedded ? 0 : 12,
          opacity: pickerAction.disabled ? 0.5 : 1,
        }]}
      >
        {scoreContent}
        <View style={{ alignItems: "center", justifyContent: "center", minWidth: 48, marginLeft: 8, gap: 4 }}>
          <Ionicons name={pickerAction.icon} size={26} color={colors.accent} />
          <Text style={{ fontSize: 11, color: colors.accent, fontWeight: "600" }}>{pickerAction.label}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const menu = (
      <Menu onClose={handleMenuClose}>
        <MenuTrigger
          style={{ paddingHorizontal: 12, paddingVertical: 8 }}
          customStyles={libraryLayout ? {
            triggerTouchable: {
              accessibilityRole: "button",
              accessibilityLabel: `More options for ${resolvedTitle}`,
            },
          } : undefined}
        >
          <Ionicons name="ellipsis-vertical" size={22} color={colors.secondaryText} />
        </MenuTrigger>

        <MenuOptions
          customStyles={{
            optionsContainer: {
              width: 260,
              borderRadius: 14,
              paddingVertical: 6,
              backgroundColor: colors.elevated,
              elevation: 10,
            },
          }}
        >
          <MusicMenuItem
            icon={cloudOnly?"cloud-download-outline":"open-outline"}
            label={cloudOnly?"Download & open":"Open"}
            onPress={() => onOpen?.()}
          />


          {onMoveToSection && <MusicMenuItem
            icon="albums-outline"
            label="Move to Section"
            onPress={() => { pendingExport.current = onMoveToSection; }}
          />}

          {cloudActions?.map(action=><MusicMenuItem key={action.label} icon={action.icon} label={action.label} onPress={action.onPress} disabled={action.disabled} destructive={action.destructive}/>)}
          {onToggleFavourite && !cloudOnly && (
            <MusicMenuItem
              icon={isFavourite ? "star" : "star-outline"}
              iconColor={
                isFavourite
                  ? colors.favourite
                  : colors.secondaryText
              }
              label={
                isFavourite
                  ? "Remove from Favourites"
                  : "Add to Favourites"
              }
              disabled={favouriteBusy}
              onPress={onToggleFavourite}
            />
          )}

          {!cloudOnly&&<>
          <MusicMenuItem
            icon="create-outline"
            label="Edit Details"
            onPress={() => {
              if (item.id == null || !item.uri) {
                return;
              }

              navigation.navigate("Metadata", {
                mode: "edit",
                musicId: item.id,
                pdfUri: item.uri,
              });
            }}
          />

          <MusicMenuItem
            icon="share-outline"
            label="Export Score"
            disabled={!onShare || item.id == null || !item.uri}
            onPress={() => {
              if (onShare && item.id != null) pendingExport.current = () => onShare(item.id);
            }}
          />

          {!hideDelete&&<MusicMenuItem
            icon="trash-outline"
            label="Delete"
            destructive
            onPress={() => {
              if (item.id != null) {
                setShowDeleteConfirmation(true);
              }
            }}
          />}
          </>}
        </MenuOptions>
      </Menu>
  );

  const deleteConfirmation =
    showDeleteConfirmation && item.id != null ? (
      <DeleteModal
        itemId={item.id}

        title={
          deleteTitle ??
          `Delete "${resolvedTitle}"?`
        }

        message={
          deleteMessage ??
          "This will permanently remove this score from your library."
        }

        onCancel={() =>
          setShowDeleteConfirmation(false)
        }

        onDelete={(id) => {
          setShowDeleteConfirmation(false);
          onDelete?.(id);
        }}

        confirmLabel={deleteConfirmLabel}
      />
    ) : null;

  
  if (libraryLayout) {
    return (
      <>
        <View style={cardStyle}>
          <TouchableOpacity
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
            }}

            accessibilityRole={selectionMode?"checkbox":"button"}
            accessibilityState={selectionMode?{checked:selected,disabled:cloudOnly}:undefined}
            disabled={selectionMode&&cloudOnly}

            accessibilityLabel={[
              resolvedTitle,
              resolvedSubtitle,
              cloudStatus?.label,
              ...detailParts,
              item.metadata?.genre,
              ...(item.metadata?.labels?.slice(0, 3) ?? []),
              isFavourite ? "Favourite score" : null,
            ].filter(Boolean).join(", ")}

            onPress={selectionMode?onToggleSelection:onOpen}
            activeOpacity={0.75}
          >
            {scoreContent}
          </TouchableOpacity>

          {selectionMode?<TouchableOpacity disabled={cloudOnly} accessibilityRole="checkbox" accessibilityState={{checked:selected,disabled:cloudOnly}} accessibilityLabel={"Select "+resolvedTitle} onPress={onToggleSelection} style={{padding:12}}><Ionicons name={selected?"checkbox-outline":"square-outline"} size={23} color={cloudOnly?colors.disabledText:colors.accent}/></TouchableOpacity>:menu}
        </View>

        {deleteConfirmation}
      </>
    );
  }

  return (
    <>
      <TouchableOpacity
        style={cardStyle}
        onPress={onOpen}
        activeOpacity={0.75}
      >
        {scoreContent}
        {menu}
      </TouchableOpacity>

      {deleteConfirmation}
    </>
  );
};

export default React.memo(MusicItemCard);