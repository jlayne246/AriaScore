
import React, { useState } from "react";

import { Text } from "react-native";

import { useAppTheme } from "../../utils/theme/useAppTheme";

import type {
  SetlistFolderSummary,
  SetlistWithFolders,
} from "../../utils/setlists/types";

import SetlistDialog from "./SetlistDialog";
import SetlistFolderPicker from "./SetlistFolderPicker";

interface Props {
  setlist: SetlistWithFolders;
  folders: SetlistFolderSummary[];

  onCancel: () => void;

  onSave: (
    folderIds: number[]
  ) => void | Promise<void>;
}

export default function SetlistFolderMembershipModal({
  setlist,
  folders,

  onCancel,
  onSave,
}: Props) {
  const { colors } = useAppTheme();

  const [selectedIds, setSelectedIds] =
    useState<number[]>([
      ...setlist.folder_ids,
    ]);

  const unchanged =
    selectedIds.length ===
      setlist.folder_ids.length &&
    selectedIds.every(id =>
      setlist.folder_ids.includes(id)
    );

  return (
    <SetlistDialog
      title="Organise into Folders"
      description={
        `Choose the folders containing "${setlist.name}".`
      }
      confirmLabel="Save"
      confirmDisabled={unchanged}
      onCancel={onCancel}
      onConfirm={() => onSave(selectedIds)}
    >
      <SetlistFolderPicker
        mode="multiple"
        folders={folders}
        selectedIds={selectedIds}
        onChange={setSelectedIds}
      />

      <Text
        style={{
          fontSize: 13,
          lineHeight: 20,
          color: colors.secondaryText,
        }}
      >
        {selectedIds.length === 0
          ? "This setlist will appear at the root of Setlists."
          : `${selectedIds.length} ${
              selectedIds.length === 1
                ? "folder"
                : "folders"
            } selected.`}
      </Text>
    </SetlistDialog>
  );
}
