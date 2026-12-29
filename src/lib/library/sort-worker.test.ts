import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import {
  runSortPayload,
  SORT_WORKER_SOURCE,
  SORT_WORKER_THRESHOLD,
  type SortJobPayload,
} from "./sort-worker.ts";

type MockFile = {
  id: string;
  name: string;
  kind: "drive#file" | "drive#folder";
  size: number;
  modifiedTime: string;
  rating: number;
  tasteScore: number;
};

const refCollator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });

type WorkerPosted = { id?: number; result?: Int32Array; error?: boolean };

function runInSimulatedWorker(payload: SortJobPayload): { result: Int32Array; transfer: unknown[] } {
  let posted: WorkerPosted | null = null;
  let transferList: unknown[] = [];
  const sandbox: Record<string, unknown> = {
    Intl,
    Int32Array,
    Uint8Array,
    Float64Array,
    Math,
    Array,
    self: {
      onmessage: null as ((event: { data: unknown }) => void) | null,
      postMessage(msg: WorkerPosted, transfer?: unknown[]) {
        posted = msg;
        transferList = transfer || [];
      },
    },
  };
  vm.runInNewContext(SORT_WORKER_SOURCE, sandbox);
  const workerSelf = sandbox.self as { onmessage: ((event: { data: unknown }) => void) | null };
  assert.equal(typeof workerSelf.onmessage, "function");
  workerSelf.onmessage!({ data: { id: 7, ...payload } });
  const msg = posted as WorkerPosted | null;
  assert.ok(msg);
  assert.equal(msg.id, 7);
  assert.equal(msg.error, undefined);
  assert.ok(msg.result instanceof Int32Array);
  return { result: msg.result, transfer: transferList };
}

function referenceSort(files: MockFile[], sort: string, hand?: string[]): MockFile[] {
  let out: MockFile[];
  if (sort === "keep") {
    out = files.slice();
  } else if (sort === "taste") {
    out = files
      .map((file, index) => ({ file, index }))
      .sort((a, b) => {
        const diff = b.file.tasteScore - a.file.tasteScore;
        if (Math.abs(diff) > 1e-9) return diff;
        return a.index - b.index;
      })
      .map((row) => row.file);
  } else {
    out = files.slice().sort((a, b) => {
      const folder = (a.kind === "drive#folder" ? 0 : 1) - (b.kind === "drive#folder" ? 0 : 1);
      if (folder) return folder;
      if (sort === "name") return refCollator.compare(a.name, b.name);
      if (sort === "size") return b.size - a.size;
      if (sort === "score") {
        const rate = b.rating - a.rating;
        if (rate) return rate;
      }
      const bt = b.modifiedTime || "";
      const at = a.modifiedTime || "";
      return bt < at ? -1 : bt > at ? 1 : 0;
    });
  }
  if (!hand?.length) return out;
  const byId = new Map(out.map((file) => [file.id, file]));
  const used = new Set<string>();
  const next: MockFile[] = [];
  for (const id of hand) {
    const hit = byId.get(id);
    if (!hit || used.has(id)) continue;
    used.add(id);
    next.push(hit);
  }
  for (const file of out) if (!used.has(file.id)) next.push(file);
  return next;
}

function buildPayload(files: MockFile[], sort: string, hand?: string[]): SortJobPayload {
  const len = files.length;
  const indices = new Int32Array(len);
  for (let i = 0; i < len; i += 1) indices[i] = i;
  const payload: SortJobPayload = { sort, indices };
  if (hand?.length) {
    const handPos = new Map<string, number>();
    for (let i = 0; i < hand.length; i += 1) if (!handPos.has(hand[i])) handPos.set(hand[i], i);
    const ranks = new Int32Array(len);
    for (let i = 0; i < len; i += 1) ranks[i] = handPos.get(files[i].id) ?? -1;
    payload.handRanks = ranks;
  }
  if (sort === "keep") return payload;
  if (sort === "taste") {
    payload.tasteScores = Float64Array.from(files.map((f) => f.tasteScore));
    return payload;
  }
  payload.folders = Uint8Array.from(files.map((f) => (f.kind === "drive#folder" ? 1 : 0)));
  if (sort === "name") payload.names = files.map((f) => f.name);
  else if (sort === "size") payload.sizes = Float64Array.from(files.map((f) => f.size));
  else if (sort === "score") {
    payload.ratings = Uint8Array.from(files.map((f) => f.rating));
    payload.times = files.map((f) => f.modifiedTime);
  } else {
    payload.times = files.map((f) => f.modifiedTime);
  }
  return payload;
}

