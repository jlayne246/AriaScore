import { resolveRevisionHeads } from "../revisionHeads";
import type { CloudRevision } from "../types";

function put(id: string, parents: string[] = []): CloudRevision {
  return {
    schemaVersion: 1,
    entity: { kind: "score", id: "score-uuid" },
    revisionId: id,
    parentRevisionIds: parents,
    deviceId: "device-uuid",
    operation: "put",
    value: { title: id },
  };
}

function deletion(id: string, parents: string[]): CloudRevision {
  return {
    schemaVersion: 1,
    entity: { kind: "score", id: "score-uuid" },
    revisionId: id,
    parentRevisionIds: parents,
    deviceId: "other-device",
    operation: "delete",
  };
}

describe("cloud revision heads", () => {
  it("handles an empty graph", () => {
    expect(resolveRevisionHeads([])).toEqual({ status: "empty" });
  });

  it("selects a descendant independently of input order", () => {
    const a = put("a");
    const b = put("b", ["a"]);
    const c = put("c", ["b"]);
    expect(resolveRevisionHeads([c, a, b])).toEqual({ status: "current", head: c });
  });

  it("retains competing offline edits in deterministic order", () => {
    const a = put("a");
    const b = put("b", ["a"]);
    const c = put("c", ["a"]);
    expect(resolveRevisionHeads([c, a, b])).toEqual({ status: "conflict", heads: [b, c] });
  });

  it("does not lose edits competing with deletion", () => {
    const a = put("a");
    const b = put("b", ["a"]);
    const c = deletion("c", ["a"]);
    expect(resolveRevisionHeads([a, c, b])).toEqual({ status: "conflict", heads: [b, c] });
  });

  it("keeps a causally newer tombstone as the head", () => {
    const a = put("a");
    const b = deletion("b", ["a"]);
    expect(resolveRevisionHeads([b, a])).toEqual({ status: "current", head: b });
  });

  it("resolves only when a merge revision names both competing parents", () => {
    const a = put("a");
    const b = put("b", ["a"]);
    const c = put("c", ["a"]);
    const d = put("d", ["b", "c"]);
    expect(resolveRevisionHeads([d, c, a, b])).toEqual({ status: "current", head: d });
  });

  it("preserves independent roots as a conflict", () => {
    const a = put("a");
    const b = put("b");
    expect(resolveRevisionHeads([b, a])).toEqual({ status: "conflict", heads: [a, b] });
  });

  it("rejects incomplete or duplicate histories", () => {
    expect(() => resolveRevisionHeads([put("b", ["a"])] )).toThrow("Missing parent");
    expect(() => resolveRevisionHeads([put("a"), put("a")])).toThrow("Duplicate cloud revision");
    expect(() => resolveRevisionHeads([put("a"), put("b", ["a", "a"])]))
      .toThrow("Duplicate parent");
  });

  it("rejects cycles including a self-parent", () => {
    expect(() => resolveRevisionHeads([put("a", ["b"]), put("b", ["a"])]))
      .toThrow("Cyclic");
    expect(() => resolveRevisionHeads([put("a", ["a"])] )).toThrow("Cyclic");
  });

  it("rejects mixed entities", () => {
    const other = { ...put("b"), entity: { kind: "score" as const, id: "other" } };
    expect(() => resolveRevisionHeads([put("a"), other])).toThrow("Mixed entities");
  });
});
