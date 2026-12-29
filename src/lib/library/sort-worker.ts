/** 超過此筆數時，完整排序交由背景 Web Worker 執行並以 Transferable Int32Array 零拷貝回傳索引。 */
export const SORT_WORKER_THRESHOLD = 800;

export type SortJobPayload = {
  sort: string;
  /** 通過過濾的項目在原始清單中的索引（嚴格遞增）。 */
  indices: Int32Array;
  /** 1 = 資料夾，0 = 一般檔案。僅在非 keep／taste 時需要。 */
  folders?: Uint8Array;
  /** 手動排序位置（0..H-1），未釘選為 -1。 */
  handRanks?: Int32Array;
  /** sort === "name" 時傳入。 */
  names?: string[];
  /** sort === "size" 時傳入。 */
  sizes?: Float64Array;
  /** sort === "score" 時傳入。 */
  ratings?: Uint8Array;
  /** sort === "new"／"score" 或預設時間排序時傳入。 */
  times?: string[];
  /** sort === "taste" 時傳入。 */
  tasteScores?: Float64Array;
};

const nameCollator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });

/**
 * 以預計算鍵進行穩定排序並回傳排好順序的原始索引陣列。
 * 規則與原先 presentFiles／applyHand／recommendLibrary 完全一致。
 */
export function runSortPayload(payload: SortJobPayload): Int32Array {
  const { sort, indices, folders, handRanks, names, sizes, ratings, times, tasteScores } = payload;
  const len = indices.length;
  if (len === 0) return new Int32Array(0);
  if (sort === "keep" && !handRanks) return indices.slice();

  const handPos: number[] = [];
  const restPos: number[] = [];
  if (handRanks) {
    for (let p = 0; p < len; p += 1) {
      if (handRanks[p] >= 0) handPos.push(p);
      else restPos.push(p);
    }
    if (handPos.length > 1) {
      handPos.sort((a, b) => (handRanks[a] - handRanks[b]) || (a - b));
    }
  } else {
    for (let p = 0; p < len; p += 1) restPos.push(p);
  }

  const result = new Int32Array(len);
  let cursor = 0;
  for (let i = 0; i < handPos.length; i += 1) {
    result[cursor] = indices[handPos[i]];
    cursor += 1;
  }

  if (sort === "keep") {
    for (let i = 0; i < restPos.length; i += 1) {
      result[cursor] = indices[restPos[i]];
      cursor += 1;
    }
    return result;
  }

  if (sort === "taste") {
    if (restPos.length > 1 && tasteScores) {
      restPos.sort((a, b) => {
        const diff = tasteScores[b] - tasteScores[a];
        if (diff > 1e-9 || diff < -1e-9) return diff;
        return a - b;
      });
    }
    for (let i = 0; i < restPos.length; i += 1) {
      result[cursor] = indices[restPos[i]];
      cursor += 1;
    }
    return result;
  }

  const folderPos: number[] = [];
  const filePos: number[] = [];
  if (folders) {
    for (let i = 0; i < restPos.length; i += 1) {
      const p = restPos[i];
      if (folders[p] === 1) folderPos.push(p);
      else filePos.push(p);
    }
  } else {
    for (let i = 0; i < restPos.length; i += 1) filePos.push(restPos[i]);
  }

  const sortBucket = (bucket: number[]) => {
    if (bucket.length <= 1) return;
    if (sort === "name" && names) {
      bucket.sort((a, b) => nameCollator.compare(names[a], names[b]) || (a - b));
    } else if (sort === "size" && sizes) {
      bucket.sort((a, b) => (sizes[b] - sizes[a]) || (a - b));
    } else if (sort === "score" && ratings && times) {
      bucket.sort((a, b) => {
        const rate = ratings[b] - ratings[a];
        if (rate) return rate;
        const bt = times[b];
        const at = times[a];
        return bt < at ? -1 : bt > at ? 1 : (a - b);
      });
    } else if (times) {
      bucket.sort((a, b) => {
        const bt = times[b];
        const at = times[a];
        return bt < at ? -1 : bt > at ? 1 : (a - b);
      });
    }
  };

  sortBucket(folderPos);
  sortBucket(filePos);

  for (let i = 0; i < folderPos.length; i += 1) {
    result[cursor] = indices[folderPos[i]];
    cursor += 1;
  }
  for (let i = 0; i < filePos.length; i += 1) {
    result[cursor] = indices[filePos[i]];
    cursor += 1;
  }
  return result;
}

