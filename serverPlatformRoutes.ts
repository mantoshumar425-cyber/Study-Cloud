import express from 'express';
import crypto from 'crypto';
import http from 'http';
import fs from 'fs';
import path from 'path';
import Stripe from 'stripe';
import { WebSocketServer, WebSocket } from 'ws';
import { readVaultJson, writeVaultJson } from './serverVault.ts';
import { registerInstituteRoutes } from './serverInstituteRoutes.ts';
import { requireInstituteUnlock, signInstituteProxyUrl } from './serverInstituteAuth.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'mantoshumar425@gmail.com';

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return String(parsed?.projectId || 'metal-cycling-v0z9n');
  } catch {
    return 'metal-cycling-v0z9n';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

// Cached Google public X.509 certificates for verifying Firebase Auth ID tokens without Admin IAM
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase token signing certificates');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = { certs, expiresAt: Date.now() + Math.min(ttlMs, 6 * 3600 * 1000) };
  return certs;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  try {
    const parts = String(token || '').trim().split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
    const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));
    if (header?.alg !== 'RS256' || !header?.kid) return null;

    const certs = await getGooglePublicCerts();
    const certPem = certs[String(header.kid)];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    const validSig = verifier.verify(certPem, decodeBase64Url(sigB64));
    if (!validSig) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || !payload.sub) return null;

    return {
      uid: payload.sub,
      email: String(payload.email || ''),
      emailVerified: payload.email_verified === true,
      name: String(payload.name || payload.email?.split('@')[0] || 'Student'),
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function isVerifiedAdmin(user: VerifiedFirebaseUser | null): boolean {
  if (!user || !user.emailVerified) return false;
  if (user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return true;
  const adminUids = readVaultJson<string[]>('platform_admin_uids_v1')?.data || [];
  return adminUids.includes(user.uid);
}

// Vault storage keys
const COURSES_KEY = 'platform_courses_v1';
const ENROLLMENTS_KEY = 'platform_enrollments_v1';
const LIVE_CLASSES_KEY = 'platform_live_classes_v1';
const LIVE_MESSAGES_KEY = 'platform_live_messages_v1';
const LIVE_ATTENDANCE_KEY = 'platform_live_attendance_v1';
const DPPS_KEY = 'platform_dpps_v1';
const DPP_SUBMISSIONS_KEY = 'platform_dpp_submissions_v1';
const TESTS_KEY = 'platform_test_series_v1';
const TEST_ATTEMPTS_KEY = 'platform_test_attempts_v1';
const DOUBTS_KEY = 'platform_doubts_v1';
const BOOKMARKS_KEY = 'platform_bookmarks_v1';
const ORDERS_KEY = 'platform_orders_v1';
const COUPONS_KEY = 'platform_coupons_v1';
const NOTIFICATIONS_KEY = 'platform_notifications_v1';
const AD_CONFIG_KEY = 'platform_ad_config_v1';
const AD_STATS_KEY = 'platform_ad_stats_v1';
const INFINITY_UNLOCKS_KEY = 'platform_infinity_unlocks_v1';
const KEY_SIGNING_SECRET_KEY = 'platform_key_secret_v1';

type AdProviderType = 'smartlink' | 'adsense' | 'custom_banner';

interface PlatformAdConfig {
  enabled: boolean;
  provider: AdProviderType;
  sponsorTitle: string;
  sponsorSubtitle: string;
  adClickUrl: string;
  bannerImageUrl: string;
  adsenseClientId: string;
  adsenseSlotId: string;
  countdownSeconds: number;
  unlockHours: number;
  shortenerEnabled: boolean;
  shortenerUrl: string;
  shortenerApiUrl: string;
  customAccessKey: string;
  updatedAt: number;
}

interface PlatformAdStats {
  totalAdStarts: number;
  totalInfinityUnlocks: number;
  totalKeyUnlocks: number;
  lastAdStartAt: number;
  lastUnlockedAt: number;
}

function sanitizeSafeHttpUrl(raw: unknown): string {
  const s = String(raw || '').trim().slice(0, 1024);
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return '';
}

function getKeySigningSecret(): string {
  const stored = readVaultJson<{ secret?: string }>(KEY_SIGNING_SECRET_KEY)?.data?.secret;
  if (stored && stored.length >= 16) return stored;
  const generated = crypto.randomBytes(32).toString('hex');
  writeVaultJson(KEY_SIGNING_SECRET_KEY, { secret: generated });
  return generated;
}

function buildSignedAccessKey(dayOffset = 0): { key: string; dayBucket: number } {
  const dayBucket = Math.floor(Date.now() / (24 * 3600 * 1000)) + dayOffset;
  const nonce = crypto.randomBytes(4).toString('hex').toUpperCase();
  const sig = crypto
    .createHmac('sha256', getKeySigningSecret())
    .update(`sc_inf:${dayBucket}:${nonce}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
  return { key: `SC-${dayBucket}-${nonce}-${sig}`, dayBucket };
}

function verifySignedAccessKey(rawKey: string): boolean {
  const cleaned = String(rawKey || '').trim().toUpperCase();
  const match = cleaned.match(/^SC-(\d+)-([A-F0-9]{8})-([A-F0-9]{10})$/);
  if (!match) return false;
  const bucket = Number(match[1]);
  const nonce = match[2];
  const providedSig = match[3];
  const currentBucket = Math.floor(Date.now() / (24 * 3600 * 1000));
  if (bucket < currentBucket - 1 || bucket > currentBucket + 1) return false;
  const expectedSig = crypto
    .createHmac('sha256', getKeySigningSecret())
    .update(`sc_inf:${bucket}:${nonce}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
  try {
    return crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig));
  } catch {
    return false;
  }
}

function getAdConfig(): PlatformAdConfig {
  const stored = readVaultJson<Partial<PlatformAdConfig>>(AD_CONFIG_KEY)?.data || {};
  const provider: AdProviderType =
    stored.provider === 'adsense' || stored.provider === 'custom_banner'
      ? stored.provider
      : 'smartlink';
  return {
    enabled: stored.enabled !== false,
    provider,
    sponsorTitle: String(stored.sponsorTitle || 'Study Cloud Sponsor Ad · Free 24h Infinity Pro').slice(0, 140),
    sponsorSubtitle: String(
      stored.sponsorSubtitle ||
        'Watch a short sponsor ad or verify a free access key to unlock Khazana, Complimentary Batches & Test Pass for 24 hours.'
    ).slice(0, 280),
    adClickUrl: sanitizeSafeHttpUrl(stored.adClickUrl),
    bannerImageUrl: sanitizeSafeHttpUrl(stored.bannerImageUrl),
    adsenseClientId: /^ca-pub-\d{10,20}$/.test(String(stored.adsenseClientId || '').trim())
      ? String(stored.adsenseClientId).trim()
      : '',
    adsenseSlotId: /^\d{5,20}$/.test(String(stored.adsenseSlotId || '').trim())
      ? String(stored.adsenseSlotId).trim()
      : '',
    countdownSeconds: Math.min(45, Math.max(5, Number(stored.countdownSeconds || 10))),
    unlockHours: Math.min(168, Math.max(1, Number(stored.unlockHours || 24))),
    shortenerEnabled: stored.shortenerEnabled !== false,
    shortenerUrl: sanitizeSafeHttpUrl(stored.shortenerUrl),
    shortenerApiUrl: sanitizeSafeHttpUrl(stored.shortenerApiUrl),
    customAccessKey: String(stored.customAccessKey || '').trim().slice(0, 64),
    updatedAt: Number(stored.updatedAt || Date.now()),
  };
}

function sanitizePublicAdConfig(cfg: PlatformAdConfig) {
  return {
    enabled: cfg.enabled,
    provider: cfg.provider,
    sponsorTitle: cfg.sponsorTitle,
    sponsorSubtitle: cfg.sponsorSubtitle,
    adClickUrl: cfg.adClickUrl,
    bannerImageUrl: cfg.bannerImageUrl,
    adsenseClientId: cfg.adsenseClientId,
    adsenseSlotId: cfg.adsenseSlotId,
    countdownSeconds: cfg.countdownSeconds,
    unlockHours: cfg.unlockHours,
    shortenerEnabled: cfg.shortenerEnabled,
    shortenerUrl: cfg.shortenerUrl,
    hasShortenerApi: Boolean(cfg.shortenerApiUrl),
    updatedAt: cfg.updatedAt,
  };
}

function getAdStats(): PlatformAdStats {
  const stored = readVaultJson<Partial<PlatformAdStats>>(AD_STATS_KEY)?.data || {};
  return {
    totalAdStarts: Math.max(0, Number(stored.totalAdStarts || 0)),
    totalInfinityUnlocks: Math.max(0, Number(stored.totalInfinityUnlocks || 0)),
    totalKeyUnlocks: Math.max(0, Number(stored.totalKeyUnlocks || 0)),
    lastAdStartAt: Number(stored.lastAdStartAt || 0),
    lastUnlockedAt: Number(stored.lastUnlockedAt || 0),
  };
}

let cachedBooksList: Array<{ id: string; bookName: string; size: string; botLink: string }> | null =
  null;
let cachedBooksAt = 0;
const BOOKS_CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchStudyBooksCatalog(): Promise<
  Array<{ id: string; bookName: string; size: string; botLink: string }>
> {
  if (cachedBooksList && Date.now() - cachedBooksAt < BOOKS_CACHE_TTL_MS) {
    return cachedBooksList;
  }
  try {
    const res = await fetch(`https://books.studybeepro.site/api.php?nocache=${Date.now()}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 StudyCloud/2.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as any;
    const raw = Array.isArray(json?.data) ? json.data : [];
    const normalized = raw
      .map((item: any, idx: number) => {
        const botLink = sanitizeSafeHttpUrl(item?.bot_link);
        const bookName = String(item?.book_name || '').trim();
        if (!botLink || !bookName) return null;
        return {
          id: String(item?.message_id || idx + 1),
          bookName,
          size: String(item?.size || 'PDF').trim(),
          botLink,
        };
      })
      .filter(Boolean) as Array<{ id: string; bookName: string; size: string; botLink: string }>;
    if (normalized.length > 0) {
      cachedBooksList = normalized;
      cachedBooksAt = Date.now();
      return normalized;
    }
  } catch {
    // fall through to cached or curated defaults
  }
  if (cachedBooksList) return cachedBooksList;
  return [
    {
      id: '3',
      bookName: 'Tricks of Chemistry — Formula & Reaction Compendium',
      size: '0.26 MB',
      botLink: 'https://t.me/Bookstorebee_bot?start=book_3',
    },
    {
      id: '4',
      bookName: 'Tricks of Chemistry MCQs Practice Set',
      size: '0.38 MB',
      botLink: 'https://t.me/Bookstorebee_bot?start=book_4',
    },
    {
      id: '5',
      bookName: 'Class 10 Endgame Complete Question Bank',
      size: '94.6 MB',
      botLink: 'https://t.me/Bookstorebee_bot?start=book_5',
    },
    {
      id: '7',
      bookName: 'Class 10 English Mock Exam & Grammar Pack',
      size: '0.34 MB',
      botLink: 'https://t.me/Bookstorebee_bot?start=book_7',
    },
  ];
}

const NEXT_TOPPERS_BASE = 'https://nt.studybeepro.site';
const NT_BATCHES_FRESH_MS = 20 * 60 * 1000;
const NT_BATCHES_STALE_MS = 12 * 60 * 60 * 1000;
const NT_OVERVIEW_FRESH_MS = 30 * 60 * 1000;
const NT_OVERVIEW_STALE_MS = 12 * 60 * 60 * 1000;
const NT_CONTENT_FRESH_MS = 12 * 60 * 1000;
const NT_CONTENT_STALE_MS = 6 * 60 * 60 * 1000;
const NT_RESOLVE_STATIC_FRESH_MS = 6 * 60 * 60 * 1000;
const NT_RESOLVE_SIGNED_FRESH_MS = 75 * 1000;

type NtBatchEntry = {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
};

let cachedNtBatches: NtBatchEntry[] | null = null;
let cachedNtBatchesAt = 0;
let ntBatchesInFlight: Promise<NtBatchEntry[]> | null = null;
const ntGenericCache = new Map<string, { data: any; savedAt: number }>();
const ntInFlight = new Map<string, Promise<any>>();

function inferNtCategory(title: string): string {
  const t = title.toLowerCase();
  if (t.includes('10th') || t.includes('class 10') || /\b10\b/.test(t)) return 'Class 10';
  if (t.includes('9th') || t.includes('class 9') || /\b9\b/.test(t)) return 'Class 9';
  if (t.includes('11th') || t.includes('class 11') || /\b11\b/.test(t)) return 'Class 11';
  if (t.includes('12th') || t.includes('class 12') || /\b12\b/.test(t)) return 'Class 12';
  if (t.includes('science') || t.includes('pcm') || t.includes('pcb')) return 'Science';
  if (t.includes('commerce')) return 'Commerce';
  if (t.includes('humanities')) return 'Humanities';
  if (t.includes('olymp') || t.includes('cuet')) return 'Competitive';
  return 'Boards & Foundation';
}

function extractNtYoutubeEmbed(rawUrl: string): { embedUrl: string; watchUrl: string } | null {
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
      if (u.pathname.startsWith('/watch')) {
        vid = u.searchParams.get('v') || '';
      } else if (u.pathname.startsWith('/embed/') || u.pathname.startsWith('/live/')) {
        vid = u.pathname.split('/')[2] || '';
      } else if (u.pathname.startsWith('/shorts/')) {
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

async function fetchNtJsonWithRetry(url: string, headers: Record<string, string>, timeoutMs = 7500): Promise<any> {
  let lastErr: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          throw lastErr;
        }
        continue;
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Next Toppers upstream failed');
}

function refreshNtBatchesFromUpstream(): Promise<NtBatchEntry[]> {
  if (ntBatchesInFlight) return ntBatchesInFlight;
  ntBatchesInFlight = (async () => {
    try {
      const json = await fetchNtJsonWithRetry(
        `${NEXT_TOPPERS_BASE}/batches.json`,
        { 'User-Agent': 'Mozilla/5.0 StudyCloud/2.0', Accept: 'application/json' },
        8000
      );
      const rawList = [
        ...(Array.isArray(json?.new) ? json.new : []),
        ...(Array.isArray(json?.old) ? json.old : []),
        ...(Array.isArray(json) ? json : []),
      ];
      const seen = new Set<string>();
      const normalized: NtBatchEntry[] = [];
      for (const item of rawList) {
        const id = String(item?.id || '').trim();
        const title = String(item?.title || '').trim();
        if (!id || !/^\d{1,10}$/.test(id) || !title || seen.has(id)) continue;
        seen.add(id);
        const rawPrice = Number(item?.offer_price ?? item?.selling_price ?? item?.price ?? 0);
        const rawMrp = Number(item?.mrp ?? item?.actual_price ?? item?.original_price ?? 0);
        const validity = String(item?.validity || item?.expire_date || item?.end_date || '').trim();
        const discountPercent =
          rawMrp > 0 && rawPrice >= 0 && rawMrp > rawPrice
            ? Math.round(((rawMrp - rawPrice) / rawMrp) * 10000) / 100
            : Number(item?.discount || 0) || undefined;
        normalized.push({
          id,
          title,
          thumbnail: sanitizeSafeHttpUrl(item?.thumbnail),
          category: inferNtCategory(title),
          ...(validity ? { validity } : {}),
          ...(Number.isFinite(rawPrice) && rawPrice > 0 ? { price: rawPrice } : {}),
          ...(Number.isFinite(rawMrp) && rawMrp > 0 ? { mrp: rawMrp } : {}),
          ...(discountPercent ? { discountPercent } : {}),
        });
      }
      if (normalized.length > 0) {
        cachedNtBatches = normalized;
        cachedNtBatchesAt = Date.now();
        writeVaultJson('nt:batches', normalized);
        return normalized;
      }
    } catch {
      // fallback to cache/vault below
    }
    return cachedNtBatches || readVaultJson<NtBatchEntry[]>('nt:batches')?.data || [];
  })().finally(() => {
    ntBatchesInFlight = null;
  });
  return ntBatchesInFlight;
}

async function fetchNtBatchesCatalog(): Promise<NtBatchEntry[]> {
  if (!cachedNtBatches) {
    const vaulted = readVaultJson<NtBatchEntry[]>('nt:batches', NT_BATCHES_STALE_MS);
    if (vaulted?.data?.length) {
      cachedNtBatches = vaulted.data;
      cachedNtBatchesAt = vaulted.savedAt;
    }
  }
  if (cachedNtBatches && cachedNtBatches.length > 0) {
    if (Date.now() - cachedNtBatchesAt >= NT_BATCHES_FRESH_MS) {
      void refreshNtBatchesFromUpstream();
    }
    return cachedNtBatches;
  }
  return refreshNtBatchesFromUpstream();
}

function getSeedCourses() {
  const now = Date.now();
  return [
    {
      courseId: 'sc-class9-neev-cbse',
      title: 'Neev Class 9 CBSE Foundation',
      category: 'CBSE Boards',
      classLevel: 'Class 9',
      price: 0,
      currency: 'INR',
      isFree: true,
      published: true,
      syllabus: 'Complete NCERT Science (Motion, Gravitation, Atoms, Tissues), Mathematics (Number Systems, Polynomials, Geometry), SST & English.',
      timetable: 'Mon–Sat · 4:30 PM Physics/Science · 6:00 PM Mathematics',
      facultyName: 'Alakh Sir Faculty Team · Study Cloud Educators',
      thumbnail: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/0d87949f-d1f8-4483-bcf2-80730b8f5369.png',
      createdAt: now,
      updatedAt: now,
    },
    {
      courseId: 'sc-class10-udaan-cbse',
      title: 'Udaan Class 10 CBSE Board Mastery',
      category: 'CBSE Boards',
      classLevel: 'Class 10',
      price: 999,
      currency: 'INR',
      isFree: false,
      published: true,
      syllabus: 'Board + NTSE coverage: Chemical Reactions, Electricity, Light, Life Processes, Trigonometry, Quadratic Equations & PYQ Series.',
      timetable: 'Mon–Sat · 5:00 PM Science · 6:45 PM Maths · Sunday Weekly Board Test',
      facultyName: 'Rakshak Sir · Sanya Ma’am · Ritik Sir',
      thumbnail: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/414feae9-dd97-409e-b3eb-d4f87c358a74.png',
      createdAt: now,
      updatedAt: now,
    },
    {
      courseId: 'sc-class11-arjuna-jee',
      title: 'Arjuna Class 11 IIT-JEE + CBSE',
      category: 'IIT-JEE',
      classLevel: 'Class 11',
      price: 2499,
      currency: 'INR',
      isFree: false,
      published: true,
      syllabus: 'Full Class 11 JEE Main & Advanced: Mechanics, Thermodynamics, GOC, Atomic Structure, Conic Sections & Sequences.',
      timetable: 'Mon–Sat · 4:00 PM Physics · 5:45 PM Chemistry · 7:30 PM Maths',
      facultyName: 'Rajwant Sir · Pankaj Sir · Sachin Sir',
      thumbnail: 'https://d2bps9p1kiy4ka.cloudfront.net/5eb393ee95fab7468a79d189/61e8fafe-0891-4741-a76d-b3f7dedae5b7.png',
      createdAt: now,
      updatedAt: now,
    },
    {
      courseId: 'sc-class12-lakshya-neet',
      title: 'Lakshya Class 12 NEET + Boards',
      category: 'NEET',
      classLevel: 'Class 12',
      price: 2999,
      currency: 'INR',
      isFree: false,
      published: true,
      syllabus: 'NCERT Line-by-Line Class 12 Electrostatics, Current Electricity, Organic Chemistry, Genetics, Biotechnology & Ecology.',
      timetable: 'Mon–Sat · 4:00 PM Physics · 5:45 PM Chemistry · 7:30 PM Biology',
      facultyName: 'MR Sir · Amit Mahajan Sir · Samapti Ma’am',
      thumbnail: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/aedad935-8809-413b-9bd7-365bea3352cc.png',
      createdAt: now,
      updatedAt: now,
    },
    {
      courseId: 'sc-class12-lakshya-jee-free',
      title: 'Lakshya Class 12 Board Revision (Free)',
      category: 'CBSE Boards',
      classLevel: 'Class 12',
      price: 0,
      currency: 'INR',
      isFree: true,
      published: true,
      syllabus: 'Free One-Shot Board & CUET Sprint covering Electrostatics, Optics, Calculus, Matrices & Solutions.',
      timetable: 'Tue / Thu / Sat · 6:00 PM Live Revision',
      facultyName: 'Study Cloud Core Faculty',
      thumbnail: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de06beef-a1fb-4056-9323-edd3cf10c518.png',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function getCourses() {
  const existing = readVaultJson<any[]>(COURSES_KEY)?.data;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seed = getSeedCourses();
  writeVaultJson(COURSES_KEY, seed);
  return seed;
}

function getCoupons() {
  const existing = readVaultJson<any[]>(COUPONS_KEY)?.data;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seed = [
    { code: 'STUDY10', discountPercent: 10, maxDiscount: 500, active: true },
    { code: 'SCHOLAR20', discountPercent: 20, maxDiscount: 1000, active: true },
  ];
  writeVaultJson(COUPONS_KEY, seed);
  return seed;
}

function getSeedLiveClasses() {
  const now = Date.now();
  return [
    {
      classId: 'live-phy-electrostatics',
      title: 'Electrostatics & Gauss Law — Live Problem Solving',
      subject: 'Physics',
      teacherName: 'Rajwant Sir',
      teacherImage: 'https://d2bps9p1kiy4ka.cloudfront.net/5eb393ee95fab7468a79d189/61e8fafe-0891-4741-a76d-b3f7dedae5b7.png',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      scheduledAt: new Date(now).toISOString(),
      endTime: new Date(now + 90 * 60 * 1000).toISOString(),
      status: 'live',
      published: true,
      createdAt: now,
    },
    {
      classId: 'live-chem-goc',
      title: 'General Organic Chemistry — Stability & Resonance',
      subject: 'Chemistry',
      teacherName: 'Pankaj Sir',
      teacherImage: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/aedad935-8809-413b-9bd7-365bea3352cc.png',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      scheduledAt: new Date(now + 2 * 3600 * 1000).toISOString(),
      endTime: new Date(now + 3.5 * 3600 * 1000).toISOString(),
      status: 'scheduled',
      published: true,
      createdAt: now,
    },
    {
      classId: 'live-math-calculus',
      title: 'Calculus — Limits, Continuity & Differentiability',
      subject: 'Mathematics',
      teacherName: 'Sachin Sir',
      teacherImage: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de06beef-a1fb-4056-9323-edd3cf10c518.png',
      streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      scheduledAt: new Date(now + 5 * 3600 * 1000).toISOString(),
      endTime: new Date(now + 6.5 * 3600 * 1000).toISOString(),
      status: 'scheduled',
      published: true,
      createdAt: now,
    },
  ];
}

function getLiveClasses() {
  const existing = readVaultJson<any[]>(LIVE_CLASSES_KEY)?.data;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seed = getSeedLiveClasses();
  writeVaultJson(LIVE_CLASSES_KEY, seed);
  return seed;
}

function getSeedDpps() {
  const now = Date.now();
  return [
    {
      dppId: 'dpp-phy-kinematics-01',
      title: 'DPP 01 · Kinematics & Projectile Motion',
      subject: 'Physics',
      chapter: 'Motion in a Plane',
      classLevel: 'Class 11',
      published: true,
      createdAt: now,
      questions: [
        {
          id: 'q1',
          kind: 'mcq',
          prompt: 'A ball is projected with speed 20 m/s at 45° above horizontal (g = 10 m/s²). What is its horizontal range?',
          options: ['40 m', '20 m', '80 m', '10 m'],
          correctIndex: 0,
          explanation: 'R = u² sin(2θ) / g = (400 × sin 90°) / 10 = 40 m.',
        },
        {
          id: 'q2',
          kind: 'mcq',
          prompt: 'At the highest point of a projectile path, what is the angle between velocity and acceleration?',
          options: ['0°', '45°', '90°', '180°'],
          correctIndex: 2,
          explanation: 'Velocity is purely horizontal while acceleration (gravity) is vertically downward, making 90°.',
        },
        {
          id: 'q3',
          kind: 'mcq',
          prompt: 'If time of flight of a projectile is 4 s (g = 10 m/s²), find maximum height reached.',
          options: ['10 m', '20 m', '40 m', '80 m'],
          correctIndex: 1,
          explanation: 'H = gT² / 8 = 10 × 16 / 8 = 20 m.',
        },
        {
          id: 'q4',
          kind: 'subjective',
          prompt: 'Derive the equation of trajectory y = x tanθ - gx²/(2u² cos²θ) and state the condition for maximum range on horizontal ground.',
          explanation: 'Eliminate t = x/(u cosθ) in y = (u sinθ)t - ½gt². Maximum range occurs when sin(2θ) = 1 => θ = 45°.',
        },
      ],
    },
    {
      dppId: 'dpp-chem-solutions-01',
      title: 'DPP 02 · Solutions & Colligative Properties',
      subject: 'Chemistry',
      chapter: 'Solutions (Class 12)',
      classLevel: 'Class 12',
      published: true,
      createdAt: now,
      questions: [
        {
          id: 'q1',
          kind: 'mcq',
          prompt: 'Which colligative property is most suitable for determining molar mass of polymers and proteins?',
          options: ['Elevation in boiling point', 'Depression in freezing point', 'Osmotic pressure', 'Relative lowering of vapour pressure'],
          correctIndex: 2,
          explanation: 'Osmotic pressure has measurable magnitude even at very dilute concentrations near room temperature.',
        },
        {
          id: 'q2',
          kind: 'mcq',
          prompt: 'For 0.1 M K2SO4 (100% dissociated), what is the van’t Hoff factor i?',
          options: ['1', '2', '3', '4'],
          correctIndex: 2,
          explanation: 'K2SO4 dissociates into 2 K+ and 1 SO4²⁻ ions, giving 3 ions per formula unit (i = 3).',
        },
        {
          id: 'q3',
          kind: 'subjective',
          prompt: 'Explain positive and negative deviations from Raoult’s law with one liquid pair example each.',
          explanation: 'Positive deviation: A-B interactions < A-A/B-B (e.g. Ethanol + Acetone). Negative deviation: A-B > A-A/B-B (e.g. Chloroform + Acetone).',
        },
      ],
    },
    {
      dppId: 'dpp-bio-genetics-01',
      title: 'DPP 03 · Molecular Basis of Inheritance',
      subject: 'Biology',
      chapter: 'Genetics (NEET / Class 12)',
      classLevel: 'Class 12',
      published: true,
      createdAt: now,
      questions: [
        {
          id: 'q1',
          kind: 'mcq',
          prompt: 'In the lac operon, which molecule acts as the inducer by binding to the repressor protein?',
          options: ['Glucose', 'Allolactose / Lactose', 'Galactose', 'Tryptophan'],
          correctIndex: 1,
          explanation: 'Lactose (specifically allolactose) binds to the lac repressor and inactivates it, allowing transcription.',
        },
        {
          id: 'q2',
          kind: 'mcq',
          prompt: 'Which enzyme synthesizes the lagging strand Okazaki fragments during DNA replication?',
          options: ['DNA Polymerase III', 'RNA Primase only', 'Topoisomerase', 'Telomerase'],
          correctIndex: 0,
          explanation: 'DNA Polymerase III extends RNA primers in the 5′→3′ direction on both leading and lagging strands.',
        },
        {
          id: 'q3',
          kind: 'subjective',
          prompt: 'Describe Meselson and Stahl’s experiment proving semiconservative DNA replication.',
          explanation: 'Used heavy 15N and light 14N isotopes in E. coli with CsCl density gradient centrifugation showing hybrid intermediate band after generation I.',
        },
      ],
    },
  ];
}

function getDpps() {
  const existing = readVaultJson<any[]>(DPPS_KEY)?.data;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seed = getSeedDpps();
  writeVaultJson(DPPS_KEY, seed);
  return seed;
}

function getSeedTestSeries() {
  const now = Date.now();
  return [
    {
      testId: 'test-chapter-electrostatics',
      title: 'Chapter Test · Electrostatics & Capacitance',
      seriesType: 'chapter',
      subject: 'Physics',
      durationMinutes: 15,
      totalMarks: 20,
      published: true,
      createdAt: now,
      questions: [
        {
          question: 'Capacitance of a parallel plate capacitor increases when:',
          options: ['Plate area decreases', 'Plate separation increases', 'Dielectric slab is inserted between plates', 'Charge is doubled'],
          correctIndex: 2,
          explanation: 'C = k ε₀ A / d. Inserting a dielectric with k > 1 increases capacitance k times.',
        },
        {
          question: 'Electric field inside a uniformly charged spherical shell is:',
          options: ['Zero everywhere inside', 'Proportional to 1/r²', 'Proportional to r', 'Infinite at center'],
          correctIndex: 0,
          explanation: 'By Gauss’s Law, enclosed charge inside the hollow shell is zero, so E = 0.',
        },
        {
          question: 'Energy stored in a 10 µF capacitor charged to 100 V is:',
          options: ['0.05 J', '0.5 J', '5 J', '50 mJ (wait: 0.05 J = 50 mJ -> select 0.05 J)'],
          correctIndex: 0,
          explanation: 'U = ½ C V² = 0.5 × 10×10⁻⁶ × 10000 = 0.05 J.',
        },
        {
          question: 'Equipotential surfaces and electric field lines are always:',
          options: ['Parallel', 'Perpendicular', 'At 45°', 'Coplanar'],
          correctIndex: 1,
          explanation: 'Work done moving along an equipotential is zero, so E · dl = 0 => E ⟂ surface.',
        },
        {
          question: 'SI unit of electric dipole moment is:',
          options: ['C / m', 'C · m', 'N / C', 'V · m'],
          correctIndex: 1,
          explanation: 'p = q × 2a has SI unit Coulomb-meter (C·m).',
        },
      ],
    },
    {
      testId: 'test-weekly-pcm-01',
      title: 'Weekly Test · Class 11/12 JEE Sprint',
      seriesType: 'weekly',
      subject: 'PCM Combined',
      durationMinutes: 20,
      totalMarks: 20,
      published: true,
      createdAt: now,
      questions: [
        {
          question: 'The value of lim(x→0) (sin 3x) / x is:',
          options: ['1', '3', '1/3', '0'],
          correctIndex: 1,
          explanation: 'lim(x→0) 3 × (sin 3x)/(3x) = 3 × 1 = 3.',
        },
        {
          question: 'Which hybridization does SF6 exhibit?',
          options: ['sp3d', 'sp3d2', 'dsp2', 'sp3'],
          correctIndex: 1,
          explanation: 'SF6 has 6 bond pairs and 0 lone pairs => steric number 6 => sp3d2 octahedral geometry.',
        },
        {
          question: 'Escape velocity from Earth’s surface is approximately:',
          options: ['7.9 km/s', '11.2 km/s', '9.8 km/s', '15.0 km/s'],
          correctIndex: 1,
          explanation: 'v_e = √(2gR) ≈ 11.2 km/s.',
        },
        {
          question: 'Derivative of ln(sin x) with respect to x is:',
          options: ['tan x', 'cot x', 'sec x', 'cosec x'],
          correctIndex: 1,
          explanation: 'd/dx[ln(sin x)] = cos x / sin x = cot x.',
        },
        {
          question: 'First law of thermodynamics is a statement of conservation of:',
          options: ['Momentum', 'Energy', 'Entropy', 'Mass'],
          correctIndex: 1,
          explanation: 'ΔQ = ΔU + ΔW expresses conservation of energy.',
        },
      ],
    },
    {
      testId: 'test-monthly-neet-01',
      title: 'Monthly Mega Test · NEET NCERT Mock',
      seriesType: 'monthly',
      subject: 'PCB Combined',
      durationMinutes: 25,
      totalMarks: 20,
      published: true,
      createdAt: now,
      questions: [
        {
          question: 'Powerhouse of the eukaryotic cell responsible for ATP synthesis is:',
          options: ['Golgi apparatus', 'Mitochondria', 'Lysosome', 'Peroxisome'],
          correctIndex: 1,
          explanation: 'Mitochondria generate ATP via oxidative phosphorylation.',
        },
        {
          question: 'pH of a neutral aqueous solution at 25°C is:',
          options: ['0', '7', '14', '1'],
          correctIndex: 1,
          explanation: 'At 25°C, Kw = 10⁻¹⁴, so [H+] = 10⁻⁷ M and pH = 7.',
        },
        {
          question: 'Normal resting heart rate of a healthy adult human is roughly:',
          options: ['72 beats/min', '40 beats/min', '120 beats/min', '150 beats/min'],
          correctIndex: 0,
          explanation: 'Standard cardiac cycle lasts 0.8 s giving ~72 beats per minute.',
        },
        {
          question: 'SI unit of magnetic flux is:',
          options: ['Tesla', 'Weber', 'Henry', 'Gauss'],
          correctIndex: 1,
          explanation: 'Magnetic flux Φ = B·A has SI unit Weber (Wb).',
        },
        {
          question: 'Vitamin C deficiency causes:',
          options: ['Rickets', 'Scurvy', 'Beriberi', 'Goitre'],
          correctIndex: 1,
          explanation: 'Ascorbic acid (Vitamin C) deficiency leads to Scurvy.',
        },
      ],
    },
    {
      testId: 'test-full-syllabus-boards',
      title: 'Full Syllabus Mock · Class 10/12 Boards',
      seriesType: 'full',
      subject: 'Full Syllabus',
      durationMinutes: 30,
      totalMarks: 20,
      published: true,
      createdAt: now,
      questions: [
        {
          question: 'Focal length of a plane mirror is:',
          options: ['Zero', 'Infinity', '25 cm', '-1'],
          correctIndex: 1,
          explanation: 'A plane mirror has infinite radius of curvature, so f = R/2 = ∞.',
        },
        {
          question: 'Ohm’s law states V = I × R provided:',
          options: ['Temperature remains constant', 'Current is zero', 'Resistance increases', 'AC is applied'],
          correctIndex: 0,
          explanation: 'V ∝ I holds when physical conditions like temperature remain constant.',
        },
        {
          question: 'Which gas turns lime water milky?',
          options: ['O2', 'CO2', 'N2', 'H2'],
          correctIndex: 1,
          explanation: 'CO2 reacts with Ca(OH)2 forming insoluble white CaCO3 precipitate.',
        },
        {
          question: 'Sum of first n natural numbers is:',
          options: ['n(n+1)/2', 'n²', 'n(n-1)/2', '2n+1'],
          correctIndex: 0,
          explanation: 'Arithmetic series 1 + 2 + ... + n = n(n+1)/2.',
        },
        {
          question: 'Universal donor human blood group (RBCs without A/B antigens) is:',
          options: ['AB+', 'O−', 'A+', 'B−'],
          correctIndex: 1,
          explanation: 'O negative red blood cells lack A, B, and Rh antigens.',
        },
      ],
    },
  ];
}

function getTestSeries() {
  const existing = readVaultJson<any[]>(TESTS_KEY)?.data;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seed = getSeedTestSeries();
  writeVaultJson(TESTS_KEY, seed);
  return seed;
}

function getSeedNotifications() {
  const now = Date.now();
  return [
    {
      notificationId: 'notif-welcome-live',
      title: 'Live Classroom Active — Electrostatics Sprint',
      body: 'Join the live interactive classroom with real-time chat, Q&A, and attendance tracking.',
      type: 'live',
      active: true,
      createdAt: now,
    },
    {
      notificationId: 'notif-weekly-test',
      title: 'Weekly & Full-Syllabus Test Series Open',
      body: 'Attempt Chapter, Weekly, Monthly, or Full-Syllabus tests to generate your real All-India Rank & Percentile.',
      type: 'test',
      active: true,
      createdAt: now - 3600 * 1000,
    },
    {
      notificationId: 'notif-dpp-daily',
      title: 'New Daily Practice Problems (DPPs) Added',
      body: 'Solve Physics, Chemistry & Biology DPPs with step-by-step solutions and earn daily streak XP.',
      type: 'notes',
      active: true,
      createdAt: now - 7200 * 1000,
    },
  ];
}

function getNotifications() {
  const existing = readVaultJson<any[]>(NOTIFICATIONS_KEY)?.data;
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const seed = getSeedNotifications();
  writeVaultJson(NOTIFICATIONS_KEY, seed);
  return seed;
}

export interface PlatformWsHub {
  broadcastNotification: (notif: any) => void;
}

export function attachPlatformWebSocketServer(httpServer: http.Server): PlatformWsHub {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, Set<WebSocket>>();
  const roomRoster = new Map<string, Map<string, { uid: string; name: string; joinedAt: number }>>();
  const clientMeta = new WeakMap<WebSocket, { classId?: string; uid?: string; name?: string }>();

  httpServer.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {
      // ignore abrupt client socket resets
    });
    try {
      const reqUrl = new URL(request.url || '/', 'http://localhost');
      if (reqUrl.pathname === '/ws/classroom') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      try {
        socket.destroy();
      } catch {
        // ignore
      }
    }
  });

  const broadcastToRoom = (classId: string, payload: any) => {
    const set = rooms.get(classId);
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const client of set) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  const broadcastPresence = (classId: string) => {
    const rosterMap = roomRoster.get(classId);
    const attendees = rosterMap ? Array.from(rosterMap.values()) : [];
    broadcastToRoom(classId, { type: 'presence', classId, attendees, count: attendees.length });
  };

  wss.on('connection', (ws) => {
    ws.on('message', async (rawBuf) => {
      try {
        const msg = JSON.parse(rawBuf.toString('utf8'));
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'join') {
          const classId = String(msg.classId || 'global').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
          let uid = String(msg.uid || '').slice(0, 128);
          let name = String(msg.name || 'Student').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Student';
          if (msg.token) {
            const verified = await verifyFirebaseIdToken(String(msg.token));
            if (verified) {
              uid = verified.uid;
              if (!msg.name && verified.name) name = verified.name.slice(0, 60);
            }
          }
          if (!uid) uid = `guest_${crypto.randomBytes(4).toString('hex')}`;

          const prev = clientMeta.get(ws);
          if (prev?.classId && rooms.has(prev.classId)) {
            rooms.get(prev.classId)?.delete(ws);
            if (prev.uid) roomRoster.get(prev.classId)?.delete(prev.uid);
            broadcastPresence(prev.classId);
          }

          clientMeta.set(ws, { classId, uid, name });
          if (!rooms.has(classId)) rooms.set(classId, new Set());
          rooms.get(classId)!.add(ws);

          if (classId !== 'global') {
            if (!roomRoster.has(classId)) roomRoster.set(classId, new Map());
            roomRoster.get(classId)!.set(uid, { uid, name, joinedAt: Date.now() });

            // Record attendance server-side
            const allAtt = readVaultJson<Record<string, any[]>>(LIVE_ATTENDANCE_KEY)?.data || {};
            const classAtt = Array.isArray(allAtt[classId]) ? allAtt[classId] : [];
            if (!classAtt.some((a) => a.userId === uid)) {
              classAtt.push({ userId: uid, classId, studentName: name, joinedAt: Date.now() });
              allAtt[classId] = classAtt.slice(-500);
              writeVaultJson(LIVE_ATTENDANCE_KEY, allAtt);
            }
            broadcastPresence(classId);
          }
          ws.send(JSON.stringify({ type: 'joined', classId, uid, name }));
        } else if (msg.type === 'chat' || msg.type === 'qa') {
          const meta = clientMeta.get(ws);
          if (!meta?.classId || meta.classId === 'global') return;
          const text = String(msg.text || '').trim().slice(0, 1000);
          if (!text) return;

          const entry = {
            messageId: `msg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
            classId: meta.classId,
            userId: meta.uid || 'student',
            senderName: meta.name || 'Student',
            kind: msg.type === 'qa' ? 'qa' : 'chat',
            text,
            createdAt: Date.now(),
          };
          const allMsgs = readVaultJson<Record<string, any[]>>(LIVE_MESSAGES_KEY)?.data || {};
          const list = Array.isArray(allMsgs[meta.classId]) ? allMsgs[meta.classId] : [];
          list.push(entry);
          allMsgs[meta.classId] = list.slice(-250);
          writeVaultJson(LIVE_MESSAGES_KEY, allMsgs);

          broadcastToRoom(meta.classId, { type: 'message', data: entry });
        } else if (msg.type === 'qa_reply') {
          const meta = clientMeta.get(ws);
          if (!meta?.classId || !msg.token) return;
          const verified = await verifyFirebaseIdToken(String(msg.token));
          if (!isVerifiedAdmin(verified)) return;
          const messageId = String(msg.messageId || '');
          const reply = String(msg.reply || '').trim().slice(0, 1000);
          if (!messageId || !reply) return;

          const allMsgs = readVaultJson<Record<string, any[]>>(LIVE_MESSAGES_KEY)?.data || {};
          const list = Array.isArray(allMsgs[meta.classId]) ? allMsgs[meta.classId] : [];
          const target = list.find((m) => m.messageId === messageId);
          if (target) {
            target.reply = reply;
            writeVaultJson(LIVE_MESSAGES_KEY, allMsgs);
            broadcastToRoom(meta.classId, { type: 'message_updated', data: target });
          }
        }
      } catch {
        // ignore malformed WS frames
      }
    });

    ws.on('close', () => {
      const meta = clientMeta.get(ws);
      if (meta?.classId) {
        rooms.get(meta.classId)?.delete(ws);
        if (meta.uid && meta.classId !== 'global') {
          roomRoster.get(meta.classId)?.delete(meta.uid);
          broadcastPresence(meta.classId);
        }
      }
    });
  });

  return {
    broadcastNotification: (notif: any) => {
      const payload = JSON.stringify({ type: 'notification', data: notif });
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(payload);
        }
      }
    },
  };
}

