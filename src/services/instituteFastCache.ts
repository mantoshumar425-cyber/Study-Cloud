import { instituteFetch, isInstituteUnlocked } from './instituteLockService';

interface FastCacheEntry<T = any> {
  data: T;
  savedAt: number;
}

const FAST_LS_KEY = 'sc_inst_fast_v1';
const WARMUP_SS_KEY = 'sc_inst_warmup_at_v1';
const MAX_MEM_ENTRIES = 160;
const MAX_LS_ENTRIES = 36;
const DEFAULT_FRESH_MS = 4 * 60 * 1000; // 4 minutes instant fresh
const DEFAULT_STALE_MS = 6 * 60 * 60 * 1000; // 6 hours instant stale-while-revalidate

const memCache = new Map<string, FastCacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();
const prefetchedUrls = new Set<string>();
let lsLoaded = false;

function ensureLsLoaded() {
  if (lsLoaded) return;
  lsLoaded = true;
  try {
    const raw = localStorage.getItem(FAST_LS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, FastCacheEntry>;
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.savedAt === 'number' && now - v.savedAt < DEFAULT_STALE_MS) {
        memCache.set(k, v);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function flushToLs() {
  try {
    const entries = Array.from(memCache.entries())
      .filter(([, v]) => v && typeof v.savedAt === 'number')
      .sort((a, b) => b[1].savedAt - a[1].savedAt)
      .slice(0, MAX_LS_ENTRIES);

    const obj: Record<string, FastCacheEntry> = {};
    for (const [k, v] of entries) {
      // Keep localStorage under quota by skipping abnormally huge single blobs
      try {
        if (JSON.stringify(v).length <= 180_000) {
          obj[k] = v;
        }
      } catch {
        // skip unserializable entry
      }
    }
    localStorage.setItem(FAST_LS_KEY, JSON.stringify(obj));
  } catch {
    // ignore quota errors
  }
}

export function getFastCached<T = any>(key: string, maxAgeMs = DEFAULT_STALE_MS): FastCacheEntry<T> | null {
  ensureLsLoaded();
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > maxAgeMs) {
    memCache.delete(key);
    return null;
  }
  return entry as FastCacheEntry<T>;
}

export function setFastCached<T = any>(key: string, data: T, persist = true): void {
  ensureLsLoaded();
  if (memCache.has(key)) {
    memCache.delete(key);
  }
  memCache.set(key, { data, savedAt: Date.now() });
  while (memCache.size > MAX_MEM_ENTRIES) {
    const oldestKey = memCache.keys().next().value;
    if (!oldestKey) break;
    memCache.delete(oldestKey);
  }
  if (persist) {
    flushToLs();
  }
}

export async function safeParseJsonResponse<T = any>(res: Response, label = 'Server'): Promise<T> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`${label} returned an empty response (${res.status}).`);
  }
  if (trimmed.startsWith('<')) {
    throw new Error(`${label} server temporarily returned HTML instead of JSON. Please tap Retry.`);
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(`Invalid response from ${label}. Please tap Retry.`);
  }
}

export interface FastFetchOptions {
  cacheKey?: string;
  headers?: Record<string, string>;
  force?: boolean;
  freshMs?: number;
  staleMs?: number;
  persist?: boolean;
  label?: string;
  onBackgroundUpdate?: (freshData: any) => void;
}

export async function fastInstituteFetchJson<T = any>(
  url: string,
  options: FastFetchOptions = {}
): Promise<T> {
  const {
    cacheKey = url,
    headers,
    force = false,
    freshMs = DEFAULT_FRESH_MS,
    staleMs = DEFAULT_STALE_MS,
    persist = true,
    label = 'Institute server',
    onBackgroundUpdate,
  } = options;

  if (!force) {
    const cached = getFastCached<T>(cacheKey, staleMs);
    if (cached) {
      const age = Date.now() - cached.savedAt;
      if (age >= freshMs && !inFlightRequests.has(cacheKey)) {
        // Silent background refresh so UI paints at 0ms while keeping data fresh
        void fetchAndStore<T>(url, cacheKey, headers, persist, label)
          .then((fresh) => {
            if (fresh && onBackgroundUpdate) onBackgroundUpdate(fresh);
          })
          .catch(() => {});
      }
      return cached.data;
    }
  }

  return fetchAndStore<T>(url, cacheKey, headers, persist, label);
}

async function fetchAndStore<T = any>(
  url: string,
  cacheKey: string,
  headers: Record<string, string> | undefined,
  persist: boolean,
  label: string
): Promise<T> {
  const existing = inFlightRequests.get(cacheKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const flight = (async () => {
    const res = await instituteFetch(url, headers ? { headers } : undefined);
    const data = await safeParseJsonResponse<any>(res, label);
    if (!res.ok || data?.success === false) {
      const err = new Error(data?.message || `${label} request failed (${res.status}).`);
      (err as any).status = res.status;
      (err as any).requiresAuth = Boolean(data?.requiresAuth);
      (err as any).needsPwLogin = Boolean(data?.needsPwLogin);
      throw err;
    }
    setFastCached(cacheKey, data, persist);
    return data as T;
  })().finally(() => {
    inFlightRequests.delete(cacheKey);
  });

  inFlightRequests.set(cacheKey, flight);
  return flight;
}

export function prefetchInstituteUrl(
  url: string,
  options?: { cacheKey?: string; headers?: Record<string, string>; persist?: boolean }
): void {
  if (!url || prefetchedUrls.has(url)) return;
  const cacheKey = options?.cacheKey || url;
  if (getFastCached(cacheKey, DEFAULT_FRESH_MS)) {
    prefetchedUrls.add(url);
    return;
  }
  prefetchedUrls.add(url);
  void fetchAndStore(url, cacheKey, options?.headers, options?.persist !== false, 'Prefetch').catch(() => {
    prefetchedUrls.delete(url);
  });
}

export function warmupAllInstitutesClient(): void {
  if (!isInstituteUnlocked()) return;
  try {
    const last = Number(sessionStorage.getItem(WARMUP_SS_KEY) || '0');
    if (last && Date.now() - last < 15 * 60 * 1000) return;
    sessionStorage.setItem(WARMUP_SS_KEY, String(Date.now()));
  } catch {
    // proceed even if sessionStorage blocked
  }
  void instituteFetch('/api/platform/institutes/warmup').catch(() => {});
}