export const SORT_WORKER_SOURCE = `
const nameCollator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });

function runSort(data) {
  const sort = data.sort;
  const indices = data.indices;
  const folders = data.folders;
  const handRanks = data.handRanks;
  const names = data.names;
  const sizes = data.sizes;
  const ratings = data.ratings;
  const times = data.times;
  const tasteScores = data.tasteScores;
  const len = indices.length;
  if (len === 0) return new Int32Array(0);
  if (sort === "keep" && !handRanks) return indices.slice();

  const handPos = [];
  const restPos = [];
  if (handRanks) {
    for (let p = 0; p < len; p += 1) {
      if (handRanks[p] >= 0) handPos.push(p);
      else restPos.push(p);
    }
    if (handPos.length > 1) {
      handPos.sort((a, b) => (handRanks[a] - handRanks[b]) || (a - b));
    }
  } else {
    for (let p = 0; p < len; p += 1) restPos.push(p);
  }

  const result = new Int32Array(len);
  let cursor = 0;
  for (let i = 0; i < handPos.length; i += 1) {
    result[cursor] = indices[handPos[i]];
    cursor += 1;
  }

  if (sort === "keep") {
    for (let i = 0; i < restPos.length; i += 1) {
      result[cursor] = indices[restPos[i]];
      cursor += 1;
    }
    return result;
  }

  if (sort === "taste") {
    if (restPos.length > 1 && tasteScores) {
      restPos.sort((a, b) => {
        const diff = tasteScores[b] - tasteScores[a];
        if (diff > 1e-9 || diff < -1e-9) return diff;
        return a - b;
      });
    }
    for (let i = 0; i < restPos.length; i += 1) {
      result[cursor] = indices[restPos[i]];
      cursor += 1;
    }
    return result;
  }

  const folderPos = [];
  const filePos = [];
  if (folders) {
    for (let i = 0; i < restPos.length; i += 1) {
      const p = restPos[i];
      if (folders[p] === 1) folderPos.push(p);
      else filePos.push(p);
    }
  } else {
    for (let i = 0; i < restPos.length; i += 1) filePos.push(restPos[i]);
  }

  function sortBucket(bucket) {
    if (bucket.length <= 1) return;
    if (sort === "name" && names) {
      bucket.sort((a, b) => nameCollator.compare(names[a], names[b]) || (a - b));
    } else if (sort === "size" && sizes) {
      bucket.sort((a, b) => (sizes[b] - sizes[a]) || (a - b));
    } else if (sort === "score" && ratings && times) {
      bucket.sort((a, b) => {
        const rate = ratings[b] - ratings[a];
        if (rate) return rate;
        const bt = times[b];
        const at = times[a];
        return bt < at ? -1 : bt > at ? 1 : (a - b);
      });
    } else if (times) {
      bucket.sort((a, b) => {
        const bt = times[b];
        const at = times[a];
        return bt < at ? -1 : bt > at ? 1 : (a - b);
      });
    }
  }

  sortBucket(folderPos);
  sortBucket(filePos);

  for (let i = 0; i < folderPos.length; i += 1) {
    result[cursor] = indices[folderPos[i]];
    cursor += 1;
  }
  for (let i = 0; i < filePos.length; i += 1) {
    result[cursor] = indices[filePos[i]];
    cursor += 1;
  }
  return result;
}

self.onmessage = (event) => {
  const data = event.data || {};
  const id = data.id;
  try {
    const result = runSort(data);
    self.postMessage({ id, result }, [result.buffer]);
  } catch {
    self.postMessage({ id, error: true });
  }
};
`;

type PendingJob = {
  done: (result: Int32Array) => void;
  fail: () => void;
};

let sortWorker: Worker | null | undefined;
let jobSeq = 0;
const pendingJobs = new Map<number, PendingJob>();

function getSortWorker(): Worker | null {
  if (sortWorker !== undefined) return sortWorker;
  if (typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") {
    sortWorker = null;
    return null;
  }
  try {
    const url = URL.createObjectURL(new Blob([SORT_WORKER_SOURCE], { type: "text/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (event) => {
      const msg = event.data as { id?: number; result?: Int32Array; error?: boolean } | null;
      if (!msg || typeof msg.id !== "number") return;
      const job = pendingJobs.get(msg.id);
      if (!job) return;
      pendingJobs.delete(msg.id);
      if (msg.error || !(msg.result instanceof Int32Array)) {
        job.fail();
        return;
      }
      job.done(msg.result);
    };
    worker.onerror = () => {
      sortWorker = null;
      const queued = [...pendingJobs.values()];
      pendingJobs.clear();
      for (const job of queued) job.fail();
    };
    sortWorker = worker;
    return worker;
  } catch {
    sortWorker = null;
    return null;
  }
}

/**
 * 將預計算好的 sort key 送進背景 Web Worker 排序，回傳取消函式。
 * Worker 不可用或失敗時自動降級回主執行緒非同步完成，確保結果 100% 一致。
 */
export function sortPayloadInWorker(
  buildPayload: () => SortJobPayload,
  onDone: (result: Int32Array) => void,
): () => void {
  let live = true;
  const finish = (result: Int32Array) => {
    if (live) onDone(result);
  };
  const fallback = () => {
    if (!live) return;
    const timer = typeof window !== "undefined" ? window.setTimeout(() => {
      if (live) finish(runSortPayload(buildPayload()));
    }, 0) : 0;
    if (!timer && live) finish(runSortPayload(buildPayload()));
  };
  const host = getSortWorker();
  if (!host) {
    let timer = 0;
    if (typeof window !== "undefined") {
      timer = window.setTimeout(() => {
        if (live) finish(runSortPayload(buildPayload()));
      }, 0);
    } else {
      finish(runSortPayload(buildPayload()));
    }
    return () => {
      live = false;
      if (timer && typeof window !== "undefined") window.clearTimeout(timer);
    };
  }
  const id = ++jobSeq;
  const payload = buildPayload();
  const transfer: Transferable[] = [payload.indices.buffer];
  if (payload.folders) transfer.push(payload.folders.buffer);
  if (payload.handRanks) transfer.push(payload.handRanks.buffer);
  if (payload.sizes) transfer.push(payload.sizes.buffer);
  if (payload.ratings) transfer.push(payload.ratings.buffer);
  if (payload.tasteScores) transfer.push(payload.tasteScores.buffer);
  pendingJobs.set(id, { done: finish, fail: fallback });
  try {
    host.postMessage({ id, ...payload }, transfer);
  } catch {
    pendingJobs.delete(id);
    fallback();
  }
  return () => {
    live = false;
    pendingJobs.delete(id);
  };
}
