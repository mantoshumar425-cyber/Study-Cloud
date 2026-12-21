import muxjs from 'mux.js';
import { instituteFetch } from './instituteLockService';

export interface BrowserDownloadProgress {
  percent: number;
  downloadedBytes: number;
  processedSecs: number;
  totalDurationSecs: number;
  speedBytesPerSec?: number;
  etaSecs?: number;
  activeWorkers?: number;
  targetWorkers?: number;
  engineMode?: 'direct' | 'proxy';
}

export interface BrowserDownloadParams {
  url: string;
  format: 'mp4' | 'm4a' | 'pdf';
  isDirectMp4?: boolean;
  durationSecs?: number;
  preferredQuality?: string;
  fileName?: string;
  ref?: string;
  signal?: AbortSignal;
  onProgress?: (progress: BrowserDownloadProgress) => void;
}

export interface BrowserDownloadResult {
  blob: Blob;
  sizeBytes: number;
  durationSecs: number;
  mimeType: string;
}

export interface FallbackInspectOption {
  id: string;
  label: string;
  subLabel: string;
  qualityTag: string;
  format: 'mp4' | 'm4a' | 'pdf';
  url: string;
  estimatedMb?: number;
  isDirectMp4?: boolean;
  isPdf?: boolean;
}

export interface FallbackInspectResult {
  success: boolean;
  mediaType?: 'hls' | 'mp4' | 'audio' | 'pdf' | 'youtube';
  isYoutube?: boolean;
  youtubeUrl?: string;
  suggestedTitle: string;
  durationSecs: number;
  options: FallbackInspectOption[];
}

class SpeedTracker {
  private lastSampleAt = Date.now();
  private lastSampleBytes = 0;
  private emaBps = 0;

  record(totalBytes: number): number {
    const now = Date.now();
    const dtMs = now - this.lastSampleAt;
    if (dtMs >= 200) {
      const dBytes = Math.max(0, totalBytes - this.lastSampleBytes);
      const instant = (dBytes * 1000) / Math.max(1, dtMs);
      this.emaBps = this.emaBps > 0 ? this.emaBps * 0.55 + instant * 0.45 : instant;
      this.lastSampleAt = now;
      this.lastSampleBytes = totalBytes;
    }
    return Math.round(this.emaBps);
  }
}

interface HlsKeyInfo {
  method: string;
  uri: string;
  ivHex?: string;
}

interface HlsSegmentItem {
  index: number;
  url: string;
  duration: number;
  keyInfo: HlsKeyInfo | null;
  mapUri: string | null;
}

const MP4_DIRECT_CHUNK_BYTES = 2 * 1024 * 1024; // 2MB chunks for instant parallel saturation on direct CDN
const MP4_PROXY_CHUNK_BYTES = 1536 * 1024; // 1.5MB chunks via proxy (safely under Vercel 4.5MB limit)
const PDF_PROXY_CHUNK_BYTES = 1536 * 1024; // 1.5MB chunks for large PDFs through Vercel proxy
const HLS_DIRECT_INITIAL_WORKERS = 24; // Start fast on HTTP/2+ direct CDNs
const HLS_DIRECT_MAX_WORKERS = 100; // Adaptive ceiling up to 100 parallel segment streams
const HLS_PROXY_INITIAL_WORKERS = 12; // Fast initial burst through server proxy
const HLS_PROXY_MAX_WORKERS = 24; // Adaptive ceiling on proxy to avoid upstream 429 overload
const HLS_MIN_WORKERS = 4;
const MP4_DIRECT_INITIAL_WORKERS = 12;
const MP4_DIRECT_MAX_WORKERS = 32;
const MP4_PROXY_WORKERS = 6;
const SEGMENT_TIMEOUT_MS = 18000;
const TRANSMUX_FLUSH_BATCH = 16;

const PORTAL_HOST_REGEX =
  /sf\.studybeepro|studybeepro|dylnd2lqy6eys|nexttoppers|missionjeet|rwa|rojgar|yesofficer|vibrant|mastersahab|sachinacademy|futurekul|selectionway|selectionbee|cors\.testfile\.eu\.org/i;

// Remember origins whose browser CORS/auth failed in this tab so we skip redundant failing direct hops
const directBlockedOrigins = new Set<string>();

function inferPortalRef(rawUrl: string, explicitRef?: string): string {
  if (explicitRef) return explicitRef;
  if (/sf\.studybeepro/i.test(rawUrl)) return 'study-fun';
  if (/missionjeet/i.test(rawUrl)) return 'mission-jeet';
  if (/rwa|rojgar/i.test(rawUrl)) return 'rwa';
  if (/yesofficer/i.test(rawUrl)) return 'yes-officer';
  if (/vibrant/i.test(rawUrl)) return 'vibrant';
  if (/mastersahab/i.test(rawUrl)) return 'master-sahab';
  if (/sachinacademy/i.test(rawUrl)) return 'sachin-academy';
  if (/futurekul/i.test(rawUrl)) return 'futurekul';
  if (/selectionway|selectionbee/i.test(rawUrl)) return 'selection-way';
  if (/studybeepro|dylnd2lqy6eys|nexttoppers/i.test(rawUrl)) return 'nt';
  return '';
}

function unwrapProxyMediaUrl(
  rawUrl: string,
  explicitRef?: string
): { directUrl: string; sig: string; ref: string } {
  let current = String(rawUrl || '').trim();
  let sig = '';
  let ref = explicitRef || '';

  for (let depth = 0; depth < 3; depth++) {
    if (!current.startsWith('/api/hls-proxy') && !current.startsWith('/api/pdf-proxy')) {
      try {
        const parsedAbs = new URL(current);
        if (
          typeof window !== 'undefined' &&
          parsedAbs.origin === window.location.origin &&
          (parsedAbs.pathname === '/api/hls-proxy' || parsedAbs.pathname === '/api/pdf-proxy')
        ) {
          current = `${parsedAbs.pathname}${parsedAbs.search}`;
        } else {
          break;
        }
      } catch {
        break;
      }
    }

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
      const parsed = new URL(current, origin);
      const inner = parsed.searchParams.get('url') || '';
      const qSig = parsed.searchParams.get('sig') || '';
      const qRef = parsed.searchParams.get('ref') || '';
      if (qSig && !sig) sig = qSig;
      if (qRef && !ref) ref = qRef;
      if (!inner) break;
      current = inner;
    } catch {
      break;
    }
  }

  current = current.replace(/^https?:\/\/cors\.testfile\.eu\.org\//i, 'https://');

  if (sig && current.startsWith('http') && !/(Signature=|Policy=|Key-Pair-Id=|Expires=)/i.test(current)) {
    const sep = current.includes('?') ? '&' : '?';
    current = `${current}${sep}${sig.replace(/^[?&]+/, '')}`;
  }

  return {
    directUrl: current,
    sig,
    ref: inferPortalRef(current, ref),
  };
}