function makeFixture(count: number): MockFile[] {
  const prefixes = ["作品", "alpha", "ALPHA", "第", "SSIS-", "測試", "番號", "Clip"];
  const items: MockFile[] = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed;
  };
  for (let i = 0; i < count; i += 1) {
    const r = rand();
    const isFolder = i % 17 === 0;
    const prefix = prefixes[r % prefixes.length];
    const num = (r >>> 4) % 40;
    const name = isFolder ? `${prefix}${num}` : `${prefix}${num}.mp4`;
    const timeBucket = (r >>> 10) % 25;
    const modifiedTime = timeBucket === 0 ? "" : `2026-0${1 + (timeBucket % 9)}-${String(1 + (timeBucket % 28)).padStart(2, "0")}T12:00:00.000Z`;
    const rating = (r >>> 16) % 6;
    const starred = ((r >>> 20) & 3) === 0;
    const tasteScore = (starred ? 50 : 0) + (rating >= 1 ? (rating - 3) * 12 : 0);
    items.push({
      id: `item-${i}`,
      name,
      kind: isFolder ? "drive#folder" : "drive#file",
      size: isFolder ? 0 : ((r >>> 8) % 20) * 1024 * 1024,
      modifiedTime,
      rating,
      tasteScore,
    });
  }
  return items;
}

describe("sort-worker parity", () => {
  it("keeps threshold above first screen", () => {
    assert.ok(SORT_WORKER_THRESHOLD >= 800);
  });

  it("matches reference comparator 100% across all sort modes, ties, folders, and handOrder in both sync and Worker", () => {
    const files = makeFixture(1600);
    const hand = ["item-999", "missing-id", "item-17", "item-4", "item-999", "item-1200"];
    const sorts = ["new", "name", "size", "score", "taste", "keep", "unknown"];

    for (const sort of sorts) {
      for (const activeHand of [undefined, hand]) {
        const expected = referenceSort(files, sort, activeHand).map((f) => f.id);
        const payload = buildPayload(files, sort, activeHand);

        const syncIndices = runSortPayload(payload);
        const syncIds = Array.from(syncIndices, (idx) => files[idx].id);
        assert.deepEqual(syncIds, expected, `sync mismatch for sort=${sort} hand=${Boolean(activeHand)}`);

        const { result: workerIndices, transfer } = runInSimulatedWorker(payload);
        const workerIds = Array.from(workerIndices, (idx) => files[idx].id);
        assert.deepEqual(workerIds, expected, `worker mismatch for sort=${sort} hand=${Boolean(activeHand)}`);
        assert.equal(transfer.length, 1);
        assert.equal(transfer[0], workerIndices.buffer);
      }
    }
  });

  it("preserves exact stability on case-insensitive zh-Hant numeric ties", () => {
    const files: MockFile[] = [
      { id: "a1", name: "ep10.mp4", kind: "drive#file", size: 10, modifiedTime: "2026-01-01", rating: 0, tasteScore: 0 },
      { id: "a2", name: "EP2.mp4", kind: "drive#file", size: 10, modifiedTime: "2026-01-01", rating: 0, tasteScore: 0 },
      { id: "a3", name: "ep2.mp4", kind: "drive#file", size: 10, modifiedTime: "2026-01-01", rating: 0, tasteScore: 0 },
      { id: "a4", name: "EP2.mp4", kind: "drive#file", size: 10, modifiedTime: "2026-01-01", rating: 0, tasteScore: 0 },
      { id: "f1", name: "資料夾10", kind: "drive#folder", size: 0, modifiedTime: "2026-01-01", rating: 0, tasteScore: 0 },
      { id: "f2", name: "資料夾2", kind: "drive#folder", size: 0, modifiedTime: "2026-01-01", rating: 0, tasteScore: 0 },
    ];
    const payload = buildPayload(files, "name");
    const { result } = runInSimulatedWorker(payload);
    assert.deepEqual(
      Array.from(result, (idx) => files[idx].id),
      ["f2", "f1", "a2", "a3", "a4", "a1"],
    );
  });
});
