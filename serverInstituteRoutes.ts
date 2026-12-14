import type express from 'express';
import crypto from 'crypto';
import {
  isAllowedProxyHost,
  readVaultJson,
  writeVaultJson,
} from './serverVault.ts';
import { requireInstituteUnlock, signInstituteProxyUrl } from './serverInstituteAuth.ts';

export type InstituteAdapterKind =
  | 'nt_clone'
  | 'sf_classx'
  | 'folder_v3'
  | 'videocrypt_ms'
  | 'appx_subjects'
  | 'rwa_appx'
  | 'unacademy_unc'
  | 'maintenance_or_auto';

export interface InstitutePortalConfig {
  id: string;
  name: string;
  kind: InstituteAdapterKind;
  baseUrl: string;
  referer: string;
  slug?: string;
  resolvePath?: string;
}

export const INSTITUTE_PORTAL_CONFIGS: Record<string, InstitutePortalConfig> = {
  rwa: {
    id: 'rwa',
    name: 'Rojgar With Ankit',
    kind: 'rwa_appx',
    baseUrl: 'https://rwa.studybeepro.site',
    referer: 'https://rwa.studybeepro.site/',
    slug: 'rwa',
  },
  'selection-way': {
    id: 'selection-way',
    name: 'Selection Bee (Selection Way)',
    kind: 'maintenance_or_auto',
    baseUrl: 'https://selectionway.studybeepro.site',
    referer: 'https://selectionway.studybeepro.site/',
  },
  'mission-jeet': {
    id: 'mission-jeet',
    name: 'Mission Jeet',
    kind: 'nt_clone',
    baseUrl: 'https://missionjeet.site',
    referer: 'https://missionjeet.site/',
  },
  'yes-officer': {
    id: 'yes-officer',
    name: 'Yes Officer',
    kind: 'folder_v3',
    baseUrl: 'https://studybeepro.site/yesoff',
    referer: 'https://studybeepro.site/yesoff/',
    slug: 'yesoff',
    resolvePath: '/yesoff/fx.php',
  },
  'study-fun': {
    id: 'study-fun',
    name: 'Science & Fun',
    kind: 'sf_classx',
    baseUrl: 'https://sf.studybeepro.site',
    referer: 'https://sf.studybeepro.site/',
  },
  futurekul: {
    id: 'futurekul',
    name: 'Futurekul',
    kind: 'maintenance_or_auto',
    baseUrl: 'https://studybeepro.site/futurekul',
    referer: 'https://studybeepro.site/futurekul/',
  },
  'master-sahab': {
    id: 'master-sahab',
    name: 'Master Sahab',
    kind: 'videocrypt_ms',
    baseUrl: 'https://studybeepro.site/mastersahab',
    referer: 'https://studybeepro.site/mastersahab/',
  },
  vibrant: {
    id: 'vibrant',
    name: 'Vibrant Academy',
    kind: 'folder_v3',
    baseUrl: 'https://studybeepro.site/vibrante',
    referer: 'https://studybeepro.site/vibrante/',
    slug: 'vibrante',
    resolvePath: '/vibrante/fx.php',
  },
  'sachin-academy': {
    id: 'sachin-academy',
    name: 'Sachin Academy',
    kind: 'appx_subjects',
    baseUrl: 'https://studybeepro.site/sachinacademy',
    referer: 'https://studybeepro.site/sachinacademy/',
    slug: 'sachinacademy',
  },
  unacademy: {
    id: 'unacademy',
    name: 'Unacademy',
    kind: 'unacademy_unc',
    baseUrl: 'https://unc-worker.mikey-nt.workers.dev',
    referer: 'https://unacademy.com/',
  },
  'unacademy-offline': {
    id: 'unacademy-offline',
    name: 'Unacademy',
    kind: 'unacademy_unc',
    baseUrl: 'https://unc-worker.mikey-nt.workers.dev',
    referer: 'https://unacademy.com/',
  },
  'unacademy-online': {
    id: 'unacademy-online',
    name: 'Unacademy',
    kind: 'unacademy_unc',
    baseUrl: 'https://unc-worker.mikey-nt.workers.dev',
    referer: 'https://unacademy.com/',
  },
};

export interface NormalizedBatchItem {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
  videoCount?: number;
  pdfCount?: number;
}

export interface NormalizedContentItem {
  id: string;
  entityId: string;
  title: string;
  kind: 'folder' | 'video' | 'pdf' | 'test';
  thumbnail: string;
  durationSeconds?: number;
  createdAt?: number;
  directUrl?: string;
  counts?: {
    folders: number;
    videos: number;
    pdfs: number;
    tests: number;
  };
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const BATCHES_FRESH_MS = 15 * 60 * 1000;
const BATCHES_STALE_MS = 12 * 60 * 60 * 1000;
const OVERVIEW_FRESH_MS = 20 * 60 * 1000;
const OVERVIEW_STALE_MS = 12 * 60 * 60 * 1000;
const CONTENT_FRESH_MS = 10 * 60 * 1000;
const CONTENT_STALE_MS = 6 * 60 * 60 * 1000;
const RESOLVE_STATIC_MS = 6 * 60 * 60 * 1000;
const RESOLVE_SIGNED_MS = 75 * 1000;

const memCache = new Map<string, { data: any; savedAt: number }>();
const inFlight = new Map<string, Promise<any>>();

function sanitizeHttpUrl(raw: any): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s === 'https://pdflink.com' || s === 'http://pdflink.com') return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function isPlaceholderUrl(url: string): boolean {
  if (!url) return true;
  return /^https?:\/\/pdflink\.com\/?$/i.test(url);
}

function extractYoutubeInfo(rawUrl: string): { embedUrl: string; watchUrl: string } | null {
  const trimmed = String(rawUrl || '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return {
      embedUrl: `https://www.youtube.com/embed/${trimmed}?autoplay=1&rel=0&modestbranding=1`,
      watchUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    let vid = '';
    if (host.includes('youtu.be')) {
      vid = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (host.includes('youtube.com')) {
      if (u.pathname.startsWith('/watch')) vid = u.searchParams.get('v') || '';
      else if (
        u.pathname.startsWith('/embed/') ||
        u.pathname.startsWith('/live/') ||
        u.pathname.startsWith('/shorts/')
      ) {
        vid = u.pathname.split('/')[2] || '';
      }
    }
    if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
      return {
        embedUrl: `https://www.youtube.com/embed/${vid}?autoplay=1&rel=0&modestbranding=1`,
        watchUrl: `https://www.youtube.com/watch?v=${vid}`,
      };
    }
  } catch {
    // not youtube
  }
  return null;
}

function inferCategory(instituteId: string, title: string): string {
  const t = title.toLowerCase();
  if (t.includes('class 12') || /\b12th\b/.test(t)) return 'Class 12';
  if (t.includes('class 11') || /\b11th\b/.test(t)) return 'Class 11';
  if (t.includes('class 10') || /\b10th\b/.test(t)) return 'Class 10';
  if (t.includes('class 9') || /\b9th\b/.test(t)) return 'Class 9';
  if (t.includes('jee') || t.includes('aits')) return 'JEE';
  if (t.includes('neet')) return 'NEET';
  if (t.includes('ssc') || t.includes('cgl') || t.includes('chsl') || t.includes('mts')) return 'SSC';
  if (t.includes('bank') || t.includes('po') || t.includes('clerk') || t.includes('rbi') || t.includes('sb')) return 'Banking';
  if (t.includes('ctet') || t.includes('tet') || t.includes('kvs') || t.includes('dsssb') || t.includes('tre')) return 'Teaching';
  if (t.includes('police') || t.includes('up ') || t.includes('si') || t.includes('gd') || t.includes('railway') || t.includes('ntpc')) return 'State & Police';
  if (t.includes('cuet')) return 'CUET';
  if (instituteId === 'vibrant' || instituteId === 'mission-jeet') return 'JEE / NEET';
  if (instituteId === 'yes-officer') return 'Banking';
  if (instituteId === 'sachin-academy') return 'Teaching';
  if (instituteId === 'master-sahab') return 'Boards';
  if (instituteId === 'rwa') return 'Govt & SSC';
  return 'All Batches';
}

function parseDurationSeconds(val: any): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return Math.round(val);
  const str = String(val || '').trim();
  if (!str) return undefined;
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return n > 0 ? n : undefined;
  }
  const hMatch = str.match(/(\d+)\s*h/i);
  const mMatch = str.match(/(\d+)\s*min/i);
  const sMatch = str.match(/(\d+)\s*sec/i);
  if (hMatch || mMatch || sMatch) {
    const total =
      Number(hMatch?.[1] || 0) * 3600 +
      Number(mMatch?.[1] || 0) * 60 +
      Number(sMatch?.[1] || 0);
    return total > 0 ? total : undefined;
  }
  return undefined;
}

function getSafeInstitute(rawId: string): InstitutePortalConfig | null {
  const id = String(rawId || '').trim().toLowerCase();
  if (!id || !Object.prototype.hasOwnProperty.call(INSTITUTE_PORTAL_CONFIGS, id)) {
    return null;
  }
  return INSTITUTE_PORTAL_CONFIGS[id];
}

function validateCourseId(raw: string): string {
  const s = String(raw || '').trim();
  return /^[a-zA-Z0-9_-]{1,64}$/.test(s) ? s : '';
}

function validateNodeId(raw: string): string {
  const s = String(raw || '').trim();
  return /^-?[a-zA-Z0-9_:=|-]{1,120}$/.test(s) ? s : '';
}

const NT_CLONE_ENC_KEY = Buffer.from('St#dyB33R3spK3y!', 'utf8');

function decryptNtClonePayload(raw: any): any {
  if (!raw || typeof raw !== 'object' || typeof raw.d !== 'string') {
    return raw;
  }
  try {
    const buf = Buffer.from(raw.d, 'base64');
    if (buf.length <= 16) return raw;
    const iv = buf.subarray(0, 16);
    const ciphertext = buf.subarray(16);
    const decipher = crypto.createDecipheriv('aes-128-cbc', NT_CLONE_ENC_KEY, iv);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(plain);
  } catch {
    return raw;
  }
}