function toHlsProxyUrl(rawUrl: string, ref?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const inferredRef = inferPortalRef(trimmed, ref);
  const refSuffix = inferredRef ? `&ref=${encodeURIComponent(inferredRef)}` : '';

  if (trimmed.startsWith('/api/hls-proxy')) {
    if (inferredRef && !/[?&]ref=/.test(trimmed)) {
      return `${trimmed}${trimmed.includes('?') ? '&' : '?'}ref=${encodeURIComponent(inferredRef)}`;
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    if (parsed.pathname === '/api/hls-proxy') {
      if (inferredRef && !parsed.searchParams.has('ref')) {
        parsed.searchParams.set('ref', inferredRef);
      }
      return `${parsed.pathname}${parsed.search}`;
    }
    const rawSig = parsed.search ? parsed.search.slice(1) : '';
    const sig = /(Signature=|Policy=|Key-Pair-Id=|Expires=)/i.test(rawSig) ? rawSig : '';
    return `/api/hls-proxy?url=${encodeURIComponent(trimmed)}${sig ? `&sig=${encodeURIComponent(sig)}` : ''}${refSuffix}`;
  } catch {
    return `/api/hls-proxy?url=${encodeURIComponent(trimmed)}${refSuffix}`;
  }
}

function toPdfProxyUrl(rawUrl: string, fileName?: string, ref?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/pdf-proxy')) {
    try {
      const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
      if (fileName && !parsed.searchParams.has('name')) parsed.searchParams.set('name', fileName);
      if (ref && !parsed.searchParams.has('ref')) parsed.searchParams.set('ref', ref);
      parsed.searchParams.set('download', '1');
      return `${parsed.pathname}${parsed.search}`;
    } catch {
      return trimmed;
    }
  }
  const qs = new URLSearchParams({
    url: trimmed,
    name: fileName || 'study-notes.pdf',
    download: '1',
  });
  if (ref) qs.set('ref', ref);
  return `/api/pdf-proxy?${qs.toString()}`;
}

function canAttemptDirectFetch(directUrl: string, ref?: string): boolean {
  if (!directUrl.startsWith('https://')) return false;
  if (ref) return false;
  if (PORTAL_HOST_REGEX.test(directUrl)) return false;
  try {
    const parsed = new URL(directUrl);
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return false;
    }
    if (directBlockedOrigins.has(parsed.origin)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function resolveRelativeUrl(uri: string, baseUrl: string): string {
  const trimmed = uri.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith('/api/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return trimmed;
  }
}

function parseAttributes(attrLine: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([A-Z0-9-]+)=("([^"]*)"|([^,]*))/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrLine)) !== null) {
    const key = match[1].toUpperCase();
    const val = match[3] !== undefined ? match[3] : match[4];
    attrs[key] = (val || '').trim();
  }
  return attrs;
}

function buildIvBytes(ivHex: string | undefined, sequenceNum: number): Uint8Array<ArrayBuffer> {
  const iv = new Uint8Array(new ArrayBuffer(16));
  if (ivHex) {
    const clean = ivHex.replace(/^0x/i, '').padStart(32, '0').slice(-32);
    for (let i = 0; i < 16; i++) {
      iv[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
    }
    return iv;
  }
  // RFC 8216 default IV: 16-byte big-endian media sequence number
  let val = Math.max(0, Math.floor(sequenceNum));
  for (let i = 15; i >= 8 && val > 0; i--) {
    iv[i] = val & 0xff;
    val = Math.floor(val / 256);
  }
  return iv;
}

function createLinkedAbortSignal(
  parentSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort(new DOMException('Download cancelled', 'AbortError'));
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Request timeout', 'TimeoutError'));
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    },
  };
}

class HttpStatusError extends Error {
  status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  attempts = 5,
  timeoutMs = SEGMENT_TIMEOUT_MS
): Promise<Response> {
  let lastErr: any;
  for (let i = 0; i < attempts; i++) {
    if (init.signal?.aborted) {
      throw new DOMException('Download cancelled', 'AbortError');
    }
    const linked = createLinkedAbortSignal(init.signal ?? undefined, timeoutMs);
    try {
      const res = await instituteFetch(url, { ...init, signal: linked.signal });
      if (!res.ok && res.status !== 206) {
        throw new HttpStatusError(res.status);
      }
      return res;
    } catch (err: any) {
      if (init.signal?.aborted) {
        throw new DOMException('Download cancelled', 'AbortError');
      }
      if (err?.name === 'AbortError' && !linked.didTimeout()) {
        throw new DOMException('Download cancelled', 'AbortError');
      }
      lastErr = linked.didTimeout() ? new Error('Segment timeout') : err;
      if (i < attempts - 1) {
        const isThrottle = err instanceof HttpStatusError && (err.status === 429 || err.status === 503);
        const baseDelay = isThrottle ? 450 : 160;
        const jitter = Math.floor(Math.random() * 140);
        const delayMs = baseDelay * Math.pow(1.6, i) + jitter;
        await new Promise((r) => setTimeout(r, delayMs));
      }
    } finally {
      linked.cleanup();
    }
  }
  throw lastErr || new Error('Network request failed');
}

