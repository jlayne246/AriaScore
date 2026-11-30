
import React, {
  useMemo,
  useState,
} from "react";

import type {
  SetlistFolderSummary,
} from "../../utils/setlists/types";

import SetlistDialog from "./SetlistDialog";
import SetlistFolderPicker from "./SetlistFolderPicker";

interface Props {
  folder: SetlistFolderSummary;
  folders: SetlistFolderSummary[];

  onCancel: () => void;

  onMove: (
    parentId: number | null
  ) => void | Promise<void>;
}

export default function SetlistMoveModal({
  folder,
  folders,
  onCancel,
  onMove,
}: Props) {
  const [destination, setDestination] =
    useState<number | null>(
      folder.parent_id
    );

  const excludedIds = useMemo(() => {
    const excluded = new Set<number>([
      folder.id,
    ]);

    const pending = [folder.id];

    while (pending.length > 0) {
      const parentId = pending.pop()!;

      for (const child of folders) {
        if (
          child.parent_id === parentId &&
          !excluded.has(child.id)
        ) {
          excluded.add(child.id);
          pending.push(child.id);
        }
      }
    }

    return [...excluded];
  }, [folder.id, folders]);

  return (
    <SetlistDialog
      title="Move Folder"
      description={
        `Choose a new location for "${folder.name}".`
      }
      confirmLabel="Move"
      confirmDisabled={
        destination === folder.parent_id
      }
      onCancel={onCancel}
      onConfirm={() =>
        onMove(destination)
      }
    >
      <SetlistFolderPicker
        mode="single"
        folders={folders}
        excludedIds={excludedIds}
        selectedId={destination}
        onChange={setDestination}
      />
    </SetlistDialog>
  );
}
