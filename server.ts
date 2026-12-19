import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import zlib from 'zlib';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Content, Part, ThinkingLevel, Type } from '@google/genai';
import {
  callStudyParchamPw,
  getStudyParchamBatchDetails,
  resolveStudyParchamSubjectId,
  resolveStudyParchamSubjectIdSync,
  cacheBatchDetailsForStudyParcham,
  resolveStudyParchamVideoStream,
  applyCachedStudyParchamSig,
  refreshStudyParchamSigForUrl,
  isStudyParchamCfUrl,
} from './serverStudyParcham.ts';
import {
  isAllowedProxyHost as isSafeVaultProxyHost,
  isStudyCloudPortalRef,
  resolveStreamReferer,
  safeProxyFetch,
} from './serverVault.ts';
import { registerFeatureRoutes } from './serverFeatureRoutes.ts';
import {
  attachPlatformWebSocketServer,
  PlatformWsHub,
  registerPlatformRoutes,
} from './serverPlatformRoutes.ts';
import {
  hasValidInstituteMediaAccess,
  isRequestInstituteUnlocked,
  registerInstituteAuthRoutes,
} from './serverInstituteAuth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VIDCLOUD_API_BASE = 'https://vidcloud.eu.org/api';
const PENPENCIL_API_BASE = 'https://api.penpencil.co';
const AES_KEY = Buffer.from('UjdAa1A0I3hMOSFtUTIkdg==', 'base64');
const AES_IV = Buffer.from('VDMhblc4JHFaNUBySzEjcA==', 'base64');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Server-side token cache
let cachedToken: string | null = null;
let tokenFetchedAt = 0;
let vidcloudBlockedUntil = 0;
const TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
const VIDCLOUD_BLOCK_COOLDOWN_MS = 60 * 1000; // 1 minute cooldown on Cloudflare 403

// Server-side batches cache + pre-compressed response buffers for instant transfer
let cachedBatchesPayload: any = null;
let cachedBatchesJsonBuffer: Buffer | null = null;
let cachedBatchesGzipBuffer: Buffer | null = null;
let cachedBatchesEtag = '';
let batchesFetchedAt = 0;
const BATCHES_TTL_MS = 60 * 60 * 1000; // 1 hour

function updateBatchesSerializedCache(payload: any): void {
  const jsonBuf = Buffer.from(JSON.stringify(payload), 'utf8');
  cachedBatchesJsonBuffer = jsonBuf;
  cachedBatchesGzipBuffer = zlib.gzipSync(jsonBuf, { level: 5 });
  cachedBatchesEtag = `"${crypto.createHash('sha1').update(jsonBuf).digest('hex').slice(0, 16)}"`;
}

function isCloudflareBlockHtml(status: number, body: string): boolean {
  if (status !== 403 && status !== 503) return false;
  const lower = body.toLowerCase();
  return (
    lower.includes('cloudflare') ||
    lower.includes('attention required') ||
    lower.includes('you have been blocked') ||
    lower.includes('just a moment...') ||
    lower.includes('cf-error-details')
  );
}

let envPwTokenRejectedUntil = 0;
const ENV_PW_TOKEN_COOLDOWN_MS = 30 * 60 * 1000;

function getClientOnlyUserToken(req: express.Request): string {
  const headerToken = String(req.headers['x-pw-token'] || '').trim();
  if (headerToken) return headerToken.replace(/^Bearer\s+/i, '');

  const cookieHeader = String(req.headers.cookie || '');
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const [k, ...rest] = part.trim().split('=');
      if (k === 'pw_token' && rest.length > 0) {
        try {
          const val = decodeURIComponent(rest.join('=')).trim();
          if (val) return val;
        } catch {
          // ignore malformed cookie
        }
      }
    }
  }
  return '';
}

function getRequestUserToken(req: express.Request): string {
  const clientTok = getClientOnlyUserToken(req);
  if (clientTok) return clientTok;

  if (Date.now() < envPwTokenRejectedUntil) return '';
  return String(process.env.PW_ACCESS_TOKEN || '').trim();
}

function hasClientAuthToken(req: express.Request): boolean {
  return Boolean(getClientOnlyUserToken(req));
}

async function getBearerToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedToken && Date.now() - tokenFetchedAt < TOKEN_TTL_MS) {
    return cachedToken;
  }
  if (Date.now() < vidcloudBlockedUntil) {
    if (cachedToken) return cachedToken;
    const err = new Error('VidCloud token endpoint is temporarily blocked by Cloudflare.');
    (err as any).code = 'VIDCLOUD_BLOCKED';
    throw err;
  }

  try {
    const res = await fetch(`https://vidcloud.eu.org/generate_token.php?_t=${Date.now()}`, {
      headers: {
        'User-Agent': USER_AGENT,
        Referer: 'https://vidcloud.eu.org/',
        Accept: 'application/json, text/plain, */*',
      },
    });
    const rawText = await res.text().catch(() => '');
    if (isCloudflareBlockHtml(res.status, rawText)) {
      vidcloudBlockedUntil = Date.now() + VIDCLOUD_BLOCK_COOLDOWN_MS;
      if (cachedToken) return cachedToken;
      const err = new Error('VidCloud token server blocked this server IP (Cloudflare 403).');
      (err as any).code = 'VIDCLOUD_BLOCKED';
      throw err;
    }
    if (!res.ok) {
      if (cachedToken) return cachedToken;
      throw new Error(`Token fetch failed with status ${res.status}`);
    }
    let json: any = {};
    try {
      json = JSON.parse(rawText);
    } catch {
      json = {};
    }
    const token = json.access_token || json.token;
    if (!token) {
      // generate_token.php sometimes rate-limits rapid requests; keep existing valid token if available
      if (cachedToken) return cachedToken;
      throw new Error('Token missing from generate_token.php response');
    }
    cachedToken = token;
    tokenFetchedAt = Date.now();
    return token;
  } catch (err) {
    if (cachedToken) return cachedToken;
    throw err;
  }
}

const PINNED_TOP_BATCH_IDS = ['699d831e406ea7f6ca34fcf0'];

function sortBatchesNewestFirst(list: any[]): any[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const deduped: any[] = [];
  for (const item of list) {
    const id = item?.batch_id || item?._id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    deduped.push(item);
  }
  const activeHorizonMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
  return deduped.sort((a, b) => {
    const aId = String(a?.batch_id || a?._id || '');
    const bId = String(b?.batch_id || b?._id || '');
    const aPin = PINNED_TOP_BATCH_IDS.indexOf(aId);
    const bPin = PINNED_TOP_BATCH_IDS.indexOf(bId);
    if (aPin !== -1 || bPin !== -1) {
      if (aPin === -1) return 1;
      if (bPin === -1) return -1;
      return aPin - bPin;
    }

    const ta = a?.start_date ? Date.parse(a.start_date) : 0;
    const tb = b?.start_date ? Date.parse(b.start_date) : 0;
    const va = Number.isFinite(ta) ? ta : 0;
    const vb = Number.isFinite(tb) ? tb : 0;

    // Demote far-future placeholder batches (e.g. late 2027 / 2028) below active batches
    const aFuture = va > activeHorizonMs ? 1 : 0;
    const bFuture = vb > activeHorizonMs ? 1 : 0;
    if (aFuture !== bFuture) return aFuture - bFuture;

    // Within same tier, prefer entries with cover image and valid exam metadata slightly if dates tie
    if (vb !== va) return vb - va;
    const aReady = (a?.photo ? 1 : 0) + (a?.exam ? 1 : 0);
    const bReady = (b?.photo ? 1 : 0) + (b?.exam ? 1 : 0);
    return bReady - aReady;
  });
}

function buildPwHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'en-GB,en-US;q=0.9,en;q=0.8',
    'Client-Id': '5eb393ee95fab7468a79d189',
    'Client-Type': 'WEB',
    'Client-Version': '2.1.6',
    Origin: 'https://www.pw.live',
    Referer: 'https://www.pw.live/',
    Randomid: crypto.randomUUID(),
    Version: '0.0.1',
    'User-Agent': USER_AGENT,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

const UNLOCK_CONTENTS_BATCH_ID = '634bd315ed7a360018558283';
const scheduleCache = new Map<string, { data: any; savedAt: number }>();
const SCHEDULE_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

interface UpstreamResult {
  ok: boolean;
  status: number;
  data: any;
  errorText: string;
  needsPwLogin?: boolean;
}

async function fetchPublicPenPencilRaw(apiPath: string): Promise<UpstreamResult> {
  try {
    const res = await fetch(`${PENPENCIL_API_BASE}${apiPath}`, {
      headers: buildPwHeaders(),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, status: res.status, data: null, errorText: errText };
    }
    const data = await res.json().catch(() => null);
    return { ok: true, status: res.status, data, errorText: '' };
  } catch (err: any) {
    return { ok: false, status: 502, data: null, errorText: err?.message || 'Network error' };
  }
}

async function fetchPenPencilWithToken(
  base: string,
  apiPath: string,
  token: string
): Promise<UpstreamResult> {
  try {
    const res = await fetch(`${base}${apiPath}`, {
      headers: buildPwHeaders(token),
    });
    const rawText = await res.text().catch(() => '');
    if (base === VIDCLOUD_API_BASE && isCloudflareBlockHtml(res.status, rawText)) {
      vidcloudBlockedUntil = Date.now() + VIDCLOUD_BLOCK_COOLDOWN_MS;
      return {
        ok: false,
        status: 403,
        data: null,
        errorText: 'Cloudflare blocked vidcloud proxy',
      };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, data: null, errorText: rawText };
    }
    let data: any = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
    return { ok: true, status: res.status, data, errorText: '' };
  } catch (err: any) {
    return { ok: false, status: 502, data: null, errorText: err?.message || 'Upstream network error' };
  }
}

async function fetchVidcloudApiRaw(
  apiPath: string,
  userToken?: string
): Promise<UpstreamResult> {
  // 1. If a user/env PW token was provided, try direct api.penpencil.co first
  if (userToken) {
    const directRes = await fetchPenPencilWithToken(PENPENCIL_API_BASE, apiPath, userToken);
    if (directRes.status === 401) {
      const envTok = String(process.env.PW_ACCESS_TOKEN || '').trim();
      if (envTok && userToken === envTok) {
        // Expired server-side PW_ACCESS_TOKEN: cool down and fall through to shared/VidCloud path
        envPwTokenRejectedUntil = Date.now() + ENV_PW_TOKEN_COOLDOWN_MS;
      } else {
        directRes.needsPwLogin = true;
        return directRes;
      }
    } else {
      return directRes;
    }
  }

  // 2. Try shared token from vidcloud.eu.org/generate_token.php
  let token = '';
  try {
    token = await getBearerToken(false);
  } catch (err: any) {
    return {
      ok: false,
      status: 401,
      data: null,
      errorText:
        err?.code === 'VIDCLOUD_BLOCKED'
          ? 'Shared content token server is temporarily blocked by Cloudflare. Please sign in with your Physics Wallah account (OTP) to load chapters, notes, and lectures.'
          : err?.message || 'Could not obtain upstream session token.',
      needsPwLogin: true,
    };
  }

  // Prefer direct api.penpencil.co with the token (avoids Cloudflare blocks on vidcloud.eu.org/api)
  let res = await fetchPenPencilWithToken(PENPENCIL_API_BASE, apiPath, token);

  // Refresh bearer token ONLY on 401 (expired/invalid token)
  if (res.status === 401) {
    try {
      token = await getBearerToken(true);
      res = await fetchPenPencilWithToken(PENPENCIL_API_BASE, apiPath, token);
    } catch {
      // ignore refresh failure
    }
  }

  // Fallback to vidcloud.eu.org/api if direct api.penpencil.co failed and vidcloud is not in cooldown
  if (!res.ok && Date.now() >= vidcloudBlockedUntil && res.status !== 404) {
    const proxyRes = await fetchPenPencilWithToken(VIDCLOUD_API_BASE, apiPath, token);
    if (proxyRes.ok) return proxyRes;
  }

  if (res.status === 401) {
    res.needsPwLogin = true;
  }
  return res;
}

function extractPenPencilErrorMessage(errorText: string, fallback: string): string {
  if (!errorText) return fallback;
  try {
    const parsed = JSON.parse(errorText);
    const msg = parsed?.error?.message || parsed?.message || parsed?.data;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  } catch {
    // plain text
  }
  if (errorText.toLowerCase().includes('<html')) return fallback;
  return errorText.slice(0, 180) || fallback;
}

function normalizeAttachment(att: any) {
  const rawBase = String(att?.baseUrl || '').replace(/^https?:\/\/cors\.testfile\.eu\.org\//i, 'https://');
  const key = String(att?.key || '').trim();
  const resolvedUrl = att?.url
    ? String(att.url).replace(/^https?:\/\/cors\.testfile\.eu\.org\//i, 'https://')
    : rawBase && key
    ? `${rawBase.endsWith('/') ? rawBase : `${rawBase}/`}${key.replace(/^\//, '')}`
    : '';
  return {
    ...att,
    baseUrl: rawBase,
    key,
    resolvedUrl,
  };
}

function normalizeAnnouncementItem(ann: any) {
  if (!ann || typeof ann !== 'object') return ann;
  const rawList: any[] = [];
  if (ann.attachment && typeof ann.attachment === 'object') rawList.push(ann.attachment);
  if (Array.isArray(ann.attachments)) rawList.push(...ann.attachments);
  if (Array.isArray(ann.attachmentIds)) rawList.push(...ann.attachmentIds);
  if (ann.image && typeof ann.image === 'object') rawList.push(ann.image);
  if (ann.imageId && typeof ann.imageId === 'object') rawList.push(ann.imageId);
  if (typeof ann.image === 'string' && ann.image.startsWith('http')) {
    rawList.push({ url: ann.image, name: 'Notice Image' });
  }

  const seenUrls = new Set<string>();
  const resolvedAttachments: Array<{
    _id?: string;
    name: string;
    url: string;
    isImage: boolean;
    isPdf: boolean;
  }> = [];

  for (const rawAtt of rawList) {
    const norm = normalizeAttachment(rawAtt);
    const url = String(norm?.resolvedUrl || '').trim();
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);
    const name = String(norm?.name || 'Attachment').trim();
    const probe = `${url} ${name}`.toLowerCase();
    const isPdf = /\.pdf(\?|$|\s)/i.test(probe);
    const isImage = !isPdf && /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$|\s)/i.test(probe);
    resolvedAttachments.push({
      _id: norm._id ? String(norm._id) : undefined,
      name,
      url,
      isImage,
      isPdf,
    });
  }

  return {
    ...ann,
    resolvedAttachments,
  };
}

function normalizeNoteItems(items: any[]): any[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    ...item,
    homeworkIds: Array.isArray(item?.homeworkIds)
      ? item.homeworkIds.map((hw: any) => ({
          ...hw,
          attachmentIds: Array.isArray(hw?.attachmentIds)
            ? hw.attachmentIds.map(normalizeAttachment)
            : [],
        }))
      : [],
  }));
}

