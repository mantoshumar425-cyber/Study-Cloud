import crypto from 'crypto';
import type express from 'express';

// Default salted scrypt digest (64-byte derived key); overridden whenever INSTITUTE_LOCK_PASSWORD is set in process.env.
const DEFAULT_LOCK_SALT = 'd51f6d85a9e7f9dbd87c27d550aacea1';
const DEFAULT_LOCK_HASH =
  '9c59842bc86c3e241f0443f03fab243f41ebf61997666fa064293ab60bc452a8540fb45bab80eee3ec03f6f101917e9dea1745fcc6e5c718d57e3837c84cb332';

function getSessionSigningSecret(): string {
  const explicit = String(process.env.INSTITUTE_SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  return crypto
    .createHmac('sha256', DEFAULT_LOCK_HASH)
    .update(`sc_inst_v1:${DEFAULT_LOCK_SALT}:${process.env.INSTITUTE_LOCK_PASSWORD || ''}`)
    .digest('hex');
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours per unlocked session
const MEDIA_TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours per signed video/PDF link

// Brute-force lockout tracker per client IP
const MAX_FAILED_ATTEMPTS = 12;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const LOCKOUT_DURATION_MS = 90 * 1000;

interface AttemptRecord {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

const attemptStore = new Map<string, AttemptRecord>();

// Server-side registry of protected external coaching portal URLs (only returned after unlock)
export const PROTECTED_EXTERNAL_PORTALS: Record<string, string> = {
  'next-toppers': 'https://nt.studybeepro.site',
  'selection-way': 'https://selectionway.studybeepro.site/',
  'pw-mirror': 'https://physicswallah.studybeepro.in',
  'bee-books': 'https://books.studybeepro.site/',
  rwa: 'https://rwa.studybeepro.site',
  'mission-jeet': 'https://missionjeet.studybeepro.site/',
  'yes-officer': 'https://studybeepro.site/yesoff',
  'study-fun': 'https://sf.studybeepro.site/',
  futurekul: 'https://studybeepro.site/futurekul/',
  'master-sahab': 'https://studybeepro.site/mastersahab',
  vibrant: 'https://studybeepro.site/vibrante',
  'sachin-academy': 'https://studybeepro.site/sachinacademy',
  'unacademy-offline': 'https://studybeepro.site/of-unc',
  'unacademy-online': 'https://unc-bee.pages.dev/',
};

function getClientKey(req: express.Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
  return fwd || req.ip || req.socket?.remoteAddress || 'unknown';
}

function timingSafeHexEqual(hexA: string, hexB: string): boolean {
  if (!hexA || !hexB || hexA.length !== hexB.length) return false;
  try {
    const bufA = Buffer.from(hexA, 'hex');
    const bufB = Buffer.from(hexB, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function normalizeEnvLockPassword(): string {
  let val = String(process.env.INSTITUTE_LOCK_PASSWORD || '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
    (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

export function verifyInstitutePassword(candidate: string): boolean {
  const raw = String(candidate ?? '');
  const trimmed = raw.trim();
  if (!trimmed || raw.length > 128) return false;

  const candidates = raw === trimmed ? [raw] : [raw, trimmed];
  for (const c of candidates) {
    const derived = crypto.scryptSync(c, DEFAULT_LOCK_SALT, 64).toString('hex');
    if (timingSafeHexEqual(derived, DEFAULT_LOCK_HASH)) {
      return true;
    }
  }

  const envOverride = normalizeEnvLockPassword();
  if (
    envOverride &&
    !/^(my_.*|your_.*|placeholder|changeme|example|test|dummy)$/i.test(envOverride)
  ) {
    const salt = crypto.randomBytes(16).toString('hex');
    const b = crypto.scryptSync(envOverride, salt, 64).toString('hex');
    for (const c of candidates) {
      const a = crypto.scryptSync(c, salt, 64).toString('hex');
      if (timingSafeHexEqual(a, b)) return true;
    }
  }

  return false;
}

function signHmac(data: string): string {
  return crypto.createHmac('sha256', getSessionSigningSecret()).update(data).digest('base64url');
}

function timingSafeStrEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function issueInstituteSessionToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      scope: 'institutes',
      jti: crypto.randomBytes(12).toString('hex'),
      iat: now,
      exp: expiresAt,
    })
  ).toString('base64url');
  const sig = signHmac(`inst_sess:${payload}`);
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifyInstituteSessionToken(token: string): { valid: boolean; expiresAt?: number } {
  try {
    const raw = String(token || '').trim();
    const parts = raw.split('.');
    if (parts.length !== 2) return { valid: false };
    const [payload, sig] = parts;
    if (!payload || !sig) return { valid: false };
    const expectedSig = signHmac(`inst_sess:${payload}`);
    if (!timingSafeStrEqual(sig, expectedSig)) return { valid: false };

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (decoded?.v !== 1 || decoded?.scope !== 'institutes') return { valid: false };
    const exp = Number(decoded?.exp || 0);
    if (!Number.isFinite(exp) || exp <= Date.now()) return { valid: false };
    return { valid: true, expiresAt: exp };
  } catch {
    return { valid: false };
  }
}

export function extractInstituteCookieToken(req: express.Request): string {
  const cookieHeader = String(req.headers.cookie || '');
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === 'sc_inst_token' && rest.length > 0) {
      try {
        const val = decodeURIComponent(rest.join('=')).trim();
        if (val) return val;
      } catch {
        // ignore malformed cookie
      }
    }
  }
  return '';
}

export function extractInstituteToken(req: express.Request): string {
  const custom = String(req.headers['x-institute-token'] || '').trim();
  if (custom) return custom;
  const auth = String(req.headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, '').trim();
  }
  const cookieTok = extractInstituteCookieToken(req);
  if (cookieTok) return cookieTok;
  return '';
}

export function isRequestInstituteUnlocked(req: express.Request): {
  unlocked: boolean;
  expiresAt?: number;
} {
  const candidates = [
    String(req.headers['x-institute-token'] || '').trim(),
    /^Bearer\s+/i.test(String(req.headers.authorization || '').trim())
      ? String(req.headers.authorization || '').trim().replace(/^Bearer\s+/i, '').trim()
      : '',
    extractInstituteCookieToken(req),
  ].filter(Boolean);

  for (const token of candidates) {
    const check = verifyInstituteSessionToken(token);
    if (check.valid) {
      return { unlocked: true, expiresAt: check.expiresAt };
    }
  }
  return { unlocked: false };
}

export const requireInstituteUnlock: express.RequestHandler = (req, res, next) => {
  const status = isRequestInstituteUnlocked(req);
  if (!status.unlocked) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(401).json({
      success: false,
      code: 'INSTITUTE_LOCKED',
      message: 'Institutes locked hain. Access karne ke liye password enter karein.',
    });
  }
  return next();
};

// Signed media proxy token (itok) for <video>, <a>, PDF.js & ffmpeg subrequests where custom headers aren't sent
export function mintMediaToken(ref: string, scopeHost = ''): string {
  const exp = Date.now() + MEDIA_TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(6).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({
      r: String(ref || '').slice(0, 48),
      h: String(scopeHost || '').slice(0, 96),
      e: exp,
      n: nonce,
    })
  ).toString('base64url');
  const sig = signHmac(`inst_media:${payload}`);
  return `${payload}.${sig}`;
}

export function verifyMediaToken(itok: string, expectedRef?: string): boolean {
  try {
    const raw = String(itok || '').trim();
    const parts = raw.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    if (!payload || !sig) return false;
    const expectedSig = signHmac(`inst_media:${payload}`);
    if (!timingSafeStrEqual(sig, expectedSig)) return false;

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const exp = Number(decoded?.e || 0);
    if (!Number.isFinite(exp) || exp <= Date.now()) return false;
    if (expectedRef && decoded?.r && String(decoded.r) !== String(expectedRef)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function signInstituteProxyUrl(proxyUrl: string, ref: string, targetUrl = ''): string {
  if (!proxyUrl) return '';
  let host = '';
  try {
    if (targetUrl) host = new URL(targetUrl).hostname;
  } catch {
    host = '';
  }
  const itok = mintMediaToken(ref, host);
  const sep = proxyUrl.includes('?') ? '&' : '?';
  return `${proxyUrl}${sep}itok=${encodeURIComponent(itok)}`;
}

export function hasValidInstituteMediaAccess(
  req: express.Request,
  refTag: string
): boolean {
  if (isRequestInstituteUnlocked(req).unlocked) return true;
  const itok = String(req.query.itok || '').trim();
  if (itok && verifyMediaToken(itok, refTag || undefined)) return true;
  return false;
}

export function registerInstituteAuthRoutes(app: express.Application): void {
  app.get('/api/platform/institutes/status', (req, res) => {
    const check = isRequestInstituteUnlocked(req);
    return res.json({
      success: true,
      unlocked: check.unlocked,
      expiresAt: check.expiresAt || null,
    });
  });

  app.post('/api/platform/institutes/unlock', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const clientIp = getClientKey(req);
    const now = Date.now();
    const rec = attemptStore.get(clientIp);

    if (rec && rec.lockedUntil > now) {
      const waitSecs = Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000));
      return res.status(429).json({
        success: false,
        code: 'RATE_LIMITED',
        retryAfterSecs: waitSecs,
        message: `Bahut zyada galat password try hue. ${waitSecs}s baad dubara koshish karein.`,
      });
    }

    let bodyObj: any = req.body;
    if (typeof bodyObj === 'string') {
      try {
        bodyObj = JSON.parse(bodyObj);
      } catch {
        bodyObj = {};
      }
    } else if (Buffer.isBuffer(bodyObj)) {
      try {
        bodyObj = JSON.parse(bodyObj.toString('utf8'));
      } catch {
        bodyObj = {};
      }
    }
    const password = String(bodyObj?.password ?? '');
    if (!verifyInstitutePassword(password)) {
      const prev =
        rec && now - rec.windowStart <= ATTEMPT_WINDOW_MS
          ? rec
          : { failures: 0, windowStart: now, lockedUntil: 0 };
      const failures = prev.failures + 1;
      const lockedUntil = failures >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_DURATION_MS : 0;
      attemptStore.set(clientIp, {
        failures,
        windowStart: prev.windowStart,
        lockedUntil,
      });
      const remaining = Math.max(0, MAX_FAILED_ATTEMPTS - failures);
      return res.status(401).json({
        success: false,
        code: 'INVALID_PASSWORD',
        remainingAttempts: remaining,
        message:
          lockedUntil > 0
            ? 'Password galat hai. 12 galat attempts ke baad lock 90 seconds ke liye activate ho gaya hai.'
            : `Galat password! Dobara sahi password daalein (${remaining} attempts bache hain).`,
      });
    }

    attemptStore.delete(clientIp);
    const session = issueInstituteSessionToken();
    const isHttps =
      req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
    res.cookie('sc_inst_token', session.token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      ...(isHttps ? { secure: true } : {}),
    });
    return res.json({
      success: true,
      unlocked: true,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/platform/institutes/lock', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.clearCookie('sc_inst_token', { path: '/' });
    return res.json({ success: true, unlocked: false });
  });

  // Protected external portal URLs (only available after password verification)
  app.get('/api/platform/institutes/portals', requireInstituteUnlock, (_req, res) => {
    return res.json({
      success: true,
      urls: PROTECTED_EXTERNAL_PORTALS,
    });
  });

  // Sign a proxy URL (/api/hls-proxy or /api/pdf-proxy) for an unlocked user session
  app.post('/api/platform/institutes/sign-proxy', requireInstituteUnlock, (req, res) => {
    const rawUrl = String(req.body?.proxyUrl || '').trim();
    const ref = String(req.body?.ref || 'inst').trim().slice(0, 48);
    if (!rawUrl.startsWith('/api/hls-proxy') && !rawUrl.startsWith('/api/pdf-proxy')) {
      return res.status(400).json({ success: false, message: 'Invalid proxy URL.' });
    }
    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      const targetUrl = parsed.searchParams.get('url') || '';
      const cleanProxy = `${parsed.pathname}?${parsed.searchParams.toString()}`;
      const signed = signInstituteProxyUrl(cleanProxy, ref, targetUrl);
      return res.json({ success: true, signedUrl: signed });
    } catch {
      return res.status(400).json({ success: false, message: 'Malformed proxy URL.' });
    }
  });
}