async function smartMediaFetch(
  rawOrProxiedUrl: string,
  init: RequestInit,
  explicitRef?: string,
  proxyKind: 'hls' | 'pdf' = 'hls',
  fileName?: string
): Promise<{ response: Response; usedDirect: boolean; directUrl: string; resolvedRef: string }> {
  const { directUrl, ref } = unwrapProxyMediaUrl(rawOrProxiedUrl, explicitRef);
  const proxyUrl =
    proxyKind === 'pdf'
      ? toPdfProxyUrl(directUrl, fileName, ref)
      : toHlsProxyUrl(directUrl, ref);

  if (canAttemptDirectFetch(directUrl, ref)) {
    let origin = '';
    try {
      origin = new URL(directUrl).origin;
    } catch {
      origin = '';
    }

    try {
      const directHeaders = new Headers();
      if (init.headers) {
        const reqH = new Headers(init.headers);
        const rangeVal = reqH.get('Range');
        if (rangeVal) directHeaders.set('Range', rangeVal);
      }
      const linked = createLinkedAbortSignal(init.signal ?? undefined, SEGMENT_TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch(directUrl, {
          method: init.method || 'GET',
          headers: directHeaders,
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          signal: linked.signal,
        });
      } finally {
        linked.cleanup();
      }

      if (res.ok || res.status === 206) {
        return { response: res, usedDirect: true, directUrl, resolvedRef: ref };
      }

      // Expired signature / hotlink guard / auth -> remember origin and fall back to server proxy
      if (origin && (res.status === 401 || res.status === 403)) {
        directBlockedOrigins.add(origin);
      }
    } catch (err: any) {
      if (init.signal?.aborted) {
        throw new DOMException('Download cancelled', 'AbortError');
      }
      if (err?.name === 'AbortError') {
        throw new DOMException('Download cancelled', 'AbortError');
      }
      // CORS rejection or direct network block -> skip direct fetch for this origin in future calls
      if (origin) {
        directBlockedOrigins.add(origin);
      }
    }
  }

  const res = await fetchWithRetry(proxyUrl, init, 5);
  return { response: res, usedDirect: false, directUrl, resolvedRef: ref };
}

async function downloadPdfDocument(
  rawUrl: string,
  fileName: string | undefined,
  signal: AbortSignal | undefined,
  onProgress?: (p: BrowserDownloadProgress) => void,
  ref?: string
): Promise<BrowserDownloadResult> {
  const tracker = new SpeedTracker();
  const { directUrl, ref: resolvedRef } = unwrapProxyMediaUrl(rawUrl, ref);
  const tryDirect = canAttemptDirectFetch(directUrl, resolvedRef);

  // Use Range on proxy requests so large PDFs (>4.5MB) download in 1.5MB chunks on Vercel without 413 payload errors
  const firstInit: RequestInit = tryDirect
    ? { signal }
    : { headers: { Range: `bytes=0-${PDF_PROXY_CHUNK_BYTES - 1}` }, signal };

  let { response: firstRes, usedDirect } = await smartMediaFetch(
    rawUrl,
    firstInit,
    resolvedRef,
    'pdf',
    fileName
  );

  // If Range wasn't supported cleanly (416), retry as plain GET
  if (!tryDirect && firstRes.status === 416) {
    const plain = await smartMediaFetch(rawUrl, { signal }, resolvedRef, 'pdf', fileName);
    firstRes = plain.response;
    usedDirect = plain.usedDirect;
  }

  const resolvedType =
    firstRes.headers.get('content-type')?.split(';')[0].trim() || 'application/pdf';

  if (firstRes.status === 206) {
    const contentRange = firstRes.headers.get('content-range') || '';
    const totalMatch = contentRange.match(/\/(\d+)$/);
    const firstBuf = new Uint8Array(await firstRes.arrayBuffer());
    const totalBytes = totalMatch ? Number(totalMatch[1]) : firstBuf.byteLength;

    if (!totalBytes || firstBuf.byteLength >= totalBytes) {
      const blob = new Blob([firstBuf], { type: resolvedType });
      onProgress?.({
        percent: 95,
        downloadedBytes: blob.size,
        processedSecs: 0,
        totalDurationSecs: 0,
      });
      return { blob, sizeBytes: blob.size, durationSecs: 0, mimeType: resolvedType };
    }

    const totalChunks = Math.ceil(totalBytes / PDF_PROXY_CHUNK_BYTES);
    const parts: BlobPart[] = new Array(totalChunks);
    parts[0] = firstBuf;
    let received = firstBuf.byteLength;
    let nextIdx = 1;
    const workers = Math.min(MP4_PROXY_WORKERS, Math.max(1, totalChunks - 1));

    const runWorker = async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= totalChunks) return;
        const start = idx * PDF_PROXY_CHUNK_BYTES;
        const end = Math.min(totalBytes - 1, start + PDF_PROXY_CHUNK_BYTES - 1);
        const { response } = await smartMediaFetch(
          rawUrl,
          { headers: { Range: `bytes=${start}-${end}` }, signal },
          resolvedRef,
          'pdf',
          fileName
        );
        const chunk = new Uint8Array(await response.arrayBuffer());
        parts[idx] = chunk;
        received += chunk.byteLength;
        const speedBytesPerSec = tracker.record(received);
        const etaSecs =
          speedBytesPerSec > 0
            ? Math.max(0, Math.round((totalBytes - received) / speedBytesPerSec))
            : undefined;
        onProgress?.({
          percent: Math.min(95, Math.max(5, Math.round((received / totalBytes) * 95))),
          downloadedBytes: received,
          processedSecs: 0,
          totalDurationSecs: 0,
          speedBytesPerSec,
          etaSecs,
        });
      }
    };

    await Promise.all(Array.from({ length: workers }, () => runWorker()));
    const blob = new Blob(parts, { type: resolvedType });
    return { blob, sizeBytes: blob.size, durationSecs: 0, mimeType: resolvedType };
  }

  const contentLen = Number(firstRes.headers.get('content-length') || 0);
  if (firstRes.body) {
    const reader = firstRes.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new DOMException('Download cancelled', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(new Uint8Array(value));
        received += value.byteLength;
        const speedBytesPerSec = tracker.record(received);
        const pct =
          contentLen > 0
            ? Math.min(95, Math.max(5, Math.round((received / contentLen) * 95)))
            : Math.min(90, 20 + Math.round(received / (150 * 1024)));
        const etaSecs =
          contentLen > 0 && speedBytesPerSec > 0
            ? Math.max(0, Math.round((contentLen - received) / speedBytesPerSec))
            : undefined;
        onProgress?.({
          percent: pct,
          downloadedBytes: received,
          processedSecs: 0,
          totalDurationSecs: 0,
          speedBytesPerSec,
          etaSecs,
        });
      }
    }
    const blob = new Blob(chunks, { type: resolvedType });
    return { blob, sizeBytes: blob.size, durationSecs: 0, mimeType: resolvedType };
  }

  const ab = await firstRes.arrayBuffer();
  const blob = new Blob([ab], { type: resolvedType });
  onProgress?.({
    percent: 95,
    downloadedBytes: blob.size,
    processedSecs: 0,
    totalDurationSecs: 0,
  });
  return { blob, sizeBytes: blob.size, durationSecs: 0, mimeType: resolvedType };
}

