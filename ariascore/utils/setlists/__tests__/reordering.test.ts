import { applyEntryOrder, createSetlistOrderWriter } from "../reordering";

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

describe("setlist reordering", () => {
  it("orders repeated scores by entry ID and preserves up-to-date entry data", () => {
    const entries = [
      { id: 10, position: 1, musicId: 5, notes: "new notes" },
      { id: 11, position: 2, musicId: 5, notes: "excerpt" },
    ];
    expect(applyEntryOrder(entries, [11, 10])).toEqual([
      { ...entries[1], position: 1 },
      { ...entries[0], position: 2 },
    ]);
    expect(applyEntryOrder(entries, [10, 10])).toBeNull();
    expect(applyEntryOrder(entries, [10, 12])).toBeNull();
    expect(applyEntryOrder(entries, [10])).toBeNull();
  });

  it("serializes writes and saves the latest drop instead of losing it", async () => {
    const first = deferred();
    const final = deferred();
    const calls: number[][] = [];
    const failures: unknown[] = [];
    const writer = createSetlistOrderWriter(ids => {
      calls.push(ids);
      return calls.length === 1 ? first.promise : final.promise;
    }, (_, error) => failures.push(error));

    const done = writer.enqueue([2, 1, 3], [1, 2, 3]);
    await Promise.resolve();
    writer.enqueue([2, 3, 1], [2, 1, 3]);
    writer.enqueue([3, 2, 1], [2, 3, 1]);
    expect(calls).toEqual([[2, 1, 3]]);
    first.resolve();
    await Promise.resolve();
    expect(calls).toEqual([[2, 1, 3], [3, 2, 1]]);
    final.resolve();
    await done;
    expect(writer.isSaving()).toBe(false);
    expect(failures).toEqual([]);
  });

  it("still saves a later complete order after an earlier write fails", async () => {
    const first = deferred();
    const calls: number[][] = [];
    const failures: unknown[] = [];
    const writer = createSetlistOrderWriter(ids => {
      calls.push(ids);
      return calls.length === 1 ? first.promise : Promise.resolve();
    }, (_, error) => failures.push(error));
    const done = writer.enqueue([2, 1, 3], [1, 2, 3]);
    await Promise.resolve();
    writer.enqueue([3, 2, 1], [2, 1, 3]);
    first.reject(new Error("first save failed"));
    await done;
    expect(calls).toEqual([[2, 1, 3], [3, 2, 1]]);
    expect(failures).toEqual([]);
  });

  it("rolls back to the last successful order when the final write fails", async () => {
    const first = deferred();
    const error = new Error("final save failed");
    const failures: unknown[] = [];
    let writes = 0;
    const writer = createSetlistOrderWriter(
      () => ++writes === 1 ? first.promise : Promise.reject(error),
      (confirmed, failure) => failures.push([confirmed, failure]),
    );
    const done = writer.enqueue([2, 1, 3], [1, 2, 3]);
    await Promise.resolve();
    writer.enqueue([3, 2, 1], [2, 1, 3]);
    first.resolve();
    await done;
    expect(failures).toEqual([[[2, 1, 3], error]]);
    expect(writer.isSaving()).toBe(false);
  });
});
