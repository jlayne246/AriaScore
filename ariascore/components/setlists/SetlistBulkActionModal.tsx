
import React, { useState } from "react";

import {
  View,
  Text,
  Switch,
} from "react-native";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  SetlistFolderSummary,
  SetlistWithFolders,
} from "../../utils/setlists/types";

import type {
  BulkDuplicateOptions,
} from "../../utils/setlists/bulk";

import type {
  SetlistBulkAction,
} from "./SetlistsSelectionBar";

import SetlistDialog from "./SetlistDialog";
import SetlistFolderPicker from "./SetlistFolderPicker";

export interface BulkActionOptions
  extends BulkDuplicateOptions {
  destinationFolderId: number | null;
}

interface Props {
  action: SetlistBulkAction;

  setlists: SetlistWithFolders[];
  folders: SetlistFolderSummary[];

  sourceFolderId: number | null;

  onCancel: () => void;

  onConfirm: (
    options: BulkActionOptions
  ) => void | Promise<void>;
}

export default function SetlistBulkActionModal({
  action,
  setlists,
  folders,
  sourceFolderId,
  onCancel,
  onConfirm,
}: Props) {
  const { colors } = useAppTheme();

  const [destination, setDestination] =
    useState<number | null>(null);

  const [
    copyReaderSettings,
    setCopyReaderSettings,
  ] = useState(true);

  const hasMemberships = setlists.some(
    setlist => setlist.folder_ids.length > 0
  );

  const [
    copyFolderMemberships,
    setCopyFolderMemberships,
  ] = useState(hasMemberships);

  const count = setlists.length;

  const countLabel =
    `${count} ${count === 1 ? "setlist" : "setlists"}`;

  const pickingDestination =
    action === "add" || action === "move";

  const titles: Record<
    SetlistBulkAction,
    string
  > = {
    add: `Add ${countLabel} to Folder`,
    move: `Move ${countLabel}`,
    duplicate: `Duplicate ${countLabel}`,
    remove: `Remove ${countLabel}`,
    delete: `Delete ${countLabel}`,
  };

  const descriptions: Record<
    SetlistBulkAction,
    string
  > = {
    add:
      "Add the selected setlists to another folder without removing their existing memberships.",

    move:
      "Transfer the current folder memberships. Other folder memberships will remain unchanged.",

    duplicate:
      "Create independent copies with automatically generated unique names.",

    remove:
      "Remove the selected setlists from this folder only. The underlying setlists will be preserved.",

    delete:
      "Permanently delete the selected setlists from all folders. Scores in your Library will not be deleted.",
  };

  const labels: Record<
    SetlistBulkAction,
    string
  > = {
    add: "Add",
    move: "Move",
    duplicate: "Duplicate",
    remove: "Remove",
    delete: "Delete",
  };

  const confirmDisabled =
    count === 0 ||
    (
      pickingDestination &&
      destination === null
    ) ||
    (
      action === "move" &&
      destination === sourceFolderId
    );

  const renderOption = (
    label: string,
    value: boolean,
    onChange: (value: boolean) => void,
    disabled = false
  ) => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text
        style={{
          flex: 1,
          fontSize: 15,
          color: colors.text,
        }}
      >
        {label}
      </Text>

      <Switch
        disabled={disabled}
        value={value}
        onValueChange={onChange}
        thumbColor={
          value
            ? colors.accent
            : colors.thumbInactive
        }
        trackColor={{
          false: colors.trackInactive,
          true: colors.trackActive,
        }}
      />
    </View>
  );

  return (
    <SetlistDialog
      title={titles[action]}
      description={descriptions[action]}
      confirmLabel={labels[action]}
      confirmDisabled={confirmDisabled}
      destructive={action === "delete"}
      onCancel={onCancel}
      onConfirm={() =>
        onConfirm({
          destinationFolderId: destination,
          copyReaderSettings,
          copyFolderMemberships,
        })
      }
    >
      {pickingDestination && (
        <SetlistFolderPicker
          mode="single"
          folders={folders}
          selectedId={destination}
          onChange={setDestination}
          allowRoot={false}
        />
      )}

      {action === "duplicate" && (
        <>
          {renderOption(
            "Copy Reader settings",
            copyReaderSettings,
            setCopyReaderSettings
          )}

          {renderOption(
            "Copy folder memberships",
            copyFolderMemberships,
            setCopyFolderMemberships,
            !hasMemberships
          )}

          <Text
            style={{
              fontSize: 13,
              lineHeight: 20,
              color: colors.secondaryText,
            }}
          >
            Reading progress and opening history
            will not be copied.
          </Text>
        </>
      )}

      <View
        style={{
          borderRadius: 10,
          padding: 12,
          gap: 8,
          backgroundColor:
            colors.surfaceSecondary,
        }}
      >
        {setlists.map(setlist => (
          <Text
            key={setlist.id}
            numberOfLines={1}
            style={{
              color: colors.text,
              fontSize: 14,
            }}
          >
            {setlist.name}
          </Text>
        ))}
      </View>
    </SetlistDialog>
  );
}
