import { useAppTheme } from "../utils/theme/useAppTheme";
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  FlatList,
  Dimensions,
  Image,
} from 'react-native';
import { MusicMetadata, Label, MusicMetadataWithLabels, DOCUMENT_TYPES, GENRE_OPTIONS, SetlistEntry } from '../types';
import {
  saveCompleteMetadata,
  getMusicWithMetadata,
  getAllLabels,
  createOrGetLabel,
  getAllSetlists,
  getSetlistNamesForMusic,
  addSetlistEntryByName,
  metadataExists,
  getSetlistEntriesForMusicInSetlist
} from '../utils/database';
import SignatureEditor from './SignatureEditor';
import ManageSetlistsModal from './ManageSetlistsModal'
import AriaScorePdfRenderer from '../native/AriaScorePdfRenderer';
import Ionicons from '@expo/vector-icons/build/Ionicons';

type MetadataEditorProps = {
  formData: Omit<MusicMetadata, "id">;
  setFormData: React.Dispatch<
    React.SetStateAction<Omit<MusicMetadata, "id">>
  >;

  coverThumbnail: string | null;

  selectedLabels: string[];
  availableLabels: Label[];

  onToggleLabel: (name: string) => void;

  onAddLabel: () => void;

  onSelectGenre: () => void;

  onManageSetlists: () => void;
  canManageSetlists: boolean;
  onManageContents?: () => void;
  onSelectPages?: () => void;
  selectedPageSummary?: string;
};