async function downloadDirectMp4(
  rawUrl: string,
  durationSecs: number,
  signal: AbortSignal | undefined,
  onProgress?: (p: BrowserDownloadProgress) => void,
  ref?: string
): Promise<BrowserDownloadResult> {
  const tracker = new SpeedTracker();
  const { directUrl, ref: resolvedRef } = unwrapProxyMediaUrl(rawUrl, ref);
  const preferDirect = canAttemptDirectFetch(directUrl, resolvedRef);
  const initialChunkSize = preferDirect ? MP4_DIRECT_CHUNK_BYTES : MP4_PROXY_CHUNK_BYTES;

  const { response: firstRes, usedDirect } = await smartMediaFetch(
    rawUrl,
    {
      headers: { Range: `bytes=0-${initialChunkSize - 1}` },
      signal,
    },
    resolvedRef,
    'hls'
  );

  if (firstRes.status === 206) {
    const contentRange = firstRes.headers.get('content-range') || '';
    const totalMatch = contentRange.match(/\/(\d+)$/);
    const firstBuf = new Uint8Array(await firstRes.arrayBuffer());
    const totalBytes = totalMatch ? Number(totalMatch[1]) : firstBuf.byteLength;

    if (!totalBytes || firstBuf.byteLength >= totalBytes) {
      const blob = new Blob([firstBuf], { type: 'video/mp4' });
      onProgress?.({
        percent: 94,
        downloadedBytes: blob.size,
        processedSecs: durationSecs,
        totalDurationSecs: durationSecs,
      });
      return { blob, sizeBytes: blob.size, durationSecs, mimeType: 'video/mp4' };
    }

    const chunkBytes = usedDirect ? MP4_DIRECT_CHUNK_BYTES : MP4_PROXY_CHUNK_BYTES;
    const initialWorkers = usedDirect ? MP4_DIRECT_INITIAL_WORKERS : MP4_PROXY_WORKERS;
    const maxWorkers = usedDirect ? MP4_DIRECT_MAX_WORKERS : MP4_PROXY_WORKERS;
    const engineMode: 'direct' | 'proxy' = usedDirect ? 'direct' : 'proxy';

    // Account for the exact first chunk offset (firstBuf.byteLength may differ from chunkBytes if probe fell back)
    const remainingStart = firstBuf.byteLength;
    const remainingTotal = Math.max(0, totalBytes - remainingStart);
    const tailChunksCount = Math.ceil(remainingTotal / chunkBytes);
    const parts: BlobPart[] = new Array(1 + tailChunksCount);
    parts[0] = firstBuf;
    let received = firstBuf.byteLength;
    let lastEmitAt = 0;

    let targetWorkers = Math.min(initialWorkers, Math.max(1, tailChunksCount));
    let activeWorkers = 0;
    let spawnedWorkers = 0;
    let successStreak = 0;
    let nextTailIdx = 0;
    let firstError: unknown = null;

    onProgress?.({
      percent: Math.min(95, Math.max(2, Math.round((received / totalBytes) * 95))),
      downloadedBytes: received,
      processedSecs: Math.round((received / totalBytes) * durationSecs),
      totalDurationSecs: durationSecs,
      activeWorkers: 0,
      targetWorkers,
      engineMode,
    });

    const workerPromises: Promise<void>[] = [];

    const spawnMp4Workers = () => {
      while (spawnedWorkers < Math.min(targetWorkers, tailChunksCount) && nextTailIdx < tailChunksCount && !firstError) {
        const workerSlot = spawnedWorkers++;
        workerPromises.push(runWorker(workerSlot));
      }
    };

    const runWorker = async (workerSlot: number) => {
      while (!firstError) {
        if (workerSlot >= targetWorkers) {
          await new Promise((r) => setTimeout(r, 80));
          continue;
        }
        const tailIdx = nextTailIdx++;
        if (tailIdx >= tailChunksCount) return;
        const start = remainingStart + tailIdx * chunkBytes;
        const end = Math.min(totalBytes - 1, start + chunkBytes - 1);
        activeWorkers += 1;
        try {
          const { response } = await smartMediaFetch(
            rawUrl,
            { headers: { Range: `bytes=${start}-${end}` }, signal },
            resolvedRef,
            'hls'
          );
          const chunk = new Uint8Array(await response.arrayBuffer());
          parts[1 + tailIdx] = chunk;
          received += chunk.byteLength;
          successStreak += 1;
          if (usedDirect && successStreak >= Math.max(4, Math.floor(targetWorkers / 2)) && targetWorkers < maxWorkers) {
            successStreak = 0;
            targetWorkers = Math.min(maxWorkers, targetWorkers + 4);
            spawnMp4Workers();
          }
          const speedBytesPerSec = tracker.record(received);
          const now = Date.now();
          if (now - lastEmitAt >= 110 || received >= totalBytes) {
            lastEmitAt = now;
            const etaSecs =
              speedBytesPerSec > 0
                ? Math.max(0, Math.round((totalBytes - received) / speedBytesPerSec))
                : undefined;
            onProgress?.({
              percent: Math.min(95, Math.max(2, Math.round((received / totalBytes) * 95))),
              downloadedBytes: received,
              processedSecs: Math.round((received / totalBytes) * durationSecs),
              totalDurationSecs: durationSecs,
              speedBytesPerSec,
              etaSecs,
              activeWorkers,
              targetWorkers,
              engineMode,
            });
          }
        } catch (err) {
          successStreak = 0;
          if (targetWorkers > HLS_MIN_WORKERS) {
            targetWorkers = Math.max(HLS_MIN_WORKERS, Math.floor(targetWorkers * 0.65));
          }
          firstError = err;
          return;
        } finally {
          activeWorkers = Math.max(0, activeWorkers - 1);
        }
      }
    };

    if (tailChunksCount > 0) {
      spawnMp4Workers();
      // Wait dynamically for all spawned workers (including any ramped up mid-download)
      let awaited = 0;
      while (awaited < workerPromises.length) {
        const batch = workerPromises.slice(awaited);
        awaited = workerPromises.length;
        await Promise.all(batch);
      }
      if (firstError) throw firstError;
    }
    const blob = new Blob(parts, { type: 'video/mp4' });
    return { blob, sizeBytes: blob.size, durationSecs, mimeType: 'video/mp4' };
  }

  // Fallback for 200 OK without Range support
  const contentLen = Number(firstRes.headers.get('content-length') || 0);
  if (firstRes.body) {
    const reader = firstRes.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    let lastEmitAt = 0;
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new DOMException('Download cancelled', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(new Uint8Array(value));
        received += value.byteLength;
        const speedBytesPerSec = tracker.record(received);
        const now = Date.now();
        if (now - lastEmitAt >= 120) {
          lastEmitAt = now;
          const pct =
            contentLen > 0
              ? Math.min(95, Math.max(2, Math.round((received / contentLen) * 95)))
              : 45;
          onProgress?.({
            percent: pct,
            downloadedBytes: received,
            processedSecs: durationSecs,
            totalDurationSecs: durationSecs,
            speedBytesPerSec,
          });
        }
      }
    }
    const blob = new Blob(chunks, { type: 'video/mp4' });
    return { blob, sizeBytes: blob.size, durationSecs, mimeType: 'video/mp4' };
  }

  const ab = await firstRes.arrayBuffer();
  const blob = new Blob([ab], { type: 'video/mp4' });
  onProgress?.({
    percent: 95,
    downloadedBytes: blob.size,
    processedSecs: durationSecs,
    totalDurationSecs: durationSecs,
  });
  return { blob, sizeBytes: blob.size, durationSecs, mimeType: 'video/mp4' };
}

