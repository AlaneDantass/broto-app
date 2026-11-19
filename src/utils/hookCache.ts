import { supabase } from "../lib/supabase";

interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

type CacheListener = () => void;

const dataCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const cacheListeners = new Map<string, Set<CacheListener>>();

// Active fetch tracking for the top progress bar (UX 7)
let activeFetchCount = 0;
const activityListeners = new Set<(count: number) => void>();

function notifyActivity() {
  activityListeners.forEach((cb) => cb(activeFetchCount));
}

export function subscribeFetchActivity(
  listener: (activeCount: number) => void
): () => void {
  activityListeners.add(listener);
  listener(activeFetchCount);
  return () => {
    activityListeners.delete(listener);
  };
}

export function getCachedData<T>(key: string): T | undefined {
  return dataCache.get(key)?.data as T | undefined;
}

export function isCacheFresh(key: string, maxAgeMs = 15_000): boolean {
  const entry = dataCache.get(key);
  if (!entry) return false;
  return Date.now() - entry.updatedAt < maxAgeMs;
}

export function setCachedData<T>(key: string, data: T): void {
  dataCache.set(key, { data, updatedAt: Date.now() });
  const listeners = cacheListeners.get(key);
  if (listeners) {
    listeners.forEach((fn) => fn());
  }
}

export function subscribeCacheKey(
  key: string,
  listener: CacheListener
): () => void {
  let set = cacheListeners.get(key);
  if (!set) {
    set = new Set();
    cacheListeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      cacheListeners.delete(key);
    }
  };
}

export function clearUserCache(userId?: string): void {
  if (!userId) {
    dataCache.clear();
    return;
  }
  for (const key of Array.from(dataCache.keys())) {
    if (key.includes(`:${userId}`)) {
      dataCache.delete(key);
    }
  }
}

export function invalidateCachePrefix(prefix: string): void {
  for (const [key, entry] of dataCache.entries()) {
    if (key.startsWith(prefix)) {
      dataCache.set(key, { ...entry, updatedAt: 0 });
    }
  }
}

/**
 * Deduplicates simultaneous identical fetches across mounted components
 * and notifies listeners + top progress bar once complete.
 */
export async function dedupFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: { force?: boolean; staleTimeMs?: number } = {}
): Promise<T> {
  const { force = false, staleTimeMs = 15_000 } = options;

  if (!force && isCacheFresh(key, staleTimeMs)) {
    return getCachedData<T>(key) as T;
  }

  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  activeFetchCount += 1;
  notifyActivity();

  const promise = fetcher()
    .then((result) => {
      setCachedData(key, result);
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(key);
      activeFetchCount = Math.max(0, activeFetchCount - 1);
      notifyActivity();
    });

  inFlightRequests.set(key, promise);
  return promise;
}

// Shared Realtime subscriptions to prevent duplicate channels per table/user
interface SharedChannelEntry {
  channel: ReturnType<typeof supabase.channel>;
  listeners: Set<() => void>;
}

const sharedChannels = new Map<string, SharedChannelEntry>();

export function subscribeSharedRealtime(
  table: string,
  userId: string,
  onChange: () => void,
  channelKeySuffix = ""
): () => void {
  const key = `${table}:${userId}${channelKeySuffix ? `:${channelKeySuffix}` : ""}`;
  let entry = sharedChannels.get(key);

  if (!entry) {
    const listeners = new Set<() => void>();
    const channel = supabase
      .channel(`shared_${key}_${Math.random().toString(36).slice(2, 7)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: `usuario_id=eq.${userId}`,
        },
        () => {
          listeners.forEach((cb) => cb());
        }
      )
      .subscribe();

    entry = { channel, listeners };
    sharedChannels.set(key, entry);
  }

  entry.listeners.add(onChange);

  return () => {
    const current = sharedChannels.get(key);
    if (!current) return;
    current.listeners.delete(onChange);
    if (current.listeners.size === 0) {
      supabase.removeChannel(current.channel);
      sharedChannels.delete(key);
    }
  };
}