async function fetchJsonSafe(
  url: string,
  opts: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: any;
    timeoutMs?: number;
    retriesOn429?: number;
  } = {}
): Promise<{ ok: boolean; status: number; json: any; rawText: string }> {
  const retries = opts.retriesOn429 ?? 1;
  let lastStatus = 0;
  let lastText = '';

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const headers: Record<string, string> = {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/plain, */*',
        ...(opts.headers || {}),
      };
      const res = await fetch(url, {
        method: opts.method || 'GET',
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        redirect: 'follow',
        signal: AbortSignal.timeout(opts.timeoutMs || 9500),
      });
      lastStatus = res.status;
      lastText = await res.text();
      const trimmed = lastText.trim();
      let parsed: any = null;
      if (trimmed && !trimmed.startsWith('<')) {
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          parsed = null;
        }
      }

      if ((res.status === 429 || Number(parsed?.status) === 429) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 + attempt * 250));
        continue;
      }
      return {
        ok: res.ok && parsed !== null,
        status: res.status,
        json: parsed,
        rawText: lastText,
      };
    } catch (err: any) {
      lastStatus = 502;
      lastText = err?.message || 'Upstream timeout';
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  }
  return { ok: false, status: lastStatus || 502, json: null, rawText: lastText };
}

function hashNodeKey(prefix: string, payload: any): string {
  const h = crypto
    .createHash('sha1')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 14);
  return `${prefix}_${h}`;
}

function saveNodePayload(nodeId: string, data: any): void {
  memCache.set(`node:${nodeId}`, { data, savedAt: Date.now() });
  writeVaultJson(`instnode:${nodeId}`, data);
}

function readNodePayload(nodeId: string): any | null {
  const mem = memCache.get(`node:${nodeId}`);
  if (mem) return mem.data;
  const v = readVaultJson<any>(`instnode:${nodeId}`, 24 * 60 * 60 * 1000);
  if (v?.data) {
    memCache.set(`node:${nodeId}`, { data: v.data, savedAt: v.savedAt });
    return v.data;
  }
  return null;
}

function normalizeResolvedPayload(
  cfg: InstitutePortalConfig,
  rawTitle: string,
  rawThumb: string,
  rawUrl: string,
  extraAttachments: Array<{ name: string; url: string }> = [],
  forceIsPdf = false,
  isSignedOverride?: boolean
) {
  const ytInfo = extractYoutubeInfo(rawUrl);
  const fileUrl = ytInfo ? ytInfo.watchUrl : sanitizeHttpUrl(rawUrl);
  if (!fileUrl) return null;

  const isPdf =
    forceIsPdf || /\.pdf(\?|$)/i.test(fileUrl) || /\/content\/pdf\//i.test(fileUrl);
  const isDirectMp4 = !isPdf && !ytInfo && /\.(mp4|webm)(\?|$)/i.test(fileUrl);
  const isSigned =
    typeof isSignedOverride === 'boolean'
      ? isSignedOverride
      : /Signature=|Policy=|Expires=|token=|hdnts=|edge-cache-token=/i.test(fileUrl);

  const proxyRef = encodeURIComponent(cfg.id);
  const rawHlsProxy =
    ytInfo || isPdf ? '' : `/api/hls-proxy?ref=${proxyRef}&url=${encodeURIComponent(fileUrl)}`;
  const hlsProxyUrl = rawHlsProxy ? signInstituteProxyUrl(rawHlsProxy, cfg.id, fileUrl) : '';

  const attachments = extraAttachments
    .map((a) => ({
      name: String(a.name || 'Class Notes PDF').trim(),
      url: sanitizeHttpUrl(a.url),
    }))
    .filter((a) => Boolean(a.url) && !isPlaceholderUrl(a.url) && isAllowedProxyHost(a.url))
    .map((a) => {
      const rawPdfProxy = `/api/pdf-proxy?ref=${proxyRef}&url=${encodeURIComponent(a.url)}&name=${encodeURIComponent(a.name)}`;
      return {
        name: a.name,
        url: a.url,
        resolvedUrl: signInstituteProxyUrl(rawPdfProxy, cfg.id, a.url),
      };
    });

  return {
    success: true,
    instituteId: cfg.id,
    title: String(rawTitle || `${cfg.name} Lecture`).trim(),
    thumbnail: sanitizeHttpUrl(rawThumb),
    fileUrl,
    isPdf,
    isYoutube: Boolean(ytInfo),
    youtubeEmbedUrl: ytInfo?.embedUrl || undefined,
    isDirectMp4,
    isSigned,
    hlsProxyUrl,
    attachments,
  };
}

function withFreshSignedInstituteMedia(cfg: InstitutePortalConfig, data: any) {
  if (!data?.success) return data;
  const proxyRef = encodeURIComponent(cfg.id);
  const hlsProxyUrl =
    !data.isYoutube && !data.isPdf && data.fileUrl
      ? signInstituteProxyUrl(
          `/api/hls-proxy?ref=${proxyRef}&url=${encodeURIComponent(data.fileUrl)}`,
          cfg.id,
          data.fileUrl
        )
      : '';
  const attachments = Array.isArray(data.attachments)
    ? data.attachments.map((a: any) => ({
        ...a,
        resolvedUrl: a?.url
          ? signInstituteProxyUrl(
              `/api/pdf-proxy?ref=${proxyRef}&url=${encodeURIComponent(a.url)}&name=${encodeURIComponent(
                a.name || 'Class Notes PDF'
              )}`,
              cfg.id,
              a.url
            )
          : a?.resolvedUrl,
      }))
    : [];
  return { ...data, hlsProxyUrl, attachments };
}

export function registerInstituteRoutes(app: express.Application): void {
  // Helper: fetch and cache batches catalog for any allowlisted institute
  async function loadInstituteBatches(
    cfg: InstitutePortalConfig,
    forceRefresh = false
  ): Promise<{
    batches: NormalizedBatchItem[];
    upstreamMaintenance?: boolean;
    statusMessage?: string;
  }> {
    const cacheKey = `inst:batches:${cfg.id}`;
    if (!forceRefresh) {
      const mem = memCache.get(cacheKey);
      if (mem && Date.now() - mem.savedAt < BATCHES_FRESH_MS) {
        return mem.data;
      }
      const vaulted = readVaultJson<any>(cacheKey, BATCHES_STALE_MS);
      if (vaulted?.data?.batches?.length) {
        memCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
        if (Date.now() - vaulted.savedAt >= BATCHES_FRESH_MS) {
          void loadInstituteBatches(cfg, true).catch(() => {});
        }
        return vaulted.data;
      }
    }

    const flightKey = `flight:${cacheKey}`;
    if (inFlight.has(flightKey)) return inFlight.get(flightKey)!;

    const flight = (async () => {
      let batches: NormalizedBatchItem[] = [];
      let upstreamMaintenance = false;
      let statusMessage = '';

      if (cfg.kind === 'sf_classx') {
        const res = await fetchJsonSafe(`${cfg.baseUrl}/api/courses`, {
          headers: { Referer: cfg.referer, Origin: cfg.baseUrl },
          timeoutMs: 10000,
        });
        const rawList = Array.isArray(res.json?.data) ? res.json.data : [];
        batches = rawList
          .map((item: any) => {
            const id = String(item?.id || '').trim();
            const title = String(item?.course_name || item?.title || '').trim();
            if (!id || !title) return null;
            return {
              id,
              title,
              thumbnail: sanitizeHttpUrl(item?.cover_image || item?.thumbnail),
              category: inferCategory(cfg.id, title),
              videoCount: Number(item?.video_count || 0) || undefined,
              pdfCount: Number(item?.pdf_count || 0) || undefined,
            };
          })
          .filter(Boolean) as NormalizedBatchItem[];
      } else if (cfg.kind === 'videocrypt_ms') {
        const res = await fetchJsonSafe('https://studybeepro.site/api/ms/course/get_courses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Referer: cfg.referer,
            Origin: 'https://studybeepro.site',
          },
          body: { course_type: '5325', page: 1, sub_cat: 1, main_cat: 0 },
          timeoutMs: 10000,
        });
        const rawList = Array.isArray(res.json?.decodedResponse?.data)
          ? res.json.decodedResponse.data
          : Array.isArray(res.json?.data)
          ? res.json.data
          : [];
        batches = rawList
          .map((item: any) => {
            const id = String(item?.id || '').trim();
            const title = String(item?.title || '').trim();
            if (!id || !title) return null;
            const thumb = sanitizeHttpUrl(
              item?.desc_header_image || item?.cover_image || item?.thumbnail || item?.image_icon
            );
            return {
              id,
              title,
              thumbnail: thumb,
              category: inferCategory(cfg.id, title),
            };
          })
          .filter(Boolean) as NormalizedBatchItem[];
      } else if (cfg.kind === 'rwa_appx') {
        const res = await fetchJsonSafe(`${cfg.baseUrl}/batches.php`, {
          headers: { Referer: cfg.referer, Origin: cfg.baseUrl },
          timeoutMs: 10000,
        });
        const rawList = [
          ...(Array.isArray(res.json?.batches) ? res.json.batches : []),
          ...(Array.isArray(res.json?.data) ? res.json.data : []),
          ...(Array.isArray(res.json) ? res.json : []),
        ];
        const seen = new Set<string>();
        batches = rawList
          .map((item: any) => {
            const id = String(item?.id || '').trim();
            const title = String(item?.title || item?.name || '').trim();
            if (!id || !title || seen.has(id)) return null;
            seen.add(id);
            return {
              id,
              title,
              thumbnail: sanitizeHttpUrl(item?.thumbnail || item?.batch_image || item?.image),
              category: inferCategory(cfg.id, title),
            };
          })
          .filter(Boolean) as NormalizedBatchItem[];
      } else if (cfg.kind === 'maintenance_or_auto') {
        let bRes = await fetchJsonSafe(`${cfg.baseUrl}/batches.json`, {
          headers: { Referer: cfg.referer },
          timeoutMs: 8000,
          retriesOn429: 0,
        });
        if (!bRes.ok || !bRes.json) {
          bRes = await fetchJsonSafe(`${cfg.baseUrl}/batches.php`, {
            headers: { Referer: cfg.referer },
            timeoutMs: 8000,
            retriesOn429: 0,
          });
        }
        if (bRes.ok && bRes.json) {
          const rawList = [
            ...(Array.isArray(bRes.json?.batches) ? bRes.json.batches : []),
            ...(Array.isArray(bRes.json?.new) ? bRes.json.new : []),
            ...(Array.isArray(bRes.json?.old) ? bRes.json.old : []),
            ...(Array.isArray(bRes.json?.data) ? bRes.json.data : []),
            ...(Array.isArray(bRes.json) ? bRes.json : []),
          ];
          const seen = new Set<string>();
          batches = rawList
            .map((item: any) => {
              const id = String(item?.id || item?._id || '').trim();
              const title = String(item?.title || item?.course_name || item?.name || '').trim();
              if (!id || !title || seen.has(id)) return null;
              seen.add(id);
              return {
                id,
                title,
                thumbnail: sanitizeHttpUrl(
                  item?.thumbnail || item?.batch_image || item?.cover_image || item?.image
                ),
                category: inferCategory(cfg.id, title),
              };
            })
            .filter(Boolean) as NormalizedBatchItem[];
        }
        if (batches.length === 0) {
          upstreamMaintenance = true;
          statusMessage =
            cfg.id === 'selection-way'
              ? 'Selection Bee upstream server (selectionway.studybeepro.site) abhi System Maintenance par hai isliye iske lectures & batches temporarily pause hain. Jab tak Selection Way AI tab use karein ya baad me Check Again par tap karein.'
              : `${cfg.name} ka upstream portal abhi maintenance / sync me hai. Thodi der baad Refresh karein.`;
        }
      } else if (cfg.kind === 'unacademy_unc') {
        const tRes = await fetchJsonSafe(
          `${cfg.baseUrl}/?action=teachers&goal_uid=TMUVD&offset=0`,
          { timeoutMs: 9000 }
        );
        const teachers = Array.isArray(tRes.json?.results) ? tRes.json.results.slice(0, 4) : [];
        const courseLists = await Promise.all(
          teachers.map((t: any) =>
            t?.username
              ? fetchJsonSafe(
                  `${cfg.baseUrl}/?action=courses&username=${encodeURIComponent(
                    t.username
                  )}&offset=0&type=popular`,
                  { timeoutMs: 9000 }
                )
              : Promise.resolve({ ok: false, json: null })
          )
        );
        const seen = new Set<string>();
        for (const cRes of courseLists) {
          const rows = Array.isArray(cRes.json?.results) ? cRes.json.results : [];
          for (const c of rows) {
            const id = String(c?.uid || '').trim();
            const title = String(c?.name || '').trim();
            if (!id || !title || seen.has(id)) continue;
            seen.add(id);
            batches.push({
              id,
              title,
              thumbnail: sanitizeHttpUrl(c?.thumbnail || c?.thumbnail_v1),
              category: inferCategory(cfg.id, title),
            });
          }
        }
      } else {
        // nt_clone, folder_v3, appx_subjects -> batches.json
        const res = await fetchJsonSafe(`${cfg.baseUrl}/batches.json`, {
          headers: { Referer: cfg.referer },
          timeoutMs: 9000,
        });
        const rawList = [
          ...(Array.isArray(res.json?.new) ? res.json.new : []),
          ...(Array.isArray(res.json?.old) ? res.json.old : []),
          ...(Array.isArray(res.json?.data) ? res.json.data : []),
          ...(Array.isArray(res.json) ? res.json : []),
        ];
        const seen = new Set<string>();
        batches = rawList
          .map((item: any) => {
            const id = String(item?.id || '').trim();
            const title = String(item?.title || item?.name || '').trim();
            if (!id || !title || seen.has(id)) return null;
            seen.add(id);
            const rawPrice = Number(item?.offer_price ?? item?.selling_price ?? item?.price ?? 0);
            const rawMrp = Number(item?.mrp ?? item?.actual_price ?? item?.original_price ?? 0);
            const validity = String(item?.validity || item?.expire_date || item?.end_date || '').trim();
            const discountPercent =
              rawMrp > 0 && rawPrice >= 0 && rawMrp > rawPrice
                ? Math.round(((rawMrp - rawPrice) / rawMrp) * 10000) / 100
                : Number(item?.discount || 0) || undefined;
            return {
              id,
              title,
              thumbnail: sanitizeHttpUrl(item?.thumbnail || item?.batch_image || item?.image),
              category: inferCategory(cfg.id, title),
              ...(validity ? { validity } : {}),
              ...(Number.isFinite(rawPrice) && rawPrice > 0 ? { price: rawPrice } : {}),
              ...(Number.isFinite(rawMrp) && rawMrp > 0 ? { mrp: rawMrp } : {}),
              ...(discountPercent ? { discountPercent } : {}),
            };
          })
          .filter(Boolean) as NormalizedBatchItem[];
      }

      const payload = { batches, upstreamMaintenance, statusMessage };
      if (batches.length > 0 || upstreamMaintenance) {
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (batches.length > 0) writeVaultJson(cacheKey, payload);
      }
      return payload;
    })().finally(() => {
      inFlight.delete(flightKey);
    });

    inFlight.set(flightKey, flight);
    return flight;
  }

  let warmupStarted = false;
  async function warmupAllInstitutes(): Promise<Record<string, number>> {
    const primaryIds = [
      'rwa',
      'mission-jeet',
      'study-fun',
      'yes-officer',
      'vibrant',
      'master-sahab',
      'sachin-academy',
      'futurekul',
      'selection-way',
      'unacademy',
    ];
    const counts: Record<string, number> = {};
    await Promise.allSettled(
      primaryIds.map(async (id, idx) => {
        // Light 60ms stagger to keep upstream burst friendly
        if (idx > 0) await new Promise((r) => setTimeout(r, idx * 60));
        const cfg = INSTITUTE_PORTAL_CONFIGS[id];
        if (!cfg) return;
        try {
          const data = await loadInstituteBatches(cfg, false);
          counts[id] = Array.isArray(data.batches) ? data.batches.length : 0;
        } catch {
          counts[id] = 0;
        }
      })
    );
    return counts;
  }

  // Trigger fast non-blocking boot warmup so the first institute/batch click hits warm memory
  if (!warmupStarted) {
    warmupStarted = true;
    setTimeout(() => {
      void warmupAllInstitutes().catch(() => {});
    }, 1200);
  }

  // 0. Fast warm-up endpoint for Coaching Hubs
  app.get('/api/platform/institutes/warmup', requireInstituteUnlock, async (_req, res) => {
    try {
      const counts = await warmupAllInstitutes();
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=300');
      return res.json({ success: true, warmed: counts });
    } catch {
      return res.json({ success: true, warmed: {} });
    }
  });

  // 1. Batches catalog for an institute
  app.get('/api/platform/institute/:instituteId/batches', requireInstituteUnlock, async (req, res) => {
    const cfg = getSafeInstitute(req.params.instituteId);
    if (!cfg) {
      return res.status(400).json({ success: false, message: 'Invalid institute id.' });
    }
    const force = String(req.query.refresh || '') === '1';
    try {
      const data = await loadInstituteBatches(cfg, force);
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      return res.json({
        success: true,
        instituteId: cfg.id,
        instituteName: cfg.name,
        total: data.batches.length,
        batches: data.batches,
        upstreamMaintenance: Boolean(data.upstreamMaintenance),
        statusMessage: data.statusMessage || undefined,
      });
    } catch {
      return res.status(502).json({
        success: false,
        message: `Could not reach ${cfg.name} batches server.`,
      });
    }
  });

  async function loadInstituteOverview(cfg: InstitutePortalConfig, courseId: string): Promise<any> {
    const cacheKey = `inst:ov:${cfg.id}:${courseId}`;
    const mem = memCache.get(cacheKey);
    if (mem) {
      if (Date.now() - mem.savedAt >= OVERVIEW_FRESH_MS) {
        void loadInstituteOverviewFresh(cfg, courseId, cacheKey).catch(() => {});
      }
      return mem.data;
    }
    const vaulted = readVaultJson<any>(cacheKey, OVERVIEW_STALE_MS);
    if (vaulted?.data?.success) {
      memCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
      if (Date.now() - vaulted.savedAt >= OVERVIEW_FRESH_MS) {
        void loadInstituteOverviewFresh(cfg, courseId, cacheKey).catch(() => {});
      }
      return vaulted.data;
    }
    return loadInstituteOverviewFresh(cfg, courseId, cacheKey);
  }

  function loadInstituteOverviewFresh(
    cfg: InstitutePortalConfig,
    courseId: string,
    cacheKey: string
  ): Promise<any> {
    const flightKey = `flight:${cacheKey}`;
    if (inFlight.has(flightKey)) return inFlight.get(flightKey)!;

    const flight = (async () => {
      if (cfg.kind === 'nt_clone') {
        const ov = await fetchJsonSafe(
          `${cfg.baseUrl}/api.php?action=overview&course_id=${encodeURIComponent(courseId)}`,
          { headers: { Referer: cfg.referer }, timeoutMs: 9000 }
        );
        if (!ov.ok || !ov.json?.success || !Array.isArray(ov.json?.data)) {
          throw new Error(`Could not load ${cfg.name} course overview.`);
        }
        const tabs = ov.json.data;
        const contentTab = tabs.find((t: any) => t?.type === 'content') || tabs[0];
        const freeTab = tabs.find((t: any) => /free/i.test(String(t?.type || t?.title || '')));
        const overviewTab = tabs.find((t: any) => t?.type === 'overview');
        let title = '';
        let thumbnail = '';
        let description = '';
        let validity = '';
        let price = 0;
        let mrp = 0;
        if (overviewTab && Array.isArray(overviewTab.data)) {
          const detailsBlock = overviewTab.data.find((b: any) => b?.layout_type === 'details');
          const detailItem = detailsBlock?.layout_data?.[0];
          if (detailItem) {
            title = String(detailItem.title || '').trim();
            thumbnail = sanitizeHttpUrl(detailItem.thumbnail);
            validity = String(detailItem.validity || detailItem.expire_date || '').trim();
            price = Number(detailItem.offer_price ?? detailItem.price ?? 0) || 0;
            mrp = Number(detailItem.mrp ?? detailItem.actual_price ?? 0) || 0;
            description = String(detailItem.description || detailItem.short_desc || '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
          }
          if (!description) {
            const descBlock = overviewTab.data.find(
              (b: any) =>
                b?.layout_type === 'description' ||
                b?.layout_type === 'html' ||
                b?.layout_type === 'text'
            );
            const rawDesc =
              descBlock?.layout_data?.[0]?.description ||
              descBlock?.layout_data?.[0]?.text ||
              descBlock?.layout_data?.[0]?.value ||
              '';
            if (rawDesc) {
              description = String(rawDesc).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            }
          }
        }
        const payload = {
          success: true,
          courseId,
          title,
          thumbnail,
          contentTabId: contentTab?.tab_id ? String(contentTab.tab_id) : '0',
          ...(freeTab?.tab_id ? { freeContentTabId: String(freeTab.tab_id) } : {}),
          ...(description ? { description: description.slice(0, 1200) } : {}),
          ...(validity ? { validity } : {}),
          ...(price > 0 ? { price } : {}),
          ...(mrp > 0 ? { mrp } : {}),
          rootFolderId: '0',
        };
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        writeVaultJson(cacheKey, payload);
        return payload;
      }

      // All other institute kinds look up title/thumbnail from batches catalog + return instant overview
      const cat = await loadInstituteBatches(cfg);
      const found = cat.batches.find((b) => String(b.id) === courseId);
      const payload = {
        success: true,
        courseId,
        title: found?.title || '',
        thumbnail: found?.thumbnail || '',
        contentTabId: cfg.id,
        rootFolderId: cfg.kind === 'sf_classx' || cfg.kind === 'folder_v3' ? '-1' : '0',
      };
      memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
      return payload;
    })().finally(() => {
      inFlight.delete(flightKey);
    });

    inFlight.set(flightKey, flight);
    return flight;
  }

  // 2. Course overview for an institute course (supports ?includeRoot=1 for single-roundtrip instant open)
  app.get('/api/platform/institute/:instituteId/course/:courseId/overview', requireInstituteUnlock, async (req, res) => {
    const cfg = getSafeInstitute(req.params.instituteId);
    const courseId = validateCourseId(req.params.courseId);
    if (!cfg || !courseId) {
      return res.status(400).json({ success: false, message: 'Invalid institute or courseId.' });
    }

    const includeRoot = String(req.query.includeRoot || '') === '1';
    const rwaToken = String(req.headers['x-rwa-token'] || '').trim();
    const defaultRootFolder = cfg.kind === 'sf_classx' || cfg.kind === 'folder_v3' ? '-1' : '0';

    try {
      let ovPayload: any;
      let rootResult: { status: number; payload: any } | null = null;

      if (includeRoot && cfg.kind !== 'nt_clone') {
        const [ovSettled, rootSettled] = await Promise.allSettled([
          loadInstituteOverview(cfg, courseId),
          loadInstituteContent(cfg, courseId, cfg.id, defaultRootFolder, 1, false, rwaToken),
        ]);
        if (ovSettled.status !== 'fulfilled') {
          throw ovSettled.reason || new Error(`Failed to load ${cfg.name} course overview.`);
        }
        ovPayload = ovSettled.value;
        if (rootSettled.status === 'fulfilled' && rootSettled.value.payload?.success) {
          rootResult = rootSettled.value;
        }
      } else {
        ovPayload = await loadInstituteOverview(cfg, courseId);
        if (includeRoot) {
          try {
            const r = await loadInstituteContent(
              cfg,
              courseId,
              String(ovPayload.contentTabId || '0'),
              String(ovPayload.rootFolderId || '0'),
              1,
              false,
              rwaToken
            );
            if (r?.payload?.success) rootResult = r;
          } catch {
            // root content failure shouldn't block overview
          }
        } else if (ovPayload?.contentTabId) {
          // Quietly pre-warm root folder in background for next click
          void loadInstituteContent(
            cfg,
            courseId,
            String(ovPayload.contentTabId),
            String(ovPayload.rootFolderId || defaultRootFolder),
            1,
            false,
            rwaToken
          ).catch(() => {});
        }
      }

      res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
      return res.json(
        rootResult
          ? { ...ovPayload, rootContent: rootResult.payload }
          : ovPayload
      );
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        message: err?.message || `Failed to load ${cfg.name} course overview.`,
      });
    }
  });

  async function loadInstituteContent(
    cfg: InstitutePortalConfig,
    courseId: string,
    tabId: string,
    rawFolderId: string,
    page: number,
    force: boolean,
    rwaToken: string
  ): Promise<{ status: number; payload: any }> {
    const cacheKey = `inst:cnt:${cfg.id}:${courseId}:${tabId}:${rawFolderId}:${page}`;
    if (!force && !rwaToken) {
      const mem = memCache.get(cacheKey);
      if (mem) {
        if (Date.now() - mem.savedAt >= CONTENT_FRESH_MS) {
          void fetchInstituteContentFresh(cfg, courseId, tabId, rawFolderId, page, rwaToken, cacheKey).catch(() => {});
        }
        return { status: 200, payload: mem.data };
      }
      const vaulted = readVaultJson<any>(cacheKey, CONTENT_STALE_MS);
      if (vaulted?.data?.success && Array.isArray(vaulted.data.items) && vaulted.data.items.length > 0) {
        memCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
        if (Date.now() - vaulted.savedAt >= CONTENT_FRESH_MS) {
          void fetchInstituteContentFresh(cfg, courseId, tabId, rawFolderId, page, rwaToken, cacheKey).catch(() => {});
        }
        return { status: 200, payload: vaulted.data };
      }
    }

    return fetchInstituteContentFresh(cfg, courseId, tabId, rawFolderId, page, rwaToken, cacheKey);
  }

  function prewarmChildFolders(
    cfg: InstitutePortalConfig,
    courseId: string,
    tabId: string,
    rawFolderId: string,
    items: NormalizedContentItem[],
    rwaToken: string
  ) {
    // Warm top 2 subfolders only on root open when not already cached
    if (rawFolderId !== '0' && rawFolderId !== '-1') return;
    const folders = items.filter((it) => it.kind === 'folder').slice(0, 2);
    for (const f of folders) {
      const childKey = `inst:cnt:${cfg.id}:${courseId}:${tabId}:${f.entityId}:1`;
      if (!memCache.has(childKey)) {
        void loadInstituteContent(cfg, courseId, tabId, f.entityId, 1, false, rwaToken).catch(() => {});
      }
    }
  }

  function fetchInstituteContentFresh(
    cfg: InstitutePortalConfig,
    courseId: string,
    tabId: string,
    rawFolderId: string,
    page: number,
    rwaToken: string,
    cacheKey: string
  ): Promise<{ status: number; payload: any }> {
    const canCoalesce = !rwaToken;
    const flightKey = `flight:${cacheKey}`;
    if (canCoalesce && inFlight.has(flightKey)) {
      return inFlight.get(flightKey)!;
    }

    const run = async (): Promise<{ status: number; payload: any }> => {
      // A. Next Toppers Clone (Mission Jeet)
      if (cfg.kind === 'nt_clone') {
        const limit = 100;
        const cnt = await fetchJsonSafe(
          `${cfg.baseUrl}/api.php?action=content&course_id=${encodeURIComponent(
            courseId
          )}&tab_id=${encodeURIComponent(tabId)}&folder_id=${encodeURIComponent(
            rawFolderId
          )}&page=${page}&limit=${limit}`,
          { headers: { Referer: cfg.referer }, timeoutMs: 9500 }
        );
        if (!cnt.ok || !cnt.json) {
          throw new Error(`Could not load ${cfg.name} folder contents.`);
        }
        const rawItems = Array.isArray(cnt.json?.data) ? cnt.json.data : [];
        const items: NormalizedContentItem[] = rawItems.map((item: any, idx: number) => {
          const d = item?.data || {};
          const entityId = String(item?.entity_id || d?.id || `${rawFolderId}_${idx}`);
          let kind: 'folder' | 'video' | 'pdf' | 'test' = 'pdf';
          if (item?.type === 'folder') kind = 'folder';
          else if (item?.type === 'test' || d?.file_type === 5) kind = 'test';
          else if (d?.file_type === 2 || d?.content_type === 2) kind = 'video';

          const cc = d?.content_counts || {};
          const counts =
            kind === 'folder'
              ? {
                  folders: Number(cc?.folders?.total || 0),
                  videos: Number(cc?.video?.free || 0) + Number(cc?.video?.paid || 0),
                  pdfs: Number(cc?.pdf?.free || 0) + Number(cc?.pdf?.paid || 0),
                  tests: Number(cc?.test?.free || 0) + Number(cc?.test?.paid || 0),
                }
              : undefined;

          return {
            id: `${courseId}_${entityId}`,
            entityId,
            title: String(item?.title || 'Untitled').trim(),
            kind,
            thumbnail: sanitizeHttpUrl(d?.thumbnail),
            durationSeconds: Number(d?.duration || 0) || undefined,
            createdAt: Number(d?.created_at || item?.created_at || 0) || undefined,
            counts,
          };
        });
        const totalCount =
          Number(cnt.json?.total ?? cnt.json?.total_count ?? cnt.json?.pagination?.total ?? 0) || null;
        const payload = {
          success: true,
          courseId,
          folderId: rawFolderId,
          page,
          hasMore: totalCount ? page * limit < totalCount : items.length >= limit,
          items,
        };
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        writeVaultJson(cacheKey, payload);
        prewarmChildFolders(cfg, courseId, tabId, rawFolderId, items, rwaToken);
        return { status: 200, payload };
      }

      // B. Science & Fun (ClassX JSON POST)
      if (cfg.kind === 'sf_classx') {
        const fetchSfFolder = async (pid: string) => {
          return fetchJsonSafe(`${cfg.baseUrl}/api/folder-contents`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: cfg.baseUrl,
              Referer: cfg.referer,
            },
            body: { course_id: courseId, parent_id: pid },
            timeoutMs: 11000,
            retriesOn429: 2,
          });
        };

        let pid = rawFolderId === '0' ? '-1' : rawFolderId;
        let sfRes = await fetchSfFolder(pid);
        if (!sfRes.ok || Number(sfRes.json?.status) === 429) {
          return {
            status: 502,
            payload: {
              success: false,
              message: 'Science & Fun server is temporarily busy. Please wait 2 seconds and retry.',
            },
          };
        }
        let rawItems = Array.isArray(sfRes.json?.data) ? sfRes.json.data : [];

        // Auto-unwrap single root "Home" folder for instant UX
        if (
          pid === '-1' &&
          rawItems.length === 1 &&
          String(rawItems[0]?.material_type || '').toUpperCase() === 'FOLDER' &&
          /^(home|root)$/i.test(String(rawItems[0]?.Title || '').trim())
        ) {
          const unwrappedId = String(rawItems[0].id);
          const subRes = await fetchSfFolder(unwrappedId);
          if (subRes.ok && Array.isArray(subRes.json?.data)) {
            pid = unwrappedId;
            rawItems = subRes.json.data;
          }
        }

        const items: NormalizedContentItem[] = rawItems
          .map((item: any, idx: number) => {
            const mt = String(item?.material_type || '').toUpperCase();
            if (mt === 'IMAGE') return null; // skip decorative banners unless downloadable
            const entityId = String(item?.id || `${pid}_${idx}`);
            const title = String(item?.Title || item?.title || 'Untitled').trim();
            let kind: 'folder' | 'video' | 'pdf' | 'test' = 'pdf';
            if (mt === 'FOLDER') kind = 'folder';
            else if (mt === 'TEST' || mt === 'QUIZ') kind = 'test';
            else if (mt === 'VIDEO') kind = 'video';

            const directPdfCandidate = sanitizeHttpUrl(
              item?.decrypted_pdf_link ||
                item?.decrypted_file_link ||
                item?.pdf_link ||
                item?.pdf_link2 ||
                item?.file_link
            );

            // Cache raw SF item for quick PDF/video attachment lookup
            saveNodePayload(`sfitem_${cfg.id}_${courseId}_${entityId}`, item);

            return {
              id: `${courseId}_${entityId}`,
              entityId,
              title,
              kind,
              thumbnail: sanitizeHttpUrl(item?.thumbnail),
              durationSeconds:
                parseDurationSeconds(item?.duration_in_secs || item?.duration) || undefined,
              createdAt: Number(item?.strtotime || 0) || undefined,
              directUrl: kind === 'pdf' && directPdfCandidate ? directPdfCandidate : undefined,
              counts:
                kind === 'folder'
                  ? {
                      folders: 0,
                      videos: Number(item?.videos_count || 0),
                      pdfs: Number(item?.files_count || 0),
                      tests: Number(item?.tests_count || 0),
                    }
                  : undefined,
            };
          })
          .filter(Boolean) as NormalizedContentItem[];

        const payload = {
          success: true,
          courseId,
          folderId: pid,
          page: 1,
          hasMore: false,
          items,
        };
        if (items.length > 0) {
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          writeVaultJson(cacheKey, payload);
          prewarmChildFolders(cfg, courseId, tabId, rawFolderId, items, rwaToken);
        }
        return { status: 200, payload };
      }

      // C. Vibrant Academy & Yes Officer (folder_contentsv3)
      if (cfg.kind === 'folder_v3') {
        const slug = cfg.slug || cfg.id;
        const referer = `https://studybeepro.site/${slug}/content.html?id=${encodeURIComponent(
          courseId
        )}`;
        const fetchV3 = async (pid: string) =>
          fetchJsonSafe(
            `https://studybeepro.site/get/folder_contentsv3?course_id=${encodeURIComponent(
              courseId
            )}&parent_id=${encodeURIComponent(pid)}&start=${(page - 1) * 100}`,
            { headers: { Referer: referer }, timeoutMs: 10000 }
          );

        let pid = rawFolderId === '0' ? '-1' : rawFolderId;
        let v3Res = await fetchV3(pid);
        if (!v3Res.ok || !v3Res.json) {
          throw new Error(`Could not load ${cfg.name} course content.`);
        }
        let rawItems = Array.isArray(v3Res.json?.data) ? v3Res.json.data : [];

        // Auto-unwrap single root "Home" folder
        if (
          pid === '-1' &&
          rawItems.length === 1 &&
          String(rawItems[0]?.material_type || '').toUpperCase() === 'FOLDER' &&
          /^(home|root)$/i.test(String(rawItems[0]?.Title || '').trim())
        ) {
          const homeId = String(rawItems[0].id);
          const subRes = await fetchV3(homeId);
          if (subRes.ok && Array.isArray(subRes.json?.data)) {
            pid = homeId;
            rawItems = subRes.json.data;
          }
        }

        const items: NormalizedContentItem[] = rawItems
          .map((item: any, idx: number) => {
            const mt = String(item?.material_type || '').toUpperCase();
            if (mt === 'IMAGE') return null;
            const entityId = String(item?.id || `${pid}_${idx}`);
            const title = String(item?.Title || item?.title || 'Untitled').trim();
            let kind: 'folder' | 'video' | 'pdf' | 'test' = 'pdf';
            if (mt === 'FOLDER') kind = 'folder';
            else if (mt === 'TEST' || mt === 'QUIZ') kind = 'test';
            else if (mt === 'VIDEO') kind = 'video';

            const directLink = sanitizeHttpUrl(
              item?.file_link || item?.pdf_link || item?.download_link
            );

            saveNodePayload(`v3item_${cfg.id}_${courseId}_${entityId}`, item);

            return {
              id: `${courseId}_${entityId}`,
              entityId,
              title,
              kind,
              thumbnail: sanitizeHttpUrl(item?.thumbnail),
              durationSeconds:
                parseDurationSeconds(item?.duration_in_secs || item?.duration) || undefined,
              createdAt: Number(item?.strtotime || 0) || undefined,
              directUrl: kind === 'pdf' && directLink ? directLink : undefined,
              counts:
                kind === 'folder'
                  ? {
                      folders: 0,
                      videos: Number(item?.videos_count || 0),
                      pdfs: Number(item?.files_count || 0),
                      tests: Number(item?.tests_count || 0),
                    }
                  : undefined,
            };
          })
          .filter(Boolean) as NormalizedContentItem[];

        const payload = {
          success: true,
          courseId,
          folderId: pid,
          page,
          hasMore: rawItems.length >= 100,
          items,
        };
        if (items.length > 0) {
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          writeVaultJson(cacheKey, payload);
          prewarmChildFolders(cfg, courseId, tabId, rawFolderId, items, rwaToken);
        }
        return { status: 200, payload };
      }

      // D. Master Sahab (VideoCrypt MS Worker API)
      if (cfg.kind === 'videocrypt_ms') {
        const postMs = async (apiPath: string, body: any) =>
          fetchJsonSafe(`https://studybeepro.site/api/ms${apiPath}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Referer: cfg.referer,
              Origin: 'https://studybeepro.site',
            },
            body,
            timeoutMs: 11000,
          });

        const buildSubjectItems = (
          actualCourseId: string,
          parentCourseId: string,
          tile: any,
          subjects: any[]
        ): NormalizedContentItem[] =>
          subjects.map((sub: any, idx: number) => {
            const nodeId = hashNodeKey('ms_subj', {
              c: actualCourseId,
              p: parentCourseId,
              t: tile?.id,
              s: sub?.id,
              i: idx,
            });
            saveNodePayload(nodeId, {
              level: 'subject',
              courseId: actualCourseId,
              parentId: parentCourseId,
              tileId: String(tile?.id || '0'),
              tileType: tile?.type || 'content',
              revertApi: tile?.revert_api || '1#0#0#1',
              subject: sub,
            });
            return {
              id: `${courseId}_${nodeId}`,
              entityId: nodeId,
              title: String(sub?.title || `Subject ${idx + 1}`).trim(),
              kind: 'folder',
              thumbnail: sanitizeHttpUrl(sub?.image_icon),
              counts: {
                folders: Array.isArray(sub?.list) ? sub.list.length : Number(sub?.count || 0),
                videos: 0,
                pdfs: 0,
                tests: 0,
              },
            };
          });

        let items: NormalizedContentItem[] = [];

        if (rawFolderId === '0' || rawFolderId === '-1') {
          const det = await postMs('/course_deprecated/get_course_detail', {
            course_id: courseId,
          });
          const dataObj = det.json?.decodedResponse?.data || det.json?.data || {};
          const tiles: any[] = Array.isArray(dataObj?.tiles) ? dataObj.tiles : [];
          const comboTile = tiles.find((t) => t?.type === 'course_combo');
          const contentTile = tiles.find((t) => t?.type === 'content');

          if (comboTile) {
            const comboRes = await postMs('/course_deprecated/get_combo_course_list', {
              course_id: courseId,
              page: 1,
              search: '',
            });
            const rawSubBatches = Array.isArray(comboRes.json?.decodedResponse?.data)
              ? comboRes.json.decodedResponse.data
              : [];
            const nonSelfBatches = rawSubBatches.filter(
              (b: any) => String(b?.id || '') !== String(courseId)
            );
            const subBatches = nonSelfBatches.length > 0 ? nonSelfBatches : rawSubBatches;
            items = subBatches.map((b: any, idx: number) => {
              const nodeId = hashNodeKey('ms_sub', { c: b.id, p: courseId });
              saveNodePayload(nodeId, {
                level: 'subbatch',
                courseId: String(b.id),
                parentId: courseId,
              });
              return {
                id: `${courseId}_${nodeId}`,
                entityId: nodeId,
                title: String(b?.title || `Batch ${idx + 1}`).trim(),
                kind: 'folder' as const,
                thumbnail: sanitizeHttpUrl(b?.cover_image || b?.desc_header_image),
                counts: { folders: 1, videos: 0, pdfs: 0, tests: 0 },
              };
            });
          } else if (contentTile && Array.isArray(contentTile?.meta?.list)) {
            items = buildSubjectItems(courseId, courseId, contentTile, contentTile.meta.list);
          }
        } else {
          const node = readNodePayload(rawFolderId);
          if (!node) {
            throw new Error('Folder session expired. Please reopen the batch.');
          }

          if (node.level === 'subbatch') {
            const det = await postMs('/course_deprecated/get_course_detail', {
              course_id: String(node.courseId),
              parent_id: String(node.parentId),
            });
            const dataObj = det.json?.decodedResponse?.data || det.json?.data || {};
            const tiles: any[] = Array.isArray(dataObj?.tiles) ? dataObj.tiles : [];
            const contentTile =
              tiles.find((t) => t?.type === 'content') ||
              tiles.find((t) => Array.isArray(t?.meta?.list) && t.meta.list.length > 0);
            const subjects = Array.isArray(contentTile?.meta?.list) ? contentTile.meta.list : [];
            items = buildSubjectItems(
              String(node.courseId),
              String(node.parentId),
              contentTile,
              subjects
            );
          } else if (node.level === 'subject' && Array.isArray(node.subject?.list) && node.subject.list.length > 0) {
            items = node.subject.list.map((top: any, idx: number) => {
              const tNodeId = hashNodeKey('ms_top', {
                c: node.courseId,
                s: node.subject?.id,
                t: top?.topic_id || top?.id,
                i: idx,
              });
              saveNodePayload(tNodeId, {
                level: 'topic',
                courseId: node.courseId,
                parentId: node.parentId,
                tileId: node.tileId,
                tileType: node.tileType,
                revertApi: node.revertApi,
                subjectId: String(node.subject?.id || ''),
                topicId: String(top?.topic_id || top?.id || ''),
              });
              return {
                id: `${courseId}_${tNodeId}`,
                entityId: tNodeId,
                title: String(top?.title || `Topic ${idx + 1}`).trim(),
                kind: 'folder' as const,
                thumbnail: sanitizeHttpUrl(top?.image_icon || node.subject?.image_icon),
                counts: {
                  folders: 0,
                  videos: Number(top?.count || 0),
                  pdfs: 0,
                  tests: 0,
                },
              };
            });
          } else {
            // Leaf topic or direct subject -> get_master_data
            const md = await postMs('/course/get_master_data', {
              course_id: String(node.courseId),
              tile_id: String(node.tileId || '0'),
              type: node.tileType || 'content',
              revert_api: node.revertApi || '1#0#0#1',
              topic_id: String(node.topicId || node.subject?.topic_id || node.subject?.id || ''),
              subject_id: String(node.subjectId || node.subject?.id || ''),
              layer: 3,
              page: 1,
              parent_id: String(node.parentId),
            });
            const rawList: any[] = Array.isArray(md.json?.decodedResponse?.data?.list)
              ? md.json.decodedResponse.data.list
              : Array.isArray(md.json?.data?.list)
              ? md.json.data.list
              : [];

            items = rawList.map((it: any, idx: number) => {
              const itemId = String(it?.id || `${rawFolderId}_${idx}`);
              const fUrl = sanitizeHttpUrl(it?.file_url || it?.url || it?.pdf_url || '');
              const isTest = Boolean(it?.test_series_name || it?.test_code || it?.total_questions);
              const isPdf =
                !isTest &&
                (String(it?.file_type) === '1' ||
                  /\.pdf(\?|$)/i.test(fUrl) ||
                  String(it?.title || '').toLowerCase().includes('pdf'));
              const kind: 'video' | 'pdf' | 'test' = isTest ? 'test' : isPdf ? 'pdf' : 'video';

              saveNodePayload(`msitem_${cfg.id}_${courseId}_${itemId}`, {
                ...it,
                title: it?.title || it?.test_series_name || 'Master Sahab Item',
                file_url: fUrl,
                isPdf,
              });

              return {
                id: `${courseId}_${itemId}`,
                entityId: itemId,
                title: String(it?.title || it?.test_series_name || `Item ${idx + 1}`).trim(),
                kind,
                thumbnail: sanitizeHttpUrl(it?.thumbnail || it?.poster_url),
                durationSeconds: parseDurationSeconds(it?.duration || it?.playtime),
                directUrl: fUrl || undefined,
              };
            });
          }
        }

        const payload = {
          success: true,
          courseId,
          folderId: rawFolderId,
          page: 1,
          hasMore: false,
          items,
        };
        if (items.length > 0) {
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          writeVaultJson(cacheKey, payload);
          prewarmChildFolders(cfg, courseId, tabId, rawFolderId, items, rwaToken);
        }
        return { status: 200, payload };
      }

      // E. Sachin Academy (AppX Subjects/Topics/Classes)
      if (cfg.kind === 'appx_subjects') {
        const slug = cfg.slug || cfg.id;
        const referer = `https://studybeepro.site/${slug}/content.html?id=${encodeURIComponent(
          courseId
        )}`;
        if (rawFolderId === '0' || rawFolderId === '-1') {
          const sRes = await fetchJsonSafe(
            `https://studybeepro.site/get/allsubjectfrmlivecourseclass?courseid=${encodeURIComponent(
              courseId
            )}&start=-1`,
            { headers: { Referer: referer }, timeoutMs: 9000 }
          );
          const list = Array.isArray(sRes.json?.data) ? sRes.json.data : [];
          if (!sRes.ok || list.length === 0) {
            return {
              status: 502,
              payload: {
                success: false,
                upstreamStatus: sRes.status,
                message:
                  String(sRes.json?.details || '').includes('401') || sRes.status === 500 || sRes.status === 401
                    ? `${cfg.name} ka upstream server abhi token sync (HTTP 401) par hai. Aap Sachin Academy ke Mock Test, Syllabus, AI Mentor ya Offline Downloads use kar sakte hain.`
                    : `${cfg.name} course content abhi upstream par uplabdh nahi hai.`,
              },
            };
          }
          const items: NormalizedContentItem[] = list.map((s: any, idx: number) => ({
            id: `${courseId}_subj_${s.subjectid || idx}`,
            entityId: `subj:${s.subjectid || idx}`,
            title: String(s.subject_name || s.subject || 'Subject').trim(),
            kind: 'folder',
            thumbnail: sanitizeHttpUrl(s.subject_logo),
          }));
          const payload = { success: true, courseId, folderId: rawFolderId, page: 1, hasMore: false, items };
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          writeVaultJson(cacheKey, payload);
          return { status: 200, payload };
        }

        if (rawFolderId.startsWith('subj:')) {
          const subjectId = rawFolderId.slice(5);
          const tRes = await fetchJsonSafe(
            `https://studybeepro.site/get/alltopicfrmlivecourseclass?courseid=${encodeURIComponent(
              courseId
            )}&subjectid=${encodeURIComponent(subjectId)}&start=-1`,
            { headers: { Referer: referer }, timeoutMs: 9000 }
          );
          if (!tRes.ok || !Array.isArray(tRes.json?.data)) {
            return {
              status: 502,
              payload: {
                success: false,
                message: `${cfg.name} topics upstream par abhi unavailable hain.`,
              },
            };
          }
          const list = tRes.json.data;
          const items: NormalizedContentItem[] = list.map((t: any, idx: number) => ({
            id: `${courseId}_top_${subjectId}_${t.topicid || idx}`,
            entityId: `top:${subjectId}:${t.topicid || idx}`,
            title: String(t.topic_name || 'Topic').trim(),
            kind: 'folder',
            thumbnail: '',
          }));
          const payload = { success: true, courseId, folderId: rawFolderId, page: 1, hasMore: false, items };
          if (items.length > 0) {
            memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
            writeVaultJson(cacheKey, payload);
          }
          return { status: 200, payload };
        }

        if (rawFolderId.startsWith('top:')) {
          const [, subjectId = '', topicId = ''] = rawFolderId.split(':');
          const cRes = await fetchJsonSafe(
            `https://studybeepro.site/get/livecourseclassbycoursesubtopconceptapiv3?courseid=${encodeURIComponent(
              courseId
            )}&subjectid=${encodeURIComponent(subjectId)}&topicid=${encodeURIComponent(
              topicId
            )}&conceptid=&windowsapp=false&start=0`,
            { headers: { Referer: referer }, timeoutMs: 9000 }
          );
          if (!cRes.ok || !Array.isArray(cRes.json?.data)) {
            return {
              status: 502,
              payload: {
                success: false,
                message: `${cfg.name} lectures upstream par abhi unavailable hain.`,
              },
            };
          }
          const list = cRes.json.data;
          const items: NormalizedContentItem[] = list.map((v: any, idx: number) => {
            const vidId = String(v?.id || idx);
            saveNodePayload(`v3item_${cfg.id}_${courseId}_${vidId}`, v);
            return {
              id: `${courseId}_${vidId}`,
              entityId: vidId,
              title: String(v?.Title || v?.title || 'Lecture').trim(),
              kind: 'video',
              thumbnail: sanitizeHttpUrl(v?.thumbnail),
              durationSeconds: parseDurationSeconds(v?.duration),
              directUrl: sanitizeHttpUrl(v?.pdf_link || v?.file_link) || undefined,
            };
          });
          const payload = { success: true, courseId, folderId: rawFolderId, page: 1, hasMore: false, items };
          if (items.length > 0) {
            memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
            writeVaultJson(cacheKey, payload);
          }
          return { status: 200, payload };
        }
      }

      // E2. Unacademy (unc-worker.mikey-nt.workers.dev)
      if (cfg.kind === 'unacademy_unc') {
        const lRes = await fetchJsonSafe(
          `${cfg.baseUrl}/?action=lectures&uid=${encodeURIComponent(courseId)}`,
          { timeoutMs: 10000 }
        );
        const rows = Array.isArray(lRes.json?.results) ? lRes.json.results : [];
        const items: NormalizedContentItem[] = [];
        for (const row of rows) {
          const val = row?.value || {};
          const lc = val?.live_class || {};
          const uid = String(val?.uid || '').trim();
          const title = String(val?.title || 'Unacademy Lecture').trim();
          const rawVideoUrl = String(lc?.video_url || '');
          const uidMatch = rawVideoUrl.match(/[?&]uid=([^&]+)/);
          const streamUrl = uidMatch?.[1]
            ? `https://uamedia.uacdn.net/lesson-raw/${encodeURIComponent(uidMatch[1])}/output.webm`
            : sanitizeHttpUrl(rawVideoUrl);
          const pdfUrl = sanitizeHttpUrl(lc?.slides_pdf?.with_annotation || lc?.slides_pdf?.no_annotation);
          if (uid) {
            saveNodePayload(`uncitem_${courseId}_${uid}`, {
              title,
              thumbnail: sanitizeHttpUrl(lc?.author?.avatar),
              videoUrl: streamUrl,
              pdfUrl,
            });
          }
          if (uid && streamUrl) {
            items.push({
              id: `${courseId}_${uid}`,
              entityId: uid,
              title,
              kind: 'video',
              thumbnail: sanitizeHttpUrl(lc?.author?.avatar),
              directUrl: streamUrl,
            });
          }
          if (uid && pdfUrl) {
            items.push({
              id: `${courseId}_${uid}_pdf`,
              entityId: `${uid}_pdf`,
              title: `${title} · Slides PDF`,
              kind: 'pdf',
              thumbnail: '',
              directUrl: pdfUrl,
            });
          }
        }
        const payload = {
          success: true,
          courseId,
          folderId: rawFolderId,
          page: 1,
          hasMore: false,
          items,
        };
        if (items.length > 0) {
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          writeVaultJson(cacheKey, payload);
        }
        return { status: 200, payload };
      }

      // F. Rojgar With Ankit (rwa.studybeepro.site — owned_content_api.php + api.php fallback)
      if (cfg.kind === 'rwa_appx') {
        const referer = `${cfg.baseUrl}/content.html?course_id=${encodeURIComponent(courseId)}`;
        const headers: Record<string, string> = { Referer: referer, Origin: cfg.baseUrl };
        if (rwaToken) headers.Authorization = rwaToken;

        const extractRwaList = (
          payload: any
        ): { items: any[]; nextCursor: string | null } => {
          if (Array.isArray(payload)) return { items: payload, nextCursor: null };
          if (payload && Array.isArray(payload.items)) {
            return {
              items: payload.items,
              nextCursor: payload.nextCursor ? String(payload.nextCursor) : null,
            };
          }
          if (payload?.data && Array.isArray(payload.data.items)) {
            return {
              items: payload.data.items,
              nextCursor: payload.data.nextCursor ? String(payload.data.nextCursor) : null,
            };
          }
          if (payload && Array.isArray(payload.data)) {
            return {
              items: payload.data,
              nextCursor: payload.nextCursor ? String(payload.nextCursor) : null,
            };
          }
          return { items: [], nextCursor: null };
        };

        const fetchRwaLevel = async (
          ownedQuery: string,
          fallbackQuery: string,
          cursor?: string
        ): Promise<{ items: any[]; nextCursor: string | null; error?: string }> => {
          const cursorSuffix = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
          try {
            const ownedRes = await fetchJsonSafe(
              `${cfg.baseUrl}/owned_content_api.php?${ownedQuery}${cursorSuffix}`,
              { headers, timeoutMs: 10000 }
            );
            const extracted = extractRwaList(ownedRes.json);
            if (ownedRes.ok && ownedRes.json?.owned_api_used === true && extracted.items.length > 0) {
              return extracted;
            }
          } catch {
            // fallback to api.php
          }

          const fbRes = await fetchJsonSafe(
            `${cfg.baseUrl}/api.php?${fallbackQuery}${cursorSuffix}`,
            { headers, timeoutMs: 10000 }
          );
          if (fbRes.ok && fbRes.json) {
            return extractRwaList(fbRes.json);
          }
          return {
            items: [],
            nextCursor: null,
            error:
              fbRes.json?.upstream_data?.error?.message ||
              fbRes.json?.error ||
              fbRes.json?.message ||
              'Rojgar With Ankit course content load nahi ho saka.',
          };
        };

        if (rawFolderId === '0' || rawFolderId === '-1') {
          const cid = encodeURIComponent(courseId);
          const [comboRes, subjRes] = await Promise.all([
            fetchJsonSafe(`${cfg.baseUrl}/api.php?action=combo&course_id=${cid}&limit=50`, {
              headers,
              timeoutMs: 9500,
            }),
            fetchRwaLevel(
              `type=subjects&course_id=${cid}&limit=50`,
              `action=subjects&course_id=${cid}&limit=50`
            ),
          ]);

          const comboExtracted = comboRes.ok ? extractRwaList(comboRes.json) : { items: [], nextCursor: null };
          const seenIds = new Set<string>();
          const items: NormalizedContentItem[] = [];

          for (const c of comboExtracted.items) {
            const subCourseId = String(c?.id || '').trim();
            if (!subCourseId || seenIds.has(`id:${subCourseId}`)) continue;
            seenIds.add(`id:${subCourseId}`);
            items.push({
              id: `${courseId}_rw_b_${subCourseId}`,
              entityId: `rwa_course:${subCourseId}`,
              title: String(c?.title || 'Batch').trim(),
              kind: 'folder',
              thumbnail: sanitizeHttpUrl(c?.thumbnailUrl || c?.thumbnail),
              counts: Number(c?.lessonCount || 0)
                ? { folders: 0, videos: Number(c.lessonCount), pdfs: 0, tests: 0 }
                : undefined,
            });
          }

          for (const s of subjRes.items) {
            const sid = String(s?.id || s?.subjectid || '').trim();
            if (!sid || seenIds.has(`id:${sid}`)) continue;
            seenIds.add(`id:${sid}`);
            items.push({
              id: `${courseId}_rw_s_${courseId}_${sid}`,
              entityId: `rws:${courseId}:${sid}`,
              title: String(s?.title || s?.subject_name || 'Subject').trim(),
              kind: 'folder',
              thumbnail: sanitizeHttpUrl(s?.thumbnailUrl || s?.subject_logo),
              counts: Number(s?.lessonCount || 0)
                ? { folders: 0, videos: Number(s.lessonCount), pdfs: 0, tests: 0 }
                : undefined,
            });
          }

          if (items.length === 0 && subjRes.error) {
            return {
              status: 502,
              payload: {
                success: false,
                message: subjRes.error,
              },
            };
          }

          if (subjRes.nextCursor) {
            saveNodePayload(`rwa_cur_s_${courseId}_${page + 1}`, { cursor: subjRes.nextCursor });
          }
          const payload = {
            success: true,
            courseId,
            folderId: rawFolderId,
            page: 1,
            hasMore: Boolean(subjRes.nextCursor),
            items,
          };
          if (items.length > 0) {
            memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
            writeVaultJson(cacheKey, payload);
            prewarmChildFolders(cfg, courseId, tabId, rawFolderId, items, rwaToken);
          }
          return { status: 200, payload };
        }

        if (rawFolderId.startsWith('rwa_course:')) {
          const targetCid = validateCourseId(rawFolderId.slice(11)) || courseId;
          const cursorNode =
            page > 1 ? readNodePayload(`rwa_cur_s_${targetCid}_${page}`) : null;
          const resSubj = await fetchRwaLevel(
            `type=subjects&course_id=${encodeURIComponent(targetCid)}&limit=50`,
            `action=subjects&course_id=${encodeURIComponent(targetCid)}&limit=50`,
            cursorNode?.cursor
          );
          if (resSubj.nextCursor) {
            saveNodePayload(`rwa_cur_s_${targetCid}_${page + 1}`, { cursor: resSubj.nextCursor });
          }
          const items: NormalizedContentItem[] = resSubj.items.map((s: any, idx: number) => {
            const sid = String(s?.id || s?.subjectid || idx);
            return {
              id: `${targetCid}_rw_s_${sid}`,
              entityId: `rws:${targetCid}:${sid}`,
              title: String(s?.title || s?.subject_name || 'Subject').trim(),
              kind: 'folder',
              thumbnail: sanitizeHttpUrl(s?.thumbnailUrl || s?.subject_logo),
              counts: Number(s?.lessonCount || 0)
                ? { folders: 0, videos: Number(s.lessonCount), pdfs: 0, tests: 0 }
                : undefined,
            };
          });
          const payload = {
            success: true,
            courseId,
            folderId: rawFolderId,
            page,
            hasMore: Boolean(resSubj.nextCursor),
            items,
          };
          if (items.length > 0) {
            memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
            writeVaultJson(cacheKey, payload);
          }
          return { status: 200, payload };
        }

        if (rawFolderId.startsWith('rws:')) {
          const parts = rawFolderId.slice(4).split(':');
          const targetCid = parts.length >= 2 ? parts[0] : courseId;
          const sid = parts.length >= 2 ? parts[1] : parts[0];
          const cursorNode =
            page > 1 ? readNodePayload(`rwa_cur_c_${targetCid}_${sid}_${page}`) : null;

          const chRes = await fetchRwaLevel(
            `type=chapters&course_id=${encodeURIComponent(targetCid)}&subject_id=${encodeURIComponent(
              sid
            )}&limit=50`,
            `action=chapters&course_id=${encodeURIComponent(targetCid)}&subject_id=${encodeURIComponent(
              sid
            )}&limit=50`,
            cursorNode?.cursor
          );
          if (chRes.nextCursor) {
            saveNodePayload(`rwa_cur_c_${targetCid}_${sid}_${page + 1}`, {
              cursor: chRes.nextCursor,
            });
          }

          const items: NormalizedContentItem[] = chRes.items.map((c: any, idx: number) => {
            const chid = String(c?.id || c?.topicid || idx);
            return {
              id: `${targetCid}_rw_c_${sid}_${chid}`,
              entityId: `rwc:${targetCid}:${sid}:${chid}`,
              title: String(c?.title || c?.topic_name || 'Chapter').trim(),
              kind: 'folder',
              thumbnail: sanitizeHttpUrl(c?.thumbnailUrl || c?.thumbnail),
              counts: Number(c?.lessonCount || 0)
                ? { folders: 0, videos: Number(c.lessonCount), pdfs: 0, tests: 0 }
                : undefined,
            };
          });
          const payload = {
            success: true,
            courseId,
            folderId: rawFolderId,
            page,
            hasMore: Boolean(chRes.nextCursor),
            items,
          };
          if (items.length > 0) {
            memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
            writeVaultJson(cacheKey, payload);
          }
          return { status: 200, payload };
        }

        if (rawFolderId.startsWith('rwc:')) {
          const parts = rawFolderId.split(':');
          const targetCid = parts[1] || courseId;
          const sid = parts[2] || '';
          const chid = parts[3] || '';
          const cursorNode =
            page > 1 ? readNodePayload(`rwa_cur_l_${targetCid}_${sid}_${chid}_${page}`) : null;

          const lesRes = await fetchRwaLevel(
            `type=lessons&course_id=${encodeURIComponent(targetCid)}&subject_id=${encodeURIComponent(
              sid
            )}&chapter_id=${encodeURIComponent(chid)}&limit=50`,
            `action=lessons&course_id=${encodeURIComponent(targetCid)}&subject_id=${encodeURIComponent(
              sid
            )}&chapter_id=${encodeURIComponent(chid)}&limit=50`,
            cursorNode?.cursor
          );
          if (lesRes.nextCursor) {
            saveNodePayload(`rwa_cur_l_${targetCid}_${sid}_${chid}_${page + 1}`, {
              cursor: lesRes.nextCursor,
            });
          }

          const items: NormalizedContentItem[] = lesRes.items.map((v: any, idx: number) => {
            const lessonId = String(v?.id || idx);
            const title = String(v?.title || v?.Title || 'Lecture').trim();
            const dur = parseDurationSeconds(v?.durationSeconds ?? v?.duration);
            const typeStr = String(
              v?.type || v?.itemType || v?.contentType || v?.mediaType || ''
            ).toLowerCase();
            const isPdf =
              typeStr === 'pdf' ||
              typeStr === 'document' ||
              typeStr === 'notes' ||
              v?.isPdf === true ||
              (Number(v?.pdfCount || 0) > 0 && !dur && v?.hasVideo !== true) ||
              (!dur && (title.toLowerCase().endsWith('.pdf') || title.toLowerCase().includes('[pdf]')));

            const itemMeta = {
              ...v,
              courseId: targetCid,
              subjectId: sid,
              chapterId: chid,
              title,
              isPdf,
            };
            saveNodePayload(`rwaitem_${courseId}_${lessonId}`, itemMeta);
            if (targetCid !== courseId) {
              saveNodePayload(`rwaitem_${targetCid}_${lessonId}`, itemMeta);
            }

            return {
              id: `${targetCid}_${lessonId}`,
              entityId: lessonId,
              title,
              kind: isPdf ? 'pdf' : 'video',
              thumbnail: sanitizeHttpUrl(v?.thumbnailUrl || v?.thumbnail),
              durationSeconds: dur,
              directUrl: sanitizeHttpUrl(v?.pdfUrl || v?.pdf_link || v?.file_link) || undefined,
            };
          });
          const payload = {
            success: true,
            courseId,
            folderId: rawFolderId,
            page,
            hasMore: Boolean(lesRes.nextCursor),
            items,
          };
          if (items.length > 0) {
            memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
            writeVaultJson(cacheKey, payload);
          }
          return { status: 200, payload };
        }
      }

      return {
        status: 200,
        payload: {
          success: true,
          courseId,
          folderId: rawFolderId,
          page: 1,
          hasMore: false,
          items: [],
        },
      };
    };

    if (!canCoalesce) {
      return run();
    }
    const flight = run().finally(() => {
      inFlight.delete(flightKey);
    });
    inFlight.set(flightKey, flight);
    return flight;
  }

  // 3. Course content / folder drill-down
  app.get('/api/platform/institute/:instituteId/course/:courseId/content', requireInstituteUnlock, async (req, res) => {
    const cfg = getSafeInstitute(req.params.instituteId);
    const courseId = validateCourseId(req.params.courseId);
    const tabId = String(req.query.tabId || '0').trim() || '0';
    const rawFolderId = validateNodeId(String(req.query.folderId || '0').trim() || '0');
    const page = Math.min(50, Math.max(1, Number(req.query.page || 1)));
    const force = String(req.query.refresh || '') === '1';
    const rwaToken = String(req.headers['x-rwa-token'] || '').trim();

    if (!cfg || !courseId || !rawFolderId || !/^[a-zA-Z0-9_-]{1,64}$/.test(tabId)) {
      return res.status(400).json({ success: false, message: 'Invalid course or folder parameters.' });
    }

    try {
      const outcome = await loadInstituteContent(cfg, courseId, tabId, rawFolderId, page, force, rwaToken);
      if (outcome.status === 200) {
        res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      }
      return res.status(outcome.status).json(outcome.payload);
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        message: err?.message || `Could not load ${cfg.name} folder items.`,
      });
    }
  });

  // 4. Resolve media or PDF for an institute item (with SWR + inFlight request coalescing)
  app.get('/api/platform/institute/:instituteId/resolve', requireInstituteUnlock, async (req, res) => {
    const cfg = getSafeInstitute(req.params.instituteId);
    const courseId = validateCourseId(String(req.query.courseId || ''));
    const contentId = validateNodeId(String(req.query.contentId || ''));
    const forceRefresh = String(req.query.refresh || '') === '1';
    const wantPdfOnly = String(req.query.kind || '') === 'pdf';

    if (!cfg || !courseId || !contentId) {
      return res.status(400).json({ success: false, message: 'Invalid institute, courseId, or contentId.' });
    }

    const cacheKey = `inst:res:${cfg.id}:${courseId}:${contentId}:${wantPdfOnly ? 'pdf' : 'vid'}`;
    if (!forceRefresh) {
      const mem = memCache.get(cacheKey);
      if (mem?.data?.success) {
        const ttl = mem.data.isSigned ? RESOLVE_SIGNED_MS : RESOLVE_STATIC_MS;
        if (Date.now() - mem.savedAt < ttl) {
          return res.json(withFreshSignedInstituteMedia(cfg, mem.data));
        }
      }
      const vaulted = readVaultJson<any>(cacheKey, RESOLVE_STATIC_MS);
      if (vaulted?.data?.success && !vaulted.data.isSigned) {
        memCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
        return res.json(withFreshSignedInstituteMedia(cfg, vaulted.data));
      }
    }

    const flightKey = forceRefresh ? `flight:${cacheKey}:refresh` : `flight:${cacheKey}`;
    if (inFlight.has(flightKey)) {
      try {
        const outcome = await inFlight.get(flightKey)!;
        return res
          .status(outcome.status)
          .json(outcome.status === 200 ? withFreshSignedInstituteMedia(cfg, outcome.payload) : outcome.payload);
      } catch (err: any) {
        return res.status(502).json({
          success: false,
          message: err?.message || `Failed to resolve ${cfg.name} media.`,
        });
      }
    }

    const flight = (async (): Promise<{ status: number; payload: any }> => {
      // A. Mission Jeet (mjx.php / mj.php)
      if (cfg.kind === 'nt_clone') {
        const b64u = (buf: Buffer | string) =>
          Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const jwtH = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
        const jwtP = b64u(
          JSON.stringify({
            course_id: String(courseId),
            content_id: String(contentId),
            iat: Math.floor(Date.now() / 1000),
          })
        );
        const jwtIn = `${jwtH}.${jwtP}`;
        const jwtSig = b64u(crypto.createHmac('sha256', 'St#dyB33HdrS@lt!99').update(jwtIn).digest());
        const resolveHeaders = {
          Referer: `${cfg.baseUrl}/player.html?course_id=${encodeURIComponent(
            courseId
          )}&content_id=${encodeURIComponent(contentId)}`,
          Origin: cfg.baseUrl,
          'X-Stream-Token': `${jwtIn}.${jwtSig}`,
        };
        let mj = await fetchJsonSafe(
          `${cfg.baseUrl}/mjx.php?content_id=${encodeURIComponent(
            contentId
          )}&course_id=${encodeURIComponent(courseId)}`,
          { headers: resolveHeaders, timeoutMs: 9000 }
        );
        if (!mj.ok || !mj.json) {
          mj = await fetchJsonSafe(
            `${cfg.baseUrl}/mj.php?content_id=${encodeURIComponent(
              contentId
            )}&course_id=${encodeURIComponent(courseId)}`,
            { headers: resolveHeaders, timeoutMs: 9000 }
          );
        }
        const unwrappedMj = decryptNtClonePayload(mj.json);
        const d = unwrappedMj?.data || {};
        const mjSuccess = Boolean(unwrappedMj?.success);
        let rawUrl = String(d?.file_url || '').trim();
        if (!rawUrl && Array.isArray(d?.download_urls)) {
          for (const entry of d.download_urls) {
            const c = sanitizeHttpUrl(entry?.url || entry);
            if (c) {
              rawUrl = c;
              break;
            }
          }
        }
        const payload = normalizeResolvedPayload(
          cfg,
          d?.title || `${cfg.name} Lecture`,
          d?.thumbnail || '',
          rawUrl,
          [],
          d?.file_type === 1
        );
        if (!mjSuccess || !payload) {
          return {
            status: 404,
            payload: {
              success: false,
              message: `Media or PDF link not available for this ${cfg.name} item.`,
            },
          };
        }
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (!payload.isSigned) writeVaultJson(cacheKey, payload);
        return { status: 200, payload };
      }

      // B. Science & Fun (POST /api/video-details -> proxied_stream_url + attachments)
      if (cfg.kind === 'sf_classx') {
        const cachedItem = readNodePayload(`sfitem_${cfg.id}_${courseId}_${contentId}`);
        const vd = await fetchJsonSafe(`${cfg.baseUrl}/api/video-details`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: cfg.baseUrl,
            Referer: cfg.referer,
          },
          body: { course_id: courseId, video_id: contentId },
          timeoutMs: 11000,
          retriesOn429: 2,
        });
        const data = vd.json || {};
        const d = data?.data || cachedItem || {};

        const attachments: Array<{ name: string; url: string }> = [];
        for (const [label, key] of [
          ['Class Notes PDF', 'decrypted_pdf_link'],
          ['Notes PDF 2', 'decrypted_pdf_link2'],
          ['Study Material PDF', 'decrypted_file_link'],
          ['Notes PDF', 'pdf_link'],
          ['Notes PDF 2', 'pdf_link2'],
        ] as const) {
          const candidate = sanitizeHttpUrl(data?.[key] || d?.[key]);
          if (candidate && !isPlaceholderUrl(candidate)) {
            attachments.push({ name: label, url: candidate });
          }
        }

        if (wantPdfOnly || String(cachedItem?.material_type || '').toUpperCase() === 'PDF') {
          const pdfCandidate =
            attachments[0]?.url ||
            sanitizeHttpUrl(
              data?.proxied_pdf_url
                ? data.proxied_pdf_url.startsWith('http')
                  ? data.proxied_pdf_url
                  : `${cfg.baseUrl}${data.proxied_pdf_url}`
                : ''
            );
          const payload = normalizeResolvedPayload(
            cfg,
            d?.Title || d?.title || 'Science & Fun PDF',
            d?.thumbnail || '',
            pdfCandidate,
            [],
            true
          );
          if (!payload) {
            return {
              status: 404,
              payload: {
                success: false,
                message: 'This Science & Fun PDF is currently encrypted upstream and cannot be opened outside.',
              },
            };
          }
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          if (!payload.isSigned) writeVaultJson(cacheKey, payload);
          return { status: 200, payload };
        }

        const proxiedRelative = String(data?.proxied_stream_url || '').trim();
        const proxiedAbs = proxiedRelative
          ? proxiedRelative.startsWith('http')
            ? proxiedRelative
            : `${cfg.baseUrl}${proxiedRelative}`
          : '';
        const ytCandidate = String(data?.embed_url || d?.embed_url || '').trim();
        const streamCandidate =
          proxiedAbs ||
          sanitizeHttpUrl(data?.decrypted_stream_url) ||
          sanitizeHttpUrl(data?.decrypted_links?.[0]?.url) ||
          ytCandidate;

        const payload = normalizeResolvedPayload(
          cfg,
          d?.Title || d?.title || 'Science & Fun Lecture',
          d?.thumbnail || '',
          streamCandidate,
          attachments,
          false,
          true
        );
        if (!payload) {
          return {
            status: 404,
            payload: {
              success: false,
              message: 'Media link not available for this Science & Fun lecture.',
            },
          };
        }
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        return { status: 200, payload };
      }

      // C. Vibrant Academy & Yes Officer (fx.php / fetchVideoDetailsById)
      if (cfg.kind === 'folder_v3') {
        const cachedItem = readNodePayload(`v3item_${cfg.id}_${courseId}_${contentId}`);
        const slug = cfg.slug || cfg.id;
        const referer = `https://studybeepro.site/${slug}/play.html?course_id=${encodeURIComponent(
          courseId
        )}&video_id=${encodeURIComponent(contentId)}`;

        let fxRes = cfg.resolvePath
          ? await fetchJsonSafe(
              `https://studybeepro.site${cfg.resolvePath}?course_id=${encodeURIComponent(
                courseId
              )}&video_id=${encodeURIComponent(contentId)}`,
              { headers: { Referer: referer }, timeoutMs: 9500 }
            )
          : { ok: false, status: 404, json: null, rawText: '' };

        if (!fxRes.ok && cfg.id !== 'vibrant') {
          fxRes = await fetchJsonSafe(
            `https://studybeepro.site/get/fetchVideoDetailsById?course_id=${encodeURIComponent(
              courseId
            )}&video_id=${encodeURIComponent(contentId)}`,
            { headers: { Referer: referer }, timeoutMs: 9500 }
          );
        }

        const d = fxRes.json?.data || fxRes.json || cachedItem || {};
        if (fxRes.json?.success === false && !cachedItem?.file_link && !cachedItem?.pdf_link) {
          return {
            status: 502,
            payload: {
              success: false,
              message:
                fxRes.json?.failed_at ||
                fxRes.json?.details ||
                `${cfg.name} video stream token upstream par refresh nahi ho saka (HTTP 401).`,
            },
          };
        }

        const attachments: Array<{ name: string; url: string }> = [];
        for (const key of ['pdf_link', 'pdf_link2', 'study_material_link']) {
          const cand = sanitizeHttpUrl(d?.[key] || cachedItem?.[key]);
          if (cand && !isPlaceholderUrl(cand)) {
            attachments.push({ name: 'Class Notes PDF', url: cand });
          }
        }

        if (wantPdfOnly) {
          const pdfUrl =
            attachments[0]?.url || sanitizeHttpUrl(d?.file_link || cachedItem?.file_link);
          const payload = normalizeResolvedPayload(
            cfg,
            d?.Title || d?.title || `${cfg.name} Notes`,
            d?.thumbnail || '',
            pdfUrl,
            [],
            true
          );
          if (!payload) {
            return {
              status: 404,
              payload: {
                success: false,
                message: `PDF link is not available for this ${cfg.name} item.`,
              },
            };
          }
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          if (!payload.isSigned) writeVaultJson(cacheKey, payload);
          return { status: 200, payload };
        }

        // Choose best stream link (file_link, livestream_links, embed_url, download_link)
        const streamCandidate =
          sanitizeHttpUrl(d?.file_link) ||
          sanitizeHttpUrl(d?.livestream_links?.[0]?.path) ||
          sanitizeHttpUrl(d?.download_link) ||
          String(d?.embed_url || '').trim();

        const payload = normalizeResolvedPayload(
          cfg,
          d?.Title || d?.title || `${cfg.name} Lecture`,
          d?.thumbnail || '',
          streamCandidate,
          attachments,
          false
        );
        if (!payload) {
          return {
            status: 404,
            payload: {
              success: false,
              message: `Media link not available for this ${cfg.name} lecture.`,
            },
          };
        }
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (!payload.isSigned) writeVaultJson(cacheKey, payload);
        return { status: 200, payload };
      }

      // D. Master Sahab (cached from get_master_data)
      if (cfg.kind === 'videocrypt_ms') {
        const cached = readNodePayload(`msitem_${cfg.id}_${courseId}_${contentId}`);
        const rawUrl = sanitizeHttpUrl(cached?.file_url || cached?.url || '');
        const payload = normalizeResolvedPayload(
          cfg,
          cached?.title || 'Master Sahab Lecture',
          cached?.thumbnail || '',
          rawUrl,
          [],
          Boolean(cached?.isPdf)
        );
        if (!payload) {
          return {
            status: 404,
            payload: {
              success: false,
              message: 'Media or PDF link not available for this Master Sahab item.',
            },
          };
        }
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (!payload.isSigned) writeVaultJson(cacheKey, payload);
        return { status: 200, payload };
      }

      // E. Rojgar With Ankit (rwa.studybeepro.site/play.php)
      if (cfg.kind === 'rwa_appx') {
        const cached = readNodePayload(`rwaitem_${courseId}_${contentId}`);
        const effectiveCourseId = String(cached?.courseId || courseId);
        const sid = String(cached?.subjectId || '');
        const chid = String(cached?.chapterId || '');
        const playQuery = new URLSearchParams({
          course_id: effectiveCourseId,
          lesson_id: contentId,
        });
        if (sid) playQuery.set('subject_id', sid);
        if (chid) playQuery.set('chapter_id', chid);

        const playRes = await fetchJsonSafe(
          `${cfg.baseUrl}/play.php?${playQuery.toString()}`,
          {
            headers: {
              Referer: `${cfg.baseUrl}/player.html?course_id=${encodeURIComponent(
                effectiveCourseId
              )}&lesson_id=${encodeURIComponent(contentId)}`,
              Origin: cfg.baseUrl,
            },
            timeoutMs: 11000,
          }
        );

        const d = playRes.json || {};
        const pdfList = Array.isArray(d?.pdfs)
          ? d.pdfs
              .filter((p: any) => sanitizeHttpUrl(p?.url))
              .map((p: any, idx: number) => ({
                name: String(p?.title || `Class Notes PDF ${idx > 0 ? idx + 1 : ''}`).trim(),
                url: sanitizeHttpUrl(p?.url),
              }))
          : [];

        const vidObj = d?.video || {};
        const ytCandidate =
          vidObj?.provider === 'youtube' && vidObj?.youtubeId
            ? String(vidObj.youtubeId).trim()
            : '';
        const rawVideoUrl =
          ytCandidate ||
          String(vidObj?.url || cached?.videoUrl || cached?.file_link || '').trim();
        const title = String(d?.title || cached?.title || `${cfg.name} Lecture`).trim();
        const thumb = String(d?.thumbnailUrl || cached?.thumbnailUrl || cached?.thumbnail || '');

        if (wantPdfOnly || (!rawVideoUrl && pdfList.length > 0)) {
          const firstPdfUrl = pdfList[0]?.url || sanitizeHttpUrl(cached?.pdfUrl || cached?.pdf_link || '');
          const payload = normalizeResolvedPayload(
            cfg,
            title,
            thumb,
            firstPdfUrl,
            pdfList.slice(1),
            true
          );
          if (!payload) {
            return {
              status: 404,
              payload: {
                success: false,
                message: 'Notes PDF link is not available for this RWA lecture.',
              },
            };
          }
          memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          if (!payload.isSigned) writeVaultJson(cacheKey, payload);
          return { status: 200, payload };
        }

        const payload = normalizeResolvedPayload(
          cfg,
          title,
          thumb,
          rawVideoUrl,
          pdfList,
          false
        );
        if (!payload) {
          return {
            status: 404,
            payload: {
              success: false,
              message: d?.message || d?.error || 'Stream or PDF link is unavailable upstream for Rojgar With Ankit.',
            },
          };
        }
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (!payload.isSigned) writeVaultJson(cacheKey, payload);
        return { status: 200, payload };
      }

      // F. Sachin Academy
      if (cfg.kind === 'appx_subjects') {
        const cached = readNodePayload(`v3item_${cfg.id}_${courseId}_${contentId}`);
        let rawUrl = sanitizeHttpUrl(
          cached?.file_link || cached?.download_link || cached?.livestream_links?.[0]?.path || cached?.pdf_link || ''
        );
        if (!rawUrl) {
          const slug = cfg.slug || cfg.id;
          const vd = await fetchJsonSafe(
            `https://studybeepro.site/get/fetchVideoDetailsById?course_id=${encodeURIComponent(
              courseId
            )}&video_id=${encodeURIComponent(contentId)}`,
            { headers: { Referer: `https://studybeepro.site/${slug}/play.html` }, timeoutMs: 9000 }
          );
          const d = vd.json?.data || vd.json || {};
          rawUrl =
            sanitizeHttpUrl(d?.file_link || d?.download_link || d?.livestream_links?.[0]?.path) ||
            String(d?.embed_url || '').trim();
        }
        const attachments: Array<{ name: string; url: string }> = [];
        for (const k of ['pdf_link', 'pdf_link2', 'study_material_link']) {
          const cand = sanitizeHttpUrl(cached?.[k]);
          if (cand && !isPlaceholderUrl(cand)) attachments.push({ name: 'Class Notes PDF', url: cand });
        }
        const payload = normalizeResolvedPayload(
          cfg,
          cached?.Title || cached?.title || `${cfg.name} Lecture`,
          cached?.thumbnail || '',
          rawUrl,
          attachments,
          wantPdfOnly
        );
        if (!payload) {
          return {
            status: 404,
            payload: {
              success: false,
              message: `Stream or PDF link is unavailable upstream for ${cfg.name}.`,
            },
          };
        }
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (!payload.isSigned) writeVaultJson(cacheKey, payload);
        return { status: 200, payload };
      }

      // G. Unacademy
      if (cfg.kind === 'unacademy_unc') {
        const cleanCid = contentId.replace(/_pdf$/, '');
        const cached = readNodePayload(`uncitem_${courseId}_${cleanCid}`);
        const targetUrl = wantPdfOnly || contentId.endsWith('_pdf')
          ? sanitizeHttpUrl(cached?.pdfUrl)
          : sanitizeHttpUrl(cached?.videoUrl);
        const attachments = cached?.pdfUrl ? [{ name: 'Lecture Slides PDF', url: cached.pdfUrl }] : [];
        const payload = normalizeResolvedPayload(
          cfg,
          cached?.title || 'Unacademy Lecture',
          cached?.thumbnail || '',
          targetUrl,
          attachments,
          wantPdfOnly || contentId.endsWith('_pdf')
        );
        if (!payload) {
          return {
            status: 404,
            payload: {
              success: false,
              message: 'Unacademy stream link unavailable for this lecture.',
            },
          };
        }
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (!payload.isSigned) writeVaultJson(cacheKey, payload);
        return { status: 200, payload };
      }

      return {
        status: 404,
        payload: {
          success: false,
          message: `Media link not available for ${cfg.name}.`,
        },
      };
    })().finally(() => {
      inFlight.delete(flightKey);
    });

    inFlight.set(flightKey, flight);
    try {
      const outcome = await flight;
      return res
        .status(outcome.status)
        .json(outcome.status === 200 ? withFreshSignedInstituteMedia(cfg, outcome.payload) : outcome.payload);
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        message: err?.message || `Failed to resolve ${cfg.name} media.`,
      });
    }
  });

  // 5. Optional RWA OTP auth helper (never auto-triggered; user-initiated only)
  app.post('/api/platform/institute/rwa/auth', requireInstituteUnlock, async (req, res) => {
    const action = req.body?.action === 'verify_otp' ? 'verify_otp' : 'send_otp';
    const phone = String(req.body?.phone || '').replace(/\D/g, '').slice(0, 12);
    const otp = String(req.body?.otp || '').replace(/\D/g, '').slice(0, 8);
    if (!/^\d{10,12}$/.test(phone)) {
      return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number required.' });
    }
    if (action === 'verify_otp' && !/^\d{4,8}$/.test(otp)) {
      return res.status(400).json({ success: false, message: 'Valid OTP required.' });
    }
    const url =
      action === 'send_otp'
        ? `https://studybeepro.site/rwa.php?action=send_otp&phone=${encodeURIComponent(phone)}`
        : `https://studybeepro.site/rwa.php?action=verify_otp&phone=${encodeURIComponent(
            phone
          )}&otp=${encodeURIComponent(otp)}&device_id=${crypto.randomBytes(6).toString('hex')}`;
    const r = await fetchJsonSafe(url, {
      headers: { Referer: 'https://studybeepro.site/rwax/' },
      timeoutMs: 9000,
    });
    if (!r.ok || r.json?.success === false) {
      return res.status(502).json({
        success: false,
        message: r.json?.error || r.json?.message || 'RWA upstream login service unavailable right now.',
      });
    }
    return res.json({
      success: true,
      token: r.json?.user?.token || r.json?.token || '',
      message: r.json?.message || 'Success',
    });
  });

  // 6. Dedicated Unacademy Portal APIs (teachers, courses, lectures — SWR + Vault + inFlight)
  async function loadUncTeachers(goalUid: string, offset: number): Promise<any> {
    const cacheKey = `unc:teachers:${goalUid}:${offset}`;
    const fetchFresh = async () => {
      const fk = `flight:${cacheKey}`;
      if (inFlight.has(fk)) return inFlight.get(fk)!;
      const fl = (async () => {
        const r = await fetchJsonSafe(
          `https://unc-worker.mikey-nt.workers.dev/?action=teachers&goal_uid=${encodeURIComponent(
            goalUid
          )}&offset=${offset}`,
          { timeoutMs: 10000 }
        );
        if (!r.ok || !r.json) {
          throw new Error('Could not load Unacademy educators right now.');
        }
        const results = (Array.isArray(r.json.results) ? r.json.results : []).map((t: any) => ({
          uid: String(t?.uid || ''),
          username: String(t?.username || ''),
          name: `${t?.first_name || ''} ${t?.last_name || ''}`.trim() || String(t?.username || 'Educator'),
          avatar: sanitizeHttpUrl(t?.avatar_v2 || t?.avatar_v1 || t?.avatar || t?.intro_photo),
          topicsDisplay: String(t?.topics_display || '').trim(),
          followers: Number(t?.followers_count || 0) || undefined,
        }));
        const payload = {
          success: true,
          goalUid,
          count: Number(r.json.count || results.length),
          hasMore: Boolean(r.json.next),
          teachers: results,
        };
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        writeVaultJson(cacheKey, payload);
        return payload;
      })().finally(() => inFlight.delete(fk));
      inFlight.set(fk, fl);
      return fl;
    };

    const mem = memCache.get(cacheKey);
    if (mem) {
      if (Date.now() - mem.savedAt >= BATCHES_FRESH_MS) void fetchFresh().catch(() => {});
      return mem.data;
    }
    const vaulted = readVaultJson<any>(cacheKey, BATCHES_STALE_MS);
    if (vaulted?.data?.success && Array.isArray(vaulted.data.teachers) && vaulted.data.teachers.length > 0) {
      memCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
      if (Date.now() - vaulted.savedAt >= BATCHES_FRESH_MS) void fetchFresh().catch(() => {});
      return vaulted.data;
    }
    return fetchFresh();
  }

  async function loadUncCourses(username: string, type: string, offset: number): Promise<any> {
    const cacheKey = `unc:courses:${username}:${type}:${offset}`;
    const fetchFresh = async () => {
      const fk = `flight:${cacheKey}`;
      if (inFlight.has(fk)) return inFlight.get(fk)!;
      const fl = (async () => {
        const r = await fetchJsonSafe(
          `https://unc-worker.mikey-nt.workers.dev/?action=courses&username=${encodeURIComponent(
            username
          )}&offset=${offset}&type=${encodeURIComponent(type)}`,
          { timeoutMs: 10000 }
        );
        if (!r.ok || !r.json) {
          throw new Error('Could not load Unacademy courses.');
        }
        const results = (Array.isArray(r.json.results) ? r.json.results : []).map((c: any) => ({
          uid: String(c?.uid || ''),
          name: String(c?.name || 'Course').trim(),
          thumbnail: sanitizeHttpUrl(c?.thumbnail || c?.thumbnail_v1),
          language: String(c?.language || 'Hinglish').trim(),
          startsAt: c?.starts_at || null,
          authorName: `${c?.author?.first_name || ''} ${c?.author?.last_name || ''}`.trim() || username,
          authorAvatar: sanitizeHttpUrl(c?.author?.avatar),
        }));
        const payload = {
          success: true,
          username,
          type,
          count: Number(r.json.count || results.length),
          hasMore: Boolean(r.json.next),
          courses: results,
        };
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        writeVaultJson(cacheKey, payload);
        return payload;
      })().finally(() => inFlight.delete(fk));
      inFlight.set(fk, fl);
      return fl;
    };

    const mem = memCache.get(cacheKey);
    if (mem) {
      if (Date.now() - mem.savedAt >= BATCHES_FRESH_MS) void fetchFresh().catch(() => {});
      return mem.data;
    }
    const vaulted = readVaultJson<any>(cacheKey, BATCHES_STALE_MS);
    if (vaulted?.data?.success && Array.isArray(vaulted.data.courses)) {
      memCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
      if (Date.now() - vaulted.savedAt >= BATCHES_FRESH_MS) void fetchFresh().catch(() => {});
      return vaulted.data;
    }
    return fetchFresh();
  }

  async function loadUncLectures(uid: string): Promise<any> {
    const cacheKey = `unc:lectures:${uid}`;
    const fetchFresh = async () => {
      const fk = `flight:${cacheKey}`;
      if (inFlight.has(fk)) return inFlight.get(fk)!;
      const fl = (async () => {
        const r = await fetchJsonSafe(
          `https://unc-worker.mikey-nt.workers.dev/?action=lectures&uid=${encodeURIComponent(uid)}`,
          { timeoutMs: 10000 }
        );
        if (!r.ok || !r.json) {
          throw new Error('Could not load Unacademy lectures.');
        }
        const lectures = (Array.isArray(r.json.results) ? r.json.results : []).map((row: any, idx: number) => {
          const val = row?.value || {};
          const lc = val?.live_class || {};
          const lecUid = String(val?.uid || `${uid}_${idx}`);
          const title = String(val?.title || 'Untitled Lecture').trim();
          const rawVideoUrl = String(lc?.video_url || '');
          const uidMatch = rawVideoUrl.match(/[?&]uid=([^&]+)/);
          const streamUrl = uidMatch?.[1]
            ? `https://uamedia.uacdn.net/lesson-raw/${encodeURIComponent(uidMatch[1])}/output.webm`
            : sanitizeHttpUrl(rawVideoUrl);
          const pdfUrl = sanitizeHttpUrl(lc?.slides_pdf?.with_annotation || lc?.slides_pdf?.no_annotation);
          const author = `${lc?.author?.first_name || ''} ${lc?.author?.last_name || ''}`.trim() || 'Educator';
          const avatar = sanitizeHttpUrl(lc?.author?.avatar);
          saveNodePayload(`uncitem_${uid}_${lecUid}`, {
            title,
            thumbnail: avatar,
            videoUrl: streamUrl,
            pdfUrl,
          });
          return {
            uid: lecUid,
            title,
            author,
            avatar,
            startedAt: lc?.started_at || lc?.created_at || null,
            videoUrl: streamUrl,
            pdfUrl,
            pdfNoAnnotation: sanitizeHttpUrl(lc?.slides_pdf?.no_annotation),
          };
        });
        const payload = { success: true, courseUid: uid, lectures };
        memCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        writeVaultJson(cacheKey, payload);
        return payload;
      })().finally(() => inFlight.delete(fk));
      inFlight.set(fk, fl);
      return fl;
    };

    const mem = memCache.get(cacheKey);
    if (mem) {
      if (Date.now() - mem.savedAt >= CONTENT_FRESH_MS) void fetchFresh().catch(() => {});
      return mem.data;
    }
    const vaulted = readVaultJson<any>(cacheKey, CONTENT_STALE_MS);
    if (vaulted?.data?.success && Array.isArray(vaulted.data.lectures)) {
      memCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
      if (Date.now() - vaulted.savedAt >= CONTENT_FRESH_MS) void fetchFresh().catch(() => {});
      return vaulted.data;
    }
    return fetchFresh();
  }

  app.get('/api/platform/institute/unacademy/teachers', requireInstituteUnlock, async (req, res) => {
    const goalUid = String(req.query.goalUid || 'TMUVD').replace(/[^a-zA-Z0-9_-]/g, '') || 'TMUVD';
    const offset = Math.max(0, Math.min(200, Number(req.query.offset || 0) || 0));
    try {
      const payload = await loadUncTeachers(goalUid, offset);
      res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
      return res.json(payload);
    } catch {
      return res.status(502).json({ success: false, message: 'Could not load Unacademy educators right now.' });
    }
  });

  app.get('/api/platform/institute/unacademy/courses', requireInstituteUnlock, async (req, res) => {
    const username = String(req.query.username || '').replace(/[^a-zA-Z0-9._-]/g, '');
    const type = ['popular', 'plus', 'special'].includes(String(req.query.type || ''))
      ? String(req.query.type)
      : 'popular';
    const offset = Math.max(0, Math.min(300, Number(req.query.offset || 0) || 0));
    if (!username) {
      return res.status(400).json({ success: false, message: 'Educator username required.' });
    }
    try {
      const payload = await loadUncCourses(username, type, offset);
      res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
      return res.json(payload);
    } catch {
      return res.status(502).json({ success: false, message: 'Could not load Unacademy courses.' });
    }
  });

  app.get('/api/platform/institute/unacademy/lectures', requireInstituteUnlock, async (req, res) => {
    const uid = validateCourseId(String(req.query.uid || ''));
    if (!uid) {
      return res.status(400).json({ success: false, message: 'Valid course uid required.' });
    }
    try {
      const payload = await loadUncLectures(uid);
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      return res.json(payload);
    } catch {
      return res.status(502).json({ success: false, message: 'Could not load Unacademy lectures.' });
    }
  });
}