async function fetchHlsPlaylistText(
  rawUrl: string,
  signal: AbortSignal | undefined,
  ref?: string
): Promise<{ text: string; requestUrl: string; usedDirect: boolean }> {
  const { response, usedDirect, directUrl } = await smartMediaFetch(
    rawUrl,
    { signal },
    ref,
    'hls'
  );
  const text = await response.text();
  return { text, requestUrl: directUrl, usedDirect };
}

function parseMasterVariants(
  masterText: string,
  baseUrl: string
): Array<{ height: number; bandwidth: number; label: string; url: string }> {
  const lines = masterText.split(/\r?\n/);
  const variants: Array<{ height: number; bandwidth: number; label: string; url: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
      const nameMatch = line.match(/NAME="?(\d{3,4})p"?/i);
      const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
      const height = resMatch
        ? Number(resMatch[1])
        : nameMatch
        ? Number(nameMatch[1])
        : 480;
      const bandwidth = bwMatch ? Number(bwMatch[1]) : 800000;
      for (let j = i + 1; j < lines.length; j++) {
        const nextLine = lines[j].trim();
        if (!nextLine) continue;
        if (nextLine.startsWith('#')) continue;
        const resolved = resolveRelativeUrl(nextLine, baseUrl);
        variants.push({
          height,
          bandwidth,
          label: `${height}p`,
          url: resolved,
        });
        break;
      }
    }
  }

  variants.sort((a, b) => a.bandwidth - b.bandwidth);
  return variants;
}

function pickVariantFromMaster(
  masterText: string,
  baseUrl: string,
  preferLowest: boolean,
  preferredQuality?: string
): string | null {
  const variants = parseMasterVariants(masterText, baseUrl);
  if (variants.length === 0) return null;
  if (preferLowest) return variants[0].url;
  const targetNum = parseInt(String(preferredQuality || ''), 10);
  if (Number.isFinite(targetNum) && targetNum > 0) {
    let best = variants[0];
    let bestDiff = Math.abs(best.height - targetNum);
    for (const v of variants) {
      const diff = Math.abs(v.height - targetNum);
      if (diff < bestDiff) {
        best = v;
        bestDiff = diff;
      }
    }
    return best.url;
  }
  return variants[variants.length - 1].url;
}

function parseMediaPlaylist(
  playlistText: string,
  baseUrl: string
): {
  mediaSequence: number;
  totalDurationSecs: number;
  segments: HlsSegmentItem[];
} {
  const lines = playlistText.split(/\r?\n/);
  let mediaSequence = 0;
  let currentDuration = 0;
  let totalDurationSecs = 0;
  let currentKey: HlsKeyInfo | null = null;
  let currentMapUri: string | null = null;
  const segments: HlsSegmentItem[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
      const seq = Number(line.split(':')[1]);
      if (Number.isFinite(seq)) mediaSequence = seq;
      continue;
    }

    if (line.startsWith('#EXT-X-KEY:')) {
      const attrs = parseAttributes(line.slice('#EXT-X-KEY:'.length));
      const method = (attrs.METHOD || 'NONE').toUpperCase();
      if (method === 'NONE' || !attrs.URI) {
        currentKey = null;
      } else {
        currentKey = {
          method,
          uri: resolveRelativeUrl(attrs.URI, baseUrl),
          ivHex: attrs.IV,
        };
      }
      continue;
    }

    if (line.startsWith('#EXT-X-MAP:')) {
      const attrs = parseAttributes(line.slice('#EXT-X-MAP:'.length));
      if (attrs.URI) {
        currentMapUri = resolveRelativeUrl(attrs.URI, baseUrl);
      }
      continue;
    }

    if (line.startsWith('#EXTINF:')) {
      const sec = parseFloat(line.slice('#EXTINF:'.length).split(',')[0]);
      currentDuration = Number.isFinite(sec) ? sec : 0;
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    const segUrl = resolveRelativeUrl(line, baseUrl);
    const idx = segments.length;
    segments.push({
      index: idx,
      url: segUrl,
      duration: currentDuration,
      keyInfo: currentKey ? { ...currentKey } : null,
      mapUri: currentMapUri,
    });
    totalDurationSecs += currentDuration;
    currentDuration = 0;
  }

  return {
    mediaSequence,
    totalDurationSecs,
    segments,
  };
}