export interface PwDirectHelpers {
  getBatchesRaw: () => Promise<any>;
  getBatchInfo: (batchId: string, userToken: string) => Promise<{ status: number; payload: any }>;
  getTopics: (batchId: string, subjectId: string, page: string, userToken: string) => Promise<{ status: number; payload: any }>;
  getContents: (
    batchId: string,
    subjectId: string,
    topicId: string,
    contentType: string,
    page: string,
    userToken: string
  ) => Promise<{ status: number; payload: any }>;
}

export function registerPlatformRoutes(
  app: express.Application,
  wsHub: PlatformWsHub,
  pwDirect?: PwDirectHelpers
) {
  const requireFirebaseUser = async (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const token = extractBearerToken(req);
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Sign in required. Please log in first.' });
    }
    (req as any).firebaseUser = user;
    return next();
  };

  const requireAdminUser = async (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    const token = extractBearerToken(req);
    const user = await verifyFirebaseIdToken(token);
    if (!isVerifiedAdmin(user)) {
      return res.status(403).json({
        success: false,
        message: 'Verified Admin authorization required.',
      });
    }
    (req as any).firebaseUser = user;
    return next();
  };

  // Setup & Integration Health (No secret leakage)
  app.get('/api/platform/setup-status', (_req, res) => {
    return res.json({
      success: true,
      integrations: {
        firebaseProjectId: FIREBASE_PROJECT_ID,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
        pwTokenConfigured: Boolean(process.env.PW_ACCESS_TOKEN),
        websocketEnabled: true,
        bootstrapAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
      },
    });
  });

  // 1. Courses & Store Catalog
  app.get('/api/platform/courses', (_req, res) => {
    const courses = getCourses().filter((c) => c.published);
    return res.json({ success: true, courses });
  });

  app.get('/api/platform/enrollments', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const all = readVaultJson<Record<string, any[]>>(ENROLLMENTS_KEY)?.data || {};
    return res.json({ success: true, enrollments: all[user.uid] || [] });
  });

  // 2. Coupons, Free Enrollment & Real Stripe Checkout
  app.post('/api/payments/validate-coupon', (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase().slice(0, 40);
    const price = Math.max(0, Number(req.body?.price || 0));
    const coupon = getCoupons().find((c) => c.code === code && c.active);
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Invalid or expired coupon code.' });
    }
    const rawDiscount = Math.round((price * coupon.discountPercent) / 100);
    const discountAmount = coupon.maxDiscount > 0 ? Math.min(rawDiscount, coupon.maxDiscount) : rawDiscount;
    return res.json({
      success: true,
      coupon,
      discountAmount,
      finalAmount: Math.max(0, price - discountAmount),
    });
  });

  app.post('/api/payments/enroll-free', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const courseId = String(req.body?.courseId || '').trim();
    const course = getCourses().find((c) => c.courseId === courseId && c.published);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }
    if (!course.isFree && Number(course.price) > 0) {
      return res.status(400).json({ success: false, message: 'This course requires paid checkout.' });
    }
    const allEnroll = readVaultJson<Record<string, any[]>>(ENROLLMENTS_KEY)?.data || {};
    const list = Array.isArray(allEnroll[user.uid]) ? allEnroll[user.uid] : [];
    if (!list.some((e) => e.courseId === courseId)) {
      list.push({
        courseId,
        courseTitle: course.title,
        paymentStatus: 'free',
        enrolledAt: Date.now(),
      });
      allEnroll[user.uid] = list;
      writeVaultJson(ENROLLMENTS_KEY, allEnroll);
    }
    return res.json({ success: true, enrolled: true, enrollments: list });
  });

  app.post('/api/payments/create-checkout-session', requireFirebaseUser, async (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const courseId = String(req.body?.courseId || '').trim();
    const couponCode = String(req.body?.couponCode || '').trim().toUpperCase().slice(0, 40);
    const course = getCourses().find((c) => c.courseId === courseId && c.published);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }

    let discountAmount = 0;
    if (couponCode) {
      const coupon = getCoupons().find((c) => c.code === couponCode && c.active);
      if (coupon) {
        const raw = Math.round((Number(course.price) * coupon.discountPercent) / 100);
        discountAmount = coupon.maxDiscount > 0 ? Math.min(raw, coupon.maxDiscount) : raw;
      }
    }
    const finalAmount = Math.max(0, Number(course.price) - discountAmount);
    if (finalAmount === 0) {
      return res.status(400).json({
        success: false,
        message: 'Total payable is ₹0 — use Free Enrollment instead.',
      });
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return res.status(503).json({
        success: false,
        needsStripeConfig: true,
        message:
          'Stripe checkout is not configured yet. Add STRIPE_SECRET_KEY in your environment variables (.env / Secrets) to enable real card/UPI payments.',
      });
    }

    try {
      const stripe = new Stripe(stripeKey);
      const origin =
        String(req.headers.origin || '').startsWith('http')
          ? String(req.headers.origin)
          : process.env.APP_URL || 'http://localhost:3000';

      const orderId = `ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: [
          {
            price_data: {
              currency: 'inr',
              product_data: { name: course.title },
              unit_amount: Math.round(finalAmount * 100),
            },
            quantity: 1,
          },
        ],
        metadata: {
          orderId,
          userId: user.uid,
          courseId: course.courseId,
          couponCode: couponCode || '',
        },
        success_url: `${origin}/?tab=cart&stripe_session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?tab=cart&payment_cancelled=1`,
      });

      const allOrders = readVaultJson<any[]>(ORDERS_KEY)?.data || [];
      allOrders.unshift({
        orderId,
        userId: user.uid,
        courseId: course.courseId,
        courseTitle: course.title,
        amount: finalAmount,
        discountAmount,
        couponCode: couponCode || undefined,
        currency: 'INR',
        status: 'pending',
        stripeSessionId: session.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      writeVaultJson(ORDERS_KEY, allOrders.slice(0, 1000));

      return res.json({ success: true, checkoutUrl: session.url, sessionId: session.id, orderId });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Failed to initiate Stripe checkout session.',
      });
    }
  });

  app.post('/api/payments/verify-session', requireFirebaseUser, async (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const sessionId = String(req.body?.sessionId || '').trim();
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey || !sessionId) {
      return res.status(400).json({ success: false, message: 'Stripe key or sessionId missing.' });
    }
    try {
      const stripe = new Stripe(stripeKey);
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.metadata?.userId !== user.uid) {
        return res.status(403).json({ success: false, message: 'Session does not belong to signed-in user.' });
      }
      const isPaid = session.payment_status === 'paid';
      const allOrders = readVaultJson<any[]>(ORDERS_KEY)?.data || [];
      const order = allOrders.find((o) => o.stripeSessionId === sessionId);
      if (order) {
        order.status = isPaid ? 'paid' : 'failed';
        order.updatedAt = Date.now();
        writeVaultJson(ORDERS_KEY, allOrders);
      }
      if (isPaid && session.metadata?.courseId) {
        const allEnroll = readVaultJson<Record<string, any[]>>(ENROLLMENTS_KEY)?.data || {};
        const list = Array.isArray(allEnroll[user.uid]) ? allEnroll[user.uid] : [];
        if (!list.some((e) => e.courseId === session.metadata!.courseId)) {
          list.push({
            courseId: session.metadata.courseId,
            courseTitle: order?.courseTitle || session.metadata.courseId,
            paymentStatus: 'paid',
            orderId: order?.orderId,
            enrolledAt: Date.now(),
          });
          allEnroll[user.uid] = list;
          writeVaultJson(ENROLLMENTS_KEY, allEnroll);
        }
      }
      return res.json({ success: true, paid: isPaid, order });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Payment verification failed.' });
    }
  });

  app.get('/api/orders', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const allOrders = readVaultJson<any[]>(ORDERS_KEY)?.data || [];
    const mine = isVerifiedAdmin(user)
      ? allOrders
      : allOrders.filter((o) => o.userId === user.uid);
    return res.json({ success: true, orders: mine });
  });

  // 3. Live Classes, Chat/Q&A History & Attendance
  app.get('/api/live-classes', (_req, res) => {
    const classes = getLiveClasses().filter((c) => c.published);
    const allAtt = readVaultJson<Record<string, any[]>>(LIVE_ATTENDANCE_KEY)?.data || {};
    const enriched = classes.map((c) => ({
      ...c,
      attendeeCount: Array.isArray(allAtt[c.classId]) ? allAtt[c.classId].length : 0,
    }));
    return res.json({ success: true, classes: enriched });
  });

  app.get('/api/live-classes/:classId/state', (req, res) => {
    const classId = String(req.params.classId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const allMsgs = readVaultJson<Record<string, any[]>>(LIVE_MESSAGES_KEY)?.data || {};
    const allAtt = readVaultJson<Record<string, any[]>>(LIVE_ATTENDANCE_KEY)?.data || {};
    return res.json({
      success: true,
      messages: allMsgs[classId] || [],
      attendance: allAtt[classId] || [],
    });
  });

  app.post('/api/live-classes/:classId/join', async (req, res) => {
    const classId = String(req.params.classId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!classId) {
      return res.status(400).json({ success: false, message: 'Invalid class ID.' });
    }
    const token = extractBearerToken(req);
    const verified = token ? await verifyFirebaseIdToken(token) : null;
    const uid = verified?.uid || String(req.body?.uid || `guest_${crypto.randomBytes(4).toString('hex')}`).slice(0, 128);
    const name = String(req.body?.name || verified?.name || 'Student').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Student';

    const allAtt = readVaultJson<Record<string, any[]>>(LIVE_ATTENDANCE_KEY)?.data || {};
    const classAtt = Array.isArray(allAtt[classId]) ? allAtt[classId] : [];
    if (!classAtt.some((a) => a.userId === uid)) {
      classAtt.push({ userId: uid, classId, studentName: name, joinedAt: Date.now() });
      allAtt[classId] = classAtt.slice(-500);
      writeVaultJson(LIVE_ATTENDANCE_KEY, allAtt);
    }
    return res.json({ success: true, attendance: allAtt[classId] });
  });

  app.post('/api/live-classes/:classId/messages', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const classId = String(req.params.classId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const kind = req.body?.kind === 'qa' ? 'qa' : 'chat';
    const text = String(req.body?.text || '').trim().slice(0, 1000);
    const senderName = String(req.body?.senderName || user.name || 'Student').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Student';
    if (!classId || !text) {
      return res.status(400).json({ success: false, message: 'Message text is required.' });
    }

    const entry = {
      messageId: `msg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      classId,
      userId: user.uid,
      senderName,
      kind,
      text,
      createdAt: Date.now(),
    };
    const allMsgs = readVaultJson<Record<string, any[]>>(LIVE_MESSAGES_KEY)?.data || {};
    const list = Array.isArray(allMsgs[classId]) ? allMsgs[classId] : [];
    list.push(entry);
    allMsgs[classId] = list.slice(-250);
    writeVaultJson(LIVE_MESSAGES_KEY, allMsgs);
    return res.status(201).json({ success: true, message: entry });
  });

  app.post('/api/live-classes/:classId/reply', requireAdminUser, (req, res) => {
    const classId = String(req.params.classId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const messageId = String(req.body?.messageId || '');
    const reply = String(req.body?.reply || '').trim().slice(0, 1000);
    if (!classId || !messageId || !reply) {
      return res.status(400).json({ success: false, message: 'Message ID and reply text required.' });
    }
    const allMsgs = readVaultJson<Record<string, any[]>>(LIVE_MESSAGES_KEY)?.data || {};
    const list = Array.isArray(allMsgs[classId]) ? allMsgs[classId] : [];
    const target = list.find((m) => m.messageId === messageId);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Question not found.' });
    }
    target.reply = reply;
    writeVaultJson(LIVE_MESSAGES_KEY, allMsgs);
    return res.json({ success: true, message: target });
  });

  // 4. DPP (Daily Practice Problems)
  app.get('/api/dpp', (req, res) => {
    const subject = String(req.query.subject || 'all').toLowerCase();
    const list = getDpps().filter((d) => d.published);
    const filtered =
      subject !== 'all' ? list.filter((d) => d.subject.toLowerCase() === subject) : list;
    return res.json({ success: true, dpps: filtered });
  });

  app.get('/api/dpp/submissions', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const all = readVaultJson<Record<string, any[]>>(DPP_SUBMISSIONS_KEY)?.data || {};
    return res.json({ success: true, submissions: all[user.uid] || [] });
  });

  app.post('/api/dpp/:dppId/submit', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const dppId = String(req.params.dppId || '');
    const dpp = getDpps().find((d) => d.dppId === dppId);
    if (!dpp) {
      return res.status(404).json({ success: false, message: 'DPP sheet not found.' });
    }
    const answers = (req.body?.answers || {}) as Record<string, number>;
    const subjectiveAnswer = String(req.body?.subjectiveAnswer || '').trim().slice(0, 2000);
    const mcqs = dpp.questions.filter((q: any) => q.kind === 'mcq');
    let score = 0;
    for (const q of mcqs) {
      if (Number(answers[q.id]) === Number(q.correctIndex)) {
        score++;
      }
    }
    const total = Math.max(1, mcqs.length);
    const record = {
      dppId,
      userId: user.uid,
      score,
      total,
      subjectiveAnswer,
      submittedAt: Date.now(),
    };
    const all = readVaultJson<Record<string, any[]>>(DPP_SUBMISSIONS_KEY)?.data || {};
    const list = Array.isArray(all[user.uid]) ? all[user.uid].filter((s) => s.dppId !== dppId) : [];
    list.unshift(record);
    all[user.uid] = list;
    writeVaultJson(DPP_SUBMISSIONS_KEY, all);
    return res.json({ success: true, submission: record, questions: dpp.questions });
  });

  // 5. Online Test Series & Real Test Attempts (Percentile + All-India Rank)
  app.get('/api/platform/tests', (req, res) => {
    const seriesType = String(req.query.type || 'all').toLowerCase();
    const list = getTestSeries().filter((t) => t.published);
    const filtered =
      seriesType !== 'all' ? list.filter((t) => t.seriesType === seriesType) : list;
    return res.json({ success: true, tests: filtered });
  });

  app.post('/api/platform/tests/:testId/submit', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const testId = String(req.params.testId || '');
    const test = getTestSeries().find((t) => t.testId === testId);
    if (!test) {
      return res.status(404).json({ success: false, message: 'Test not found.' });
    }
    const selectedAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    let correct = 0;
    let wrong = 0;
    test.questions.forEach((q: any, idx: number) => {
      const sel = selectedAnswers[idx];
      if (sel === null || sel === undefined) return;
      if (Number(sel) === Number(q.correctIndex)) correct++;
      else wrong++;
    });
    const score = correct * 4 - wrong;
    const maxScore = test.questions.length * 4;
    const attemptedCount = correct + wrong;
    const accuracyPercent = attemptedCount > 0 ? Math.round((correct / attemptedCount) * 100) : 0;

    const attempt = {
      attemptId: `att_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      testId,
      testTitle: test.title,
      seriesType: test.seriesType,
      subject: test.subject,
      userId: user.uid,
      studentName: user.name,
      score,
      maxScore,
      correct,
      wrong,
      accuracyPercent,
      createdAt: Date.now(),
    };

    const attempts = readVaultJson<any[]>(TEST_ATTEMPTS_KEY)?.data || [];
    attempts.unshift(attempt);
    writeVaultJson(TEST_ATTEMPTS_KEY, attempts.slice(0, 2000));

    // Calculate real percentile from actual recorded attempts for this test or overall
    const peerAttempts = attempts.filter((a) => a.testId === testId);
    const belowOrEqual = peerAttempts.filter((a) => a.score <= score).length;
    const percentile =
      peerAttempts.length > 0 ? Math.round((belowOrEqual / peerAttempts.length) * 1000) / 10 : 100;

    return res.json({ success: true, attempt, percentile, totalAttempts: peerAttempts.length });
  });

  app.get('/api/platform/tests/attempts', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const attempts = readVaultJson<any[]>(TEST_ATTEMPTS_KEY)?.data || [];
    return res.json({
      success: true,
      attempts: attempts.filter((a) => a.userId === user.uid).slice(0, 50),
    });
  });

  app.get('/api/platform/air-rankings', (_req, res) => {
    const attempts = readVaultJson<any[]>(TEST_ATTEMPTS_KEY)?.data || [];
    // Aggregate real test scores per student across all recorded attempts
    const byUser = new Map<string, any>();
    for (const a of attempts) {
      const prev = byUser.get(a.userId) || {
        userId: a.userId,
        studentName: a.studentName,
        totalScore: 0,
        totalMaxScore: 0,
        testsTaken: 0,
        accuracySum: 0,
        lastAttemptAt: 0,
      };
      prev.totalScore += Number(a.score || 0);
      prev.totalMaxScore += Number(a.maxScore || 0);
      prev.testsTaken += 1;
      prev.accuracySum += Number(a.accuracyPercent || 0);
      prev.lastAttemptAt = Math.max(prev.lastAttemptAt, Number(a.createdAt || 0));
      byUser.set(a.userId, prev);
    }
    const list = Array.from(byUser.values())
      .map((u) => ({
        userId: u.userId,
        studentName: u.studentName,
        totalScore: u.totalScore,
        totalMaxScore: u.totalMaxScore,
        testsTaken: u.testsTaken,
        avgAccuracy: Math.round(u.accuracySum / Math.max(1, u.testsTaken)),
        lastAttemptAt: u.lastAttemptAt,
      }))
      .sort((a, b) => b.totalScore - a.totalScore || b.avgAccuracy - a.avgAccuracy);

    const total = list.length;
    const ranked = list.map((item, idx) => ({
      ...item,
      airRank: idx + 1,
      percentile: total > 0 ? Math.round(((total - idx) / total) * 1000) / 10 : 100,
    }));

    return res.json({ success: true, rankings: ranked, totalTestTakers: total });
  });

  // 6. Doubt Solving (Text + Image Upload + Teacher Replies)
  app.get('/api/doubts', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const all = readVaultJson<any[]>(DOUBTS_KEY)?.data || [];
    const visible = isVerifiedAdmin(user) ? all : all.filter((d) => d.userId === user.uid);
    return res.json({ success: true, doubts: visible });
  });

  app.post('/api/doubts', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const subject = String(req.body?.subject || 'General').trim().slice(0, 60);
    const questionText = String(req.body?.questionText || '').trim().slice(0, 2000);
    const imageUrl = String(req.body?.imageUrl || '').trim().slice(0, 120000); // allow compact uploaded image data URL or storage URL
    if (questionText.length < 3) {
      return res.status(400).json({ success: false, message: 'Please describe your doubt (at least 3 characters).' });
    }
    const ticket = {
      doubtId: `dbt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      userId: user.uid,
      studentName: user.name,
      subject,
      questionText,
      imageUrl: imageUrl || undefined,
      status: 'open',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const all = readVaultJson<any[]>(DOUBTS_KEY)?.data || [];
    all.unshift(ticket);
    writeVaultJson(DOUBTS_KEY, all.slice(0, 500));
    return res.json({ success: true, doubt: ticket });
  });

  app.post('/api/doubts/:doubtId/reply', requireAdminUser, (req, res) => {
    const admin = (req as any).firebaseUser as VerifiedFirebaseUser;
    const doubtId = String(req.params.doubtId || '');
    const replyText = String(req.body?.teacherReply || '').trim().slice(0, 4000);
    if (!replyText) {
      return res.status(400).json({ success: false, message: 'Teacher reply cannot be empty.' });
    }
    const all = readVaultJson<any[]>(DOUBTS_KEY)?.data || [];
    const target = all.find((d) => d.doubtId === doubtId);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Doubt ticket not found.' });
    }
    target.teacherReply = replyText;
    target.repliedBy = admin.name || 'Study Cloud Faculty';
    target.status = 'resolved';
    target.updatedAt = Date.now();
    writeVaultJson(DOUBTS_KEY, all);
    return res.json({ success: true, doubt: target });
  });

  // 7. PDF Bookmarks
  app.get('/api/bookmarks', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const all = readVaultJson<Record<string, any[]>>(BOOKMARKS_KEY)?.data || {};
    return res.json({ success: true, bookmarks: all[user.uid] || [] });
  });

  app.post('/api/bookmarks', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const pdfUrl = String(req.body?.pdfUrl || '').trim().slice(0, 1000);
    const pdfTitle = String(req.body?.pdfTitle || 'Study Notes').trim().slice(0, 200);
    const pageNumber = Math.max(1, Math.min(5000, Math.floor(Number(req.body?.pageNumber) || 1)));
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (!pdfUrl) {
      return res.status(400).json({ success: false, message: 'pdfUrl is required.' });
    }
    const item = {
      bookmarkId: `bm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      userId: user.uid,
      pdfUrl,
      pdfTitle,
      pageNumber,
      note,
      createdAt: Date.now(),
    };
    const all = readVaultJson<Record<string, any[]>>(BOOKMARKS_KEY)?.data || {};
    const list = Array.isArray(all[user.uid]) ? all[user.uid] : [];
    const dedup = list.filter((b) => !(b.pdfUrl === pdfUrl && b.pageNumber === pageNumber));
    dedup.unshift(item);
    all[user.uid] = dedup.slice(0, 200);
    writeVaultJson(BOOKMARKS_KEY, all);
    return res.json({ success: true, bookmark: item, bookmarks: all[user.uid] });
  });

  app.delete('/api/bookmarks/:bookmarkId', requireFirebaseUser, (req, res) => {
    const user = (req as any).firebaseUser as VerifiedFirebaseUser;
    const bookmarkId = String(req.params.bookmarkId || '');
    const all = readVaultJson<Record<string, any[]>>(BOOKMARKS_KEY)?.data || {};
    const list = Array.isArray(all[user.uid]) ? all[user.uid] : [];
    all[user.uid] = list.filter((b) => b.bookmarkId !== bookmarkId);
    writeVaultJson(BOOKMARKS_KEY, all);
    return res.json({ success: true, bookmarks: all[user.uid] });
  });

  // 8. Notifications Feed
  app.get('/api/notifications', (_req, res) => {
    return res.json({
      success: true,
      notifications: getNotifications().filter((n) => n.active),
    });
  });

  // 9. Admin CRUD Routes
  app.post('/api/platform/admin/courses', requireAdminUser, (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim().slice(0, 160);
    if (title.length < 2) {
      return res.status(400).json({ success: false, message: 'Course title is required.' });
    }
    const courseId = String(b.courseId || `sc_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`)
      .replace(/[^a-zA-Z0-9_-]/g, '');
    const price = Math.max(0, Number(b.price || 0));
    const courses = getCourses().filter((c) => c.courseId !== courseId);
    const created = {
      courseId,
      title,
      category: String(b.category || 'CBSE Boards').slice(0, 40),
      classLevel: String(b.classLevel || 'Class 10').slice(0, 24),
      price,
      currency: 'INR',
      isFree: price === 0,
      published: b.published !== false,
      syllabus: String(b.syllabus || '').slice(0, 4000),
      timetable: String(b.timetable || '').slice(0, 2000),
      facultyName: String(b.facultyName || 'Study Cloud Faculty').slice(0, 120),
      thumbnail: String(
        b.thumbnail ||
          'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de06beef-a1fb-4056-9323-edd3cf10c518.png'
      ).slice(0, 512),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    courses.unshift(created);
    writeVaultJson(COURSES_KEY, courses);
    return res.json({ success: true, course: created });
  });

  app.delete('/api/platform/admin/courses/:courseId', requireAdminUser, (req, res) => {
    const courseId = String(req.params.courseId || '');
    const courses = getCourses().filter((c) => c.courseId !== courseId);
    writeVaultJson(COURSES_KEY, courses);
    return res.json({ success: true });
  });

  app.post('/api/platform/admin/live-classes', requireAdminUser, (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim().slice(0, 180);
    if (title.length < 2) {
      return res.status(400).json({ success: false, message: 'Live class title is required.' });
    }
    const classId = `live_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const item = {
      classId,
      title,
      subject: String(b.subject || 'Physics').slice(0, 60),
      teacherName: String(b.teacherName || 'Study Cloud Faculty').slice(0, 100),
      streamUrl: String(b.streamUrl || 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8').slice(0, 512),
      scheduledAt: String(b.scheduledAt || new Date().toISOString()).slice(0, 64),
      status: ['scheduled', 'live', 'ended'].includes(b.status) ? b.status : 'live',
      published: true,
      createdAt: Date.now(),
    };
    const list = getLiveClasses();
    list.unshift(item);
    writeVaultJson(LIVE_CLASSES_KEY, list);
    return res.json({ success: true, liveClass: item });
  });

  app.patch('/api/platform/admin/live-classes/:classId', requireAdminUser, (req, res) => {
    const classId = String(req.params.classId || '');
    const list = getLiveClasses();
    const target = list.find((c) => c.classId === classId);
    if (!target) return res.status(404).json({ success: false, message: 'Class not found.' });
    if (['scheduled', 'live', 'ended'].includes(req.body?.status)) {
      target.status = req.body.status;
      writeVaultJson(LIVE_CLASSES_KEY, list);
    }
    return res.json({ success: true, liveClass: target });
  });

  app.post('/api/platform/admin/notifications', requireAdminUser, (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim().slice(0, 160);
    const body = String(b.body || '').trim().slice(0, 800);
    if (!title || !body) {
      return res.status(400).json({ success: false, message: 'Title and message are required.' });
    }
    const notif = {
      notificationId: `notif_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      title,
      body,
      type: ['live', 'lecture', 'notes', 'test', 'course'].includes(b.type) ? b.type : 'course',
      active: true,
      createdAt: Date.now(),
    };
    const list = getNotifications();
    list.unshift(notif);
    writeVaultJson(NOTIFICATIONS_KEY, list.slice(0, 100));
    wsHub.broadcastNotification(notif);
    return res.json({ success: true, notification: notif });
  });

  app.post('/api/platform/admin/coupons', requireAdminUser, (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
    const discountPercent = Math.min(100, Math.max(1, Number(b.discountPercent || 10)));
    const maxDiscount = Math.max(0, Number(b.maxDiscount || 0));
    if (code.length < 2) {
      return res.status(400).json({ success: false, message: 'Coupon code must be at least 2 characters.' });
    }
    const list = getCoupons().filter((c) => c.code !== code);
    const coupon = { code, discountPercent, maxDiscount, active: true };
    list.unshift(coupon);
    writeVaultJson(COUPONS_KEY, list);
    return res.json({ success: true, coupon });
  });

  // 10. Infinity Pro Rewarded Ad Gate & Creator Monetization Routes
  app.get('/api/platform/ads/config', async (req, res) => {
    const config = getAdConfig();
    let unlocked = !config.enabled;
    let expiresAt = 0;
    const token = extractBearerToken(req);
    if (token) {
      const user = await verifyFirebaseIdToken(token);
      if (user) {
        const unlocks = readVaultJson<Record<string, number>>(INFINITY_UNLOCKS_KEY)?.data || {};
        const exp = Number(unlocks[user.uid] || 0);
        if (exp > Date.now()) {
          unlocked = true;
          expiresAt = exp;
        }
      }
    }
    return res.json({
      success: true,
      config: sanitizePublicAdConfig(config),
      unlockStatus: { unlocked, expiresAt },
    });
  });

  app.post('/api/platform/ads/start', (_req, res) => {
    const stats = getAdStats();
    stats.totalAdStarts += 1;
    stats.lastAdStartAt = Date.now();
    writeVaultJson(AD_STATS_KEY, stats);
    return res.json({
      success: true,
      startedAt: stats.lastAdStartAt,
    });
  });

  app.post('/api/platform/infinity/unlock', async (req, res) => {
    const config = getAdConfig();
    const watchedSeconds = Number(req.body?.watchedSeconds || 0);
    if (config.enabled && watchedSeconds < Math.max(3, config.countdownSeconds - 1)) {
      return res.status(400).json({
        success: false,
        message: `Please watch the full ${config.countdownSeconds}s ad to unlock Infinity Pro.`,
      });
    }

    const stats = getAdStats();
    stats.totalInfinityUnlocks += 1;
    stats.lastUnlockedAt = Date.now();
    writeVaultJson(AD_STATS_KEY, stats);

    const expiresAt = Date.now() + config.unlockHours * 3600 * 1000;
    const token = extractBearerToken(req);
    if (token) {
      const user = await verifyFirebaseIdToken(token);
      if (user) {
        const unlocks = readVaultJson<Record<string, number>>(INFINITY_UNLOCKS_KEY)?.data || {};
        const now = Date.now();
        const pruned: Record<string, number> = {};
        for (const [k, v] of Object.entries(unlocks)) {
          if (typeof v === 'number' && v > now) pruned[k] = v;
        }
        pruned[user.uid] = expiresAt;
        writeVaultJson(INFINITY_UNLOCKS_KEY, pruned);
      }
    }

    return res.json({
      success: true,
      unlocked: true,
      expiresAt,
      unlockHours: config.unlockHours,
    });
  });

  // Shortener / DeltaStudy-style Key Generation & Verification
  app.post('/api/platform/infinity/generate-key-link', async (req, res) => {
    const config = getAdConfig();
    const rawOrigin = sanitizeSafeHttpUrl(req.body?.origin || req.headers.origin);
    const fallbackOrigin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const baseOrigin = (rawOrigin || fallbackOrigin).replace(/\/$/, '');
    const { key } = buildSignedAccessKey(0);
    const callbackUrl = `${baseOrigin}/?sc_verify_key=${encodeURIComponent(key)}`;

    let verifyUrl = callbackUrl;
    let usedExternalShortener = false;

    if (config.shortenerApiUrl) {
      try {
        const apiTemplate = config.shortenerApiUrl.includes('{URL}')
          ? config.shortenerApiUrl.replace(/\{URL\}/g, encodeURIComponent(callbackUrl))
          : `${config.shortenerApiUrl}${config.shortenerApiUrl.includes('?') ? '&' : '?'}url=${encodeURIComponent(callbackUrl)}`;
        const apiRes = await fetch(apiTemplate, { signal: AbortSignal.timeout(8000) });
        const apiJson = (await apiRes.json().catch(() => ({}))) as any;
        const candidate = sanitizeSafeHttpUrl(
          apiJson?.shortenedUrl || apiJson?.short_url || apiJson?.url || apiJson?.link
        );
        if (candidate) {
          verifyUrl = candidate;
          usedExternalShortener = true;
        }
      } catch {
        // fallback cleanly to configured shortenerUrl or callbackUrl
      }
    }

    if (!usedExternalShortener && config.shortenerUrl) {
      verifyUrl = config.shortenerUrl;
      usedExternalShortener = true;
    }

    return res.json({
      success: true,
      verifyUrl,
      callbackUrl,
      usedExternalShortener,
      sampleKey: usedExternalShortener ? undefined : key,
      unlockHours: config.unlockHours,
    });
  });

  app.post('/api/platform/infinity/verify-key', async (req, res) => {
    const config = getAdConfig();
    const submittedKey = String(req.body?.key || '').trim();
    if (!submittedKey) {
      return res.status(400).json({ success: false, message: 'Please enter a valid access key.' });
    }

    let valid = verifySignedAccessKey(submittedKey);
    if (!valid && config.customAccessKey) {
      const a = Buffer.from(submittedKey.toUpperCase());
      const b = Buffer.from(config.customAccessKey.toUpperCase());
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        valid = true;
      }
    }

    if (!valid) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired Access Key. Generate a fresh verification key and try again.',
      });
    }

    const stats = getAdStats();
    stats.totalKeyUnlocks += 1;
    stats.totalInfinityUnlocks += 1;
    stats.lastUnlockedAt = Date.now();
    writeVaultJson(AD_STATS_KEY, stats);

    const expiresAt = Date.now() + config.unlockHours * 3600 * 1000;
    const token = extractBearerToken(req);
    if (token) {
      const user = await verifyFirebaseIdToken(token);
      if (user) {
        const unlocks = readVaultJson<Record<string, number>>(INFINITY_UNLOCKS_KEY)?.data || {};
        const now = Date.now();
        const pruned: Record<string, number> = {};
        for (const [k, v] of Object.entries(unlocks)) {
          if (typeof v === 'number' && v > now) pruned[k] = v;
        }
        pruned[user.uid] = expiresAt;
        writeVaultJson(INFINITY_UNLOCKS_KEY, pruned);
      }
    }

    return res.json({
      success: true,
      unlocked: true,
      expiresAt,
      unlockHours: config.unlockHours,
    });
  });

  // 11. Free Study Books Catalog Proxy (4,700+ Study Books from StudyBeePro)
  app.get('/api/platform/books', requireInstituteUnlock, async (_req, res) => {
    const books = await fetchStudyBooksCatalog();
    return res.json({
      success: true,
      total: books.length,
      books,
    });
  });

  // 12. Next Toppers In-App Integration Routes (Vault + SWR + Request Coalescing + Background Prefetch)
  const fetchNtFolderFromUpstream = async (
    courseId: string,
    tabId: string,
    folderId: string,
    page: number,
    limit = 100
  ) => {
    const cacheKey = `nt:cnt:${courseId}:${tabId}:${folderId}:${page}`;
    const existingFlight = ntInFlight.get(cacheKey);
    if (existingFlight) return existingFlight;

    const flight = (async () => {
      const json = await fetchNtJsonWithRetry(
        `${NEXT_TOPPERS_BASE}/api.php?action=content&course_id=${encodeURIComponent(
          courseId
        )}&tab_id=${encodeURIComponent(tabId)}&folder_id=${encodeURIComponent(
          folderId
        )}&page=${page}&limit=${limit}`,
        { 'User-Agent': 'Mozilla/5.0 StudyCloud/2.0', Accept: 'application/json' },
        9000
      );
      const rawItems = Array.isArray(json?.data) ? json.data : [];

      const seenIds = new Set<string>();
      const items = rawItems.map((item: any, idx: number) => {
        const d = item?.data || {};
        const entityId = String(item?.entity_id || d?.id || `${folderId}_${idx}`);
        let uniqueId = `${courseId}_${entityId}`;
        if (seenIds.has(uniqueId)) {
          uniqueId = `${courseId}_${entityId}_p${page}_${idx}`;
        }
        seenIds.add(uniqueId);

        const rawTitle = String(item?.title || 'Untitled').trim();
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
          id: uniqueId,
          entityId,
          title: rawTitle,
          kind,
          thumbnail: sanitizeSafeHttpUrl(d?.thumbnail),
          durationSeconds: Number(d?.duration || 0) || undefined,
          createdAt: Number(d?.created_at || item?.created_at || 0) || undefined,
          counts,
        };
      });

      const totalCount =
        Number(json?.total ?? json?.total_count ?? json?.pagination?.total ?? 0) || null;
      const payload = {
        success: true,
        courseId,
        folderId,
        page,
        hasMore: totalCount ? page * limit < totalCount : items.length >= limit,
        items,
      };
      ntGenericCache.set(cacheKey, { data: payload, savedAt: Date.now() });
      writeVaultJson(cacheKey, payload);
      return payload;
    })().finally(() => {
      ntInFlight.delete(cacheKey);
    });

    ntInFlight.set(cacheKey, flight);
    return flight;
  };

  const getOrFetchNtContent = async (
    courseId: string,
    tabId: string,
    folderId: string,
    page = 1
  ) => {
    const cacheKey = `nt:cnt:${courseId}:${tabId}:${folderId}:${page}`;
    const mem = ntGenericCache.get(cacheKey);
    if (mem) {
      if (Date.now() - mem.savedAt >= NT_CONTENT_FRESH_MS) {
        void fetchNtFolderFromUpstream(courseId, tabId, folderId, page).catch(() => {});
      }
      return mem.data;
    }
    const vaulted = readVaultJson<any>(cacheKey, NT_CONTENT_STALE_MS);
    if (vaulted?.data?.success) {
      ntGenericCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
      if (Date.now() - vaulted.savedAt >= NT_CONTENT_FRESH_MS) {
        void fetchNtFolderFromUpstream(courseId, tabId, folderId, page).catch(() => {});
      }
      return vaulted.data;
    }
    return fetchNtFolderFromUpstream(courseId, tabId, folderId, page);
  };

  const fetchNtOverviewFromUpstream = async (courseId: string) => {
    const cacheKey = `nt:ov:${courseId}`;
    const existingFlight = ntInFlight.get(cacheKey);
    if (existingFlight) return existingFlight;

    const flight = (async () => {
      const json = await fetchNtJsonWithRetry(
        `${NEXT_TOPPERS_BASE}/api.php?action=overview&course_id=${encodeURIComponent(courseId)}`,
        { 'User-Agent': 'Mozilla/5.0 StudyCloud/2.0', Accept: 'application/json' },
        8000
      );
      if (!json?.success || !Array.isArray(json?.data)) {
        throw new Error('Could not load Next Toppers course overview.');
      }

      const tabs = json.data;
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
          thumbnail = sanitizeSafeHttpUrl(detailItem.thumbnail);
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

      const contentTabId = contentTab?.tab_id ? String(contentTab.tab_id) : '';
      const freeContentTabId = freeTab?.tab_id ? String(freeTab.tab_id) : '';
      const payload = {
        success: true,
        courseId,
        title,
        thumbnail,
        contentTabId,
        ...(freeContentTabId ? { freeContentTabId } : {}),
        ...(description ? { description: description.slice(0, 1200) } : {}),
        ...(validity ? { validity } : {}),
        ...(price > 0 ? { price } : {}),
        ...(mrp > 0 ? { mrp } : {}),
      };
      ntGenericCache.set(cacheKey, { data: payload, savedAt: Date.now() });
      writeVaultJson(cacheKey, payload);
      if (contentTabId) {
        void getOrFetchNtContent(courseId, contentTabId, '0', 1).catch(() => {});
      }
      return payload;
    })().finally(() => {
      ntInFlight.delete(cacheKey);
    });

    ntInFlight.set(cacheKey, flight);
    return flight;
  };

  // Warm Next Toppers batches & Study Books catalogs right after startup so first open is instant
  setTimeout(() => {
    void fetchNtBatchesCatalog();
    void fetchStudyBooksCatalog();
  }, 1200);

  app.get('/api/platform/next-toppers/batches', requireInstituteUnlock, async (_req, res) => {
    const batches = await fetchNtBatchesCatalog();
    res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
    return res.json({
      success: true,
      total: batches.length,
      batches,
    });
  });

  app.get('/api/platform/next-toppers/course/:courseId/overview', requireInstituteUnlock, async (req, res) => {
    const courseId = String(req.params.courseId || '').trim();
    const includeRoot = String(req.query.includeRoot || '') === '1';
    if (!/^\d{1,10}$/.test(courseId)) {
      return res.status(400).json({ success: false, message: 'Invalid courseId.' });
    }
    const cacheKey = `nt:ov:${courseId}`;

    const attachRootIfRequested = async (overviewPayload: any) => {
      const tabId = String(overviewPayload?.contentTabId || '').trim();
      if (!tabId) return overviewPayload;
      if (includeRoot) {
        const rootContent = await getOrFetchNtContent(courseId, tabId, '0', 1).catch(() => null);
        return rootContent ? { ...overviewPayload, rootContent } : overviewPayload;
      }
      void getOrFetchNtContent(courseId, tabId, '0', 1).catch(() => {});
      return overviewPayload;
    };

    const mem = ntGenericCache.get(cacheKey);
    if (mem) {
      if (Date.now() - mem.savedAt >= NT_OVERVIEW_FRESH_MS) {
        void fetchNtOverviewFromUpstream(courseId).catch(() => {});
      }
      const responsePayload = await attachRootIfRequested(mem.data);
      res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
      return res.json(responsePayload);
    }

    const vaulted = readVaultJson<any>(cacheKey, NT_OVERVIEW_STALE_MS);
    if (vaulted?.data?.success) {
      ntGenericCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
      if (Date.now() - vaulted.savedAt >= NT_OVERVIEW_FRESH_MS) {
        void fetchNtOverviewFromUpstream(courseId).catch(() => {});
      }
      const responsePayload = await attachRootIfRequested(vaulted.data);
      res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
      return res.json(responsePayload);
    }

    try {
      const payload = await fetchNtOverviewFromUpstream(courseId);
      const responsePayload = await attachRootIfRequested(payload);
      res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
      return res.json(responsePayload);
    } catch {
      return res.status(502).json({ success: false, message: 'Failed to reach Next Toppers course overview.' });
    }
  });

  app.get('/api/platform/next-toppers/course/:courseId/content', requireInstituteUnlock, async (req, res) => {
    const courseId = String(req.params.courseId || '').trim();
    const tabId = String(req.query.tabId || '').trim();
    const folderId = String(req.query.folderId || '0').trim() || '0';
    const page = Math.min(50, Math.max(1, Number(req.query.page || 1)));

    if (!/^\d{1,10}$/.test(courseId) || !/^\d{1,10}$/.test(tabId) || !/^\d{1,12}$/.test(folderId)) {
      return res.status(400).json({ success: false, message: 'Invalid Next Toppers query parameters.' });
    }

    try {
      const payload = await getOrFetchNtContent(courseId, tabId, folderId, page);
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      return res.json(payload);
    } catch {
      return res.status(502).json({ success: false, message: 'Could not load Next Toppers folder items.' });
    }
  });

  const signNtResolvePayload = (data: any) => {
    if (!data?.success || data.isYoutube || data.isPdf || !data.fileUrl) return data;
    const baseProxy = `/api/hls-proxy?ref=nt&url=${encodeURIComponent(data.fileUrl)}`;
    return {
      ...data,
      hlsProxyUrl: signInstituteProxyUrl(baseProxy, 'nt', data.fileUrl),
    };
  };

  app.get('/api/platform/next-toppers/resolve', requireInstituteUnlock, async (req, res) => {
    const courseId = String(req.query.courseId || '').trim();
    const contentId = String(req.query.contentId || '').trim();
    const forceRefresh = String(req.query.refresh || '') === '1';
    if (!/^\d{1,10}$/.test(courseId) || !/^\d{1,12}$/.test(contentId)) {
      return res.status(400).json({ success: false, message: 'Invalid courseId or contentId.' });
    }

    const cacheKey = `nt:res:${courseId}:${contentId}`;
    if (!forceRefresh) {
      const mem = ntGenericCache.get(cacheKey);
      if (mem?.data?.success) {
        const ttl = mem.data.isSigned ? NT_RESOLVE_SIGNED_FRESH_MS : NT_RESOLVE_STATIC_FRESH_MS;
        if (Date.now() - mem.savedAt < ttl) {
          return res.json(signNtResolvePayload(mem.data));
        }
      }
      const vaulted = readVaultJson<any>(cacheKey, NT_RESOLVE_STATIC_FRESH_MS);
      if (vaulted?.data?.success && !vaulted.data.isSigned) {
        ntGenericCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
        return res.json(signNtResolvePayload(vaulted.data));
      }
    }

    const inFlightKey = forceRefresh ? `${cacheKey}:refresh` : cacheKey;
    const existingFlight = ntInFlight.get(inFlightKey);
    if (existingFlight) {
      try {
        const outcome = await existingFlight;
        return res.status(outcome.status).json(outcome.payload);
      } catch {
        return res.status(502).json({ success: false, message: 'Failed to resolve Next Toppers media.' });
      }
    }

    const flight = (async (): Promise<{ status: number; payload: any }> => {
      const json = await fetchNtJsonWithRetry(
        `${NEXT_TOPPERS_BASE}/mj.php?content_id=${encodeURIComponent(
          contentId
        )}&course_id=${encodeURIComponent(courseId)}`,
        {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: `${NEXT_TOPPERS_BASE}/player.html?course_id=${encodeURIComponent(
            courseId
          )}&content_id=${encodeURIComponent(contentId)}`,
          Origin: NEXT_TOPPERS_BASE,
          Accept: 'application/json, text/plain, */*',
        },
        8500
      );
      const d = json?.data || {};
      const rawFileUrl = String(d?.file_url || '').trim();
      const ytInfo = extractNtYoutubeEmbed(rawFileUrl);

      let fileUrl = ytInfo ? ytInfo.watchUrl : sanitizeSafeHttpUrl(rawFileUrl);
      if (!fileUrl && Array.isArray(d?.download_urls)) {
        for (const entry of d.download_urls) {
          const candidate = sanitizeSafeHttpUrl(entry?.url || entry);
          if (candidate) {
            fileUrl = candidate;
            break;
          }
        }
      }

      if (!json?.success || !fileUrl) {
        return {
          status: 404,
          payload: {
            success: false,
            message: 'Media or PDF link not available for this Next Toppers item.',
          },
        };
      }

      const isPdf =
        d?.file_type === 1 || /\.pdf(\?|$)/i.test(fileUrl) || /\/content\/pdf\//i.test(fileUrl);
      const isDirectMp4 = /\.mp4(\?|$)/i.test(fileUrl);
      const isSigned = /Signature=|Policy=|Expires=|token=|hdnts=/i.test(fileUrl);

      const payload = {
        success: true,
        title: String(d?.title || 'Next Toppers Lecture').trim(),
        thumbnail: sanitizeSafeHttpUrl(d?.thumbnail),
        fileUrl,
        isPdf,
        isYoutube: Boolean(ytInfo),
        youtubeEmbedUrl: ytInfo?.embedUrl || undefined,
        isDirectMp4,
        isSigned,
        hlsProxyUrl: ytInfo || isPdf ? '' : `/api/hls-proxy?ref=nt&url=${encodeURIComponent(fileUrl)}`,
      };

      ntGenericCache.set(cacheKey, { data: payload, savedAt: Date.now() });
      if (!isSigned) {
        writeVaultJson(cacheKey, payload);
      }
      return { status: 200, payload };
    })().finally(() => {
      ntInFlight.delete(inFlightKey);
    });

    ntInFlight.set(inFlightKey, flight);
    try {
      const outcome = await flight;
      return res
        .status(outcome.status)
        .json(outcome.status === 200 ? signNtResolvePayload(outcome.payload) : outcome.payload);
    } catch {
      return res.status(502).json({ success: false, message: 'Failed to resolve Next Toppers media.' });
    }
  });

  // 13. PW Backup / PW Mirror Portal In-App Integration Routes
  const PW_MIRROR_BASE = 'https://physicswallah.studybeepro.in';
  const pwMirrorCache = new Map<string, { data: any; savedAt: number }>();
  const pwMirrorInFlight = new Map<string, Promise<any>>();
  const pwMirrorSubBatchesMap = new Map<string, any[]>();
  const PWM_CATALOG_FRESH_MS = 10 * 60 * 1000;
  const PWM_CATALOG_STALE_MS = 24 * 60 * 60 * 1000;
  const PWM_DATA_FRESH_MS = 3 * 60 * 1000;
  const PWM_DATA_STALE_MS = 6 * 60 * 60 * 1000;

  function extractUpstreamCookies(res: Response): string {
    const rawCookies: string[] =
      typeof (res.headers as any).getSetCookie === 'function'
        ? ((res.headers as any).getSetCookie() as string[])
        : res.headers.get('set-cookie')
        ? [String(res.headers.get('set-cookie'))]
        : [];
    return rawCookies
      .map((c) => String(c || '').split(';')[0]?.trim())
      .filter(Boolean)
      .join('; ');
  }

  function normalizePwMirrorBatch(raw: any, source: 'mirror' | 'backup', spVerified = false) {
    const id = String(raw?.batch_id || raw?._id || raw?.id || '').trim();
    const title = String(raw?.name || raw?.title || '').trim();
    if (!id || !title) return null;
    const rawPhoto =
      raw?.photo ||
      (raw?.previewImage?.baseUrl && raw?.previewImage?.key
        ? `${raw.previewImage.baseUrl}${raw.previewImage.key}`
        : typeof raw?.previewImage === 'string'
        ? raw.previewImage
        : raw?.image || '');
    const subBatches = Array.isArray(raw?.subBatches) ? raw.subBatches : [];
    if (subBatches.length > 0) {
      pwMirrorSubBatchesMap.set(id, subBatches);
    }
    return {
      id,
      title,
      thumbnail: sanitizeSafeHttpUrl(rawPhoto),
      byName: String(raw?.byName || raw?.exam || '').trim(),
      exam: String(raw?.exam || '').trim(),
      classLevel: String(raw?.class || raw?.classLevel || '').trim(),
      language: String(raw?.language || 'Hinglish').trim(),
      startDate: String(raw?.start_date || raw?.startDate || '').trim(),
      endDate: String(raw?.end_date || raw?.endDate || '').trim(),
      amount: Number(raw?.amount ?? raw?.feeTotal ?? 0),
      isVidyapeeth: Boolean(raw?.isVidyapeeth),
      batchType: String(raw?.type || '').trim(),
      spVerified,
      source,
    };
  }

  function matchesPwMirrorCategory(batch: any, category: string): boolean {
    if (!category || category === 'All') return true;
    const hay = `${batch.title} ${batch.exam} ${batch.classLevel} ${batch.byName}`.toLowerCase();
    switch (category) {
      case 'IIT-JEE':
        return /\bjee\b|iit|mains|advance|arjuna jee|lakshya jee|prayas/.test(hay);
      case 'NEET':
        return /\bneet\b|yakeen|lakshya neet|arjuna neet|medical/.test(hay);
      case 'Class 12':
        return /\b12\b|12th|class 12|lakshya|parishram|vijeta/.test(hay);
      case 'Class 11':
        return /\b11\b|11th|class 11|arjuna|uday/.test(hay);
      case 'Class 10':
        return /\b10\b|10th|class 10|udaan/.test(hay);
      case 'Class 9':
        return /\b9\b|9th|class 9|neev/.test(hay);
      case 'Foundation':
        return /foundation|olympiad|ntse|boards|cbse|icse|class [6789]|class 10/.test(hay);
      case 'Vidyapeeth':
        return Boolean(batch.isVidyapeeth) || /vidyapeeth|pathshala/.test(hay);
      default:
        return true;
    }
  }

  async function callPwMirrorUpstream(
    upstreamPath: string,
    mirrorToken: string,
    init: RequestInit = {}
  ): Promise<{ ok: boolean; status: number; json: any }> {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 StudyCloud/2.0',
      Accept: 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (mirrorToken) {
      if (mirrorToken.includes('=')) {
        headers.Cookie = mirrorToken;
      } else {
        headers.Authorization = `Bearer ${mirrorToken}`;
        headers.Cookie = `token=${mirrorToken}; access_token=${mirrorToken}`;
      }
    }
    const res = await fetch(`${PW_MIRROR_BASE}${upstreamPath}`, {
      ...init,
      headers,
      signal: AbortSignal.timeout(9500),
    });
    const text = await res.text().catch(() => '');
    const trimmed = text.trim();
    let json: any = null;
    if (trimmed && !trimmed.startsWith('<')) {
      try {
        json = JSON.parse(trimmed);
      } catch {
        json = null;
      }
    }
    return { ok: res.ok && json !== null, status: res.status, json };
  }

  async function refreshPwMirrorCatalogFresh(): Promise<any[]> {
    const existing = pwMirrorInFlight.get('catalog_all');
    if (existing) return existing;

    const flight = (async () => {
      const [spAllResult, localResult] = await Promise.allSettled([
        fetch('https://pw.studyparcham.in/data/allbatches.json', {
          headers: {
            'User-Agent': 'Mozilla/5.0 StudyCloud/2.0',
            Referer: 'https://pw.studyparcham.in/',
          },
          signal: AbortSignal.timeout(10000),
        }).then(async (r) => {
          if (!r.ok) return null;
          const t = await r.text().catch(() => '');
          return t.trim().startsWith('<') ? null : JSON.parse(t);
        }),
        pwDirect?.getBatchesRaw ? pwDirect.getBatchesRaw() : Promise.resolve(null),
      ]);

      const spAllJson = spAllResult.status === 'fulfilled' ? (spAllResult.value as any) : null;
      const localJson = localResult.status === 'fulfilled' ? (localResult.value as any) : null;

      const seen = new Set<string>();
      const verifiedPrimary: any[] = [];
      const secondaryRest: any[] = [];

      const isPassOrTestPlaceholder = (b: any) =>
        /\b(pass|test series|prelims test)\b/i.test(String(b?.title || '')) &&
        String(b?.batchType || '') !== 'E_BATCH';

      const spAllBatches = Array.isArray(spAllJson?.batches)
        ? spAllJson.batches
        : Array.isArray(spAllJson)
        ? spAllJson
        : [];
      for (const item of spAllBatches) {
        const norm = normalizePwMirrorBatch(item, 'backup', true);
        if (!norm || seen.has(norm.id)) continue;
        seen.add(norm.id);
        if (isPassOrTestPlaceholder(norm)) {
          secondaryRest.push(norm);
        } else {
          verifiedPrimary.push(norm);
        }
      }

      const localCombined = [
        ...(Array.isArray(localJson?.data)
          ? localJson.data.map((b: any) => ({ ...b, isVidyapeeth: false }))
          : []),
        ...(Array.isArray(localJson?.vidyapeeth_batches)
          ? localJson.vidyapeeth_batches.map((b: any) => ({ ...b, isVidyapeeth: true }))
          : []),
      ];
      for (const item of localCombined) {
        const norm = normalizePwMirrorBatch(item, 'backup', false);
        if (!norm || seen.has(norm.id)) continue;
        seen.add(norm.id);
        secondaryRest.push(norm);
      }

      const combined = [...verifiedPrimary, ...secondaryRest];
      if (combined.length > 0) {
        pwMirrorCache.set('catalog_all', { data: combined, savedAt: Date.now() });
        writeVaultJson('pwm:catalog_all', combined);
      }
      return combined;
    })().finally(() => {
      pwMirrorInFlight.delete('catalog_all');
    });

    pwMirrorInFlight.set('catalog_all', flight);
    return flight;
  }

  async function getPwMirrorCatalogSwr(): Promise<any[]> {
    const mem = pwMirrorCache.get('catalog_all');
    if (mem && Array.isArray(mem.data) && mem.data.length > 0) {
      if (Date.now() - mem.savedAt >= PWM_CATALOG_FRESH_MS) {
        void refreshPwMirrorCatalogFresh().catch(() => {});
      }
      return mem.data;
    }
    const vaulted = readVaultJson<any[]>('pwm:catalog_all', PWM_CATALOG_STALE_MS);
    if (vaulted?.data && Array.isArray(vaulted.data) && vaulted.data.length > 0) {
      pwMirrorCache.set('catalog_all', { data: vaulted.data, savedAt: vaulted.savedAt });
      if (Date.now() - vaulted.savedAt >= PWM_CATALOG_FRESH_MS) {
        void refreshPwMirrorCatalogFresh().catch(() => {});
      }
      return vaulted.data;
    }
    return refreshPwMirrorCatalogFresh();
  }

  // Warm PW Backup catalog shortly after boot so first open works instantly without cold wait
  setTimeout(() => {
    void getPwMirrorCatalogSwr().catch(() => {});
  }, 1500);

  app.post('/api/platform/pw-mirror/auth/send-otp', requireInstituteUnlock, async (req, res) => {
    const rawPhone = String(req.body?.phoneNumber || req.body?.phone || '').replace(/\D/g, '');
    const phoneNumber = rawPhone.slice(-10);
    if (!/^[6-9]\d{9}$/.test(phoneNumber)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid 10-digit Indian mobile number.',
      });
    }

    try {
      const upstream = await fetch(`${PW_MIRROR_BASE}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 StudyCloud/2.0',
          Accept: 'application/json',
        },
        body: JSON.stringify({ phoneNumber, smsType: '1', fallback: 'false' }),
        signal: AbortSignal.timeout(10000),
      });
      const json = (await upstream.json().catch(() => ({}))) as any;
      if (!upstream.ok || json?.success === false) {
        return res.status(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502).json({
          success: false,
          message: json?.message || 'Could not send OTP via PW Mirror Portal.',
        });
      }
      return res.json({
        success: true,
        message: json?.message || 'OTP sent to your registered PW number.',
      });
    } catch {
      return res.status(502).json({
        success: false,
        message: 'PW Mirror OTP service unreachable. Please try again.',
      });
    }
  });

  app.post('/api/platform/pw-mirror/auth/verify-otp', requireInstituteUnlock, async (req, res) => {
    const rawPhone = String(req.body?.phoneNumber || req.body?.phone || '').replace(/\D/g, '');
    const phoneNumber = rawPhone.slice(-10);
    const otp = String(req.body?.otp || '').replace(/\D/g, '').slice(0, 8);
    if (!/^[6-9]\d{9}$/.test(phoneNumber) || otp.length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Valid 10-digit mobile number and OTP are required.',
      });
    }

    try {
      const upstream = await fetch(`${PW_MIRROR_BASE}/api/auth/verify-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 StudyCloud/2.0',
          Accept: 'application/json',
        },
        body: JSON.stringify({ phoneNumber, otp }),
        signal: AbortSignal.timeout(10000),
      });
      const json = (await upstream.json().catch(() => ({}))) as any;
      const cookieStr = extractUpstreamCookies(upstream);
      const tokenVal = String(json?.token || json?.access_token || cookieStr || '').trim();
      if (!upstream.ok || !json?.success || !tokenVal) {
        return res.status(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 401).json({
          success: false,
          message: json?.message || 'Invalid OTP or expired session.',
        });
      }
      return res.json({
        success: true,
        mirrorToken: tokenVal,
        user: json?.user || { phoneNumber },
      });
    } catch {
      return res.status(502).json({
        success: false,
        message: 'Failed to verify OTP with PW Mirror Portal.',
      });
    }
  });

  app.get('/api/platform/pw-mirror/batches', requireInstituteUnlock, async (req, res) => {
    const page = Math.max(1, Math.min(200, Number(req.query.page || 1)));
    const limit = Math.max(12, Math.min(48, Number(req.query.limit || 24)));
    const search = String(req.query.search || '').trim().slice(0, 80);
    const category = String(req.query.category || 'All').trim().slice(0, 40);
    const mirrorToken = String(req.headers['x-pwm-token'] || '').trim().slice(0, 2000);

    // 1. If student linked StudyBeePro PW Mirror OTP token, try upstream StudyBeePro portal first
    if (mirrorToken) {
      try {
        const upPath = search
          ? `/api/searchBatch?name=${encodeURIComponent(search)}&page=${page}`
          : `/api/AllBatches?page=${page}`;
        const up = await callPwMirrorUpstream(upPath, mirrorToken);
        const rawArr = Array.isArray(up.json?.data)
          ? up.json.data
          : Array.isArray(up.json?.batches)
          ? up.json.batches
          : Array.isArray(up.json)
          ? up.json
          : null;
        if (up.ok && rawArr) {
          const normalized = rawArr
            .map((item: any) => normalizePwMirrorBatch(item, 'mirror'))
            .filter((b: any) => b && matchesPwMirrorCategory(b, category));
          return res.json({
            success: true,
            source: 'mirror',
            page,
            total: normalized.length,
            hasMore: normalized.length >= 16,
            batches: normalized,
          });
        }
      } catch {
        // seamlessly fall through to Study Cloud PW Backup catalog
      }
    }

    // 2. Built-in PW Backup catalog with SWR + direct in-process batches helper (zero localhost loopback)
    try {
      const allList = await getPwMirrorCatalogSwr();
      const q = search.toLowerCase();
      const filtered = (allList || []).filter((b) => {
        if (!matchesPwMirrorCategory(b, category)) return false;
        if (q) {
          const hay = `${b.title} ${b.exam} ${b.classLevel} ${b.byName} ${b.language}`.toLowerCase();
          if (!hay.includes(q)) return false;
        } else if (!b.spVerified && /\b(pass|test series|prelims test)\b/i.test(String(b.title || ''))) {
          return false;
        }
        return true;
      });

      const start = (page - 1) * limit;
      const paged = filtered.slice(start, start + limit);
      res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      return res.json({
        success: true,
        source: 'backup',
        page,
        total: filtered.length,
        totalCatalog: (allList || []).length,
        hasMore: start + limit < filtered.length,
        batches: paged,
      });
    } catch {
      return res.status(502).json({
        success: false,
        message: 'Could not load PW Backup batches right now.',
      });
    }
  });

  app.get('/api/platform/pw-mirror/batch/:batchId/info', requireInstituteUnlock, async (req, res) => {
    const batchId = String(req.params.batchId || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(batchId)) {
      return res.status(400).json({ success: false, message: 'Invalid batchId.' });
    }
    const mirrorToken = String(req.headers['x-pwm-token'] || '').trim().slice(0, 2000);
    const pwToken = String(req.headers['x-pw-token'] || '').trim().slice(0, 2000);

    if (mirrorToken) {
      try {
        const up = await callPwMirrorUpstream(
          `/api/BatchInfo?BatchId=${encodeURIComponent(batchId)}&Type=overview`,
          mirrorToken
        );
        const d = up.json?.data || up.json;
        if (up.ok && (Array.isArray(d?.subjects) || d?.batch)) {
          return res.json({
            success: true,
            source: 'mirror',
            batch: d?.batch || d,
            subjects: Array.isArray(d?.subjects) ? d.subjects : [],
            mahapackBatches: Array.isArray(d?.mahapackBatches) ? d.mahapackBatches : [],
            announcements: Array.isArray(d?.announcements) ? d.announcements : [],
          });
        }
      } catch {
        // fallback below
      }
    }

    if (!pwDirect) {
      return res.status(502).json({ success: false, message: 'PW Backup service unavailable.' });
    }

    const fetchInfoFresh = async () => {
      const flightKey = `pwm:info:${batchId}:${pwToken ? 'auth' : 'pub'}`;
      const existing = pwMirrorInFlight.get(flightKey);
      if (existing) return existing;

      const flight = (async () => {
        const result = await pwDirect.getBatchInfo(batchId, pwToken);
        const json = result.payload || {};
        if (result.status !== 200 || !json?.success) {
          return {
            status: result.status || 502,
            payload: {
              success: false,
              needsPwLogin: Boolean(json?.needsPwLogin),
              message: json?.message || 'Could not load PW Backup batch details.',
            },
          };
        }
        const fallbackSubBatches = (pwMirrorSubBatchesMap.get(batchId) || [])
          .map((sb: any) => ({
            _id: String(sb?.batchId || sb?._id || sb?.id || ''),
            batchId: String(sb?.batchId || sb?._id || sb?.id || ''),
            name: String(sb?.name || sb?.title || 'Included Batch'),
            byName: String(sb?.byName || ''),
            previewImage: sb?.previewImage || null,
          }))
          .filter((sb: any) => sb._id);
        const mahapackBatches =
          Array.isArray(json.mahapackBatches) && json.mahapackBatches.length > 0
            ? json.mahapackBatches
            : fallbackSubBatches;
        const payload = {
          success: true,
          source: 'backup',
          batch: json.batch,
          subjects: Array.isArray(json.subjects) ? json.subjects : [],
          mahapackBatches,
          announcements: Array.isArray(json.announcements) ? json.announcements : [],
          announcementsNeedsLogin: Boolean(json.announcementsNeedsLogin),
          faqs: Array.isArray(json.faqs) ? json.faqs : [],
        };
        if (!pwToken) {
          pwMirrorCache.set(`pwm:info:${batchId}`, { data: payload, savedAt: Date.now() });
          writeVaultJson(`pwm:info:${batchId}`, payload);
        }
        return { status: 200, payload };
      })().finally(() => {
        pwMirrorInFlight.delete(flightKey);
      });

      pwMirrorInFlight.set(flightKey, flight);
      return flight;
    };

    try {
      if (!pwToken) {
        const mem = pwMirrorCache.get(`pwm:info:${batchId}`);
        if (mem?.data?.success) {
          if (Date.now() - mem.savedAt >= PWM_DATA_FRESH_MS) {
            void fetchInfoFresh().catch(() => {});
          }
          res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
          return res.json(mem.data);
        }
        const vaulted = readVaultJson<any>(`pwm:info:${batchId}`, PWM_DATA_STALE_MS);
        if (vaulted?.data?.success) {
          pwMirrorCache.set(`pwm:info:${batchId}`, { data: vaulted.data, savedAt: vaulted.savedAt });
          if (Date.now() - vaulted.savedAt >= PWM_DATA_FRESH_MS) {
            void fetchInfoFresh().catch(() => {});
          }
          res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
          return res.json(vaulted.data);
        }
      }

      const outcome = await fetchInfoFresh();
      if (outcome.status === 200 && !pwToken) {
        res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      }
      return res.status(outcome.status).json(outcome.payload);
    } catch {
      return res.status(502).json({
        success: false,
        message: 'Failed to reach PW Backup batch service.',
      });
    }
  });

  app.get('/api/platform/pw-mirror/batch/:batchId/topics', requireInstituteUnlock, async (req, res) => {
    const batchId = String(req.params.batchId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const page = Math.max(1, Math.min(50, Number(req.query.page || 1)));
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(batchId) || !/^[a-zA-Z0-9_-]{1,120}$/.test(subjectId)) {
      return res.status(400).json({ success: false, message: 'Invalid batchId or subjectId.' });
    }
    const mirrorToken = String(req.headers['x-pwm-token'] || '').trim().slice(0, 2000);
    const pwToken = String(req.headers['x-pw-token'] || '').trim().slice(0, 2000);

    if (mirrorToken) {
      try {
        const up = await callPwMirrorUpstream(
          `/api/SubjectInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(
            subjectId
          )}&page=${page}`,
          mirrorToken
        );
        const list = up.json?.data || up.json?.topics;
        if (up.ok && Array.isArray(list)) {
          return res.json({
            success: true,
            source: 'mirror',
            topics: list,
            paginate: up.json?.paginate || null,
          });
        }
      } catch {
        // fallback below
      }
    }

    if (!pwDirect) {
      return res.status(502).json({ success: false, message: 'PW Backup chapters service unavailable.' });
    }

    const cacheKey = `pwm:topics:${batchId}:${subjectId}:${page}`;
    const fetchTopicsFresh = async () => {
      const flightKey = `${cacheKey}:${pwToken ? 'auth' : 'pub'}`;
      const existing = pwMirrorInFlight.get(flightKey);
      if (existing) return existing;

      const flight = (async () => {
        const result = await pwDirect.getTopics(batchId, subjectId, String(page), pwToken);
        const json = result.payload || {};
        if (result.status !== 200 || !json?.success) {
          return {
            status: result.status || 502,
            payload: {
              success: false,
              needsPwLogin: Boolean(json?.needsPwLogin),
              message: json?.message || 'Could not load PW Backup chapters.',
            },
          };
        }
        const payload = {
          success: true,
          source: 'backup',
          topics: Array.isArray(json.topics) ? json.topics : [],
          paginate: json.paginate || null,
        };
        if (!pwToken) {
          pwMirrorCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          writeVaultJson(cacheKey, payload);
        }
        return { status: 200, payload };
      })().finally(() => {
        pwMirrorInFlight.delete(flightKey);
      });

      pwMirrorInFlight.set(flightKey, flight);
      return flight;
    };

    try {
      if (!pwToken) {
        const mem = pwMirrorCache.get(cacheKey);
        if (mem?.data?.success) {
          if (Date.now() - mem.savedAt >= PWM_DATA_FRESH_MS) {
            void fetchTopicsFresh().catch(() => {});
          }
          res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
          return res.json(mem.data);
        }
        const vaulted = readVaultJson<any>(cacheKey, PWM_DATA_STALE_MS);
        if (vaulted?.data?.success) {
          pwMirrorCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
          if (Date.now() - vaulted.savedAt >= PWM_DATA_FRESH_MS) {
            void fetchTopicsFresh().catch(() => {});
          }
          res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
          return res.json(vaulted.data);
        }
      }

      const outcome = await fetchTopicsFresh();
      if (outcome.status === 200 && !pwToken) {
        res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      }
      return res.status(outcome.status).json(outcome.payload);
    } catch {
      return res.status(502).json({
        success: false,
        message: 'Failed to load PW Backup chapters.',
      });
    }
  });

  app.get('/api/platform/pw-mirror/batch/:batchId/contents', requireInstituteUnlock, async (req, res) => {
    const batchId = String(req.params.batchId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const topicId = String(req.query.topicId || '').trim();
    const rawType = String(req.query.contentType || 'videos').trim();
    const contentType = ['videos', 'notes', 'DppNotes', 'DppVideos', 'DppQuiz'].includes(rawType)
      ? rawType
      : 'videos';
    const page = Math.max(1, Math.min(50, Number(req.query.page || 1)));

    if (
      !/^[a-zA-Z0-9_-]{4,80}$/.test(batchId) ||
      !/^[a-zA-Z0-9_-]{1,120}$/.test(subjectId) ||
      !/^[a-zA-Z0-9_-]{1,120}$/.test(topicId)
    ) {
      return res.status(400).json({ success: false, message: 'Invalid query parameters.' });
    }

    const mirrorToken = String(req.headers['x-pwm-token'] || '').trim().slice(0, 2000);
    const pwToken = String(req.headers['x-pw-token'] || '').trim().slice(0, 2000);

    if (mirrorToken) {
      try {
        const up = await callPwMirrorUpstream(
          `/api/TopicInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(
            subjectId
          )}&TopicId=${encodeURIComponent(topicId)}&ContentType=${encodeURIComponent(
            contentType
          )}&page=${page}`,
          mirrorToken
        );
        const list = up.json?.data || up.json?.items;
        if (up.ok && Array.isArray(list)) {
          return res.json({
            success: true,
            source: 'mirror',
            items: list,
            paginate: up.json?.paginate || null,
          });
        }
      } catch {
        // fallback below
      }
    }

    if (!pwDirect) {
      return res.status(502).json({ success: false, message: 'PW Backup contents service unavailable.' });
    }

    const cacheKey = `pwm:cnt:${batchId}:${subjectId}:${topicId}:${contentType}:${page}`;
    const fetchContentsFresh = async () => {
      const flightKey = `${cacheKey}:${pwToken ? 'auth' : 'pub'}`;
      const existing = pwMirrorInFlight.get(flightKey);
      if (existing) return existing;

      const flight = (async () => {
        const result = await pwDirect.getContents(
          batchId,
          subjectId,
          topicId,
          contentType,
          String(page),
          pwToken
        );
        const json = result.payload || {};
        if (result.status !== 200 || !json?.success) {
          return {
            status: result.status || 502,
            payload: {
              success: false,
              needsPwLogin: Boolean(json?.needsPwLogin),
              message: json?.message || 'Could not load PW Backup lectures or notes.',
            },
          };
        }
        const payload = {
          success: true,
          source: 'backup',
          items: Array.isArray(json.items) ? json.items : [],
          paginate: json.paginate || null,
        };
        if (!pwToken) {
          pwMirrorCache.set(cacheKey, { data: payload, savedAt: Date.now() });
          writeVaultJson(cacheKey, payload);
        }
        return { status: 200, payload };
      })().finally(() => {
        pwMirrorInFlight.delete(flightKey);
      });

      pwMirrorInFlight.set(flightKey, flight);
      return flight;
    };

    try {
      if (!pwToken) {
        const mem = pwMirrorCache.get(cacheKey);
        if (mem?.data?.success) {
          if (Date.now() - mem.savedAt >= PWM_DATA_FRESH_MS) {
            void fetchContentsFresh().catch(() => {});
          }
          res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
          return res.json(mem.data);
        }
        const vaulted = readVaultJson<any>(cacheKey, PWM_DATA_STALE_MS);
        if (vaulted?.data?.success) {
          pwMirrorCache.set(cacheKey, { data: vaulted.data, savedAt: vaulted.savedAt });
          if (Date.now() - vaulted.savedAt >= PWM_DATA_FRESH_MS) {
            void fetchContentsFresh().catch(() => {});
          }
          res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
          return res.json(vaulted.data);
        }
      }

      const outcome = await fetchContentsFresh();
      if (outcome.status === 200 && !pwToken) {
        res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      }
      return res.status(outcome.status).json(outcome.payload);
    } catch {
      return res.status(502).json({
        success: false,
        message: 'Failed to load PW Backup contents.',
      });
    }
  });

  app.get('/api/platform/admin/ad-config', requireAdminUser, (_req, res) => {
    return res.json({
      success: true,
      config: getAdConfig(),
      stats: getAdStats(),
    });
  });

  app.put('/api/platform/admin/ad-config', requireAdminUser, (req, res) => {
    const b = req.body || {};
    const prev = getAdConfig();
    const rawClick = String(b.adClickUrl ?? prev.adClickUrl).trim();
    const rawBanner = String(b.bannerImageUrl ?? prev.bannerImageUrl).trim();
    const rawShortenerUrl = String(b.shortenerUrl ?? prev.shortenerUrl).trim();
    const rawShortenerApi = String(b.shortenerApiUrl ?? prev.shortenerApiUrl).trim();

    const sanitizedClick = rawClick ? sanitizeSafeHttpUrl(rawClick) : '';
    const sanitizedBanner = rawBanner ? sanitizeSafeHttpUrl(rawBanner) : '';
    const sanitizedShortenerUrl = rawShortenerUrl ? sanitizeSafeHttpUrl(rawShortenerUrl) : '';
    const sanitizedShortenerApi = rawShortenerApi ? sanitizeSafeHttpUrl(rawShortenerApi) : '';

    if (rawClick && !sanitizedClick) {
      return res.status(400).json({
        success: false,
        message: 'Ad / SmartLink URL must start with https:// or http://.',
      });
    }
    if (rawBanner && !sanitizedBanner) {
      return res.status(400).json({
        success: false,
        message: 'Banner Image URL must start with https:// or http://.',
      });
    }
    if (rawShortenerUrl && !sanitizedShortenerUrl) {
      return res.status(400).json({
        success: false,
        message: 'Shortener URL must start with https:// or http://.',
      });
    }
    if (rawShortenerApi && !sanitizedShortenerApi) {
      return res.status(400).json({
        success: false,
        message: 'Shortener API URL must start with https:// or http://.',
      });
    }

    const rawAdsenseClient = String(b.adsenseClientId ?? prev.adsenseClientId).trim();
    const rawAdsenseSlot = String(b.adsenseSlotId ?? prev.adsenseSlotId).trim();
    if (rawAdsenseClient && !/^ca-pub-\d{10,20}$/.test(rawAdsenseClient)) {
      return res.status(400).json({
        success: false,
        message: 'AdSense Publisher ID must look like ca-pub-1234567890123456.',
      });
    }
    if (rawAdsenseSlot && !/^\d{5,20}$/.test(rawAdsenseSlot)) {
      return res.status(400).json({
        success: false,
        message: 'AdSense Slot ID must contain digits only.',
      });
    }

    const provider: AdProviderType =
      b.provider === 'adsense' || b.provider === 'custom_banner' ? b.provider : 'smartlink';

    const nextConfig: PlatformAdConfig = {
      enabled: b.enabled !== undefined ? Boolean(b.enabled) : prev.enabled,
      provider,
      sponsorTitle: String(b.sponsorTitle || prev.sponsorTitle).trim().slice(0, 140),
      sponsorSubtitle: String(b.sponsorSubtitle || prev.sponsorSubtitle).trim().slice(0, 280),
      adClickUrl: sanitizedClick,
      bannerImageUrl: sanitizedBanner,
      adsenseClientId: rawAdsenseClient,
      adsenseSlotId: rawAdsenseSlot,
      countdownSeconds: Math.min(45, Math.max(5, Number(b.countdownSeconds || prev.countdownSeconds))),
      unlockHours: Math.min(168, Math.max(1, Number(b.unlockHours || prev.unlockHours))),
      shortenerEnabled:
        b.shortenerEnabled !== undefined ? Boolean(b.shortenerEnabled) : prev.shortenerEnabled,
      shortenerUrl: sanitizedShortenerUrl,
      shortenerApiUrl: sanitizedShortenerApi,
      customAccessKey: String(b.customAccessKey ?? prev.customAccessKey).trim().slice(0, 64),
      updatedAt: Date.now(),
    };

    writeVaultJson(AD_CONFIG_KEY, nextConfig);
    return res.json({
      success: true,
      config: nextConfig,
      stats: getAdStats(),
    });
  });

  // 14. Multi-Institute In-App Portal Routes (RWA, Mission Jeet, Science & Fun, Master Sahab, Vibrant, Yes Officer, Sachin, Selection Way, Futurekul)
  registerInstituteRoutes(app);
}
