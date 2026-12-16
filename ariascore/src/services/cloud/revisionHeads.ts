import { CLOUD_PROTOCOL_VERSION, type CloudRevision } from "./types";

export type RevisionResolution =
  | { readonly status: "empty" }
  | { readonly status: "current"; readonly head: CloudRevision }
  | { readonly status: "conflict"; readonly heads: readonly CloudRevision[] };

/**
 * Determine the causal heads of a complete, single-entity revision graph.
 * Input order and device clocks do not matter. A caller must first deduplicate
 * identical replays, fetch missing parents and validate untrusted wire data.
 * Invalid/incomplete graphs fail closed; do not apply partial results locally.
 */
export function resolveRevisionHeads(
  revisions: readonly CloudRevision[],
): RevisionResolution {
  if (revisions.length === 0) return { status: "empty" };

  const entity = revisions[0].entity;
  const byId = new Map<string, CloudRevision>();
  const children = new Map<string, string[]>();
  const remainingParents = new Map<string, number>();

  for (const revision of revisions) {
    if (revision.schemaVersion !== CLOUD_PROTOCOL_VERSION) {
      throw new Error("Unsupported cloud revision schema");
    }
    if (revision.entity.kind !== entity.kind || revision.entity.id !== entity.id) {
      throw new Error("Mixed entities in revision graph");
    }
    if (!revision.revisionId || !revision.deviceId || !revision.entity.id) {
      throw new Error("Missing cloud revision identity");
    }
    if (byId.has(revision.revisionId)) {
      throw new Error("Duplicate cloud revision ID");
    }
    byId.set(revision.revisionId, revision);
    children.set(revision.revisionId, []);
  }

  const ready: string[] = [];
  for (const revision of revisions) {
    const parents = new Set(revision.parentRevisionIds);
    if (parents.size !== revision.parentRevisionIds.length) {
      throw new Error("Duplicate parent revision ID");
    }
    remainingParents.set(revision.revisionId, parents.size);
    if (parents.size === 0) ready.push(revision.revisionId);
    for (const parent of parents) {
      const descendants = children.get(parent);
      if (!descendants) throw new Error("Missing parent revision");
      descendants.push(revision.revisionId);
    }
  }

  // Iterative topological traversal detects cycles without recursive stack growth.
  let visited = 0;
  while (visited < ready.length) {
    const id = ready[visited++];
    for (const child of children.get(id)!) {
      const count = remainingParents.get(child)! - 1;
      remainingParents.set(child, count);
      if (count === 0) ready.push(child);
    }
  }
  if (visited !== revisions.length) throw new Error("Cyclic revision graph");

  const heads = revisions
    .filter((revision) => children.get(revision.revisionId)!.length === 0)
    .sort((a, b) => a.revisionId < b.revisionId ? -1 : a.revisionId > b.revisionId ? 1 : 0);

  if (heads.length === 1) return { status: "current", head: heads[0] };
  return { status: "conflict", heads };
}