function deriveClientSuggestedTitle(url: string): string {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    const segs = parsed.pathname.split('/').filter(Boolean);
    const last = segs[segs.length - 1] || '';
    const cleaned = decodeURIComponent(last)
      .replace(/\.(m3u8|mp4|m4a|mp3|webm|pdf)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    if (cleaned && !/^(master|main|index|playlist|stream)$/i.test(cleaned)) {
      return cleaned.slice(0, 80);
    }
  } catch {
    // ignore
  }
  return 'Lecture Video';
}

export async function inspectUrlInBrowserFallback(params: {
  url: string;
  isDirectMp4?: boolean;
  ref?: string;
  signal?: AbortSignal;
}): Promise<FallbackInspectResult> {
  const { directUrl, ref } = unwrapProxyMediaUrl(params.url, params.ref);
  if (!directUrl) {
    throw new Error('Video or file URL missing');
  }

  const ytMatch = directUrl.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
  );
  if (ytMatch?.[1]) {
    return {
      success: true,
      mediaType: 'youtube',
      isYoutube: true,
      youtubeUrl: `https://www.youtube.com/watch?v=${ytMatch[1]}`,
      suggestedTitle: 'YouTube Video Lecture',
      durationSecs: 0,
      options: [],
    };
  }

  const suggestedTitle = deriveClientSuggestedTitle(directUrl);

  if (/\.pdf(\?|$)/i.test(directUrl) || params.url.startsWith('/api/pdf-proxy')) {
    return {
      success: true,
      mediaType: 'pdf',
      suggestedTitle,
      durationSecs: 0,
      options: [
        {
          id: 'pdf-doc',
          label: 'PDF Notes / Document',
          subLabel: 'Save PDF to Offline Vault & Device',
          qualityTag: 'PDF',
          format: 'pdf',
          url: directUrl,
          isPdf: true,
        },
      ],
    };
  }

  if (params.isDirectMp4 || /\.(mp4|m4a|mp3|webm)(\?|$)/i.test(directUrl)) {
    const isAudioOnly = /\.(m4a|mp3)(\?|$)/i.test(directUrl);
    return {
      success: true,
      mediaType: isAudioOnly ? 'audio' : 'mp4',
      suggestedTitle,
      durationSecs: 0,
      options: isAudioOnly
        ? [
            {
              id: 'm4a-audio',
              label: 'Audio Only (M4A)',
              subLabel: 'Direct Audio File',
              qualityTag: 'Audio',
              format: 'm4a',
              url: directUrl,
              isDirectMp4: true,
            },
          ]
        : [
            {
              id: 'mp4-hd',
              label: 'HD MP4 Video',
              subLabel: 'Original MP4 Stream',
              qualityTag: 'HD',
              format: 'mp4',
              url: directUrl,
              isDirectMp4: true,
            },
            {
              id: 'm4a-audio',
              label: 'Audio Only (M4A)',
              subLabel: 'Data Saver Revision Audio',
              qualityTag: 'Audio',
              format: 'm4a',
              url: directUrl,
              isDirectMp4: true,
            },
          ],
    };
  }

  const { text: masterText, requestUrl } = await fetchHlsPlaylistText(directUrl, params.signal, ref);
  if (masterText.includes('#EXT-X-STREAM-INF:')) {
    const variants = parseMasterVariants(masterText, requestUrl);
    let durationSecs = 0;
    if (variants[0]) {
      try {
        const firstVar = await fetchHlsPlaylistText(variants[0].url, params.signal, ref);
        const parsedMedia = parseMediaPlaylist(firstVar.text, firstVar.requestUrl);
        durationSecs = Math.round(parsedMedia.totalDurationSecs);
      } catch {
        // duration probe is optional
      }
    }
    const seen = new Set<number>();
    const options: FallbackInspectOption[] = [];
    for (const v of variants) {
      if (seen.has(v.height)) continue;
      seen.add(v.height);
      const { directUrl: variantDirect } = unwrapProxyMediaUrl(v.url, ref);
      const estMb =
        durationSecs > 0
          ? Math.max(1, Math.round((v.bandwidth * durationSecs) / (8 * 1024 * 1024)))
          : undefined;
      options.push({
        id: `mp4-${v.height}p`,
        label: `MP4 · ${v.height}p`,
        subLabel: estMb ? `~${estMb} MB · Fast In-Browser` : `Fast In-Browser (${v.height}p)`,
        qualityTag: `${v.height}p`,
        format: 'mp4',
        url: variantDirect,
        estimatedMb: estMb,
      });
    }
    const lowestVariant = variants[0];
    if (lowestVariant) {
      const { directUrl: audioDirect } = unwrapProxyMediaUrl(lowestVariant.url, ref);
      options.push({
        id: 'm4a-audio',
        label: 'Audio Only (M4A)',
        subLabel: 'Data Saver Revision Audio',
        qualityTag: 'Audio',
        format: 'm4a',
        url: audioDirect,
      });
    }

    if (options.length > 0) {
      return {
        success: true,
        mediaType: 'hls',
        suggestedTitle,
        durationSecs,
        options,
      };
    }
  }

  const mediaParsed = parseMediaPlaylist(masterText, requestUrl);
  const durationSecs = Math.round(mediaParsed.totalDurationSecs);
  return {
    success: true,
    mediaType: 'hls',
    suggestedTitle,
    durationSecs,
    options: [
      {
        id: 'mp4-hd',
        label: 'MP4 Video',
        subLabel: 'Fast In-Browser Stream Download',
        qualityTag: 'HD',
        format: 'mp4',
        url: directUrl,
      },
      {
        id: 'm4a-audio',
        label: 'Audio Only (M4A)',
        subLabel: 'Data Saver Revision Audio',
        qualityTag: 'Audio',
        format: 'm4a',
        url: directUrl,
      },
    ],
  };
}