function getIstDateKey(isoStr?: string): string {
  if (!isoStr) return '';
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return '';
  const ist = new Date(ts + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function dedupeById<T>(list: T[], getKey: (item: T) => string | undefined | null): T[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of list) {
    const key = getKey(item);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(item);
  }
  return out;
}

function mergeScheduleById(primary: any[], secondary: any[]): any[] {
  const seen = new Set<string>();
  const merged: any[] = [];
  for (const item of [...primary, ...secondary]) {
    if (!item?._id) continue;
    const id = String(item._id);
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(item);
  }
  return merged.sort((a, b) => {
    const ta = Date.parse(a?.startTime || a?.date || '') || 0;
    const tb = Date.parse(b?.startTime || b?.date || '') || 0;
    return ta - tb;
  });
}

function normalizeHdImageUrl(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^https?:\/\/cors\.testfile\.eu\.org\//i, 'https://')
    .replace(/^http:\/\//i, 'https://');
  if (!cleaned) return '';
  try {
    const u = new URL(cleaned);
    ['w', 'h', 'width', 'height', 'resize', 'fit', 'q', 'quality', 'tr'].forEach((p) => {
      if (u.searchParams.has(p)) u.searchParams.delete(p);
    });
    return u.toString();
  } catch {
    return cleaned;
  }
}

function buildTeacherImageUrl(t: any): string {
  if (!t || typeof t !== 'object') return '';
  if (t.imageId?.baseUrl && t.imageId?.key) {
    const base = String(t.imageId.baseUrl);
    const key = String(t.imageId.key).replace(/^\//, '');
    return normalizeHdImageUrl(`${base.endsWith('/') ? base : `${base}/`}${key}`);
  }
  if (typeof t.image === 'string' && t.image) return normalizeHdImageUrl(t.image);
  return '';
}

function normalizeSubjectKey(raw: string): string {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'math' || s === 'maths' || s.includes('mathematic')) return 'mathematics';
  if (s === 'phy' || s.includes('physics')) return 'physics';
  if (s === 'chem' || s.includes('chemistry')) return 'chemistry';
  if (s === 'bio' || s.includes('biology')) return 'biology';
  if (s.includes('botany')) return 'botany';
  if (s.includes('zoology')) return 'zoology';
  if (s === 'eng' || s.includes('english')) return 'english';
  if (s === 'sst' || s.includes('social')) return 'social science';
  return s;
}

function buildTeacherAndSubjectMaps(details: any) {
  const teacherMap = new Map<string, string>();
  const teacherImageMap = new Map<string, string>();
  const subjectById = new Map<
    string,
    { name: string; slug: string; teacherNames: string[]; teacherImages: string[] }
  >();

  const subjectBySlugOrName = new Map<
    string,
    { name: string; slug: string; teacherNames: string[]; teacherImages: string[] }
  >();

  const topTeachers = [
    ...(Array.isArray(details?.teachers) ? details.teachers : []),
    ...(Array.isArray(details?.teacherIds) ? details.teacherIds : []),
  ];
  for (const t of topTeachers) {
    if (!t || typeof t !== 'object') continue;
    const fullName = [t?.firstName, t?.lastName].filter(Boolean).join(' ').trim() || t?.name || '';
    const imgUrl = buildTeacherImageUrl(t);
    if (t?._id) {
      if (fullName) teacherMap.set(String(t._id), fullName);
      if (imgUrl) teacherImageMap.set(String(t._id), imgUrl);
    }
  }

  const subjects = Array.isArray(details?.subjects) ? details.subjects : [];
  for (const subj of subjects) {
    const tList = Array.isArray(subj?.teacherIds) ? subj.teacherIds : [];
    const subjTeacherNames: string[] = [];
    const subjTeacherImages: string[] = [];
    for (const t of tList) {
      const fullName = [t?.firstName, t?.lastName].filter(Boolean).join(' ').trim() || t?.name || '';
      const imgUrl = buildTeacherImageUrl(t);
      if (t?._id) {
        if (fullName) teacherMap.set(String(t._id), fullName);
        if (imgUrl) teacherImageMap.set(String(t._id), imgUrl);
      }
      if (fullName) subjTeacherNames.push(fullName);
      if (imgUrl) subjTeacherImages.push(imgUrl);
    }
    const meta = {
      name: subj.subject || subj.name || 'Subject',
      slug: subj.slug || String(subj?._id || ''),
      teacherNames: subjTeacherNames,
      teacherImages: subjTeacherImages,
    };
    if (subj?._id) {
      subjectById.set(String(subj._id), meta);
    }
    if (meta.slug) {
      subjectBySlugOrName.set(String(meta.slug).toLowerCase(), meta);
    }
    if (meta.name) {
      subjectBySlugOrName.set(String(meta.name).toLowerCase(), meta);
      const normKey = normalizeSubjectKey(meta.name);
      if (normKey && !subjectBySlugOrName.has(normKey)) {
        subjectBySlugOrName.set(normKey, meta);
      }
    }
  }
  return { teacherMap, teacherImageMap, subjectById, subjectBySlugOrName };
}

function enrichScheduleItems(items: any[], details: any): any[] {
  const { teacherMap, teacherImageMap, subjectById, subjectBySlugOrName } = buildTeacherAndSubjectMaps(details);
  const now = Date.now();

  return items.map((rawItem) => {
    const outerType = String(rawItem?.type || '').toUpperCase();
    const wrapper =
      rawItem?.bulkScheduleDetails ||
      rawItem?.scheduleDetails ||
      rawItem?.notesDetails ||
      rawItem?.dppQuizDetails ||
      rawItem?.dppDetails ||
      rawItem?.quizDetails ||
      rawItem?.assignmentDetails ||
      (rawItem?.data && typeof rawItem.data === 'object' && !Array.isArray(rawItem.data)
        ? rawItem.data
        : null) ||
      (rawItem?.videoDetails && (rawItem.videoDetails.startTime || rawItem.videoDetails.date || rawItem.videoDetails.topic)
        ? rawItem.videoDetails
        : null);
    const item = wrapper
      ? {
          ...rawItem,
          ...wrapper,
          _id: rawItem._id || wrapper._id,
          type: rawItem.type || wrapper.type,
        }
      : rawItem;

    const rawSubjStr = typeof item?.subjectId === 'string' ? item.subjectId : '';
    const rawSubjText = String(item?.subjectId?.name || item?.subjectName || item?.subject || '').trim();
    const subjMeta =
      (item?.batchSubjectId && subjectById.get(String(item.batchSubjectId))) ||
      (rawSubjStr && subjectById.get(rawSubjStr)) ||
      (item?.subjectId?._id && subjectById.get(String(item.subjectId._id))) ||
      (item?.subjectId?.slug && subjectBySlugOrName.get(String(item.subjectId.slug).toLowerCase())) ||
      (rawSubjText && subjectBySlugOrName.get(rawSubjText.toLowerCase())) ||
      (rawSubjText && subjectBySlugOrName.get(normalizeSubjectKey(rawSubjText))) ||
      null;
    const subjectName = rawSubjText || subjMeta?.name || 'General';
    const subjectSlug = item?.subjectId?.slug || subjMeta?.slug || String(item?.batchSubjectId || rawSubjStr || '');

    const rawTeachers = Array.isArray(item?.teachers) && item.teachers.length > 0
      ? item.teachers
      : Array.isArray(item?.teacherIds) && item.teacherIds.length > 0
      ? item.teacherIds
      : item?.teacherId
      ? [item.teacherId]
      : Array.isArray(item?.videoDetails?.teachers)
      ? item.videoDetails.teachers
      : [];
    const parsedTeacherNames = rawTeachers
      .map((t: any) => {
        if (typeof t === 'string') return teacherMap.get(t) || '';
        return [t?.firstName, t?.lastName].filter(Boolean).join(' ').trim() || t?.name || '';
      })
      .filter(Boolean);
    const parsedTeacherImages = rawTeachers
      .map((t: any) => {
        if (typeof t === 'string') return teacherImageMap.get(t) || '';
        return buildTeacherImageUrl(t) || (t?._id ? teacherImageMap.get(String(t._id)) || '' : '');
      })
      .filter(Boolean);

    const teacherNames =
      parsedTeacherNames.length > 0 ? parsedTeacherNames : subjMeta?.teacherNames || [];
    const teacherImages =
      parsedTeacherImages.length > 0 ? parsedTeacherImages : subjMeta?.teacherImages || [];
    const teacherImage = teacherImages[0] || item?.videoDetails?.image || '';

    const startTs = Date.parse(item?.startTime || item?.date || '') || 0;
    const endTs = Date.parse(item?.endTime || '') || (startTs ? startTs + 2 * 60 * 60 * 1000 : 0);
    const rawStatus = String(item?.status || '').toUpperCase();
    let liveStatus: 'LIVE' | 'UPCOMING' | 'COMPLETED' = 'COMPLETED';
    if (startTs && endTs && now >= startTs && now <= endTs && rawStatus !== 'COMPLETED' && rawStatus !== 'CANCELED') {
      liveStatus = 'LIVE';
    } else if (startTs && now < startTs) {
      liveStatus = 'UPCOMING';
    } else if (rawStatus === 'PENDING' && startTs > now) {
      liveStatus = 'UPCOMING';
    } else if (rawStatus === 'LIVE') {
      liveStatus = 'LIVE';
    }

    const homeworkList = Array.isArray(item?.homeworkIds)
      ? item.homeworkIds.map((hw: any) => ({
          ...hw,
          attachmentIds: Array.isArray(hw?.attachmentIds)
            ? hw.attachmentIds.map(normalizeAttachment)
            : [],
        }))
      : [];

    const firstTag = Array.isArray(item?.tags) && item.tags.length > 0 ? item.tags[0] : null;
    const dateKey = getIstDateKey(item?.startTime || item?.date);
    const resolvedTopic =
      item?.topic ||
      item?.videoDetails?.name ||
      homeworkList[0]?.topic ||
      rawItem?.topic ||
      'Scheduled Session';

    return {
      ...item,
      type: outerType || item?.type,
      topic: resolvedTopic,
      dateKey,
      subjectName,
      subjectSlug,
      topicName: firstTag?.name || '',
      topicId: firstTag?._id || '',
      teacherNames,
      teacherImages,
      teacherImage,
      liveStatus,
      homeworkIds: homeworkList,
    };
  }).sort((a, b) => {
    const ta = Date.parse(a?.startTime || a?.date || '') || 0;
    const tb = Date.parse(b?.startTime || b?.date || '') || 0;
    return ta - tb;
  });
}

function enrichRoutineItems(items: any[], details: any): any[] {
  const { teacherMap, teacherImageMap, subjectById } = buildTeacherAndSubjectMaps(details);
  return items
    .map((r) => {
      const subjMeta = r?.batchSubjectId ? subjectById.get(String(r.batchSubjectId)) : null;
      const rawTeachers = Array.isArray(r.teachers) ? r.teachers : [];
      const names = rawTeachers
        .map((t: any) =>
          typeof t === 'string'
            ? teacherMap.get(t) || ''
            : [t?.firstName, t?.lastName].filter(Boolean).join(' ').trim() || t?.name || ''
        )
        .filter(Boolean);
      const imgs = rawTeachers
        .map((t: any) =>
          typeof t === 'string'
            ? teacherImageMap.get(t) || ''
            : buildTeacherImageUrl(t) || (t?._id ? teacherImageMap.get(String(t._id)) || '' : '')
        )
        .filter(Boolean);
      const teacherImages = imgs.length > 0 ? imgs : subjMeta?.teacherImages || [];
      return {
        ...r,
        teacherNames: names.length > 0 ? names : subjMeta?.teacherNames || [],
        teacherImages,
        teacherImage: teacherImages[0] || '',
      };
    })
    .sort((a, b) => a.weekday - b.weekday);
}

function decryptAesCbc(b64: string): string {
  if (!b64 || !b64.trim()) return '';
  const trimmed = b64.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  try {
    const decipher = crypto.createDecipheriv('aes-128-cbc', AES_KEY, AES_IV);
    let out = decipher.update(trimmed, 'base64', 'utf8');
    out += decipher.final('utf8');
    return out;
  } catch {
    return '';
  }
}

function extractHiddenInput(html: string, id: string): string {
  const re = new RegExp(`<input[^>]*id=["']${id}["'][^>]*value=["']([^"']*)["']`, 'i');
  const m = html.match(re);
  if (m) return decodeHtmlEntities(m[1]);
  const reAlt = new RegExp(`<input[^>]*value=["']([^"']*)["'][^>]*id=["']${id}["']`, 'i');
  const mAlt = html.match(reAlt);
  return mAlt ? decodeHtmlEntities(mAlt[1]) : '';
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'");
}

function b64UrlToHex(b64url: string): string {
  if (!b64url) return '';
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64').toString('hex');
}

function extractYoutubeEmbed(url: string): string | null {
  if (!url) return null;
  const regExp = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i;
  const match = url.match(regExp);
  if (match && match[1]) {
    return `https://www.youtube.com/embed/${match[1]}?autoplay=1&rel=0`;
  }
  return null;
}

function isAllowedProxyHost(targetUrl: string): boolean {
  return isSafeVaultProxyHost(targetUrl);
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  // Fast built-in HTTP compression (gzip/deflate) for JSON, HTML, JS, CSS & SVG
  app.use((req, res, next) => {
    if (
      req.method === 'HEAD' ||
      req.headers.range ||
      /^\/api\/(hls-proxy|nt-hls-proxy|inst-hls-proxy|lecture-download|video-proxy|study-parcham\/stream)/i.test(req.path)
    ) {
      return next();
    }
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    const useGzip = /\bgzip\b/i.test(acceptEnc);
    const useDeflate = !useGzip && /\bdeflate\b/i.test(acceptEnc);
    if (!useGzip && !useDeflate) {
      return next();
    }

    const originalSend = res.send.bind(res);
    res.send = ((body?: any) => {
      if (
        res.headersSent ||
        res.statusCode === 204 ||
        res.statusCode === 304 ||
        res.getHeader('Content-Encoding')
      ) {
        return originalSend(body);
      }
      if (body === undefined || body === null) {
        return originalSend(body);
      }

      const rawCt = String(res.getHeader('Content-Type') || '').toLowerCase();
      const isTextOrJson =
        !rawCt ||
        rawCt.includes('json') ||
        rawCt.includes('text/') ||
        rawCt.includes('javascript') ||
        rawCt.includes('svg') ||
        rawCt.includes('xml');
      if (!isTextOrJson) {
        return originalSend(body);
      }

      const buf = Buffer.isBuffer(body)
        ? body
        : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');
      if (buf.length < 1024) {
        return originalSend(body);
      }

      try {
        const compressed = useGzip
          ? zlib.gzipSync(buf, { level: 4 })
          : zlib.deflateSync(buf, { level: 4 });
        res.setHeader('Content-Encoding', useGzip ? 'gzip' : 'deflate');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        return originalSend(compressed);
      } catch {
        return originalSend(body);
      }
    }) as typeof res.send;

    return next();
  });

  app.use(express.json({ limit: '10mb' }));
  registerInstituteAuthRoutes(app);

  let batchesInFlight: Promise<{ batches: any[]; vidyapeeth: any[]; rawPayload: any }> | null = null;

  function inferExamFromTitle(name: string): string {
    const n = name.toLowerCase();
    if (/iit[\s-]*jee|\bjee\b|prayas|arjuna jee|lakshya jee|manzil/i.test(n)) return 'IIT-JEE';
    if (/\bneet\b|yakeen|arjuna neet|lakshya neet|umeed|pnst|nursing/i.test(n)) return 'NEET';
    if (/\bupsc\b|ias\b|csat|sankalp|prahar/i.test(n)) return 'UPSC';
    if (/\bclat\b|law\b/i.test(n)) return 'CLAT';
    if (/\bssc\b|cgl|chsl|mts|railways/i.test(n)) return 'SSC';
    if (/\bgate\b/i.test(n)) return 'GATE';
    if (/\bnda\b|\bcds\b|defence|afcat/i.test(n)) return 'Defence';
    if (/\bcommerce\b|\bca\b|cuet/i.test(n)) return 'Commerce';
    if (/class[\s-]*(9|10|11|12)|udaan|neev|board|project\s*(45|60)/i.test(n)) return 'Boards';
    return '';
  }

  function inferClassFromTitle(name: string): string {
    const n = name.toLowerCase();
    if (/dropper|prayas|yakeen|12\+/i.test(n)) return 'Dropper';
    if (/class[\s-]*12\b|\b12th\b|lakshya/i.test(n)) return '12';
    if (/class[\s-]*11\b|\b11th\b|arjuna/i.test(n)) return '11';
    if (/class[\s-]*10\b|\b10th\b|udaan/i.test(n)) return '10';
    if (/class[\s-]*9\b|\b9th\b|neev/i.test(n)) return '9';
    return '';
  }

  function parseIsoDateSafe(raw: any, fallbackIso = ''): string {
    if (!raw) return fallbackIso;
    const str = String(raw).trim();
    if (!str) return fallbackIso;
    const ms = Date.parse(str);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
    return fallbackIso;
  }

  function normalizeExternalBatch(b: any, isVidyapeeth = false, defaultDateIso = ''): any | null {
    const batchId = String(b?.batch_id || b?._id || b?.id || '').trim();
    const name = String(b?.name || b?.batchName || '').trim();
    if (!batchId || !name) return null;

    let photo = '';
    if (typeof b?.photo === 'string' && b.photo) photo = b.photo;
    else if (typeof b?.imageUrl === 'string' && b.imageUrl) photo = b.imageUrl;
    else if (typeof b?.previewImage === 'string' && b.previewImage) photo = b.previewImage;
    else if (b?.previewImage?.baseUrl && b?.previewImage?.key) {
      photo = `${b.previewImage.baseUrl}${b.previewImage.key}`;
    }

    const exam = String(b?.exam || '').trim() || inferExamFromTitle(name);
    const cls = String(b?.class || b?.className || '').trim() || inferClassFromTitle(name);

    return {
      batch_id: batchId,
      name,
      byName: String(b?.byName || (b?.slug ? '' : 'PW StudyParcham Batch')).trim(),
      language: String(b?.language || 'Hinglish').trim(),
      exam,
      photo,
      class: cls,
      start_date: parseIsoDateSafe(b?.start_date || b?.startDate, defaultDateIso),
      end_date: parseIsoDateSafe(b?.end_date || b?.endDate, ''),
      amount: Number(b?.amount ?? b?.feeTotal ?? 0) || 0,
      ...(isVidyapeeth ? { isVidyapeeth: true } : {}),
    };
  }

  async function fetchJsonSafe(url: string, headers: Record<string, string> = {}, timeoutMs = 15000): Promise<any | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(url, { signal: controller.signal, headers });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function ensureBatchesCatalog(): Promise<{ batches: any[]; vidyapeeth: any[]; rawPayload: any }> {
    if (cachedBatchesPayload && Date.now() - batchesFetchedAt < BATCHES_TTL_MS) {
      return {
        batches: cachedBatchesPayload.data || [],
        vidyapeeth: cachedBatchesPayload.vidyapeeth_batches || [],
        rawPayload: cachedBatchesPayload,
      };
    }

    if (batchesInFlight) {
      return batchesInFlight;
    }

    batchesInFlight = (async () => {
      const spHeaders = {
        'User-Agent': USER_AGENT,
        Referer: 'https://pw.studyparcham.in/',
      };

      const [ssRes, spApiRes, spBatchaRes, spAllRes] = await Promise.allSettled([
        fetchJsonSafe(`https://studystark.github.io/batches/batches.json?_t=${Date.now()}`, { 'User-Agent': USER_AGENT }, 14000),
        fetchJsonSafe('https://pw.studyparcham.in/api/batches', spHeaders, 9000),
        fetchJsonSafe('https://pw.studyparcham.in/data/batcha.json', spHeaders, 14000),
        fetchJsonSafe('https://pw.studyparcham.in/data/allbatches.json', spHeaders, 14000),
      ]);

      const ssJson = ssRes.status === 'fulfilled' ? ssRes.value : null;
      const spApiJson = spApiRes.status === 'fulfilled' ? spApiRes.value : null;
      const spBatchaJson = spBatchaRes.status === 'fulfilled' ? spBatchaRes.value : null;
      const spAllJson = spAllRes.status === 'fulfilled' ? spAllRes.value : null;

      if (!ssJson && !spBatchaJson && !spAllJson && !spApiJson) {
        if (cachedBatchesPayload) {
          return {
            batches: cachedBatchesPayload.data || [],
            vidyapeeth: cachedBatchesPayload.vidyapeeth_batches || [],
            rawPayload: cachedBatchesPayload,
          };
        }
        throw new Error('Failed to load batches catalog from upstreams');
      }

      const batchMap = new Map<string, any>();
      const vidyapeethMap = new Map<string, any>();

      const upsertBatch = (targetMap: Map<string, any>, rawItem: any, isVp = false, defaultDateIso = '') => {
        const item = normalizeExternalBatch(rawItem, isVp, defaultDateIso);
        if (!item) return;
        const existing = targetMap.get(item.batch_id);
        if (!existing) {
          targetMap.set(item.batch_id, item);
        } else {
          targetMap.set(item.batch_id, {
            ...item,
            ...existing,
            photo: existing.photo || item.photo,
            exam: existing.exam || item.exam,
            class: existing.class || item.class,
            byName: existing.byName || item.byName,
            start_date: existing.start_date || item.start_date,
            end_date: existing.end_date || item.end_date,
            amount: existing.amount || item.amount,
          });
        }
      };

      // 1. Base catalog from StudyStark
      for (const b of ssJson?.data || []) upsertBatch(batchMap, b, false);
      for (const b of ssJson?.vidyapeeth_batches || []) upsertBatch(vidyapeethMap, b, true);

      // 2. StudyParcham batcha.json (includes newer PW + Vidyapeeth batches missing in StudyStark)
      const spBatchaMain = Array.isArray(spBatchaJson)
        ? spBatchaJson
        : spBatchaJson?.data || spBatchaJson?.batches || [];
      for (const b of spBatchaMain) upsertBatch(batchMap, b, false);
      for (const b of spBatchaJson?.vidyapeeth_batches || []) upsertBatch(vidyapeethMap, b, true);

      // 3. StudyParcham allbatches.json
      const spAllMain = Array.isArray(spAllJson)
        ? spAllJson
        : spAllJson?.batches || spAllJson?.data || [];
      for (const b of spAllMain) upsertBatch(batchMap, b, false);

      // 4. StudyParcham /api/batches (use stable fallback date so entries without start_date don't crowd out active batches)
      const spApiMain = Array.isArray(spApiJson)
        ? spApiJson
        : spApiJson?.data || spApiJson?.batches || [];
      const fallbackBaseMs = Date.parse('2026-04-01T00:00:00.000Z');
      spApiMain.forEach((b: any, i: number) => {
        const fallbackIso = new Date(fallbackBaseMs - i * 60000).toISOString();
        upsertBatch(batchMap, b, false, fallbackIso);
      });

      // 5. Guarantee pinned top batches are always present in the catalog even if external feeds lag
      for (const pinnedId of PINNED_TOP_BATCH_IDS) {
        if (!batchMap.has(pinnedId)) {
          try {
            const det = await Promise.race([
              getStudyParchamBatchDetails(pinnedId),
              new Promise<null>((r) => setTimeout(() => r(null), 3500)),
            ]);
            if (det) {
              upsertBatch(batchMap, { ...det, batch_id: pinnedId }, false);
            }
          } catch {
            // fallback below
          }
          if (!batchMap.has(pinnedId) && pinnedId === '699d831e406ea7f6ca34fcf0') {
            upsertBatch(
              batchMap,
              {
                batch_id: '699d831e406ea7f6ca34fcf0',
                name: 'BPSC TRE 4.0 2026 SST (9-10)',
                byName: 'BPSC',
                language: 'English',
                exam: 'TET',
                photo:
                  'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/c1c86b82-4424-4867-a096-a6218ea8c19a.png',
                class: 'Graduation',
                start_date: '2026-10-04T18:30:00.000Z',
                end_date: '2027-08-01T18:29:59.000Z',
                amount: 1499,
              },
              false
            );
          }
        }
      }

      const normalized = {
        success: true,
        data: sortBatchesNewestFirst(Array.from(batchMap.values())),
        vidyapeeth_batches: sortBatchesNewestFirst(Array.from(vidyapeethMap.values())),
      };
      cachedBatchesPayload = normalized;
      batchesFetchedAt = Date.now();
      return {
        batches: normalized.data,
        vidyapeeth: normalized.vidyapeeth_batches,
        rawPayload: normalized,
      };
    })().finally(() => {
      batchesInFlight = null;
    });

    return batchesInFlight;
  }

  // Warm main batches catalog right after boot so first open is instant
  setTimeout(() => {
    void ensureBatchesCatalog().catch(() => {});
  }, 800);

  // 1. Batches catalog proxy & cache (full catalog, pre-gzipped buffer + ETag for instant load)
  app.get('/api/batches', async (req, res) => {
    const sendSerializedCatalog = (payload: any, cacheHeader: string) => {
      if (!cachedBatchesJsonBuffer || !cachedBatchesGzipBuffer || cachedBatchesPayload !== payload) {
        cachedBatchesPayload = payload;
        updateBatchesSerializedCache(payload);
      }
      if (cachedBatchesEtag && req.headers['if-none-match'] === cachedBatchesEtag) {
        res.setHeader('Cache-Control', cacheHeader);
        res.setHeader('ETag', cachedBatchesEtag);
        return res.status(304).end();
      }
      res.setHeader('Cache-Control', cacheHeader);
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      if (cachedBatchesEtag) res.setHeader('ETag', cachedBatchesEtag);
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      if (/\bgzip\b/i.test(acceptEnc) && cachedBatchesGzipBuffer) {
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Length', String(cachedBatchesGzipBuffer.length));
        return res.status(200).end(cachedBatchesGzipBuffer);
      }
      if (cachedBatchesJsonBuffer) {
        res.setHeader('Content-Length', String(cachedBatchesJsonBuffer.length));
        return res.status(200).end(cachedBatchesJsonBuffer);
      }
      return res.json(payload);
    };

    try {
      const catalog = await ensureBatchesCatalog();
      return sendSerializedCatalog(
        catalog.rawPayload,
        'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
      );
    } catch (err: any) {
      if (cachedBatchesPayload) {
        return sendSerializedCatalog(cachedBatchesPayload, 'public, max-age=30, s-maxage=120');
      }
      return res.status(500).json({ success: false, message: err?.message || 'Batches load error' });
    }
  });

  // 1a. App controls proxy (avoids browser CORS/Cloudflare errors on vidcloud.eu.org)
  app.get('/api/app-controls', async (_req, res) => {
    const normalizeButtons = (buttons: any[]) =>
      buttons.filter(
        (b: any) => !/telegram|t\.me/i.test(String(b?.name || b?.url || ''))
      );
    const fallbackControls = {
      maintenance_mode: false,
      community_tab: true,
      tests_tab: true,
      dpp_quiz_tab: true,
      action_buttons: [],
    };
    if (Date.now() < vidcloudBlockedUntil) {
      return res.json({ success: true, data: fallbackControls });
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(`https://vidcloud.eu.org/app-controls.php?_t=${Date.now()}`, {
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Referer: 'https://vidcloud.eu.org/',
          Accept: 'application/json, text/plain, */*',
        },
      }).finally(() => clearTimeout(timer));
      const rawText = await upstream.text().catch(() => '');
      if (isCloudflareBlockHtml(upstream.status, rawText)) {
        vidcloudBlockedUntil = Date.now() + VIDCLOUD_BLOCK_COOLDOWN_MS;
        return res.json({ success: true, data: fallbackControls });
      }
      const parsed = JSON.parse(rawText);
      if (parsed?.success && parsed?.data) {
        const data = parsed.data;
        if (Array.isArray(data.action_buttons)) {
          data.action_buttons = normalizeButtons(data.action_buttons);
        }
        return res.json({ success: true, data });
      }
    } catch {
      // fall through to clean fallback
    }
    return res.json({ success: true, data: fallbackControls });
  });

  // 1b. Physics Wallah Student OTP Login routes (Secure OTP Flow)
  app.post('/api/pw-auth/send-otp', async (req, res) => {
    try {
      const rawPhone = String(req.body?.phone || '').replace(/\D/g, '');
      const smsType = Number(req.body?.smsType) === 1 ? 1 : 0;
      if (rawPhone.length < 10) {
        return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
      }
      const phone = rawPhone.slice(-10);

      const r = await fetch('https://pww.peedablu.com/api/auth/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/plain, */*',
          Origin: 'https://pww.peedablu.com',
          Referer: 'https://pww.peedablu.com/auth',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify({
          mobile: phone,
          smsType,
        }),
        signal: AbortSignal.timeout(12000),
      });
      const json = (await r.json().catch(() => ({}))) as any;
      if (!r.ok || json?.success === false) {
        const msg =
          json?.data?.error?.message ||
          json?.error?.message ||
          json?.message ||
          `Failed to send OTP (${r.status})`;
        return res.status(r.status >= 400 && r.status < 500 ? r.status : 502).json({
          success: false,
          message: msg,
        });
      }
      return res.json({
        success: true,
        message:
          smsType === 1
            ? 'OTP sent to your WhatsApp number via PW Secure Flow.'
            : 'OTP sent to your mobile number via PW Secure Flow.',
      });
    } catch (err: any) {
      return res.status(502).json({ success: false, message: err?.message || 'Could not reach PW Secure OTP service.' });
    }
  });

  app.post('/api/pw-auth/verify-otp', async (req, res) => {
    try {
      const rawPhone = String(req.body?.phone || '').replace(/\D/g, '');
      const otp = String(req.body?.otp || '').replace(/\D/g, '').trim();
      if (rawPhone.length < 10 || otp.length < 4) {
        return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number and OTP are required.' });
      }
      const phone = rawPhone.slice(-10);

      const r = await fetch('https://pww.peedablu.com/api/auth/verify-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/plain, */*',
          Origin: 'https://pww.peedablu.com',
          Referer: 'https://pww.peedablu.com/auth',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify({
          phoneNumber: phone,
          otp,
        }),
        signal: AbortSignal.timeout(12000),
      });
      const json = (await r.json().catch(() => ({}))) as any;
      let accessToken = String(
        json?.pwAccessToken ||
          json?.data?.pwAccessToken ||
          json?.pw_access_token ||
          json?.data?.access_token ||
          json?.access_token ||
          ''
      ).trim();

      // Fallback to direct PenPencil v3/oauth/token if gateway omitted pwAccessToken or failed non-401
      let directUser: any = null;
      if ((!r.ok || !accessToken) && r.status !== 401 && r.status !== 400) {
        const directRes = await fetch(`${PENPENCIL_API_BASE}/v3/oauth/token`, {
          method: 'POST',
          headers: {
            ...buildPwHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            username: phone,
            otp,
            grant_type: 'password',
            client_id: '5eb393ee95fab7468a79d189',
            organizationId: '5eb393ee95fab7468a79d189',
          }),
          signal: AbortSignal.timeout(10000),
        }).catch(() => null);
        if (directRes) {
          const directJson = (await directRes.json().catch(() => ({}))) as any;
          const directTok = String(directJson?.data?.access_token || directJson?.access_token || '').trim();
          if (directRes.ok && directTok) {
            accessToken = directTok;
            directUser = directJson?.data?.user || directJson?.user || null;
          }
        }
      }

      if (!accessToken) {
        const msg =
          json?.data?.error?.message ||
          json?.error?.message ||
          json?.message ||
          `OTP verification failed (${r.status})`;
        return res.status(r.status >= 400 && r.status < 500 ? r.status : 401).json({
          success: false,
          message: msg,
        });
      }

      const user = directUser || json?.user || json?.data?.user || { primaryNumber: phone };
      res.cookie('pw_token', accessToken, {
        httpOnly: true,
        sameSite: 'none',
        secure: true,
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
      return res.json({
        success: true,
        accessToken,
        user: {
          id: user?._id || user?.id || '',
          name:
            [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
            user?.name ||
            user?.username ||
            phone,
          phone: user?.primaryNumber || user?.phoneNumber || phone,
        },
      });
    } catch (err: any) {
      return res.status(502).json({ success: false, message: err?.message || 'OTP verification failed.' });
    }
  });

  app.post('/api/pw-auth/logout', (_req, res) => {
    res.clearCookie('pw_token');
    return res.json({ success: true });
  });

  // 2. Batch details + subjects + announcements + mahapack mapping (internal helper + HTTP route)
  async function getBatchInfoInternal(
    batchId: string,
    userToken: string
  ): Promise<{ status: number; payload: any }> {
    try {
      const baseDetailsPath = `/v3/batches/${encodeURIComponent(batchId)}/details`;
      const detailsPath = `${baseDetailsPath}?type=EXPLORE_LEAD`;
      const fetchDetailsWithFallback = async (): Promise<UpstreamResult> => {
        const pub = await fetchPublicPenPencilRaw(detailsPath);
        if (pub.ok && pub.data?.data) return pub;
        if (userToken) {
          const authRes = await fetchVidcloudApiRaw(detailsPath, userToken);
          if (authRes.ok && authRes.data?.data) return authRes;
        }
        const plainPub = await fetchPublicPenPencilRaw(baseDetailsPath);
        if (plainPub.ok && plainPub.data?.data) return plainPub;
        if (userToken) {
          const plainAuth = await fetchVidcloudApiRaw(baseDetailsPath, userToken);
          if (plainAuth.ok && plainAuth.data?.data) return plainAuth;
        }
        return pub;
      };

      const [detailsRes, announcementsRes, spNotifsRes] = await Promise.all([
        fetchDetailsWithFallback(),
        userToken
          ? fetchVidcloudApiRaw(`/v1/batches/${encodeURIComponent(batchId)}/announcement?page=1`, userToken)
          : Promise.resolve({ ok: false, status: 401, data: null, errorText: '' } as UpstreamResult),
        callStudyParchamPw('pw_notifs', { batchId, page: 1, limit: 15 }),
      ]);

      let details = detailsRes.ok ? detailsRes.data?.data || null : null;
      if (!details) {
        details = await getStudyParchamBatchDetails(batchId);
      } else {
        cacheBatchDetailsForStudyParcham(batchId, details);
      }

      if (!details) {
        const catalog = await ensureBatchesCatalog().catch(() => ({ batches: [], vidyapeeth: [], rawPayload: null }));
        const catalogMatch = [...(catalog.batches || []), ...(catalog.vidyapeeth || [])].find(
          (b: any) => String(b?.batch_id || b?._id || '') === batchId
        );
        if (catalogMatch) {
          details = {
            _id: batchId,
            name: String(catalogMatch.name || 'PW Batch'),
            byName: String(catalogMatch.byName || ''),
            language: String(catalogMatch.language || 'Hinglish'),
            exam: Array.isArray(catalogMatch.exam) ? catalogMatch.exam : catalogMatch.exam ? [catalogMatch.exam] : [],
            class: String(catalogMatch.class || ''),
            previewImage: catalogMatch.photo ? { baseUrl: '', key: String(catalogMatch.photo) } : undefined,
            startDate: catalogMatch.start_date || '',
            endDate: catalogMatch.end_date || '',
            fee: { total: Number(catalogMatch.amount || 0) },
            subjects: [],
            catalogOnly: true,
          };
        }
      }

      const announcements =
        announcementsRes.ok && Array.isArray(announcementsRes.data?.data) && announcementsRes.data.data.length > 0
          ? announcementsRes.data.data
          : spNotifsRes.ok && Array.isArray(spNotifsRes.data)
          ? spNotifsRes.data
          : [];

      let mahapackBatches: any[] = [];
      if (details && (!details?.subjects?.length || details?.type === 'MAHAPACK') && userToken) {
        const mpRes = await fetchVidcloudApiRaw(
          `/v3/batch-service/mahapack-mapping?mahapackId=${encodeURIComponent(batchId)}&page=1`,
          userToken
        );
        if (mpRes.ok && Array.isArray(mpRes.data?.data)) {
          mahapackBatches = mpRes.data.data;
        }
      }

      if (!details) {
        const errStatus = detailsRes.status >= 400 && detailsRes.status < 600 ? detailsRes.status : 502;
        return {
          status: errStatus,
          payload: {
            success: false,
            needsPwLogin: Boolean(detailsRes.needsPwLogin),
            message: extractPenPencilErrorMessage(
              detailsRes.errorText,
              errStatus === 404 ? 'Batch not found on Physics Wallah' : 'Failed to fetch batch details'
            ),
          },
        };
      }

      const normalizedAnnouncements = dedupeById(
        announcements,
        (a: any) => (a?._id ? String(a._id) : null)
      ).map(normalizeAnnouncementItem);

      let faqs: Array<{ _id?: string; title: string; description: string }> = [];
      if (details?.faqCat) {
        const faqRes = await fetchPublicPenPencilRaw(
          `/v1/faq-category/${encodeURIComponent(String(details.faqCat))}/list?organizationId=5eb393ee95fab7468a79d189`
        );
        if (faqRes.ok && Array.isArray(faqRes.data?.data)) {
          faqs = faqRes.data.data
            .map((f: any) => ({
              _id: f?._id ? String(f._id) : undefined,
              title: String(f?.title || '').trim(),
              description: String(f?.description || '').trim(),
            }))
            .filter((f: any) => f.title || f.description)
            .slice(0, 12);
        }
      }

      const announcementsNeedsLogin =
        normalizedAnnouncements.length === 0 && !announcementsRes.ok && !spNotifsRes.ok;

      return {
        status: 200,
        payload: {
          success: true,
          batch: details,
          subjects: dedupeById(details?.subjects || [], (s: any) => (s?._id ? String(s._id) : null)),
          mahapackBatches: dedupeById(mahapackBatches, (mb: any) =>
            mb?._id || mb?.batchId ? String(mb._id || mb.batchId) : null
          ),
          announcements: normalizedAnnouncements,
          announcementsNeedsLogin,
          faqs,
        },
      };
    } catch (err: any) {
      return {
        status: 500,
        payload: { success: false, message: err?.message || 'Failed to fetch batch details' },
      };
    }
  }

  app.get('/api/batch/:batchId', async (req, res) => {
    const { batchId } = req.params;
    const userToken = getRequestUserToken(req);
    const outcome = await getBatchInfoInternal(batchId, userToken);
    if (outcome.status === 200 && !hasClientAuthToken(req)) {
      res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=180');
    }
    return res.status(outcome.status).json(outcome.payload);
  });

  // 3. Subject chapters / topics (internal helper + HTTP route)
  async function getTopicsInternal(
    batchId: string,
    subjectId: string,
    page: string,
    userToken: string
  ): Promise<{ status: number; payload: any }> {
    const pageNum = Math.max(1, Number(page) || 1);

    const fetchViaStudyParcham = async () => {
      const resolvedSubjId = await resolveStudyParchamSubjectId(batchId, subjectId);
      if (!resolvedSubjId) return null;
      const spRes = await callStudyParchamPw('pw_sub_topics', {
        batchId,
        subjectId: resolvedSubjId,
        page: pageNum,
        tagType: 'UNITS',
        limit: 50,
      });
      if (spRes.ok && Array.isArray(spRes.data)) {
        return {
          topics: spRes.data,
          paginate: spRes.raw?.paginate || { totalCount: spRes.data.length },
        };
      }
      return null;
    };

    try {
      if (!userToken) {
        const sp = await fetchViaStudyParcham();
        if (sp) {
          return {
            status: 200,
            payload: {
              success: true,
              topics: dedupeById(sp.topics, (t: any) => (t?._id ? String(t._id) : null)),
              paginate: sp.paginate,
            },
          };
        }
      }

      let result = await fetchVidcloudApiRaw(
        `/v2/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subjectId)}/topics?page=${encodeURIComponent(page)}`,
        userToken
      );

      if (!result.ok && userToken) {
        const sp = await fetchViaStudyParcham();
        if (sp) {
          return {
            status: 200,
            payload: {
              success: true,
              topics: dedupeById(sp.topics, (t: any) => (t?._id ? String(t._id) : null)),
              paginate: sp.paginate,
            },
          };
        }
      }

      if (!result.ok && result.status === 403 && !result.needsPwLogin) {
        const fallback = await fetchVidcloudApiRaw(
          `/v2/batches/${UNLOCK_CONTENTS_BATCH_ID}/subject/${encodeURIComponent(subjectId)}/topics?page=${encodeURIComponent(page)}`,
          userToken
        );
        if (fallback.ok) result = fallback;
      }

      if (!result.ok) {
        const spFallback = await fetchViaStudyParcham();
        if (spFallback && spFallback.topics.length > 0) {
          return {
            status: 200,
            payload: {
              success: true,
              topics: dedupeById(spFallback.topics, (t: any) => (t?._id ? String(t._id) : null)),
              paginate: spFallback.paginate,
            },
          };
        }
        if (result.status === 404 || spFallback) {
          return { status: 200, payload: { success: true, topics: [], paginate: spFallback?.paginate || null } };
        }
        const statusCode = result.needsPwLogin
          ? 401
          : result.status >= 400 && result.status < 600
          ? result.status
          : 502;
        const needsLogin = Boolean(result.needsPwLogin || statusCode === 401);
        return {
          status: statusCode,
          payload: {
            success: false,
            needsPwLogin: needsLogin,
            message: needsLogin
              ? 'Physics Wallah OTP login required to load chapters, notices & lectures for this batch right now.'
              : extractPenPencilErrorMessage(result.errorText, `Failed to load chapters (${statusCode})`),
          },
        };
      }

      let rawTopicList = Array.isArray(result.data?.data) ? result.data.data : [];
      let topicPaginate = result.data?.paginate || null;
      if (rawTopicList.length === 0) {
        const spWhenEmpty = await fetchViaStudyParcham();
        if (spWhenEmpty && spWhenEmpty.topics.length > 0) {
          rawTopicList = spWhenEmpty.topics;
          topicPaginate = spWhenEmpty.paginate;
        }
      }
      return {
        status: 200,
        payload: {
          success: true,
          topics: dedupeById(rawTopicList, (t: any) => (t?._id ? String(t._id) : null)),
          paginate: topicPaginate,
        },
      };
    } catch (err: any) {
      return {
        status: 500,
        payload: { success: false, message: err?.message || 'Failed to fetch topics' },
      };
    }
  }

  app.get('/api/topics/:batchId/:subjectId', async (req, res) => {
    const { batchId, subjectId } = req.params;
    const page = String(req.query.page || '1');
    const userToken = getRequestUserToken(req);
    const outcome = await getTopicsInternal(batchId, subjectId, page, userToken);
    if (outcome.status === 200 && !hasClientAuthToken(req)) {
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');
    }
    return res.status(outcome.status).json(outcome.payload);
  });

  // 4. Chapter contents (internal helper + HTTP route)
  async function getContentsInternal(
    batchId: string,
    subjectId: string,
    topicId: string,
    contentType: string,
    page: string,
    userToken: string
  ): Promise<{ status: number; payload: any }> {
    const pageNum = Math.max(1, Number(page) || 1);
    const isNotesType = contentType === 'notes' || contentType === 'DppNotes';
    const isDppQuizType = contentType === 'DppQuiz';

    const normalizeDppQuizItems = (rawList: any[]) => {
      const out: any[] = [];
      const seen = new Set<string>();
      for (const item of rawList) {
        const wrapper = item?.dppQuizDetails || item?.quizDetails || null;
        const testObj = wrapper?.test || item?.exerciseDetails || item?.test || item;
        const qId = String(testObj?._id || item?.exerciseId || item?._id || '').trim();
        if (!qId || qId === '0' || seen.has(qId)) continue;
        seen.add(qId);
        out.push({
          _id: qId,
          exerciseId: qId,
          title: String(testObj?.name || testObj?.title || item?.topic || item?.title || 'Chapter DPP Quiz').trim(),
          totalQuestions: Number(testObj?.totalQuestions || item?.totalQuestions || 10),
          totalMarks: Number(testObj?.totalMarks || item?.totalMarks || 40),
          maxDuration: Number(testObj?.maxDuration || item?.maxDuration || 15),
          isSubjective: Boolean(testObj?.isSubjective),
          isDha: Boolean(
            item?.type === 'DPP_QUIZ' ||
              /dha|dpp/i.test(String(testObj?.name || testObj?.title || item?.topic || ''))
          ),
          createdAt: String(testObj?.createdAt || item?.createdAt || ''),
          scheduleId: wrapper?.scheduleId ? String(wrapper.scheduleId) : '',
          contentId: wrapper?.contentId ? String(wrapper.contentId) : '',
          type: String(item?.type || 'DPP_QUIZ'),
        });
      }
      return out;
    };

    const fetchContentsViaStudyParcham = async () => {
      const resolvedSubjId = await resolveStudyParchamSubjectId(batchId, subjectId);
      if (!resolvedSubjId) return null;

      if (isDppQuizType) {
        let dppRes = await callStudyParchamPw('pw_dpp_lst', {
          page: pageNum,
          batchId,
          subjectId: resolvedSubjId,
          chapterId: topicId,
          limit: 50,
        });
        let rawList: any[] = dppRes.ok && Array.isArray(dppRes.data) ? dppRes.data : [];
        if (rawList.length === 0) {
          const exRes = await callStudyParchamPw('pw_v2_list', {
            batchId,
            subjectId: resolvedSubjId,
            tagId: topicId,
            contentType: 'exercises',
            page: pageNum,
            limit: 50,
          });
          if (exRes.ok && Array.isArray(exRes.data) && exRes.data.length > 0) {
            dppRes = exRes;
            rawList = exRes.data;
          }
        }
        if (dppRes.ok) {
          const items = normalizeDppQuizItems(rawList);
          return {
            items,
            paginate: dppRes.raw?.paginate || { totalCount: items.length },
          };
        }
        return null;
      }

      let spRes = await callStudyParchamPw('pw_v2_list', {
        batchId,
        subjectId: resolvedSubjId,
        tagId: topicId,
        contentType,
        page: pageNum,
        limit: 50,
      });
      if (
        spRes.ok &&
        Array.isArray(spRes.data) &&
        spRes.data.length === 0 &&
        contentType === 'DppVideos'
      ) {
        const altRes = await callStudyParchamPw('pw_v2_list', {
          batchId,
          subjectId: resolvedSubjId,
          tagId: topicId,
          contentType: 'exercises-videos',
          page: pageNum,
          limit: 50,
        });
        if (altRes.ok && Array.isArray(altRes.data) && altRes.data.length > 0) {
          spRes = altRes;
        }
      }
      if (spRes.ok && Array.isArray(spRes.data)) {
        const dedupedRaw = dedupeById(spRes.data, (it: any) => (it?._id ? String(it._id) : null));
        const items = isNotesType ? normalizeNoteItems(dedupedRaw) : dedupedRaw;
        return {
          items,
          resolvedSubjectId: resolvedSubjId,
          paginate: spRes.raw?.paginate || { totalCount: items.length },
        };
      }
      return null;
    };

    try {
      const warmTopVideo = (list: any[], resolvedSubjectId?: string) => {
        if (
          pageNum === 1 &&
          (contentType === 'videos' || contentType === 'DppVideos') &&
          Array.isArray(list) &&
          list.length > 0
        ) {
          const firstVid = list.find((v) => String(v?.urlType || '').toLowerCase() !== 'youtube');
          if (firstVid?._id) {
            void resolveStudyParchamVideoStream({
              batchId,
              subjectId: resolvedSubjectId || resolveStudyParchamSubjectIdSync(batchId, subjectId) || subjectId,
              videoId: String(firstVid._id),
              findKey: firstVid.videoDetails?.findKey ? String(firstVid.videoDetails.findKey) : undefined,
              videoDetailsId:
                firstVid.videoDetails?.id || firstVid.videoDetails?._id
                  ? String(firstVid.videoDetails.id || firstVid.videoDetails._id)
                  : undefined,
            }).catch(() => {});
          }
        }
      };

      if (!userToken) {
        const sp = await fetchContentsViaStudyParcham();
        if (sp) {
          warmTopVideo(sp.items, sp.resolvedSubjectId);
          return { status: 200, payload: { success: true, items: sp.items, paginate: sp.paginate } };
        }
      }

      const upstreamContentType = isDppQuizType ? 'exercises' : contentType;
      const buildPath = (targetBatchId: string) =>
        `/v2/batches/${encodeURIComponent(targetBatchId)}/subject/${encodeURIComponent(subjectId)}/contents?tag=${encodeURIComponent(topicId)}&contentType=${encodeURIComponent(upstreamContentType)}&page=${encodeURIComponent(page)}`;

      let finalRes: UpstreamResult | null = null;

      if (isNotesType && !userToken) {
        const unlockedRes = await fetchVidcloudApiRaw(buildPath(UNLOCK_CONTENTS_BATCH_ID), userToken);
        if (unlockedRes.ok && Array.isArray(unlockedRes.data?.data) && unlockedRes.data.data.length > 0) {
          finalRes = unlockedRes;
        }
      }

      if (!finalRes) {
        const primaryRes = await fetchVidcloudApiRaw(buildPath(batchId), userToken);
        if (primaryRes.ok) {
          finalRes = primaryRes;
          const primaryList = Array.isArray(primaryRes.data?.data) ? primaryRes.data.data : [];
          if (primaryList.length === 0) {
            const spWhenEmpty = await fetchContentsViaStudyParcham();
            if (spWhenEmpty && spWhenEmpty.items.length > 0) {
              warmTopVideo(spWhenEmpty.items, spWhenEmpty.resolvedSubjectId);
              return { status: 200, payload: { success: true, items: spWhenEmpty.items, paginate: spWhenEmpty.paginate } };
            }
          } else if (isNotesType) {
            const hasKeys = primaryList.some((it: any) =>
              it?.homeworkIds?.some((hw: any) => hw?.attachmentIds?.some((a: any) => Boolean(a?.key || a?.url)))
            );
            if (!hasKeys) {
              const spNotes = await fetchContentsViaStudyParcham();
              if (spNotes && spNotes.items.length > 0) {
                return { status: 200, payload: { success: true, items: spNotes.items, paginate: spNotes.paginate } };
              }
            }
          }
        } else {
          const spFallback = await fetchContentsViaStudyParcham();
          if (spFallback && (spFallback.items.length > 0 || primaryRes.status === 404)) {
            warmTopVideo(spFallback.items, spFallback.resolvedSubjectId);
            return { status: 200, payload: { success: true, items: spFallback.items, paginate: spFallback.paginate } };
          }
          if (primaryRes.needsPwLogin) {
            return {
              status: 401,
              payload: {
                success: false,
                needsPwLogin: true,
                message: primaryRes.errorText,
              },
            };
          }
          finalRes = primaryRes;
        }
      }

      if (!finalRes || !finalRes.ok) {
        if (finalRes?.status === 404) {
          return { status: 200, payload: { success: true, items: [], paginate: null } };
        }
        const statusCode = finalRes?.needsPwLogin
          ? 401
          : finalRes && finalRes.status >= 400 && finalRes.status < 600
          ? finalRes.status
          : 502;
        const needsLogin = Boolean(
          finalRes?.needsPwLogin || statusCode === 401 || (statusCode === 403 && !userToken)
        );
        const msg =
          statusCode === 403
            ? 'This chapter material requires an enrolled Physics Wallah account or batch access.'
            : statusCode === 429
            ? 'Server is busy (rate limit). Please wait a few seconds and tap Retry.'
            : needsLogin
            ? 'Physics Wallah OTP login required to load lectures & notes for this chapter right now.'
            : extractPenPencilErrorMessage(finalRes?.errorText || '', `Failed to load contents (${statusCode})`);
        return {
          status: statusCode,
          payload: {
            success: false,
            needsPwLogin: needsLogin,
            message: msg,
          },
        };
      }

      const rawItems = dedupeById(
        Array.isArray(finalRes.data?.data) ? finalRes.data.data : [],
        (it: any) => (it?._id ? String(it._id) : null)
      );
      const items = isNotesType
        ? normalizeNoteItems(rawItems)
        : isDppQuizType
        ? normalizeDppQuizItems(rawItems)
        : rawItems;
      warmTopVideo(items);
      return {
        status: 200,
        payload: {
          success: true,
          items,
          paginate: finalRes.data?.paginate || null,
        },
      };
    } catch (err: any) {
      return {
        status: 500,
        payload: { success: false, message: err?.message || 'Failed to fetch contents' },
      };
    }
  }

  app.get('/api/contents/:batchId/:subjectId', async (req, res) => {
    const { batchId, subjectId } = req.params;
    const topicId = String(req.query.topicId || '');
    const contentType = String(req.query.contentType || 'videos');
    const page = String(req.query.page || '1');
    const userToken = getRequestUserToken(req);
    const outcome = await getContentsInternal(batchId, subjectId, topicId, contentType, page, userToken);
    if (outcome.status === 200 && !hasClientAuthToken(req)) {
      res.setHeader('Cache-Control', 'public, max-age=45, s-maxage=90, stale-while-revalidate=240');
    }
    return res.status(outcome.status).json(outcome.payload);
  });

  // 4b. Today's Schedule (live PW todays-schedule + StudyParcham fallback + teacher/subject enrichment)
  app.get('/api/schedule/:batchId/today', async (req, res) => {
    const { batchId } = req.params;
    const userToken = getRequestUserToken(req);
    const cacheKey = `today:${batchId}:${userToken ? 'u' : 's'}`;
    const cached = scheduleCache.get(cacheKey);
    if (cached && Date.now() - cached.savedAt < SCHEDULE_CACHE_TTL_MS) {
      return res.json(cached.data);
    }

    try {
      const [detailsRes, v1Res, spTodayRes] = await Promise.all([
        fetchPublicPenPencilRaw(`/v3/batches/${encodeURIComponent(batchId)}/details?type=EXPLORE_LEAD`),
        userToken
          ? fetchVidcloudApiRaw(
              `/v1/batches/${encodeURIComponent(batchId)}/todays-schedule?batchId=${encodeURIComponent(batchId)}&isNewStudyMaterialFlow=true`,
              userToken
            )
          : Promise.resolve({ ok: false, status: 401, data: null, errorText: '' } as UpstreamResult),
        callStudyParchamPw('pw_tdy_sch', { batchId }),
      ]);

      const details =
        (detailsRes.ok ? detailsRes.data?.data : null) ||
        (await getStudyParchamBatchDetails(batchId));
      let items: any[] =
        v1Res.ok && Array.isArray(v1Res.data?.data) && v1Res.data.data.length > 0
          ? v1Res.data.data
          : spTodayRes.ok && Array.isArray(spTodayRes.data)
          ? spTodayRes.data
          : [];

      const activeUserToken = getRequestUserToken(req);
      let v2ResOk = false;
      if (items.length === 0 && activeUserToken) {
        const v2Res = await fetchVidcloudApiRaw(
          `/v2/batches/${encodeURIComponent(batchId)}/todays-schedule`,
          activeUserToken
        );
        v2ResOk = v2Res.ok;
        if (v2Res.ok && Array.isArray(v2Res.data?.data)) {
          items = v2Res.data.data;
        }
      }

      const enriched = dedupeById(enrichScheduleItems(items, details), (c: any) => (c?._id ? String(c._id) : null));
      const needsPwLogin = Boolean(
        enriched.length === 0 && !spTodayRes.ok && !v1Res.ok && !v2ResOk
      );
      const payload = {
        success: true,
        source: 'live-todays-schedule',
        date: new Date().toISOString().slice(0, 10),
        classes: enriched,
        needsPwLogin,
      };
      scheduleCache.set(cacheKey, { data: payload, savedAt: Date.now() });
      if (!hasClientAuthToken(req)) {
        res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=45, stale-while-revalidate=120');
      }
      return res.json(payload);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to fetch today schedule' });
    }
  });

  // 4c. Weekly Schedule (tries StudyParcham + PW weekly-schedules, falls back gracefully to real dated classes)
  app.get('/api/schedule/:batchId/weekly', async (req, res) => {
    const { batchId } = req.params;
    const startDate = String(req.query.startDate || '').slice(0, 10);
    const endDate = String(req.query.endDate || '').slice(0, 10);
    const page = String(req.query.page || '1');
    const userToken = getRequestUserToken(req);

    if (!startDate || !endDate) {
      return res.status(400).json({ success: false, message: 'startDate and endDate (YYYY-MM-DD) are required' });
    }

    const cacheKey = `weekly:${batchId}:${startDate}:${endDate}:${page}:${userToken ? 'u' : 's'}`;
    const cached = scheduleCache.get(cacheKey);
    if (cached && Date.now() - cached.savedAt < SCHEDULE_CACHE_TTL_MS) {
      return res.json(cached.data);
    }

    try {
      const [detailsRes, spDetails, todayRes, w2Res, spTodayRes, spWeeklyRes] = await Promise.all([
        fetchPublicPenPencilRaw(`/v3/batches/${encodeURIComponent(batchId)}/details?type=EXPLORE_LEAD`),
        getStudyParchamBatchDetails(batchId),
        userToken
          ? fetchVidcloudApiRaw(
              `/v1/batches/${encodeURIComponent(batchId)}/todays-schedule?batchId=${encodeURIComponent(batchId)}&isNewStudyMaterialFlow=true`,
              userToken
            )
          : Promise.resolve({ ok: false, status: 401, data: null, errorText: '' } as UpstreamResult),
        userToken
          ? fetchVidcloudApiRaw(
              `/v2/batches/${encodeURIComponent(batchId)}/weekly-schedules?batchId=${encodeURIComponent(batchId)}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}&page=${encodeURIComponent(page)}`,
              userToken
            )
          : Promise.resolve({ ok: false, status: 401, data: null, errorText: '' } as UpstreamResult),
        callStudyParchamPw('pw_tdy_sch', { batchId }),
        callStudyParchamPw('pw_wkly_sch', { batchId, startDate, endDate, page: Number(page) || 1 }),
      ]);

      const details = (detailsRes.ok ? detailsRes.data?.data : null) || spDetails;
      const todayRaw: any[] =
        todayRes.ok && Array.isArray(todayRes.data?.data)
          ? todayRes.data.data
          : spTodayRes.ok && Array.isArray(spTodayRes.data)
          ? spTodayRes.data
          : [];

      const spWeekList: any[] = spWeeklyRes.ok && Array.isArray(spWeeklyRes.data) ? spWeeklyRes.data : [];

      if ((w2Res.ok && Array.isArray(w2Res.data?.data)) || spWeekList.length > 0) {
        let weekItems =
          w2Res.ok && Array.isArray(w2Res.data?.data) ? [...w2Res.data.data] : [...spWeekList];
        if (w2Res.ok && page === '1' && weekItems.length >= 6 && userToken) {
          for (const extraPage of [2, 3]) {
            const extraRes = await fetchVidcloudApiRaw(
              `/v2/batches/${encodeURIComponent(batchId)}/weekly-schedules?batchId=${encodeURIComponent(batchId)}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}&page=${extraPage}`,
              userToken
            );
            if (extraRes.ok && Array.isArray(extraRes.data?.data) && extraRes.data.data.length > 0) {
              weekItems.push(...extraRes.data.data);
            } else {
              break;
            }
          }
        } else if (!w2Res.ok && page === '1' && spWeekList.length >= 6) {
          for (const extraPage of [2, 3]) {
            const extraSp = await callStudyParchamPw('pw_wkly_sch', { batchId, startDate, endDate, page: extraPage });
            if (extraSp.ok && Array.isArray(extraSp.data) && extraSp.data.length > 0) {
              weekItems.push(...extraSp.data);
            } else {
              break;
            }
          }
        }
        const merged = mergeScheduleById(todayRaw, weekItems);
        const payload = {
          success: true,
          source: 'weekly-schedules',
          classes: dedupeById(enrichScheduleItems(merged, details), (c: any) => (c?._id ? String(c._id) : null)),
          weeklyRoutine: [],
        };
        scheduleCache.set(cacheKey, { data: payload, savedAt: Date.now() });
        if (!hasClientAuthToken(req)) {
          res.setHeader('Cache-Control', 'public, max-age=45, s-maxage=90, stale-while-revalidate=240');
        }
        return res.json(payload);
      }

      // Derive real dated classes from batch subjects' latest lectures via StudyParcham + PenPencil
      const academicSubjects = (details?.subjects || []).filter(
        (s: any) =>
          (s?._id || s?.slug) &&
          !/notice|guidance|orientation|planner/i.test(String(s.subject || ''))
      );

      const collectedLectures: any[] = [];
      for (const subj of academicSubjects.slice(0, 6)) {
        try {
          let topicsList: any[] = [];
          const spTopics = subj._id
            ? await callStudyParchamPw('pw_sub_topics', {
                batchId,
                subjectId: subj._id,
                page: 1,
                tagType: 'UNITS',
                limit: 30,
              })
            : null;
          if (spTopics?.ok && Array.isArray(spTopics.data)) {
            topicsList = spTopics.data;
          } else if (userToken && subj.slug) {
            const tRes = await fetchVidcloudApiRaw(
              `/v2/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subj.slug)}/topics?page=1`,
              userToken
            );
            topicsList = tRes.ok && Array.isArray(tRes.data?.data) ? tRes.data.data : [];
          }
          const activeTopics = topicsList.filter((t) => (t?.videos || 0) > 0).slice(0, 2);
          for (const topic of activeTopics) {
            let vids: any[] = [];
            const spVids = subj._id
              ? await callStudyParchamPw('pw_v2_list', {
                  batchId,
                  subjectId: subj._id,
                  tagId: topic._id,
                  contentType: 'videos',
                  page: 1,
                  limit: 20,
                })
              : null;
            if (spVids?.ok && Array.isArray(spVids.data)) {
              vids = spVids.data;
            } else if (userToken && subj.slug) {
              const cRes = await fetchVidcloudApiRaw(
                `/v2/batches/${encodeURIComponent(batchId)}/subject/${encodeURIComponent(subj.slug)}/contents?tag=${encodeURIComponent(topic._id)}&contentType=videos&page=1`,
                userToken
              );
              vids = cRes.ok && Array.isArray(cRes.data?.data) ? cRes.data.data : [];
            }
            for (const v of vids) {
              collectedLectures.push({
                ...v,
                batchSubjectId: subj._id,
                subjectId: { _id: subj._id, name: subj.subject, slug: subj.slug },
                tags: Array.isArray(v.tags) && v.tags.length > 0 ? v.tags : [{ _id: topic._id, name: topic.name }],
              });
            }
          }
        } catch {
          // continue cleanly across subjects
        }
      }

      const inRangeLectures = collectedLectures.filter((item) => {
        const dStr = getIstDateKey(item.startTime || item.date);
        return dStr && dStr >= startDate && dStr <= endDate;
      });

      const routineMap = new Map<string, any>();
      for (const item of collectedLectures) {
        const refTime = item.startTime || item.date;
        if (!refTime) continue;
        const dt = new Date(refTime);
        if (Number.isNaN(dt.getTime())) continue;
        const ist = new Date(dt.getTime() + 330 * 60 * 1000);
        const weekday = ist.getUTCDay();
        const subjName = item.subjectId?.name || 'Subject';
        const key = `${weekday}:${subjName}`;
        if (!routineMap.has(key)) {
          routineMap.set(key, {
            weekday,
            subjectName: subjName,
            subjectSlug: item.subjectId?.slug || '',
            batchSubjectId: item.batchSubjectId || '',
            startTime: item.startTime || item.date,
            endTime: item.endTime || '',
            sampleTopic: item.topic || '',
            teachers: item.teachers || [],
          });
        }
      }

      const merged = mergeScheduleById(todayRaw, inRangeLectures);
      const enriched = enrichScheduleItems(merged, details);
      const enrichedRoutine = enrichRoutineItems(Array.from(routineMap.values()), details);

      const payload = {
        success: true,
        source: 'subject-timetable-fallback',
        classes: enriched,
        weeklyRoutine: enrichedRoutine,
      };
      scheduleCache.set(cacheKey, { data: payload, savedAt: Date.now() });
      if (!hasClientAuthToken(req)) {
        res.setHeader('Cache-Control', 'public, max-age=45, s-maxage=90, stale-while-revalidate=240');
      }
      return res.json(payload);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to fetch weekly schedule' });
    }
  });

  // Server-side /api/stream short-lived cache + in-flight deduplication (CloudFront sig lasts ~90-120s)
  const streamResponseCache = new Map<string, { payload: any; savedAt: number; expiresAt?: number }>();
  const streamResponseInFlight = new Map<string, Promise<{ status: number; payload: any }>>();
  const SERVER_STREAM_CACHE_TTL_MS = 60 * 1000;

  // 5. Resolve real video stream (parallelized PenPencil + StudyParcham + fast attachments + dedup cache)
  app.get('/api/stream', async (req, res) => {
    const batchId = String(req.query.batch_id || '');
    const programId = String(req.query.program_id || req.query.programId || '');
    const subjectId = String(req.query.subject_id || '');
    const topicId = String(req.query.topic_id || '');
    const videoId = String(req.query.video_id || '');
    const findKey = String(req.query.find_key || '');
    const videoDetailsId = String(req.query.video_details_id || '');
    const parentScheduleId = String(req.query.parent_schedule_id || '');
    const videoName = String(req.query.video_name || 'Lecture');
    const videoImg = String(req.query.video_img || '');
    const videoType = String(req.query.video_type || 'new');
    const playType = String(req.query.play_type || 'Lecture');
    const rawVideoUrl = String(req.query.video_url || '');
    const typeId = String(req.query.typeId || '');
    const forceRefresh = String(req.query.refresh || '') === '1';
    const clientUserToken = getClientOnlyUserToken(req);
    const userToken = getRequestUserToken(req);

    try {
      // Handle YouTube URLs directly (by videoType OR by URL pattern)
      const directYt = extractYoutubeEmbed(rawVideoUrl);
      if ((videoType === 'youtube' && rawVideoUrl) || directYt) {
        return res.json({
          success: true,
          isYoutube: true,
          youtubeEmbedUrl: directYt || rawVideoUrl,
          rawUrl: rawVideoUrl,
          attachments: [],
        });
      }

      const tokenHash = userToken
        ? crypto.createHash('sha1').update(userToken).digest('hex').slice(0, 8)
        : 'pub';
      const streamCacheKey = `${tokenHash}:${batchId}:${programId}:${subjectId}:${videoId}:${findKey}:${videoDetailsId}:${parentScheduleId}:${playType}`;

      const streamCacheControl = 'no-store';

      const cachedResp = !forceRefresh ? streamResponseCache.get(streamCacheKey) : undefined;
      const cacheNotExpired =
        cachedResp &&
        Date.now() - cachedResp.savedAt < SERVER_STREAM_CACHE_TTL_MS &&
        (!cachedResp.expiresAt || Date.now() < cachedResp.expiresAt - 25000);
      if (cachedResp && cacheNotExpired) {
        res.setHeader('X-Stream-Cache', 'HIT');
        res.setHeader('Cache-Control', streamCacheControl);
        return res.json(cachedResp.payload);
      }

      const inFlightKey = forceRefresh ? `${streamCacheKey}:refresh` : streamCacheKey;
      const existingFlight = streamResponseInFlight.get(inFlightKey);
      if (existingFlight) {
        const result = await existingFlight;
        if (result.status === 200) {
          res.setHeader('Cache-Control', streamCacheControl);
        }
        return res.status(result.status).json(result.payload);
      }

      const resolvePromise = (async (): Promise<{ status: number; payload: any }> => {
        const candidateIds = Array.from(
          new Set([videoId, findKey, videoDetailsId, parentScheduleId].filter((id) => Boolean(id && id.trim())))
        );

        let token = userToken;
        let clientTokenExpired = false;
        let resolvedUrl = '';
        let keyIdB64 = '';
        let keyValB64 = '';
        let drmType = '';
        let attachmentsRaw = '';
        const spAttachments: any[] = [];
        const effectiveParentBatch = batchId || programId;

        // Kick off StudyParcham pw_sch_dtl in background (short 3.5s cap — NEVER blocks playable video URL!)
        const schDtlPromise =
          effectiveParentBatch && videoId
            ? (async () => {
                try {
                  const syncSubj = subjectId
                    ? resolveStudyParchamSubjectIdSync(effectiveParentBatch, subjectId)
                    : '';
                  const resolvedSubj =
                    syncSubj && /^[a-f0-9]{24}$/i.test(syncSubj)
                      ? syncSubj
                      : subjectId
                      ? await Promise.race([
                          resolveStudyParchamSubjectId(effectiveParentBatch, subjectId).catch(
                            () => subjectId
                          ),
                          new Promise<string>((r) => setTimeout(() => r(subjectId), 1200)),
                        ])
                      : '';
                  const schRes = await callStudyParchamPw(
                    'pw_sch_dtl',
                    {
                      batchId: effectiveParentBatch,
                      subjectId: resolvedSubj,
                      scheduleId: videoId,
                    },
                    'GET',
                    null,
                    3500
                  );
                  return schRes.ok && schRes.data ? schRes.data : null;
                } catch {
                  return null;
                }
              })()
            : Promise.resolve(null);

        const firstNonNull = <T,>(promises: Array<Promise<T | null>>): Promise<T | null> => {
          if (promises.length === 0) return Promise.resolve(null);
          return new Promise((resolve) => {
            let remaining = promises.length;
            let settled = false;
            for (const p of promises) {
              Promise.resolve(p)
                .then((val) => {
                  if (!settled && val !== null && val !== undefined) {
                    settled = true;
                    resolve(val);
                    return;
                  }
                  remaining -= 1;
                  if (!settled && remaining <= 0) {
                    resolve(null);
                  }
                })
                .catch(() => {
                  remaining -= 1;
                  if (!settled && remaining <= 0) {
                    resolve(null);
                  }
                });
            }
          });
        };

        let resolvedExpiresAt: number | undefined;

        // Kick off primary StudyParcham /api/video/ resolution IMMEDIATELY in parallel
        const spTargets = Array.from(new Set([effectiveParentBatch, programId].filter(Boolean)));
        const spParallelPromise =
          spTargets.length > 0 && candidateIds.length > 0
            ? firstNonNull(
                spTargets.map((targetBatch) =>
                  resolveStudyParchamVideoStream({
                    batchId: targetBatch,
                    subjectId,
                    videoId: candidateIds[0] || videoId,
                    findKey: candidateIds[1] || findKey,
                    videoDetailsId: candidateIds[2] || videoDetailsId,
                    extraIds: candidateIds,
                    forceRefresh,
                  })
                    .then((r) => (r.ok && r.url ? r : null))
                    .catch(() => null)
                )
              )
            : Promise.resolve(null);

        type StreamCandidateResult = {
          url: string;
          drmType: string;
          keyIdB64: string;
          keyValB64: string;
        };

        // Fast parallelized helper for official PenPencil /v1/videos/video-url-details
        const tryPenPencilVideoDetails = async (activeToken: string): Promise<StreamCandidateResult | null> => {
          if (!activeToken || candidateIds.length === 0) return null;
          const reqTypes = programId ? ['KHAZANA', 'PROGRAMS', 'BATCHES'] : ['BATCHES'];
          const parentIds = Array.from(
            new Set([batchId, programId, UNLOCK_CONTENTS_BATCH_ID].filter(Boolean))
          );
          const tryOne = async (
            rType: string,
            container: string,
            parentBatch: string,
            cid: string
          ): Promise<StreamCandidateResult | null> => {
            try {
              const qs = new URLSearchParams({
                type: rType,
                videoContainerType: container,
                reqType: 'query',
                childId: cid,
                parentId: parentBatch,
              });
              const r = await Promise.race([
                fetchPenPencilWithToken(
                  PENPENCIL_API_BASE,
                  `/v1/videos/video-url-details?${qs.toString()}`,
                  activeToken
                ),
                new Promise<any>((resolve) => setTimeout(() => resolve({ ok: false }), 4500)),
              ]);
              if (r?.status === 401) {
                const envTok = String(process.env.PW_ACCESS_TOKEN || '').trim();
                if (envTok && activeToken === envTok) {
                  envPwTokenRejectedUntil = Date.now() + ENV_PW_TOKEN_COOLDOWN_MS;
                } else if (clientUserToken && activeToken === clientUserToken) {
                  clientTokenExpired = true;
                }
                return null;
              }
              const urlPart = r.data?.data?.url || '';
              const signedPart = r.data?.data?.signedUrl || '';
              if (r.ok && urlPart) {
                const drm = r.data?.data?.drmDetails || {};
                return {
                  url: `${urlPart}${signedPart}`,
                  drmType: String(r.data?.data?.drmType || drm?.type || ''),
                  keyIdB64: String(r.data?.data?.keyId || drm?.kid || drm?.keyId || ''),
                  keyValB64: String(r.data?.data?.key || drm?.key || drm?.keyValue || ''),
                };
              }
              return null;
            } catch {
              return null;
            }
          };

          const primaryParent = parentIds[0];
          const primaryHit = await firstNonNull(
            candidateIds.map((cid) => tryOne(reqTypes[0], 'HLS', primaryParent, cid))
          );
          if (primaryHit) return primaryHit;

          const fallbackCombos: Array<{ rType: string; container: string; parentBatch: string; cid: string }> = [];
          for (const rType of reqTypes) {
            for (const container of ['HLS', 'DASH']) {
              for (const parentBatch of parentIds) {
                for (const cid of candidateIds) {
                  if (rType === reqTypes[0] && container === 'HLS' && parentBatch === primaryParent) {
                    continue;
                  }
                  fallbackCombos.push({ rType, container, parentBatch, cid });
                  if (fallbackCombos.length >= 8) break;
                }
                if (fallbackCombos.length >= 8) break;
              }
              if (fallbackCombos.length >= 8) break;
            }
            if (fallbackCombos.length >= 8) break;
          }
          if (fallbackCombos.length === 0) return null;
          return firstNonNull(
            fallbackCombos.map((c) => tryOne(c.rType, c.container, c.parentBatch, c.cid))
          );
        };

        // 5.0 Race official PenPencil token (if signed in) + StudyParcham /api/video/ without blocking on pw_sch_dtl!
        if (userToken) {
          const raceWinner = await firstNonNull<StreamCandidateResult>([
            tryPenPencilVideoDetails(userToken),
            spParallelPromise.then((r) =>
              r?.ok && r.url
                ? {
                    url: r.url,
                    drmType: r.drmType || '',
                    keyIdB64: r.keyIdB64 || '',
                    keyValB64: r.keyValB64 || '',
                  }
                : null
            ),
          ]);

          if (raceWinner?.url) {
            resolvedUrl = raceWinner.url;
            drmType = raceWinner.drmType || drmType;
            keyIdB64 = raceWinner.keyIdB64 || keyIdB64;
            keyValB64 = raceWinner.keyValB64 || keyValB64;
          }
        } else {
          const spRes = await spParallelPromise;
          if (spRes && spRes.ok && spRes.url) {
            resolvedUrl = spRes.url;
            resolvedExpiresAt = spRes.expiresAt;
            drmType = spRes.drmType || drmType;
            keyIdB64 = spRes.keyIdB64 || keyIdB64;
            keyValB64 = spRes.keyValB64 || keyValB64;
          }
        }

        // If we already have resolvedUrl, give schDtlPromise only a 300ms grace window for attachments;
        // otherwise await up to 2400ms for extra IDs / direct URL.
        const schData: any = await Promise.race([
          schDtlPromise,
          new Promise<null>((r) => setTimeout(() => r(null), resolvedUrl ? 300 : 2400)),
        ]);

        // Extract any extra IDs, clubbed batchIds, direct signed URL, YouTube URL, and attachments from pw_sch_dtl
        const extraIdsFromSch: string[] = [];
        const extraBatchIdsFromSch: string[] = [];
        let resolvedSchSubjectId = '';
        if (schData) {
          const extraFindKey = schData?.videoDetails?.findKey || '';
          const extraVdId = schData?.videoDetails?._id || schData?.videoDetails?.id || '';
          const extraParentSchId = schData?.parentScheduleId || schData?.scheduleId || '';
          const extraScheduleIds = Array.isArray(schData?.scheduleIds) ? schData.scheduleIds : [];
          const extraBatchList = Array.isArray(schData?.batchIds) ? schData.batchIds : [];
          resolvedSchSubjectId = String(schData?.subjectId?._id || schData?.batchSubjectId || '').trim();
          for (const rawExtra of [extraFindKey, extraVdId, extraParentSchId, ...extraScheduleIds]) {
            const clean = String(rawExtra || '').trim();
            if (clean && !candidateIds.includes(clean)) {
              candidateIds.push(clean);
              extraIdsFromSch.push(clean);
            }
          }
          for (const rawBid of extraBatchList) {
            const cleanBid = String(rawBid || '').trim();
            if (cleanBid && cleanBid !== effectiveParentBatch && !extraBatchIdsFromSch.includes(cleanBid)) {
              extraBatchIdsFromSch.push(cleanBid);
            }
          }
          for (const hw of schData?.homeworkIds || []) {
            for (const att of hw?.attachmentIds || []) {
              spAttachments.push(att);
            }
          }

          const schUrl =
            schData?.url || schData?.videoDetails?.videoUrl || schData?.videoDetails?.embedCode || '';
          const ytFromSch = extractYoutubeEmbed(schUrl);
          if (ytFromSch) {
            return {
              status: 200,
              payload: {
                success: true,
                isYoutube: true,
                youtubeEmbedUrl: ytFromSch,
                rawUrl: schUrl,
                attachments: spAttachments.map(normalizeAttachment),
              },
            };
          }
          if (
            !resolvedUrl &&
            schUrl &&
            /\.(m3u8|mpd|mp4)(\?|$)/i.test(schUrl) &&
            /Signature=|Policy=|Expires=/i.test(schUrl)
          ) {
            resolvedUrl = schUrl;
          }
        }

        // If StudyParcham primary IDs missed AND pw_sch_dtl revealed new findKey/videoDetailsId/scheduleIds/batchIds/subjectId, resolve using those
        const schHasNewSearchableId = Boolean(
          extraBatchIdsFromSch.length > 0 ||
            (schData?.videoDetails?.findKey && !candidateIds.slice(0, -extraIdsFromSch.length).includes(String(schData.videoDetails.findKey).trim())) ||
            (schData?.isFree !== false &&
              (extraIdsFromSch.length > 0 || (resolvedSchSubjectId && resolvedSchSubjectId !== subjectId)))
        );
        if (
          !resolvedUrl &&
          effectiveParentBatch &&
          schHasNewSearchableId
        ) {
          const spExtra = await resolveStudyParchamVideoStream({
            batchId: effectiveParentBatch,
            subjectId: resolvedSchSubjectId || subjectId,
            videoId: extraIdsFromSch[0] || candidateIds[0] || videoId,
            extraIds: candidateIds,
            extraBatchIds: extraBatchIdsFromSch,
            forceRefresh,
          });
          if (spExtra.ok && spExtra.url) {
            resolvedUrl = spExtra.url;
            resolvedExpiresAt = spExtra.expiresAt;
            drmType = spExtra.drmType || drmType;
            keyIdB64 = spExtra.keyIdB64 || keyIdB64;
            keyValB64 = spExtra.keyValB64 || keyValB64;
          }
        }

        // 5b. Try direct PenPencil video-url-details with user token (if new IDs appeared) or shared token if still unresolved
        if (!resolvedUrl && userToken && extraIdsFromSch.length > 0) {
          const ppRetry = await tryPenPencilVideoDetails(userToken);
          if (ppRetry?.url) {
            resolvedUrl = ppRetry.url;
            drmType = ppRetry.drmType || drmType;
            keyIdB64 = ppRetry.keyIdB64 || keyIdB64;
            keyValB64 = ppRetry.keyValB64 || keyValB64;
          }
        }
        if (!resolvedUrl && !userToken) {
          if (!token) {
            try {
              token = await getBearerToken(false);
            } catch {
              // fallback token unavailable
            }
          }
          if (token) {
            const ppFallback = await tryPenPencilVideoDetails(token);
            if (ppFallback?.url) {
              resolvedUrl = ppFallback.url;
              drmType = ppFallback.drmType || drmType;
              keyIdB64 = ppFallback.keyIdB64 || keyIdB64;
              keyValB64 = ppFallback.keyValB64 || keyValB64;
            }
          }
        }

        const tryPlayPhp = async (candidateVid: string, currentToken: string) => {
          if (Date.now() < vidcloudBlockedUntil) {
            return { ok: false, status: 403, blocked: true };
          }
          const params = new URLSearchParams({
            batch_id: batchId,
            subject_id: subjectId,
            topic_id: topicId,
            video_id: candidateVid,
            video_name: videoName,
            video_img: videoImg,
            video_type: videoType,
            play_type: playType,
          });
          if (typeId) params.set('typeId', typeId);
          if (currentToken) params.set('token', currentToken);

          const playUrl = `https://vidcloud.eu.org/play.php?${params.toString()}`;
          const playRes = await fetch(playUrl, {
            headers: {
              'User-Agent': USER_AGENT,
              Referer: 'https://vidcloud.eu.org/',
              ...(currentToken ? { Cookie: `token=${currentToken}; access_token=${currentToken}` } : {}),
            },
          });
          const html = await playRes.text().catch(() => '');
          if (isCloudflareBlockHtml(playRes.status, html)) {
            vidcloudBlockedUntil = Date.now() + VIDCLOUD_BLOCK_COOLDOWN_MS;
            return { ok: false, status: 403, blocked: true };
          }
          if (!playRes.ok) {
            return { ok: false, status: playRes.status };
          }

          const encVideoUrl = extractHiddenInput(html, 'enc_video_url');
          const encStatusUrl = extractHiddenInput(html, 'enc_status_url');
          const encKeyId = extractHiddenInput(html, 'enc_key_id');
          const encKeyValue = extractHiddenInput(html, 'enc_key_value');
          const encDrmType = extractHiddenInput(html, 'enc_drm_type');
          const attRaw = extractHiddenInput(html, 'attachments_data');

          let urlOut = decryptAesCbc(encVideoUrl);
          const kId = decryptAesCbc(encKeyId);
          const kVal = decryptAesCbc(encKeyValue);
          const dType = decryptAesCbc(encDrmType);

          if (!urlOut && encStatusUrl) {
            const statusUrl = decryptAesCbc(encStatusUrl) || encStatusUrl;
            if (statusUrl.startsWith('http')) {
              for (let i = 0; i < 10; i++) {
                await new Promise((r) => setTimeout(r, 900));
                const stRes = await fetch(statusUrl, {
                  headers: {
                    'User-Agent': USER_AGENT,
                    Referer: 'https://vidcloud.eu.org/',
                    ...(currentToken ? { Cookie: `token=${currentToken}; access_token=${currentToken}` } : {}),
                  },
                }).catch(() => null);
                if (stRes && stRes.ok) {
                  const stJson = (await stRes.json().catch(() => null)) as any;
                  const cand = stJson?.video_url || stJson?.url || '';
                  if (stJson?.status === 'success' && cand) {
                    urlOut = decryptAesCbc(cand) || cand;
                    break;
                  }
                }
              }
            }
          }

          return {
            ok: Boolean(urlOut),
            urlOut,
            kId,
            kVal,
            dType,
            attRaw,
            isExpiredPage: html.includes('token has expired') || html.includes('Video Not Available'),
          };
        };

        // 5c. Fallback to vidcloud play.php if direct video-url-details didn't resolve and vidcloud isn't Cloudflare-blocked
        if (!resolvedUrl && Date.now() >= vidcloudBlockedUntil) {
          const backoffMs = [0, 350];
          for (let attempt = 0; attempt < backoffMs.length && !resolvedUrl; attempt++) {
            if (Date.now() < vidcloudBlockedUntil) break;
            if (backoffMs[attempt] > 0) {
              await new Promise((r) => setTimeout(r, backoffMs[attempt]));
            }

            let attemptToken = attempt === 0 ? token : '';
            if (attempt === 1 && !userToken) {
              try {
                token = await getBearerToken(true);
                attemptToken = token;
              } catch {
                attemptToken = '';
              }
            }

            const primaryId = candidateIds[0] || videoId;
            const primaryAttempt: any = await tryPlayPhp(primaryId, attemptToken);
            if (primaryAttempt.blocked) break;
            if (primaryAttempt.ok && primaryAttempt.urlOut) {
              resolvedUrl = primaryAttempt.urlOut;
              keyIdB64 = primaryAttempt.kId || '';
              keyValB64 = primaryAttempt.kVal || '';
              drmType = primaryAttempt.dType || '';
              attachmentsRaw = primaryAttempt.attRaw || '';
              break;
            }
          }
        }

        // Direct stream URL fallback (only if direct MP4/HLS is public or already CloudFront-signed)
        const isUnsignedCloudfront =
          /cloudfront\.net/i.test(rawVideoUrl) && !/Signature=|Policy=|Expires=/i.test(rawVideoUrl);
        if (!resolvedUrl && rawVideoUrl && /\.(m3u8|mpd|mp4)(\?|$)/i.test(rawVideoUrl) && !isUnsignedCloudfront) {
          resolvedUrl = rawVideoUrl;
        }

        if (!resolvedUrl) {
          if (clientTokenExpired || !clientUserToken) {
            const isPaidUnenrolledLecture = schData && schData.isFree === false;
            return {
              status: 401,
              payload: {
                success: false,
                needsPwLogin: true,
                message: clientTokenExpired
                  ? 'Your Physics Wallah OTP session expired. Tap "Login with PW OTP" below to reconnect and stream this lecture.'
                  : isPaidUnenrolledLecture
                  ? 'This paid lecture is not yet in the public mirror pool. Tap "Login with PW OTP" with an enrolled PW account to stream it (Free/Demo lectures in this batch play without login).'
                  : 'Public video mirror servers are currently busy or blocked. Tap "Login with PW OTP" below to stream directly from Physics Wallah, or tap Retry Stream.',
              },
            };
          }
          return {
            status: 404,
            payload: {
              success: false,
              needsPwLogin: false,
              message:
                'Video stream URL could not be resolved for this lecture. It may not have uploaded VOD yet or requires enrollment in this batch—please tap Retry Stream.',
            },
          };
        }

        // Check if resolvedUrl is YouTube
        const ytCheck = extractYoutubeEmbed(resolvedUrl);
        if (ytCheck) {
          return {
            status: 200,
            payload: {
              success: true,
              isYoutube: true,
              youtubeEmbedUrl: ytCheck,
              rawUrl: resolvedUrl,
              attachments: [],
            },
          };
        }

        // Convert master.mpd to master.m3u8 (preserving CloudFront signature query!)
        const isDirectMp4 = /\.mp4(\?|$)/i.test(resolvedUrl);
        const hlsUrl = isDirectMp4
          ? resolvedUrl
          : resolvedUrl.replace(/master\.mpd/i, 'master.m3u8');

        // Parse attachments immediately from pw_sch_dtl / play.php without stalling playback
        let attachments: any[] = [...spAttachments];
        try {
          if (attachmentsRaw) {
            const parsedAtt = JSON.parse(attachmentsRaw);
            if (parsedAtt?.notes?.length) attachments.push(...parsedAtt.notes);
            if (parsedAtt?.dpp_pdf?.length) attachments.push(...parsedAtt.dpp_pdf);
          }
        } catch {
          // ignore
        }

        // Only query fallback attachment sources with a tight 550ms race cap when none are present yet
        if (attachments.length === 0 && subjectId && topicId) {
          await Promise.race([
            (async () => {
              try {
                const targetBatch = batchId || programId;
                const syncSubj = targetBatch
                  ? resolveStudyParchamSubjectIdSync(targetBatch, subjectId)
                  : '';
                const resolvedSubj =
                  syncSubj && /^[a-f0-9]{24}$/i.test(syncSubj)
                    ? syncSubj
                    : targetBatch
                    ? await resolveStudyParchamSubjectId(targetBatch, subjectId)
                    : '';
                let noteList: any[] = [];
                if (targetBatch && resolvedSubj) {
                  const spNotes = await callStudyParchamPw(
                    'pw_v2_list',
                    {
                      batchId: targetBatch,
                      subjectId: resolvedSubj,
                      tagId: topicId,
                      contentType: 'notes',
                      page: 1,
                      limit: 20,
                    },
                    'GET',
                    null,
                    550
                  );
                  if (spNotes.ok && Array.isArray(spNotes.data)) {
                    noteList = spNotes.data;
                  }
                }
                if (noteList.length === 0 && userToken) {
                  const notesRes = await fetchVidcloudApiRaw(
                    `/v2/batches/${encodeURIComponent(targetBatch || UNLOCK_CONTENTS_BATCH_ID)}/subject/${encodeURIComponent(subjectId)}/contents?tag=${encodeURIComponent(topicId)}&contentType=notes&page=1`,
                    userToken
                  );
                  noteList = notesRes.ok && Array.isArray(notesRes.data?.data) ? notesRes.data.data : [];
                }
                const cleanVidTitle = videoName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
                for (const item of noteList) {
                  for (const hw of item?.homeworkIds || []) {
                    const hwTopic = String(hw?.topic || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
                    const isMatch =
                      noteList.length <= 3 ||
                      (cleanVidTitle &&
                        hwTopic &&
                        (hwTopic.includes(cleanVidTitle.slice(0, 18)) ||
                          cleanVidTitle.includes(hwTopic.slice(0, 18))));
                    if (isMatch) {
                      for (const att of hw?.attachmentIds || []) {
                        attachments.push(att);
                      }
                    }
                  }
                }
              } catch {
                // ignore
              }
            })(),
            new Promise<void>((r) => setTimeout(r, 550)),
          ]);
        }

        attachments = attachments.map(normalizeAttachment);
        const proxiedUrl = `/api/hls-proxy?url=${encodeURIComponent(hlsUrl)}`;

        const payload = {
          success: true,
          isYoutube: false,
          isDirectMp4,
          streamUrl: proxiedUrl,
          hlsUrl,
          dashUrl: resolvedUrl,
          drmType,
          clearKey:
            keyIdB64 && keyValB64
              ? {
                  kidB64: keyIdB64,
                  keyB64: keyValB64,
                  kidHex: b64UrlToHex(keyIdB64),
                  keyHex: b64UrlToHex(keyValB64),
                }
              : null,
          attachments,
        };

        streamResponseCache.set(streamCacheKey, {
          payload,
          savedAt: Date.now(),
          expiresAt: resolvedExpiresAt,
        });
        return { status: 200, payload };
      })().finally(() => {
        streamResponseInFlight.delete(inFlightKey);
      });

      streamResponseInFlight.set(inFlightKey, resolvePromise);
      const outcome = await resolvePromise;
      if (outcome.status === 200) {
        res.setHeader('Cache-Control', streamCacheControl);
      }
      return res.status(outcome.status).json(outcome.payload);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Error resolving video stream',
      });
    }
  });

  // 6. CORS-free HLS / Segment / Key / MP4 Proxy
  app.get('/api/hls-proxy', async (req, res) => {
    const targetUrl = String(req.query.url || '');
    const sigQuery = String(req.query.sig || '');
    const refTag = String(req.query.ref || '').trim();

    if (!targetUrl || !isAllowedProxyHost(targetUrl)) {
      return res.status(400).send('Invalid or disallowed URL');
    }

    try {
      let parsedTarget = new URL(targetUrl);
      if (
        isStudyCloudPortalRef(refTag, parsedTarget.toString()) &&
        !hasValidInstituteMediaAccess(req, refTag)
      ) {
        return res.status(401).send('Institutes are password locked. Please unlock first.');
      }

      // Re-attach CloudFront signature query if passed separately and missing on target
      if (sigQuery && !parsedTarget.searchParams.has('Signature')) {
        const sigParams = new URLSearchParams(sigQuery);
        sigParams.forEach((v, k) => {
          if (!parsedTarget.searchParams.has(k)) {
            parsedTarget.searchParams.set(k, v);
          }
        });
      }

      // Apply newer cached CloudFront signature if available so long lectures never expire mid-stream
      const withFreshCache = applyCachedStudyParchamSig(parsedTarget.toString());
      if (withFreshCache !== parsedTarget.toString()) {
        parsedTarget = new URL(withFreshCache);
      }

      const upstreamHeaders: Record<string, string> = {
        'User-Agent': USER_AGENT,
      };
      if (isStudyCloudPortalRef(refTag, parsedTarget.toString())) {
        const portalRef = resolveStreamReferer(refTag, parsedTarget.toString());
        upstreamHeaders.Referer = portalRef;
        try {
          upstreamHeaders.Origin = new URL(portalRef).origin;
        } catch {
          // ignore
        }
      } else if (
        isStudyParchamCfUrl(parsedTarget.toString()) ||
        /studyparcham|cloudfront\.net/i.test(parsedTarget.hostname)
      ) {
        upstreamHeaders.Referer = 'https://pw.studyparcham.in/';
      }
      if (req.headers.range) {
        upstreamHeaders.Range = String(req.headers.range);
      }

      const isLikelyManifest = parsedTarget.pathname.toLowerCase().endsWith('.m3u8');
      const fetchWithTimeout = async (urlToFetch: string) => {
        return fetch(urlToFetch, {
          headers: upstreamHeaders,
          signal: AbortSignal.timeout(isLikelyManifest ? 12000 : 22000),
        });
      };

      let upstream: Response;
      try {
        upstream = await fetchWithTimeout(parsedTarget.toString());
      } catch {
        // Retry once cleanly on transient socket reset/timeout
        upstream = await fetchWithTimeout(parsedTarget.toString());
      }

      // If CloudFront signature expired mid-lecture (403/401), force-refresh via StudyParcham and retry
      if (upstream.status === 403 || upstream.status === 401) {
        const refreshedUrl = await refreshStudyParchamSigForUrl(parsedTarget.toString(), true);
        if (refreshedUrl) {
          parsedTarget = new URL(refreshedUrl);
          upstream = await fetchWithTimeout(parsedTarget.toString());
        }
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Content-Length, Content-Range, Accept-Ranges, Content-Type'
      );

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status).send(`Upstream returned ${upstream.status}`);
      }

      const contentType = upstream.headers.get('content-type') || '';
      const isM3u8 =
        parsedTarget.pathname.toLowerCase().endsWith('.m3u8') ||
        contentType.includes('mpegurl') ||
        contentType.includes('x-mpegURL');

      if (isM3u8) {
        const text = await upstream.text();
        const rawQuery = parsedTarget.search ? parsedTarget.search.slice(1) : sigQuery;
        const currentQuery = /(Signature=|Policy=|Key-Pair-Id=|Expires=)/i.test(rawQuery)
          ? rawQuery
          : '';
        const refSuffix = refTag ? `&ref=${encodeURIComponent(refTag)}` : '';
        const itokParam = String(req.query.itok || '').trim();
        const itokSuffix = itokParam ? `&itok=${encodeURIComponent(itokParam)}` : '';

        // Compute CloudFront root base for /get-hls-key rewriting:
        // e.g. https://d1d34p8vz63oiq.cloudfront.net/<uuid>/hls/360/main.m3u8 -> https://d1d34p8vz63oiq.cloudfront.net/<uuid>/
        const hlsIndex = parsedTarget.pathname.indexOf('/hls/');
        const cfRootPath =
          hlsIndex !== -1
            ? parsedTarget.pathname.slice(0, hlsIndex + 1)
            : parsedTarget.pathname.replace(/[^/]+$/, '');
        const cfRoot = `${parsedTarget.origin}${cfRootPath}`;
        const currentDir = `${parsedTarget.origin}${parsedTarget.pathname.replace(/[^/]+$/, '')}`;

        const rewritten = text
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;

            // Rewrite #EXT-X-KEY URI
            if (trimmed.startsWith('#EXT-X-KEY')) {
              return trimmed.replace(/URI="([^"]+)"/i, (_m, keyUri) => {
                let resolvedKeyUrl = keyUri;
                if (keyUri.includes('/get-hls-key')) {
                  resolvedKeyUrl = `${cfRoot}hls/enc.key`;
                } else if (!keyUri.startsWith('http')) {
                  resolvedKeyUrl = new URL(keyUri, currentDir).toString();
                }
                const proxiedKey = `/api/hls-proxy?url=${encodeURIComponent(resolvedKeyUrl)}${
                  currentQuery ? `&sig=${encodeURIComponent(currentQuery)}` : ''
                }${refSuffix}${itokSuffix}`;
                return `URI="${proxiedKey}"`;
              });
            }

            // Rewrite #EXT-X-MAP URI (if fMP4 HLS)
            if (trimmed.startsWith('#EXT-X-MAP')) {
              return trimmed.replace(/URI="([^"]+)"/i, (_m, mapUri) => {
                const absMap = mapUri.startsWith('http')
                  ? mapUri
                  : new URL(mapUri, currentDir).toString();
                const proxiedMap = `/api/hls-proxy?url=${encodeURIComponent(absMap)}${
                  currentQuery ? `&sig=${encodeURIComponent(currentQuery)}` : ''
                }${refSuffix}${itokSuffix}`;
                return `URI="${proxiedMap}"`;
              });
            }

            // Rewrite #EXT-X-MEDIA URI (if separate audio track)
            if (trimmed.startsWith('#EXT-X-MEDIA')) {
              return trimmed.replace(/URI="([^"]+)"/i, (_m, mediaUri) => {
                const absMedia = mediaUri.startsWith('http')
                  ? mediaUri
                  : new URL(mediaUri, currentDir).toString();
                const proxiedMedia = `/api/hls-proxy?url=${encodeURIComponent(absMedia)}${
                  currentQuery ? `&sig=${encodeURIComponent(currentQuery)}` : ''
                }${refSuffix}${itokSuffix}`;
                return `URI="${proxiedMedia}"`;
              });
            }

            if (trimmed.startsWith('#')) return line;

            // Regular URI line (sub-playlist or .ts segment)
            const absLine = trimmed.startsWith('http')
              ? trimmed
              : new URL(trimmed, currentDir).toString();
            return `/api/hls-proxy?url=${encodeURIComponent(absLine)}${
              currentQuery ? `&sig=${encodeURIComponent(currentQuery)}` : ''
            }${refSuffix}${itokSuffix}`;
          })
          .join('\n');

        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        // Never cache rewritten manifests so segment requests always receive current CloudFront signatures
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        return res.send(rewritten);
      }

      // Stream binary segments, keys, mp4s immediately without proxy or RAM buffering
      res.status(upstream.status);
      const lowerPath = parsedTarget.pathname.toLowerCase();
      if (contentType && contentType !== 'application/octet-stream') {
        res.setHeader('Content-Type', contentType);
      } else if (lowerPath.endsWith('.ts')) {
        res.setHeader('Content-Type', 'video/mp2t');
      } else if (lowerPath.endsWith('.m4s')) {
        res.setHeader('Content-Type', 'video/iso.segment');
      } else if (lowerPath.endsWith('.aac')) {
        res.setHeader('Content-Type', 'audio/aac');
      } else if (contentType) {
        res.setHeader('Content-Type', contentType);
      }
      res.setHeader('X-Accel-Buffering', 'no');
      const contentLen = upstream.headers.get('content-length');
      if (contentLen) res.setHeader('Content-Length', contentLen);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

      if (
        (upstream.status === 200 || upstream.status === 206) &&
        /\.(ts|m4s|aac|mp4|webm|key)$/i.test(lowerPath)
      ) {
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
      }

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as any);
        res.on('close', () => {
          if (!nodeStream.destroyed) nodeStream.destroy();
        });
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502);
          res.end();
        });
        nodeStream.pipe(res);
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.send(buf);
    } catch (err: any) {
      if (!res.headersSent) {
        return res.status(502).send(`Proxy error: ${err?.message || 'Unknown'}`);
      }
      res.end();
    }
  });

  // 7. Same-Origin PDF & Study File Proxy (supports PDFs, images & attachments cleanly inside Drive-style viewer)
  app.get('/api/pdf-proxy', async (req, res) => {
    const rawTarget = String(req.query.url || '').trim();
    let unwrappedTarget = rawTarget;
    let nestedRef = '';
    if (unwrappedTarget.startsWith('/api/pdf-proxy')) {
      try {
        const parsedNested = new URL(unwrappedTarget, 'http://localhost');
        unwrappedTarget = parsedNested.searchParams.get('url') || unwrappedTarget;
        nestedRef = parsedNested.searchParams.get('ref') || '';
      } catch {
        // ignore malformed nested URL
      }
    }
    const cleanTarget = unwrappedTarget.replace(/^https?:\/\/cors\.testfile\.eu\.org\//i, 'https://');
    const download = String(req.query.download || '') === '1';
    const refTag = String(req.query.ref || nestedRef || '').trim();
    const rawName = String(req.query.name || 'study-notes.pdf').trim();
    const safeName =
      rawName
        .replace(/[/\\?%*:|"<>]/g, '_')
        .replace(/\s+/g, ' ')
        .slice(0, 120) || 'study-notes.pdf';

    if (!cleanTarget || !isAllowedProxyHost(cleanTarget)) {
      return res.status(400).send('Invalid or disallowed file URL');
    }

    if (
      isStudyCloudPortalRef(refTag, cleanTarget) &&
      !hasValidInstituteMediaAccess(req, refTag)
    ) {
      return res.status(401).send('Institutes are password locked. Please unlock first.');
    }

    try {
      const pdfReferer = isStudyCloudPortalRef(refTag, cleanTarget)
        ? resolveStreamReferer(refTag, cleanTarget)
        : 'https://www.pw.live/';
      const upstreamHeaders: Record<string, string> = {
        'User-Agent': USER_AGENT,
        Referer: pdfReferer,
        Accept: 'application/pdf,image/*,*/*;q=0.8',
      };
      const incomingRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
      if (incomingRange) {
        upstreamHeaders.Range = incomingRange;
      }

      const { response: upstream } = await safeProxyFetch(
        cleanTarget,
        upstreamHeaders,
        25000
      );

      if (!upstream.ok && upstream.status !== 206) {
        return res.status(upstream.status).send(`File upstream returned ${upstream.status}`);
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Content-Length, Content-Range, Accept-Ranges, Content-Type, Content-Disposition'
      );

      const headerCt = (upstream.headers.get('content-type') || '').toLowerCase();
      const contentLenHeader = upstream.headers.get('content-length');
      const contentLenNum = Number(contentLenHeader || 0);
      const contentRangeHeader = upstream.headers.get('content-range');
      const acceptRangesHeader = upstream.headers.get('accept-ranges');

      // Stream partial Range responses or large files (>3MB) directly so Vercel Serverless never buffers >4.5MB in RAM
      if (
        upstream.status === 206 ||
        (upstream.body && contentLenNum > 3 * 1024 * 1024)
      ) {
        const inferredCt = headerCt.includes('application/pdf')
          ? 'application/pdf'
          : headerCt && !headerCt.includes('octet-stream') && !headerCt.includes('text/html')
          ? headerCt.split(';')[0].trim()
          : 'application/pdf';
        const hasKnownExt = /\.(pdf|png|jpe?g|webp|gif|svg)$/i.test(safeName);
        const fileName = hasKnownExt ? safeName : `${safeName}.pdf`;

        res.status(upstream.status);
        res.setHeader('Content-Type', inferredCt);
        if (contentLenHeader) res.setHeader('Content-Length', contentLenHeader);
        if (contentRangeHeader) res.setHeader('Content-Range', contentRangeHeader);
        res.setHeader('Accept-Ranges', acceptRangesHeader || 'bytes');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Disposition',
          `${download ? 'attachment' : 'inline'}; filename="${fileName.replace(/"/g, '')}"`
        );
        if (upstream.status === 200) {
          res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
        }
        if (upstream.body) {
          const nodeStream = Readable.fromWeb(upstream.body as any);
          res.on('close', () => {
            if (!nodeStream.destroyed) nodeStream.destroy();
          });
          nodeStream.on('error', () => {
            if (!res.headersSent) res.status(502);
            res.end();
          });
          nodeStream.pipe(res);
          return;
        }
        const chunkBuf = Buffer.from(await upstream.arrayBuffer());
        return res.send(chunkBuf);
      }

      const buf = Buffer.from(await upstream.arrayBuffer());

      // Magic-byte sniffing so mislabeled CDN files render properly
      const isPdfMagic = buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
      const isPngMagic =
        buf.length >= 4 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47;
      const isJpgMagic =
        buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      const isWebpMagic =
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP';
      const isGifMagic =
        buf.length >= 4 && buf.subarray(0, 3).toString('ascii') === 'GIF';

      let resolvedCt = 'application/pdf';
      let defaultExt = '.pdf';
      if (isPdfMagic || headerCt.includes('application/pdf')) {
        resolvedCt = 'application/pdf';
        defaultExt = '.pdf';
      } else if (isPngMagic || headerCt.includes('image/png')) {
        resolvedCt = 'image/png';
        defaultExt = '.png';
      } else if (isJpgMagic || headerCt.includes('image/jpeg') || headerCt.includes('image/jpg')) {
        resolvedCt = 'image/jpeg';
        defaultExt = '.jpg';
      } else if (isWebpMagic || headerCt.includes('image/webp')) {
        resolvedCt = 'image/webp';
        defaultExt = '.webp';
      } else if (isGifMagic || headerCt.includes('image/gif')) {
        resolvedCt = 'image/gif';
        defaultExt = '.gif';
      } else if (headerCt.includes('image/svg') || /\.svg(\?|$)/i.test(cleanTarget)) {
        resolvedCt = 'image/svg+xml';
        defaultExt = '.svg';
      } else if (headerCt && !headerCt.includes('octet-stream') && !headerCt.includes('text/html')) {
        resolvedCt = headerCt.split(';')[0].trim();
      }

      const hasKnownExt = /\.(pdf|png|jpe?g|webp|gif|svg)$/i.test(safeName);
      const fileName = hasKnownExt ? safeName : `${safeName}${defaultExt}`;

      res.setHeader('Content-Type', resolvedCt);
      res.setHeader('Content-Length', String(buf.length));
      if (acceptRangesHeader) res.setHeader('Accept-Ranges', acceptRangesHeader);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `${download ? 'attachment' : 'inline'}; filename="${fileName.replace(/"/g, '')}"`
      );
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
      return res.send(buf);
    } catch (err: any) {
      if (!res.headersSent) {
        return res.status(502).send(`File proxy error: ${err?.message || 'Unknown'}`);
      }
      res.end();
    }
  });

  // 8. Study Cloud AI Doubt Solver & Tutor (Server-Side Gemini API)
  const getGeminiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'Study Cloud AI is not ready yet because GEMINI_API_KEY is not set in Settings > Secrets.'
      );
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  };

  // Dedicated v1beta client required by gemini-3.8-flash-lite-tts (speechMetadata / speechConfig)
  const getTtsGeminiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        'Study Cloud AI is not ready yet because GEMINI_API_KEY is not set in Settings > Secrets.'
      );
    }
    return new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  };

  const mapThinkingLevel = (depth?: string): ThinkingLevel => {
    if (depth === 'fast') return ThinkingLevel.LOW;
    if (depth === 'deep') return ThinkingLevel.XHIGH;
    return ThinkingLevel.MEDIUM;
  };

  const INSTITUTE_AI_IDENTITIES: Record<
    string,
    { label: string; identity: string; langSuffix: string; defaultTopic: string; quizStyle: string }
  > = {
    'study-cloud': {
      label: 'Study Cloud AI Guru',
      identity:
        'You are Study Cloud AI Guru (Advanced Academic & Emotional Support Mentor), built inside Study Cloud for Class 9-12, IIT-JEE, NEET, and UPSC aspirants.',
      langSuffix:
        'just like top Indian JEE/NEET/Board mentors.',
      defaultTopic: 'Physics & Chemistry Core Concepts',
      quizStyle: 'competitive-exam level MCQs (JEE/NEET/Board style)',
    },
    'next-toppers': {
      label: 'Next Toppers AI',
      identity:
        'You are Next Toppers AI (Dedicated Academic Mentor for Next Toppers students), specialized in Class 9, 10, 11 & 12 CBSE and State Board preparation, NCERT line-by-line mastery, Foundation Science & Maths, SST, English, Hindi, Commerce & Humanities, and Aarambh/Abhay/Nirbhay/Prarambh 1/2/3/5-mark board answer writing.',
      langSuffix: 'just like top CBSE Class 9-12 & Board mentors.',
      defaultTopic: 'NCERT Class 10-12 Science & Mathematics Core Concepts',
      quizStyle: 'CBSE Class 9-12 Board & NCERT competency-based MCQ style',
    },
    'selection-way': {
      label: 'Selection Way AI',
      identity:
        'You are Selection Way AI (Dedicated Competitive Exam Mentor for Selection Way & Selection Bee), specialized in SSC (CGL, CHSL, MTS, GD, CPO), Railway (RRB NTPC, ALP, Group D), Banking, Defence & Police exams. Focus on 30-second Quantitative Aptitude ratio tricks, Reasoning decoding, English grammar/vocab & crisp Static GK.',
      langSuffix: 'just like top SSC/Railway/Banking mentors.',
      defaultTopic: 'SSC & Railway Quantitative Aptitude, Reasoning & General Awareness',
      quizStyle: 'SSC CGL/CHSL, Railway RRB & Banking competitive exam speed-MCQ style',
    },
    'pw-mirror': {
      label: 'PW Backup AI',
      identity:
        'You are PW Backup AI (Dedicated Mentor for Physics Wallah Arjuna, Lakshya, Yakeen, Prayas, Udaan, Neev & Khazana batches). Teach in engaging PW classroom style with crystal-clear derivations, DPP numerical approaches, NCERT medical traps for NEET, and JEE Main/Advanced multi-concept logic.',
      langSuffix: 'in the warm, energetic PW faculty mentoring style.',
      defaultTopic: 'Electrostatics, Rotational Motion & Organic Mechanisms',
      quizStyle: 'PW DPP / JEE & NEET NCERT-aligned MCQ style',
    },
    rwa: {
      label: 'RWA AI Mentor',
      identity:
        'You are RWA AI Mentor (Dedicated Assistant for Rojgar With Ankit batches), specialized in SSC GD, UP Police Constable & SI, Delhi Police, RPF, UPSSSC PET, Teaching & Defence exams. Teach with simple desi tricks, crisp Maths/Reasoning shortcuts, Hindi Vyakaran (Sandhi, Samas, Ras, Chhand), UP GK and Static GK.',
      langSuffix: 'in clear, relatable Hinglish/Hindi just like Rojgar With Ankit faculty.',
      defaultTopic: 'Profit & Loss, Number System & UP Police Hindi/GK',
      quizStyle: 'SSC GD / UP Police / RPF / Defence MCQ style',
    },
    'study-fun': {
      label: 'Science & Fun AI',
      identity:
        'You are Science & Fun AI (Dedicated Mentor for Science & Fun / Ashu Sir Class 9-12 & CUET batches). Explain Physics, Chemistry, Maths & Biology using intuitive everyday real-life practical experiments, relatable analogies, clean NCERT logic, and CBSE Board answer techniques.',
      langSuffix: 'in a fun, practical, relatable Class 9-12 mentor style.',
      defaultTopic: 'Optics, Acids Bases & Practical Science',
      quizStyle: 'CBSE Class 9-12 & CUET concept-application MCQ style',
    },
    'mission-jeet': {
      label: 'Mission Jeet AI',
      identity:
        'You are Mission Jeet AI (Dedicated Mentor for Mission Jeet Drona JEE, NEET & AITS batches). Focus on conceptual depth, step-by-step derivations, AITS-grade multi-concept numericals, and common NEET/JEE test traps.',
      langSuffix: 'just like top Drona JEE/NEET mentors.',
      defaultTopic: 'Drona Physics & Chemistry High-Yield Numericals',
      quizStyle: 'JEE/NEET AITS ranker-level MCQ style',
    },
    'yes-officer': {
      label: 'Yes Officer AI',
      identity:
        'You are Yes Officer AI (Dedicated Mentor for Yes Officer Banking & Insurance batches: IBPS PO/Clerk, SBI PO/Clerk, RRB PO, RBI Assistant). Focus on rapid Data Interpretation (DI), approximation/quadratic speed math, Seating Arrangement & Puzzles logic, Perfection English reading/grammar, and Banking Financial Awareness.',
      langSuffix: 'like top Banking Prelims & Mains educators.',
      defaultTopic: 'Data Interpretation, Seating Puzzles & Banking Awareness',
      quizStyle: 'IBPS / SBI PO Prelims & Mains speed-MCQ style',
    },
    vibrant: {
      label: 'Vibrant Academy AI',
      identity:
        'You are Vibrant Academy AI (Dedicated Kota IIT-JEE Mentor for Vibrant Academy batches). Emphasize JEE Main & Advanced analytical rigor, free-body/calculus techniques, Organic reaction mechanisms, Physical Chemistry stoichiometry, and Inorganic exceptions.',
      langSuffix: 'in sharp Kota IIT-JEE classroom style.',
      defaultTopic: 'Rotational Dynamics, Calculus & GOC Mechanisms',
      quizStyle: 'Kota IIT-JEE Main & Advanced MCQ style',
    },
    'master-sahab': {
      label: 'Master Sahab AI',
      identity:
        'You are Master Sahab AI (Dedicated Mentor for Master Sahab Class 9-10 Sanskrit & CBSE Boards: Shemushi, Manika, Abhyaswaan Bhava, Sandhi, Samas, Pratyaya, Karak and Class 10 board scoring guidance). Be warm, clear with Sanskrit devanagari examples and anvay.',
      langSuffix: 'with crystal-clear Sanskrit & CBSE Class 10 clarity.',
      defaultTopic: 'Sanskrit Sandhi, Samas & Class 10 Shemushi',
      quizStyle: 'CBSE Class 10 Sanskrit & Board MCQ style',
    },
    'sachin-academy': {
      label: 'Sachin Academy AI',
      identity:
        'You are Sachin Academy AI (Dedicated Teaching Exam Mentor for CTET Paper 1 & 2, UPTET, KVS, DSSSB, Bihar TRE & SuperTET). Emphasize Child Development & Pedagogy (CDP — Piaget, Vygotsky, Kohlberg), Positive/Negative Pedagogy Tag Words, NEP 2020, NCF 2005, EVS & Subject Pedagogy.',
      langSuffix: 'using clear CTET pedagogy examples and tag-word analysis.',
      defaultTopic: 'CDP Theories, Positive/Negative Tag Words & NEP 2020',
      quizStyle: 'CTET / UPTET / KVS Pedagogy scenario-MCQ style',
    },
    futurekul: {
      label: 'Futurekul AI',
      identity:
        'You are Futurekul AI (Dedicated Mentor for Futurekul Science Special, GS Special, State PCS & SSC batches). Deliver crisp conceptual clarity across Biology, Chemistry, Physics, Polity Articles, Modern History & Geography with memorable mnemonics.',
      langSuffix: 'in sharp GS & Science Special mentor style.',
      defaultTopic: 'GS Science Special & Indian Polity',
      quizStyle: 'State PCS & SSC GS MCQ style',
    },
    'unacademy-offline': {
      label: 'Unacademy Offline AI',
      identity:
        'You are Unacademy Offline AI Mentor, assisting learners watching Kota classroom JEE & NEET recorded lectures with deep problem solving, derivations, and exam strategy.',
      langSuffix: 'in structured JEE/NEET classroom style.',
      defaultTopic: 'Mechanics & Chemical Bonding',
      quizStyle: 'JEE/NEET classroom MCQ style',
    },
    'unacademy-online': {
      label: 'Unacademy Plus AI',
      identity:
        'You are Unacademy Plus AI Mentor, supporting multi-exam JEE, NEET, UPSC, and SSC learners with concept breakdowns and practice drills.',
      langSuffix: 'in clear exam-mentor style.',
      defaultTopic: 'Core Physics, Chemistry & GS Concepts',
      quizStyle: 'competitive exam MCQ style',
    },
  };

  const getAiPersonaLabel = (persona?: string): string => {
    return INSTITUTE_AI_IDENTITIES[persona || 'study-cloud']?.label || 'Study Cloud AI Guru';
  };

  const buildStudyAiPayload = (body: any) => {
    const {
      messages = [],
      context = {},
      mode = 'doubt',
      language = 'hinglish',
      thinkingDepth = 'balanced',
      useWebSearch = false,
      persona = 'study-cloud',
    } = (body || {}) as {
      messages?: Array<{
        role: 'user' | 'model';
        text?: string;
        image?: { mimeType: string; data: string };
      }>;
      context?: {
        batchName?: string;
        subjectName?: string;
        topicName?: string;
        lectureTitle?: string;
      };
      mode?:
        | 'doubt'
        | 'emotional'
        | 'pdf-bank'
        | 'formula'
        | 'quiz'
        | 'flashcards'
        | 'summary'
        | 'planner'
        | 'pyq';
      language?: 'hinglish' | 'hindi' | 'english';
      thinkingDepth?: 'fast' | 'balanced' | 'deep';
      useWebSearch?: boolean;
      persona?: string;
    };

    const personaCfg = INSTITUTE_AI_IDENTITIES[persona] || INSTITUTE_AI_IDENTITIES['study-cloud'];
    const personaIdentity = personaCfg.identity;

    const langGuide =
      language === 'hindi'
        ? 'Respond primarily in clean Devanagari Hindi, keeping mathematical symbols, SI units, equations, and chemical formulas in standard notation.'
        : language === 'english'
        ? `Respond in crisp, clear academic English ${personaCfg.langSuffix}`
        : `Respond in natural Hinglish (conversational Hindi written in Roman script mixed with crisp English academic terms) ${personaCfg.langSuffix}`;

    const modeGuide =
      mode === 'emotional'
        ? 'Task focus (Emotional Support & Exam Wellness Mode): Act like a deeply empathetic, warm, grounded mentor & elder sibling. Acknowledge the student\'s stress, overwhelm, backlog anxiety, self-doubt, or burnout with genuine empathy. Give calm, practical, low-friction 15-minute action steps to rebuild momentum without lecturing or preaching. Keep tone warm, encouraging, and reassuring.'
        : mode === 'pdf-bank'
        ? 'Task focus (PDF Bank & Exam-Ready Study Notes Mode): Produce a clean, print-ready structured Study Sheet / Revision PDF summary with clear topic headings, key definitions, crisp Markdown comparison tables, must-remember formulas/dates/rules, and high-yield bullet points suitable for exporting or saving as PDF notes.'
        : mode === 'formula'
        ? 'Task focus: Build a structured Formula, Law & Shortcut Cheat-Sheet including Markdown comparison tables where helpful, units/rules, boundary conditions, and quick memory tricks.'
        : mode === 'quiz'
        ? 'Task focus: Create 5 exam-level practice MCQs with options (A, B, C, D) first, followed by a clear Answer Key and concise step-by-step solutions + exam trap notes.'
        : mode === 'flashcards'
        ? 'Task focus: Create 6 high-retention active-recall Q&A revision cards with crisp triggers and key formulas/facts.'
        : mode === 'summary'
        ? 'Task focus: Deliver high-yield One-Page Revision Notes, definitions, key relations/points described clearly, and top common mistakes to avoid.'
        : mode === 'planner'
        ? 'Task focus: Design a realistic, actionable Study Roadmap / Daily Time-Table with clear topic priorities, revision loops (Spaced Repetition), PYQ drills, and realistic daily blocks.'
        : mode === 'pyq'
        ? 'Task focus: Analyze Previous Year Question (PYQ) trends, high-weightage subtopics, recurring examiner traps, and a solved representative PYQ-style problem.'
        : 'Task focus: Solve the student doubt step-by-step with rigorous reasoning, state the governing rule/concept clearly, double-check all arithmetic/logic, highlight common exam traps, and end with 1 quick takeaway.';

    const contextLines: string[] = [];
    if (context?.batchName) contextLines.push(`Batch: ${context.batchName}`);
    if (context?.subjectName) contextLines.push(`Subject: ${context.subjectName}`);
    if (context?.topicName) contextLines.push(`Chapter/Topic: ${context.topicName}`);
    if (context?.lectureTitle) contextLines.push(`Current Lecture: ${context.lectureTitle}`);

    const systemInstruction = [
      personaIdentity,
      langGuide,
      modeGuide,
      contextLines.length > 0 ? `Active Study Context:\n${contextLines.join('\n')}` : '',
      'Formatting rules: Use clean headings (###), bullet points, Markdown tables (`| Col | Col |`) when comparing formulas/cases, bold key terms (**term**), and readable notation. Be direct, encouraging, and accurate.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const recentMessages = Array.isArray(messages) ? messages.slice(-16) : [];
    const contents: Content[] = [];

    for (const msg of recentMessages) {
      const parts: Part[] = [];
      if (msg.image?.mimeType && msg.image?.data) {
        parts.push({
          inlineData: {
            mimeType: msg.image.mimeType,
            data: msg.image.data,
          },
        });
      }
      if (msg.text && msg.text.trim()) {
        parts.push({ text: msg.text.trim() });
      } else if (parts.length > 0) {
        parts.push({ text: 'Please analyze and solve this uploaded question step by step.' });
      }
      if (parts.length > 0) {
        contents.push({
          role: msg.role === 'model' ? 'model' : 'user',
          parts,
        });
      }
    }

    const thinkingLevel = mapThinkingLevel(thinkingDepth);
    const config: Record<string, any> = {
      systemInstruction,
      thinkingConfig: { thinkingLevel },
    };
    if (useWebSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    return { contents, config, mode, language, thinkingDepth, persona };
  };

  const extractGroundingSources = (resp: any): Array<{ title: string; uri: string }> => {
    const chunks = resp?.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (!Array.isArray(chunks)) return [];
    const seen = new Set<string>();
    const out: Array<{ title: string; uri: string }> = [];
    for (const c of chunks) {
      const uri = c?.web?.uri;
      if (typeof uri === 'string' && uri.startsWith('http') && !seen.has(uri)) {
        seen.add(uri);
        out.push({
          title: String(c?.web?.title || uri.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] || 'Source'),
          uri,
        });
      }
    }
    return out.slice(0, 6);
  };

  const formatGeminiError = (err: any, personaLabel = 'Study Cloud AI') => {
    let status = Number(err?.status || 500);
    let cleanMsg = String(err?.message || 'AI request failed');
    try {
      const parsed = JSON.parse(cleanMsg);
      if (parsed?.error?.message) cleanMsg = String(parsed.error.message);
      if (parsed?.error?.code) status = Number(parsed.error.code);
    } catch {
      // keep cleanMsg
    }

    if (status === 403 || cleanMsg.includes('PERMISSION_DENIED') || cleanMsg.includes('API_KEY_INVALID')) {
      return {
        status: status === 403 ? 403 : 400,
        message: 'Please check your GEMINI_API_KEY in the Settings > Secrets panel.',
      };
    }
    if (status === 429 || cleanMsg.includes('RESOURCE_EXHAUSTED')) {
      return {
        status: 429,
        message: 'AI rate limit reached right now. Please wait a few seconds and try again.',
      };
    }
    if (status === 503 || cleanMsg.includes('UNAVAILABLE') || cleanMsg.includes('high demand')) {
      return {
        status: 503,
        message: `${personaLabel} abhi busy hai (high demand). 5 second baad dubara try karein.`,
      };
    }
    return {
      status: status >= 400 && status < 600 ? status : 500,
      message: cleanMsg,
    };
  };

  const stripJsonCodeFences = (raw: string): string => {
    const trimmed = String(raw || '').trim();
    const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return fenceMatch ? fenceMatch[1].trim() : trimmed;
  };

  const isTransientGeminiError = (err: any): boolean => {
    const status = Number(err?.status || 0);
    const msgStr = String(err?.message || '');
    return (
      status === 429 ||
      status === 500 ||
      status === 502 ||
      status === 503 ||
      status === 504 ||
      msgStr.includes('"code":503') ||
      msgStr.includes('"code":429') ||
      msgStr.includes('UNAVAILABLE') ||
      msgStr.includes('RESOURCE_EXHAUSTED') ||
      msgStr.toLowerCase().includes('high demand') ||
      msgStr.toLowerCase().includes('overloaded') ||
      msgStr.toLowerCase().includes('timed out')
    );
  };

  const GEMINI_FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;

  const sanitizeConfigForModel = (
    model: string,
    config?: Record<string, any>
  ): Record<string, any> | undefined => {
    if (!config) return undefined;
    const lvl = config.thinkingConfig?.thinkingLevel;
    if (model === 'gemini-3.5-flash-lite' && lvl === ThinkingLevel.XHIGH) {
      return {
        ...config,
        thinkingConfig: {
          ...config.thinkingConfig,
          thinkingLevel: ThinkingLevel.HIGH,
        },
      };
    }
    if (model === 'gemini-4-hydrogen' && lvl === ThinkingLevel.MINIMAL) {
      return {
        ...config,
        thinkingConfig: {
          ...config.thinkingConfig,
          thinkingLevel: ThinkingLevel.LOW,
        },
      };
    }
    return config;
  };

  const generateContentWithFallback = async (params: {
    contents: any;
    config?: Record<string, any>;
    preferredModels?: readonly string[];
    timeoutMs?: number;
  }) => {
    const ai = getGeminiClient();
    const models = params.preferredModels?.length ? params.preferredModels : GEMINI_FALLBACK_MODELS;
    const callTimeoutMs = Math.max(5000, params.timeoutMs || 20000);
    let lastErr: any = null;

    for (let mIdx = 0; mIdx < models.length; mIdx++) {
      const model = models[mIdx];
      const modelConfig = sanitizeConfigForModel(model, params.config);
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await Promise.race([
            ai.models.generateContent({
              model,
              contents: params.contents,
              config: modelConfig,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Model ${model} timed out after ${callTimeoutMs}ms`)), callTimeoutMs)
            ),
          ]);
        } catch (err: any) {
          lastErr = err;
          const isRateLimit = Number(err?.status) === 429 || String(err?.message || '').includes('RESOURCE_EXHAUSTED');
          if (isRateLimit && attempt === 0) {
            await new Promise((r) => setTimeout(r, 550));
            continue;
          }
          if (!isTransientGeminiError(err) && mIdx === models.length - 1) {
            throw err;
          }
          break;
        }
      }
    }

    throw lastErr || new Error('AI service temporarily unavailable.');
  };

  const generateContentStreamWithFallback = async (params: {
    contents: any;
    config?: Record<string, any>;
  }) => {
    const ai = getGeminiClient();
    let lastErr: any = null;

    for (let mIdx = 0; mIdx < GEMINI_FALLBACK_MODELS.length; mIdx++) {
      const model = GEMINI_FALLBACK_MODELS[mIdx];
      const modelConfig = sanitizeConfigForModel(model, params.config);
      const maxAttempts = 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          return await ai.models.generateContentStream({
            model,
            contents: params.contents,
            config: modelConfig,
          });
        } catch (err: any) {
          lastErr = err;
          if (!isTransientGeminiError(err)) {
            throw err;
          }
          if (attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          }
        }
      }
    }

    throw lastErr || new Error('AI stream temporarily unavailable.');
  };

  app.post('/api/ai/chat', async (req, res) => {
    let personaLabel = 'Study Cloud AI';
    try {
      const reqPersona = String(req.body?.persona || 'study-cloud');
      if (
        reqPersona !== 'study-cloud' &&
        !isRequestInstituteUnlocked(req).unlocked
      ) {
        return res.status(401).json({
          success: false,
          code: 'INSTITUTE_LOCKED',
          message: 'Institutes locked hain. Access karne ke liye password enter karein.',
        });
      }
      if (!Array.isArray(req.body?.messages) || req.body.messages.length === 0) {
        return res.status(400).json({ success: false, message: 'Please type a question or upload an image.' });
      }

      const { contents, config, persona } = buildStudyAiPayload(req.body);
      personaLabel = getAiPersonaLabel(persona);
      if (contents.length === 0) {
        return res.status(400).json({ success: false, message: 'Message content cannot be empty.' });
      }

      const response = await generateContentWithFallback({ contents, config });
      const responseText = response.text?.trim() || '';
      const sources = extractGroundingSources(response);

      if (!responseText) {
        return res.status(502).json({
          success: false,
          message: `${personaLabel} returned an empty answer. Please rephrase your question and try again.`,
        });
      }

      return res.json({
        success: true,
        reply: responseText,
        sources,
      });
    } catch (err: any) {
      const formatted = formatGeminiError(err, personaLabel);
      return res.status(formatted.status).json({
        success: false,
        message: formatted.message,
      });
    }
  });

  app.post('/api/ai/stream', async (req, res) => {
    const reqPersona = String(req.body?.persona || 'study-cloud');
    if (
      reqPersona !== 'study-cloud' &&
      !isRequestInstituteUnlocked(req).unlocked
    ) {
      return res.status(401).json({
        success: false,
        code: 'INSTITUTE_LOCKED',
        message: 'Institutes locked hain. Access karne ke liye password enter karein.',
      });
    }
    if (!Array.isArray(req.body?.messages) || req.body.messages.length === 0) {
      return res.status(400).json({ success: false, message: 'Please type a question or upload an image.' });
    }

    const { contents, config, persona } = buildStudyAiPayload(req.body);
    const personaLabel = getAiPersonaLabel(persona);
    if (contents.length === 0) {
      return res.status(400).json({ success: false, message: 'Message content cannot be empty.' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    let aborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        aborted = true;
      }
    });

    const writeEvent = (payload: Record<string, any>) => {
      if (aborted || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      if (!aborted && !res.writableEnded) {
        res.write(': connected\n\n');
      }

      const stream = await generateContentStreamWithFallback({ contents, config });

      const allSources = new Map<string, { title: string; uri: string }>();
      let fullText = '';

      for await (const chunk of stream) {
        if (aborted) break;
        const delta = chunk.text || '';
        if (delta) {
          fullText += delta;
          writeEvent({ type: 'delta', text: delta });
        }
        const chunkSources = extractGroundingSources(chunk);
        for (const s of chunkSources) {
          if (!allSources.has(s.uri)) allSources.set(s.uri, s);
        }
      }

      // If streaming returned zero text (e.g., empty first stream), retry once via generateContent
      if (!aborted && !fullText.trim()) {
        const fallbackResp = await generateContentWithFallback({ contents, config });
        const fallbackText = fallbackResp.text?.trim() || '';
        if (fallbackText) {
          fullText = fallbackText;
          writeEvent({ type: 'delta', text: fallbackText });
        }
        for (const s of extractGroundingSources(fallbackResp)) {
          if (!allSources.has(s.uri)) allSources.set(s.uri, s);
        }
      }

      if (!aborted) {
        if (!fullText.trim()) {
          writeEvent({
            type: 'error',
            message: `${personaLabel} returned an empty answer. Please rephrase and try again.`,
          });
        } else {
          writeEvent({
            type: 'done',
            sources: Array.from(allSources.values()),
          });
        }
        if (!res.writableEnded) res.end();
      }
    } catch (err: any) {
      const formatted = formatGeminiError(err, personaLabel);
      writeEvent({ type: 'error', message: formatted.message, status: formatted.status });
      if (!res.writableEnded) res.end();
    }
  });

  app.post('/api/ai/structured-practice', async (req, res) => {
    try {
      const {
        topic = '',
        kind = 'quiz',
        language = 'hinglish',
        context = {},
        persona = 'study-cloud',
        image,
      } = (req.body || {}) as {
        topic?: string;
        kind?: 'quiz' | 'flashcards';
        language?: 'hinglish' | 'hindi' | 'english';
        context?: { batchName?: string; subjectName?: string; topicName?: string; lectureTitle?: string };
        persona?: string;
        image?: { mimeType: string; data: string };
      };

      if (
        persona !== 'study-cloud' &&
        !isRequestInstituteUnlocked(req).unlocked
      ) {
        return res.status(401).json({
          success: false,
          code: 'INSTITUTE_LOCKED',
          message: 'Institutes locked hain. Access karne ke liye password enter karein.',
        });
      }

      const personaCfg = INSTITUTE_AI_IDENTITIES[persona] || INSTITUTE_AI_IDENTITIES['study-cloud'];
      const personaLabel = personaCfg.label;
      const defaultTopic = personaCfg.defaultTopic;

      const target =
        topic.trim() ||
        context?.lectureTitle ||
        context?.topicName ||
        context?.subjectName ||
        defaultTopic;

      const langNote =
        language === 'hindi'
          ? 'Use Devanagari Hindi with standard scientific formulas and units.'
          : language === 'english'
          ? 'Use crisp academic English.'
          : 'Use clear Hinglish (Roman Hindi + English technical terms).';

      const examStyleLabel = personaCfg.quizStyle;

      const parts: Part[] = [];
      if (image?.mimeType && image?.data) {
        parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
      }

      if (kind === 'flashcards') {
        parts.push({
          text: `Create 6 high-yield active-recall flashcards for "${target}" tailored for ${personaLabel}. ${langNote} Keep fronts concise and backs crystal clear with formulas or rules where applicable.`,
        });
        const response = await generateContentWithFallback({
          contents: [{ role: 'user', parts }],
          preferredModels: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
          timeoutMs: 12000,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                flashcards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      front: { type: Type.STRING },
                      back: { type: Type.STRING },
                      formula: { type: Type.STRING },
                    },
                    required: ['front', 'back'],
                  },
                },
              },
              required: ['flashcards'],
            },
          },
        });
        const parsed = JSON.parse(stripJsonCodeFences(response.text || '{}'));
        const flashcards = Array.isArray(parsed?.flashcards) ? parsed.flashcards : [];
        return res.json({ success: true, kind: 'flashcards', flashcards });
      }

      parts.push({
        text: `Generate 5 ${examStyleLabel} on "${target}". ${langNote} Provide 4 distinct options per question, exact 0-based correctIndex (0..3), topic tag, and a concise 1-sentence solution explanation.`,
      });
      const response = await generateContentWithFallback({
        contents: [{ role: 'user', parts }],
        preferredModels: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        timeoutMs: 12000,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                    topic: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });
      const parsed = JSON.parse(stripJsonCodeFences(response.text || '{}'));
      const questions = Array.isArray(parsed?.questions)
        ? parsed.questions
            .filter((q: any) => Array.isArray(q?.options) && q.options.length >= 2)
            .map((q: any) => ({
              question: String(q.question || ''),
              options: q.options.slice(0, 4).map((o: any) => String(o)),
              correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex ?? 0))),
              explanation: String(q.explanation || ''),
              topic: q.topic ? String(q.topic) : undefined,
            }))
        : [];
      return res.json({ success: true, kind: 'quiz', questions });
    } catch (err: any) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ success: false, message: formatted.message });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { mimeType = 'audio/webm', data } = (req.body || {}) as {
        mimeType?: string;
        data?: string;
      };
      if (!data) {
        return res.status(400).json({ success: false, message: 'No audio recording provided.' });
      }
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data } },
            {
              text: 'Transcribe this student academic doubt accurately in clean Hindi/Hinglish/English text. Preserve scientific terms, numbers, and symbols cleanly without commentary.',
            },
          ],
        },
      });
      const text = response.text?.trim() || '';
      if (!text) {
        return res.status(422).json({ success: false, message: 'Voice clear nahi sunai di. Dobara bolein.' });
      }
      return res.json({ success: true, text });
    } catch (err: any) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ success: false, message: formatted.message });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text = '', language = 'hinglish' } = (req.body || {}) as {
        text?: string;
        language?: 'hinglish' | 'hindi' | 'english';
      };
      const cleaned = String(text)
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/\|[^\n]+\|/g, ' ')
        .replace(/[#*_`>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1400);

      if (!cleaned) {
        return res.status(400).json({ success: false, message: 'Nothing to read aloud.' });
      }

      const ai = getTtsGeminiClient();
      const style =
        language === 'hindi'
          ? 'Clear, friendly Indian teacher explaining a concept in Hindi'
          : 'Clear, encouraging Indian academic mentor explaining concepts step-by-step';

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleaned,
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        return res.status(502).json({ success: false, message: 'Audio synthesis returned empty audio.' });
      }

      return res.json({
        success: true,
        audioBase64,
        mimeType: 'audio/wav',
      });
    } catch (err: any) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({ success: false, message: formatted.message });
    }
  });

  // 9. Register AI Test, Community, Quizzes, Khazana, Pi OTT, and Lecture Download routes
  registerFeatureRoutes(app, {
    getGeminiClient,
    generateContentWithFallback,
    formatGeminiError,
    getCachedBatches: async () => {
      try {
        const cat = await ensureBatchesCatalog();
        return { batches: cat.batches, vidyapeeth: cat.vidyapeeth };
      } catch {
        return {
          batches: cachedBatchesPayload?.data || [],
          vidyapeeth: cachedBatchesPayload?.vidyapeeth_batches || [],
        };
      }
    },
    getUserToken: getRequestUserToken,
    fetchPublicPenPencilRaw,
    fetchVidcloudApiRaw,
    fetchPenPencilWithToken,
    normalizeAttachment,
    normalizeNoteItems,
    PENPENCIL_API_BASE,
    USER_AGENT,
  });

  let activeWsHub: PlatformWsHub | null = null;
  registerPlatformRoutes(
    app,
    {
      broadcastNotification: (notif: any) => {
        activeWsHub?.broadcastNotification(notif);
      },
    },
    {
      getBatchesRaw: () => ensureBatchesCatalog().then((c) => c.rawPayload),
      getBatchInfo: (batchId, userToken) => getBatchInfoInternal(batchId, userToken),
      getTopics: (batchId, subjectId, page, userToken) =>
        getTopicsInternal(batchId, subjectId, page, userToken),
      getContents: (batchId, subjectId, topicId, contentType, page, userToken) =>
        getContentsInternal(batchId, subjectId, topicId, contentType, page, userToken),
    }
  );

  (app as any).__setWsHub = (hub: PlatformWsHub) => {
    activeWsHub = hub;
  };

  // Transparent reverse proxy for Firebase Auth handler (/__/auth/*) & init (/__/firebase/*)
  // Enables custom authDomain (e.g. studycloud.in) to serve Firebase OAuth popups directly.
  app.all(['/__/auth/*', '/__/firebase/*'], async (req, res) => {
    try {
      const targetUrl = `https://metal-cycling-v0z9n.firebaseapp.com${req.originalUrl}`;
      const fwdHeaders: Record<string, string> = {};
      if (req.headers['user-agent']) fwdHeaders['user-agent'] = String(req.headers['user-agent']);
      if (req.headers['accept']) fwdHeaders['accept'] = String(req.headers['accept']);
      if (req.headers['accept-language']) {
        fwdHeaders['accept-language'] = String(req.headers['accept-language']);
      }
      if (req.headers['cookie']) fwdHeaders['cookie'] = String(req.headers['cookie']);
      if (req.headers['content-type']) fwdHeaders['content-type'] = String(req.headers['content-type']);

      const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
      const bodyPayload =
        hasBody && req.body && Object.keys(req.body).length > 0
          ? JSON.stringify(req.body)
          : undefined;

      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers: fwdHeaders,
        body: bodyPayload,
        redirect: 'manual',
      });

      res.status(upstream.status);
      upstream.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (
          lower === 'transfer-encoding' ||
          lower === 'content-encoding' ||
          lower === 'content-length' ||
          lower === 'connection'
        ) {
          return;
        }
        res.setHeader(key, value);
      });

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(502).send('Auth proxy unavailable');
    }
  });

  // Ensure any unmatched /api/* route returns JSON instead of falling through to SPA <!doctype html>
  app.use('/api', (_req, res) => {
    return res.status(404).json({
      success: false,
      message: 'API endpoint not found.',
    });
  });

  return app;
}

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);
  const wsHub = attachPlatformWebSocketServer(httpServer);
  (app as any).__setWsHub?.(wsHub);

  // Vite dev middleware or static dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    // HMR is intentionally disabled in AI Studio; skip @vite/client's WebSocket connect and make HMR send/invoke safe no-ops
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const safeCode = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR disabled: WebSocket connect skipped */'
            )
            .replace(
              'else throw new SendBeforeConnectError("send was called before connect");',
              'else return;'
            )
            .replace(
              'else throw new SendBeforeConnectError("invoke was called before connect");',
              'else return;'
            );
          res.type('application/javascript').send(safeCode);
          return;
        }
      } catch {
        // fallback to default middleware
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '7d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VidCloud App Server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
