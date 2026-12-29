export type CachedOriginalLink = {
  id: string;
  url: string;
  kind?: string;
  host?: string;
  fast?: boolean;
  gcid?: string;
  mediaId?: string;
};

export type CloudLinkResult = {
  ok: boolean;
  links?: CachedOriginalLink[];
  message?: string;
  code?: string;
  creds?: unknown;
  captchaUrl?: string;
};

export type OnlineResolveResult = {
  ok?: boolean;
  stream?: string;
  cover?: string;
};

const CLOUD_LINK_TTL_MS = 4 * 60 * 1000;
const CLOUD_CACHE_MAX = 200;
const CLOUD_PREFETCH_CONCURRENCY = 2;

const ONLINE_LINK_TTL_MS = 10 * 60 * 1000;
const ONLINE_CACHE_MAX = 120;
const ONLINE_PREFETCH_CONCURRENCY = 1;

type CloudEntry = {
  links: CachedOriginalLink[];
  expiresAt: number;
};

type OnlineEntry = {
  stream: string;
  cover: string;
  expiresAt: number;
};

const cloudCache = new Map<string, CloudEntry>();
const cloudInFlight = new Map<string, Promise<CloudLinkResult>>();
let cloudPrefetchActive = 0;

const onlineCache = new Map<string, OnlineEntry>();
const onlineInFlight = new Map<string, Promise<OnlineResolveResult>>();
let onlinePrefetchActive = 0;

function cloudKey(userId: string, fileId: string) {
  return `${userId || "anon"}:${fileId}`;
}

function touchLimit<K, V>(map: Map<K, V>, max: number) {
  while (map.size > max) {
    const first = map.keys().next();
    if (first.done) break;
    map.delete(first.value);
  }
}

export function getCachedCloudLinks(userId: string, fileId: string, now = Date.now()): CachedOriginalLink[] | null {
  if (!fileId) return null;
  const key = cloudKey(userId, fileId);
  const entry = cloudCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    cloudCache.delete(key);
    return null;
  }
  cloudCache.delete(key);
  cloudCache.set(key, entry);
  return entry.links;
}

export function setCachedCloudLinks(userId: string, fileId: string, links: CachedOriginalLink[], now = Date.now()) {
  if (!fileId || !links.length) return;
  const key = cloudKey(userId, fileId);
  cloudCache.delete(key);
  cloudCache.set(key, { links, expiresAt: now + CLOUD_LINK_TTL_MS });
  touchLimit(cloudCache, CLOUD_CACHE_MAX);
}

export function invalidateCloudLinks(userId: string, fileId?: string) {
  if (!fileId) {
    const prefix = `${userId || "anon"}:`;
    for (const key of Array.from(cloudCache.keys())) {
      if (key.startsWith(prefix)) cloudCache.delete(key);
    }
    return;
  }
  cloudCache.delete(cloudKey(userId, fileId));
}

export function clearLinkCaches() {
  cloudCache.clear();
  cloudInFlight.clear();
  onlineCache.clear();
  onlineInFlight.clear();
}

function runFetcher<T>(fetcher: () => Promise<T>): Promise<T> {
  try {
    return Promise.resolve(fetcher());
  } catch (error) {
    return Promise.reject(error);
  }
}

export async function resolveCloudLink(
  userId: string,
  fileId: string,
  fetcher: () => Promise<CloudLinkResult>,
  options: { bypassCache?: boolean; now?: number } = {},
): Promise<CloudLinkResult> {
  const now = options.now ?? Date.now();
  if (!options.bypassCache) {
    const cached = getCachedCloudLinks(userId, fileId, now);
    if (cached && cached.length) return { ok: true, links: cached };
  }
  const key = cloudKey(userId, fileId);
  if (!options.bypassCache) {
    const existing = cloudInFlight.get(key);
    if (existing) return existing;
  }
  const job = runFetcher(fetcher)
    .then((result) => {
      if (result?.ok && Array.isArray(result.links) && result.links.length) {
        const clean = result.links.filter((link) => link && link.url);
        if (clean.length) setCachedCloudLinks(userId, fileId, clean);
      }
      return result;
    })
    .finally(() => {
      if (cloudInFlight.get(key) === job) cloudInFlight.delete(key);
    });
  cloudInFlight.set(key, job);
  return job;
}

export function prefetchCloudLink(
  userId: string,
  fileId: string,
  fetcher: () => Promise<CloudLinkResult>,
): boolean {
  if (!fileId) return false;
  if (getCachedCloudLinks(userId, fileId)) return false;
  const key = cloudKey(userId, fileId);
  if (cloudInFlight.has(key)) return false;
  if (cloudPrefetchActive >= CLOUD_PREFETCH_CONCURRENCY) return false;
  cloudPrefetchActive += 1;
  void resolveCloudLink(userId, fileId, fetcher)
    .catch(() => undefined)
    .finally(() => {
      cloudPrefetchActive = Math.max(0, cloudPrefetchActive - 1);
    });
  return true;
}

export function getCachedOnlineStream(pageUrl: string, now = Date.now()): OnlineEntry | null {
  if (!pageUrl) return null;
  const entry = onlineCache.get(pageUrl);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    onlineCache.delete(pageUrl);
    return null;
  }
  onlineCache.delete(pageUrl);
  onlineCache.set(pageUrl, entry);
  return entry;
}

export function setCachedOnlineStream(pageUrl: string, stream: string, cover = "", now = Date.now()) {
  if (!pageUrl || !stream) return;
  onlineCache.delete(pageUrl);
  onlineCache.set(pageUrl, { stream, cover, expiresAt: now + ONLINE_LINK_TTL_MS });
  touchLimit(onlineCache, ONLINE_CACHE_MAX);
}

export function invalidateOnlineStream(pageUrl?: string) {
  if (!pageUrl) {
    onlineCache.clear();
    return;
  }
  onlineCache.delete(pageUrl);
}

export async function resolveOnlineLink(
  pageUrl: string,
  fetcher: () => Promise<OnlineResolveResult>,
  options: { bypassCache?: boolean; now?: number } = {},
): Promise<OnlineResolveResult> {
  const now = options.now ?? Date.now();
  if (!options.bypassCache) {
    const cached = getCachedOnlineStream(pageUrl, now);
    if (cached) return { ok: true, stream: cached.stream, cover: cached.cover };
    const existing = onlineInFlight.get(pageUrl);
    if (existing) return existing;
  }
  const job = runFetcher(fetcher)
    .then((result) => {
      if (result?.stream) {
        setCachedOnlineStream(pageUrl, result.stream, result.cover || "");
      }
      return result;
    })
    .finally(() => {
      if (onlineInFlight.get(pageUrl) === job) onlineInFlight.delete(pageUrl);
    });
  onlineInFlight.set(pageUrl, job);
  return job;
}

export function prefetchOnlineLink(
  pageUrl: string,
  fetcher: () => Promise<OnlineResolveResult>,
): boolean {
  if (!pageUrl) return false;
  if (getCachedOnlineStream(pageUrl)) return false;
  if (onlineInFlight.has(pageUrl)) return false;
  if (onlinePrefetchActive >= ONLINE_PREFETCH_CONCURRENCY) return false;
  onlinePrefetchActive += 1;
  void resolveOnlineLink(pageUrl, fetcher)
    .catch(() => undefined)
    .finally(() => {
      onlinePrefetchActive = Math.max(0, onlinePrefetchActive - 1);
    });
  return true;
}