export async function downloadLectureInBrowser(
  params: BrowserDownloadParams
): Promise<BrowserDownloadResult> {
  const {
    url,
    format,
    isDirectMp4,
    durationSecs = 0,
    preferredQuality,
    fileName,
    ref,
    signal,
    onProgress,
  } = params;

  const { directUrl, ref: resolvedRef } = unwrapProxyMediaUrl(url, ref);

  if (format === 'pdf' || url.startsWith('/api/pdf-proxy') || /\.pdf(\?|$)/i.test(directUrl)) {
    return downloadPdfDocument(url, fileName, signal, onProgress, resolvedRef);
  }

  const mimeType = format === 'm4a' ? 'audio/mp4' : 'video/mp4';

  if (isDirectMp4 || /\.(mp4|webm)(\?|$)/i.test(directUrl)) {
    return downloadDirectMp4(url, durationSecs, signal, onProgress, resolvedRef);
  }

  // 1. Fetch HLS playlist (prefer direct CDN when CORS allows, fallback cleanly to server proxy)
  let { text: playlistText, requestUrl, usedDirect } = await fetchHlsPlaylistText(
    url,
    signal,
    resolvedRef
  );
  if (playlistText.includes('#EXT-X-STREAM-INF:')) {
    const variantUrl = pickVariantFromMaster(
      playlistText,
      requestUrl,
      format === 'm4a',
      preferredQuality
    );
    if (!variantUrl) {
      throw new Error('Is lecture ki stream playlist mein koi video track nahi mila.');
    }
    const variantRes = await fetchHlsPlaylistText(variantUrl, signal, resolvedRef);
    playlistText = variantRes.text;
    requestUrl = variantRes.requestUrl;
    usedDirect = variantRes.usedDirect;
  }

  const parsed = parseMediaPlaylist(playlistText, requestUrl);
  if (parsed.segments.length === 0) {
    throw new Error('Lecture video segments available nahi hain.');
  }

  const totalDuration = Math.round(parsed.totalDurationSecs || durationSecs || 0);
  const keyCache = new Map<string, Promise<CryptoKey>>();

  const getAesKey = (keyUri: string): Promise<CryptoKey> => {
    const cached = keyCache.get(keyUri);
    if (cached) return cached;
    const p = (async () => {
      if (typeof crypto === 'undefined' || !crypto.subtle) {
        throw new Error('Is browser mein encrypted lecture decryption support nahi hai.');
      }
      const { response: res } = await smartMediaFetch(keyUri, { signal }, resolvedRef, 'hls');
      const rawKey = await res.arrayBuffer();
      if (rawKey.byteLength !== 16) {
        throw new Error(`Invalid HLS decryption key (${rawKey.byteLength} bytes)`);
      }
      return crypto.subtle.importKey('raw', rawKey, { name: 'AES-CBC' }, false, ['decrypt']);
    })();
    keyCache.set(keyUri, p);
    return p;
  };

  // Pre-warm ALL unique AES decryption keys + init (#EXT-X-MAP) segment in parallel
  const uniqueKeyUris = Array.from(
    new Set(
      parsed.segments
        .filter((s) => s.keyInfo && s.keyInfo.method === 'AES-128' && s.keyInfo.uri)
        .map((s) => s.keyInfo!.uri)
    )
  );
  const isFmp4Hls = Boolean(parsed.segments[0]?.mapUri);
  const initMapUri = isFmp4Hls ? parsed.segments[0]?.mapUri || null : null;

  const [initBytes] = await Promise.all([
    initMapUri
      ? (async () => {
          const { response: initRes } = await smartMediaFetch(
            initMapUri,
            { signal },
            resolvedRef,
            'hls'
          );
          return new Uint8Array(await initRes.arrayBuffer());
        })()
      : Promise.resolve(null),
    ...uniqueKeyUris.map((uri) => getAesKey(uri)),
  ]);

  const fetchAndDecryptSegment = async (seg: HlsSegmentItem): Promise<Uint8Array> => {
    const { response: res } = await smartMediaFetch(seg.url, { signal }, resolvedRef, 'hls');
    const rawBuf = await res.arrayBuffer();
    if (!seg.keyInfo || seg.keyInfo.method === 'NONE') {
      return new Uint8Array(rawBuf);
    }
    if (seg.keyInfo.method !== 'AES-128') {
      throw new Error(`Unsupported stream encryption (${seg.keyInfo.method}).`);
    }
    const aesKey = await getAesKey(seg.keyInfo.uri);
    const iv = buildIvBytes(seg.keyInfo.ivHex, parsed.mediaSequence + seg.index);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, aesKey, rawBuf);
    return new Uint8Array(decrypted);
  };

  const outputParts: BlobPart[] = [];
  let totalOutputBytes = 0;

  if (initBytes) {
    outputParts.push(initBytes);
    totalOutputBytes += initBytes.byteLength;
  }

  let hasMp4Init = false;
  const TransmuxerCtor =
    muxjs?.mp4?.Transmuxer || (muxjs as any)?.default?.mp4?.Transmuxer;
  if (!isFmp4Hls && typeof TransmuxerCtor !== 'function') {
    throw new Error('Browser MP4 transmuxer initialize nahi ho paya.');
  }
  const transmuxer = isFmp4Hls
    ? null
    : new TransmuxerCtor({
        remux: format !== 'm4a',
        keepOriginalTimestamps: false,
      });

  if (transmuxer) {
    transmuxer.on('data', (segment) => {
      if (format === 'm4a' && segment.type && segment.type !== 'audio') {
        return;
      }
      if (!hasMp4Init && segment.initSegment && segment.initSegment.byteLength > 0) {
        hasMp4Init = true;
        const initCopy = new Uint8Array(segment.initSegment);
        outputParts.push(initCopy);
        totalOutputBytes += initCopy.byteLength;
      }
      if (segment.data && segment.data.byteLength > 0) {
        const dataCopy = new Uint8Array(segment.data);
        outputParts.push(dataCopy);
        totalOutputBytes += dataCopy.byteLength;
      }
    });
  }

  // Adaptive 100x Turbo AIMD Pool:
  // - Direct HTTP/2+ CDN: starts at 24 streams, scales smoothly up to 100 concurrent streams
  // - Server Proxy: starts at 12 streams, scales smoothly up to 24 concurrent streams
  // - Automatically throttles down on 429/timeout and guards memory window
  const totalSegs = parsed.segments.length;
  const maxWorkers = usedDirect ? HLS_DIRECT_MAX_WORKERS : HLS_PROXY_MAX_WORKERS;
  const initialWorkers = usedDirect ? HLS_DIRECT_INITIAL_WORKERS : HLS_PROXY_INITIAL_WORKERS;
  const engineMode: 'direct' | 'proxy' = usedDirect ? 'direct' : 'proxy';
  let targetWorkers = Math.min(initialWorkers, totalSegs);
  let activeWorkers = 0;
  let spawnedWorkers = 0;
  let successStreak = 0;
  let firstFatalError: unknown = null;

  const readyMap = new Map<number, Uint8Array>();
  let nextFetchIdx = 0;
  let flushCursor = 0;
  let completedSegs = 0;
  let downloadedNetworkBytes = 0;
  let processedSecs = 0;
  let pushedSinceFlush = 0;
  let lastProgressEmitAt = 0;
  const hlsSpeedTracker = new SpeedTracker();

  const drainOrderedSegments = (finalDrain = false) => {
    while (readyMap.has(flushCursor)) {
      const segBytes = readyMap.get(flushCursor)!;
      readyMap.delete(flushCursor);
      const segMeta = parsed.segments[flushCursor];
      processedSecs += segMeta?.duration || 0;
      flushCursor += 1;

      if (transmuxer) {
        transmuxer.push(segBytes);
        pushedSinceFlush += 1;
        if (pushedSinceFlush >= TRANSMUX_FLUSH_BATCH) {
          transmuxer.flush();
          pushedSinceFlush = 0;
        }
      } else {
        // Zero-copy push for fMP4 segments (segBytes is already a fresh Uint8Array)
        outputParts.push(segBytes as unknown as BlobPart);
        totalOutputBytes += segBytes.byteLength;
      }
    }
    if (finalDrain && transmuxer && pushedSinceFlush > 0) {
      transmuxer.flush();
      pushedSinceFlush = 0;
    }
  };

  const emitProgress = (force = false) => {
    const now = Date.now();
    if (!force && now - lastProgressEmitAt < 100) return;
    lastProgressEmitAt = now;
    const displayBytes = Math.max(totalOutputBytes, downloadedNetworkBytes);
    const speedBytesPerSec = hlsSpeedTracker.record(displayBytes);
    const pct = Math.min(95, Math.max(2, Math.round((completedSegs / totalSegs) * 95)));
    const remainingSegs = totalSegs - completedSegs;
    const etaSecs =
      speedBytesPerSec > 0 && completedSegs > 0
        ? Math.round((displayBytes / completedSegs) * remainingSegs / speedBytesPerSec)
        : undefined;
    onProgress?.({
      percent: pct,
      downloadedBytes: displayBytes,
      processedSecs: Math.round(processedSecs),
      totalDurationSecs: totalDuration,
      speedBytesPerSec,
      etaSecs,
      activeWorkers,
      targetWorkers,
      engineMode,
    });
  };

  const workerPromises: Promise<void>[] = [];

  const spawnWorkers = () => {
    const desired = Math.min(targetWorkers, totalSegs);
    while (spawnedWorkers < desired && nextFetchIdx < totalSegs && !firstFatalError) {
      const slot = spawnedWorkers++;
      workerPromises.push(runSegmentWorker(slot));
    }
  };

  const runSegmentWorker = async (workerSlot: number) => {
    while (!firstFatalError) {
      if (signal?.aborted) {
        firstFatalError = new DOMException('Download cancelled', 'AbortError');
        return;
      }
      // Pause extra slots when AIMD backs off
      if (workerSlot >= targetWorkers) {
        await new Promise((r) => setTimeout(r, 90));
        continue;
      }
      // Memory backpressure window so stalled head segment never blows up RAM on mobile
      const maxAhead = Math.max(targetWorkers * 2, 160);
      if (nextFetchIdx - flushCursor >= maxAhead && flushCursor < totalSegs) {
        await new Promise((r) => setTimeout(r, 40));
        continue;
      }
      const idx = nextFetchIdx++;
      if (idx >= totalSegs) return;
      const seg = parsed.segments[idx];
      activeWorkers += 1;
      try {
        const segBytes = await fetchAndDecryptSegment(seg);
        if (signal?.aborted) {
          firstFatalError = new DOMException('Download cancelled', 'AbortError');
          return;
        }
        readyMap.set(idx, segBytes);
        completedSegs += 1;
        downloadedNetworkBytes += segBytes.byteLength;
        successStreak += 1;

        // AIMD additive increase: ramp up smoothly after clean bursts
        const burstNeeded = usedDirect ? Math.max(6, Math.floor(targetWorkers * 0.45)) : Math.max(8, Math.floor(targetWorkers * 0.75));
        if (successStreak >= burstNeeded && targetWorkers < maxWorkers && nextFetchIdx < totalSegs) {
          successStreak = 0;
          const step = usedDirect ? 8 : 3;
          targetWorkers = Math.min(maxWorkers, targetWorkers + step);
          spawnWorkers();
        }

        drainOrderedSegments(false);
        emitProgress(completedSegs >= totalSegs);
      } catch (err: any) {
        if (signal?.aborted || err?.name === 'AbortError') {
          firstFatalError = new DOMException('Download cancelled', 'AbortError');
          return;
        }
        // AIMD multiplicative decrease on hard failure after retries
        successStreak = 0;
        if (targetWorkers > HLS_MIN_WORKERS) {
          targetWorkers = Math.max(HLS_MIN_WORKERS, Math.floor(targetWorkers * 0.65));
        }
        firstFatalError = err;
        return;
      } finally {
        activeWorkers = Math.max(0, activeWorkers - 1);
      }
    }
  };

  spawnWorkers();
  let awaitedCount = 0;
  while (awaitedCount < workerPromises.length) {
    const batch = workerPromises.slice(awaitedCount);
    awaitedCount = workerPromises.length;
    await Promise.all(batch);
  }
  if (firstFatalError) {
    throw firstFatalError;
  }

  drainOrderedSegments(true);
  if (transmuxer) {
    transmuxer.flush();
  }
  emitProgress(true);

  if (outputParts.length === 0 || totalOutputBytes === 0) {
    throw new Error('Video conversion complete nahi ho payi — dusri quality try karein.');
  }

  const blob = new Blob(outputParts, { type: mimeType });
  return {
    blob,
    sizeBytes: blob.size,
    durationSecs: totalDuration,
    mimeType,
  };
}