const MetadataEditor = ({
  formData,
  setFormData,
  coverThumbnail,
  selectedLabels,
  availableLabels,
  onToggleLabel,
  onAddLabel,
  onSelectGenre,
  onManageSetlists,
  canManageSetlists,
  onManageContents,
  onSelectPages,
  selectedPageSummary
}: MetadataEditorProps) => {
  const { colors } = useAppTheme();
  const optionStyle = (selected: boolean) => ({
    backgroundColor: selected ? colors.selectedBackground : colors.surface,
    borderColor: selected ? colors.accent : colors.border,
  });
  return (
    <ScrollView
      className="flex-1 px-5"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingBottom: 24,
      }}
    >
      {/* Title */}
      <Text className="text-sm font-semibold mt-3 mb-1" style={{ color: colors.text }}>GENERAL</Text>
      <View className="h-px my-2" style={{ backgroundColor: colors.separator }} />

      <View className="flex-row items-start my-3">
        {coverThumbnail && (
          <Image
            source={{ uri: coverThumbnail }}
            style={{
              width: 220,
              height: 270,
              resizeMode: 'contain',
              marginRight: 12,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          />
        )}

        <View style={{ flex: 1 }}>
          <View className="mb-3">
            <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>
              Title
            </Text>

            <TextInput
              cursorColor={colors.accent}
              selectionColor={colors.accent}
              className="border rounded-lg px-4 py-3 text-base" style={{ backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }}
              value={formData.title}
              onChangeText={(text) =>
                setFormData(prev => ({ ...prev, title: text }))
              }
              placeholder="Enter title"
              placeholderTextColor={colors.tertiaryText}
            />
          </View>

          {formData.document_type === "Single Work" ? (
            <>
              <View className="mb-3">
                <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>
                  Composer
                </Text>

                <TextInput
                  cursorColor={colors.accent}
                  selectionColor={colors.accent}
                  className="border rounded-lg px-4 py-3 text-base" style={{ backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }}
                  value={formData.composer}
                  onChangeText={(text) =>
                    setFormData(prev => ({ ...prev, composer: text }))
                  }
                  placeholder="Enter composer name"
                  placeholderTextColor={colors.tertiaryText}
                />
              </View>

              <View>
                <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>
                  Arranger
                </Text>

                <TextInput
                  cursorColor={colors.accent}
                  selectionColor={colors.accent}
                  className="border rounded-lg px-4 py-3 text-base" style={{ backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }}
                  value={formData.arranger}
                  onChangeText={(text) =>
                    setFormData(prev => ({ ...prev, arranger: text }))
                  }
                  placeholder="Enter arranger name"
                  placeholderTextColor={colors.tertiaryText}
                />
              </View>
            </>
          ) : (
            <>
              <View className="mb-3">
                <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>
                  Editor
                </Text>

                <TextInput
                  cursorColor={colors.accent}
                  selectionColor={colors.accent}
                  className="border rounded-lg px-4 py-3 text-base" style={{ backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }}
                  value={formData.editor}
                  onChangeText={(text) =>
                    setFormData(prev => ({ ...prev, editor: text }))
                  }
                  placeholder="Enter editor name"
                  placeholderTextColor={colors.tertiaryText}
                />
              </View>

              <View>
                <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>
                  Publisher
                </Text>

                <TextInput
                  cursorColor={colors.accent}
                  selectionColor={colors.accent}
                  className="border rounded-lg px-4 py-3 text-base" style={{ backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }}
                  value={formData.publisher}
                  onChangeText={(text) =>
                    setFormData(prev => ({ ...prev, publisher: text }))
                  }
                  placeholder="Enter publisher name"
                  placeholderTextColor={colors.tertiaryText}
                />
              </View>
            </>
          )}
        </View>
      </View>

      <Text className="text-sm font-semibold mt-3 mb-1" style={{ color: colors.text }}>MUSIC</Text>
      <View className="h-px my-2" style={{ backgroundColor: colors.separator }} />
      {/* Genre */}
      <View className="my-3">
        <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>Genre</Text>

        <TouchableOpacity
          onPress={onSelectGenre}
          style={{
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 10,
            paddingHorizontal: 14,
            paddingVertical: 12,
          }}
        >
          <Text style={{ fontSize: 16, color: formData.genre ? colors.text : colors.tertiaryText }}>
            {formData.genre || "Select genre"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Document Type */}
      <View className="my-3">
        <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>
          Document Type
        </Text>

        <View className="flex-row flex-wrap mt-2">
          {DOCUMENT_TYPES.map(type => {
            const selected = formData.document_type === type;

            return (
              <TouchableOpacity
                key={type}
                className="border rounded-full py-2 px-3 mr-2 mb-2"
                style={optionStyle(selected)}
                onPress={() =>
                  setFormData(prev => ({
                    ...prev,
                    document_type: type,
                  }))
                }
              >
                <Text
                  className="text-sm" style={{ color: selected ? colors.accent : colors.text }}
                >
                  {type}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <SignatureEditor kind="key" value={formData.key_signature} onChange={key_signature=>setFormData(prev=>({...prev,key_signature}))}/>
      <SignatureEditor kind="time" value={formData.time_signature} onChange={time_signature=>setFormData(prev=>({...prev,time_signature}))}/>

      <Text className="text-sm font-semibold mt-3 mb-1" style={{ color: colors.text }}>DOCUMENT</Text>
      <View className="h-px my-2" style={{ backgroundColor: colors.separator }} />
      {/* Page Count */}
      <View className="my-3">
        <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>Page Count</Text>
        {onSelectPages ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Select pages" onPress={onSelectPages}
            className="border rounded-lg px-4 py-3" style={{backgroundColor:colors.surface,borderColor:colors.border,flexDirection:"row",alignItems:"center",gap:12}}>
            <View style={{flex:1}}>
              <Text style={{fontSize:16,color:colors.text}}>{selectedPageSummary ?? "All pages"}</Text>
              <Text style={{fontSize:13,color:colors.secondaryText,marginTop:3}}>Select pages</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.accent}/>
          </TouchableOpacity>
        ) : (
          <View className="border rounded-lg px-4 py-3" style={{backgroundColor:colors.surface,borderColor:colors.border}}>
            <Text style={{fontSize:16,color:colors.text}}>{formData.page_count || 0} pages</Text>
          </View>
        )}
      </View>

      {/* Rating */}
      {/* {renderRatingSelector()} */}

      {/* Difficulty */}
      {/* {renderDifficultySelector()} */}

      <Text className="text-sm font-semibold mt-3 mb-1" style={{ color: colors.text }}>ORGANISATION</Text>
      <View className="h-px my-2" style={{ backgroundColor: colors.separator }} />

      <View className="my-3">
        <Text className="text-base font-medium mb-2" style={{color:colors.text}}>Contents</Text>
        <TouchableOpacity accessibilityRole="button" disabled={!onManageContents} onPress={onManageContents} style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:10,padding:14,flexDirection:'row',alignItems:'center',gap:12,opacity:onManageContents?1:.5}}>
          <Ionicons name="list-outline" size={22} color={colors.accent}/>
          <View style={{flex:1}}><Text style={{fontSize:16,fontWeight:'600',color:colors.text}}>Manage contents</Text><Text style={{fontSize:13,color:colors.secondaryText,marginTop:3}}>{onManageContents?'Define works, movements and passages':'Save this score before defining its contents'}</Text></View>
          <Ionicons name="chevron-forward" size={20} color={colors.tertiaryText}/>
        </TouchableOpacity>
      </View>

      {/* setlists */}
        <View className="my-3">
          <Text className="text-base font-medium mb-2" style={{ color: colors.text }}>
            Setlists
          </Text>

          <TouchableOpacity
            onPress={onManageSetlists}
            disabled={!canManageSetlists}
            style={{
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 10,
              paddingHorizontal: 14,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              opacity: canManageSetlists
                ? 1
                : 0.5,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: colors.text,
                }}
              >
                Manage Setlists
              </Text>

              <Text
                style={{
                  fontSize: 13,
                  color: colors.secondaryText,
                  marginTop: 3,
                }}
              >
                {canManageSetlists
                  ? "Manage full-score and excerpt occurrences"
                  : "Save this score before adding it to setlists"}
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={20}
              color={colors.tertiaryText}
            />
          </TouchableOpacity>
        </View>

      {/* Labels */}
      <View className="my-3">
        <View className="flex-row justify-between items-center mb-2">
          <Text className="text-base font-medium" style={{ color: colors.text }}>Labels</Text>

          <TouchableOpacity
            onPress={onAddLabel}
            className="px-4 py-2 rounded-md"
            style={{ minHeight: 36, justifyContent: 'center', backgroundColor: colors.accent }}
          >
            <Text className="text-sm font-medium leading-none self-center" style={{ lineHeight: 18, color: colors.onAccent }}>
              + Add Label
            </Text>
          </TouchableOpacity>
        </View>

        <View className="flex-row flex-wrap gap-2">
          {availableLabels.map(label => (
            <TouchableOpacity
              key={label.id}
              className="border rounded-full py-1.5 px-3"
              style={selectedLabels.includes(label.name)
                ? { backgroundColor: colors.labelBackground, borderColor: colors.labelText }
                : optionStyle(false)}
              onPress={() => onToggleLabel(label.name)}
            >
              <Text className="text-sm" style={{ color: selectedLabels.includes(label.name) ? colors.labelText : colors.text }}>
                {label.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

export default MetadataEditor;