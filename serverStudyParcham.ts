import crypto from 'crypto';
import {
  isCircuitOpen,
  readVaultJson,
  recordUpstreamFailure,
  recordUpstreamSuccess,
  writeVaultJson,
} from './serverVault.ts';

export const STUDYPARCHAM_PW_API = 'https://pw.studyparcham.in/api/data';
export const STUDYPARCHAM_PI_API = 'https://pi.studyparcham.in/api/data';
export const STUDYPARCHAM_PI_HOSTS = [
  { api: 'https://pi.studyparcham.in/api/data', origin: 'https://pi.studyparcham.in', referer: 'https://pi.studyparcham.in/' },
  { api: 'https://pi.studyparcham.site/api/data', origin: 'https://pi.studyparcham.site', referer: 'https://pi.studyparcham.site/' },
];
export const STUDYPARCHAM_VIDEO_API = 'https://pw.studyparcham.in/api/video/';
const SP_VIDEO_SECRET = 'SP_X_NODE_V2_MASTER_2026xuthuxmadman';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface StudyParchamResult<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  raw: any;
  errorText: string;
  fromVault?: boolean;
}

const batchDetailsCache = new Map<string, { details: any; savedAt: number }>();
const BATCH_DETAILS_CACHE_MS = 5 * 60 * 1000;

interface CachedCloudfrontSig {
  batchId: string;
  subjectId: string;
  videoId: string;
  signedQuery: string;
  expiresAt: number;
  refreshedAt: number;
}

const cfSigCache = new Map<string, CachedCloudfrontSig>();
const cfRefreshInFlight = new Map<string, Promise<string | null>>();

function getCfRootFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (!/cloudfront\.net/i.test(parsed.hostname)) return '';
    const hlsIdx = parsed.pathname.indexOf('/hls/');
    if (hlsIdx !== -1) {
      return `${parsed.origin}${parsed.pathname.slice(0, hlsIdx + 1)}`;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 1) {
      return `${parsed.origin}/${parts[0]}/`;
    }
    return '';
  } catch {
    return '';
  }
}

function extractCloudFrontExpiryMs(
  signedQuery: string,
  fullUrl: string,
  rawExpireAt?: unknown
): number {
  const candidates: number[] = [];
  const numRaw = Number(rawExpireAt || 0);
  if (Number.isFinite(numRaw) && numRaw > 0) {
    candidates.push(numRaw < 1e12 ? numRaw * 1000 : numRaw);
  }

  for (const source of [signedQuery, fullUrl]) {
    if (!source) continue;
    try {
      const qs = source.includes('://')
        ? new URL(source).searchParams
        : new URLSearchParams(source.startsWith('?') ? source.slice(1) : source);

      const expParam = Number(qs.get('Expires') || 0);
      if (Number.isFinite(expParam) && expParam > 0) {
        candidates.push(expParam < 1e12 ? expParam * 1000 : expParam);
      }

      const policyRaw = qs.get('Policy') || '';
      if (policyRaw) {
        // CloudFront custom policy base64 encodes + -> -, = -> _, / -> ~
        const stdB64 = policyRaw.replace(/-/g, '+').replace(/_/g, '=').replace(/~/g, '/');
        const decoded = Buffer.from(stdB64, 'base64').toString('utf8');
        const parsedPolicy = JSON.parse(decoded);
        const epochSec = Number(
          parsedPolicy?.Statement?.[0]?.Condition?.DateLessThan?.['AWS:EpochTime'] || 0
        );
        if (Number.isFinite(epochSec) && epochSec > 0) {
          candidates.push(epochSec < 1e12 ? epochSec * 1000 : epochSec);
        }
      }
    } catch {
      // ignore malformed URL/Policy
    }
  }

  const now = Date.now();
  const validFuture = candidates.filter((ts) => Number.isFinite(ts) && ts > now + 5000);
  if (validFuture.length > 0) {
    return Math.min(...validFuture);
  }
  return now + 90 * 1000;
}

export function isStudyParchamCfUrl(rawUrl: string): boolean {
  const root = getCfRootFromUrl(rawUrl);
  return Boolean(root && cfSigCache.has(root));
}

function decryptStudyParchamVideoPayload(encryptedB64: string): any {
  const raw = Buffer.from(encryptedB64, 'base64');
  const iv = raw.subarray(0, 12);
  const cipherAndTag = raw.subarray(12);
  const tag = cipherAndTag.subarray(cipherAndTag.length - 16);
  const ciphertext = cipherAndTag.subarray(0, cipherAndTag.length - 16);
  const key = crypto.createHash('sha256').update(SP_VIDEO_SECRET).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(plain);
}

export interface StudyParchamVideoStreamResult {
  ok: boolean;
  url: string;
  signedQuery: string;
  drmType?: string;
  keyIdB64?: string;
  keyValB64?: string;
  expiresAt?: number;
}

const spStreamInFlight = new Map<string, Promise<StudyParchamVideoStreamResult>>();

// Verified active StudyParcham batches that can sign any isFree/shared PW lecture when a batchId is missing from SP's pool
const SP_ACTIVE_FALLBACK_BATCH_IDS = [
  '6a8553ac1ce4c7917edf656c', // BPSC TRE 4.0 GS
  '673b3aa287f8c1497d50f944', // Bihar Mahapack
  '6afd667413c7439a07979336', // CLAT PRO 2028
  '6729c45b0f9806a8f43cb205', // Teaching Mahapack
];

const SP_KNOWN_UNMAPPED_BATCH_IDS = new Set<string>([
  '699d831e406ea7f6ca34fcf0', // BPSC TRE 4.0 2026 SST (9-10)
]);
const unmappedBatchCache = new Map<string, number>();

function isBatchKnownUnmapped(batchId: string): boolean {
  if (!batchId) return false;
  if (SP_KNOWN_UNMAPPED_BATCH_IDS.has(batchId)) return true;
  const exp = unmappedBatchCache.get(batchId) || 0;
  if (exp > Date.now()) return true;
  if (exp > 0) unmappedBatchCache.delete(batchId);
  return false;
}

export async function resolveStudyParchamVideoStream(params: {
  batchId: string;
  subjectId?: string;
  videoId: string;
  findKey?: string;
  videoDetailsId?: string;
  extraIds?: string[];
  extraBatchIds?: string[];
  forceRefresh?: boolean;
}): Promise<StudyParchamVideoStreamResult> {
  const batchId = String(params.batchId || '').trim();
  const rawSubjectId = String(params.subjectId || '').trim();
  const forceRefresh = Boolean(params.forceRefresh);
  const candidateIds = Array.from(
    new Set(
      [params.videoId, params.findKey, params.videoDetailsId, ...(params.extraIds || [])]
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 6);
  const extraBatchIds = Array.from(
    new Set(
      (params.extraBatchIds || [])
        .map((id) => String(id || '').trim())
        .filter((id) => id && id !== batchId)
    )
  );
  if (!batchId || candidateIds.length === 0) {
    return { ok: false, url: '', signedQuery: '' };
  }

  // Return unexpired cached signed URL immediately unless forceRefresh is explicitly requested
  const cacheKey = `sp_stream:${batchId}:${candidateIds.join('|')}`;
  if (!forceRefresh) {
    for (const cid of candidateIds) {
      const cachedStream = readVaultJson<StudyParchamVideoStreamResult & { resolvedBatchId?: string }>(
        `sp_stream:${batchId}:${cid}`
      );
      if (
        cachedStream?.data?.ok &&
        cachedStream.data.url &&
        cachedStream.data.expiresAt &&
        Date.now() < cachedStream.data.expiresAt - 20000
      ) {
        const cfRoot = getCfRootFromUrl(cachedStream.data.url);
        if (cfRoot && cachedStream.data.signedQuery && !cfSigCache.has(cfRoot)) {
          cfSigCache.set(cfRoot, {
            batchId: cachedStream.data.resolvedBatchId || batchId,
            subjectId: rawSubjectId || 'ABC',
            videoId: cid,
            signedQuery: cachedStream.data.signedQuery,
            expiresAt: cachedStream.data.expiresAt,
            refreshedAt: cachedStream.savedAt || Date.now(),
          });
        }
        return cachedStream.data;
      }
    }
  }

  const inFlightKey = forceRefresh ? `${cacheKey}:refresh` : cacheKey;
  const existingInFlight = spStreamInFlight.get(inFlightKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  if (!forceRefresh && isCircuitOpen('studyparcham_video')) {
    return { ok: false, url: '', signedQuery: '' };
  }

  const workPromise = (async (): Promise<StudyParchamVideoStreamResult> => {
    let subjectId = 'ABC';
    if (rawSubjectId) {
      if (/^[a-f0-9]{24}$/i.test(rawSubjectId)) {
        subjectId = rawSubjectId;
      } else {
        const syncResolved = resolveStudyParchamSubjectIdSync(batchId, rawSubjectId);
        if (syncResolved && /^[a-f0-9]{24}$/i.test(syncResolved)) {
          subjectId = syncResolved;
        } else {
          // Cold cache fallback: resolve slug -> 24-hex Mongo subjectId quickly (max 2.5s)
          // because pw.studyparcham.in/api/video/ rejects slug strings with HTTP 500
          const asyncResolved = await Promise.race([
            resolveStudyParchamSubjectId(batchId, rawSubjectId).catch(() => rawSubjectId),
            new Promise<string>((r) => setTimeout(() => r(rawSubjectId), 2500)),
          ]);
          subjectId = asyncResolved || rawSubjectId;
        }
      }
    }

    let sawHardUpstreamError = false;
    let sawTransientPw403 = false;
    let sawCloudflareBlock = false;
    let sawBatchNotFound = false;

    const parseSpStreamJson = (
      json: any,
      cid: string,
      usedBatchId: string
    ): StudyParchamVideoStreamResult => {
      let payload = json;
      if (json?.encryptedData) {
        payload = decryptStudyParchamVideoPayload(String(json.encryptedData));
      }

      const d = payload?.data || payload;
      const baseUrl = String(d?.url || '').trim();
      const signedQueryRaw = String(d?.signedUrl || '').trim();
      if (!baseUrl) {
        throw new Error('Empty stream url');
      }

      const signedQuery = signedQueryRaw.startsWith('?')
        ? signedQueryRaw.slice(1)
        : signedQueryRaw;
      const fullUrl =
        signedQuery && !baseUrl.includes('Signature=')
          ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${signedQuery}`
          : baseUrl;

      const expiresAt = extractCloudFrontExpiryMs(signedQuery, fullUrl, d?.signatureExpireAt);
      const cfRoot = getCfRootFromUrl(baseUrl);
      if (cfRoot && signedQuery) {
        cfSigCache.set(cfRoot, {
          batchId: usedBatchId,
          subjectId,
          videoId: cid,
          signedQuery,
          expiresAt,
          refreshedAt: Date.now(),
        });
      }

      const drm = d?.drmDetails || {};
      const result: StudyParchamVideoStreamResult & { resolvedBatchId?: string } = {
        ok: true,
        url: fullUrl,
        signedQuery,
        drmType: String(d?.drmType || drm?.type || ''),
        keyIdB64: String(d?.keyId || drm?.kid || drm?.keyId || ''),
        keyValB64: String(d?.key || drm?.key || drm?.keyValue || ''),
        expiresAt,
        resolvedBatchId: usedBatchId,
      };
      recordUpstreamSuccess('studyparcham_video');
      writeVaultJson(`sp_stream:${batchId}:${candidateIds[0]}`, result);
      if (cid !== candidateIds[0]) {
        writeVaultJson(`sp_stream:${batchId}:${cid}`, result);
      }
      return result;
    };

    const tryCandidate = async (
      cid: string,
      targetBatchId = batchId,
      timeoutMs = 8500
    ): Promise<StudyParchamVideoStreamResult> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const ts = Math.floor(Date.now() / 1000).toString();
        const sig = crypto
          .createHmac('sha256', SP_VIDEO_SECRET)
          .update(`${ts}${SP_VIDEO_SECRET}`)
          .digest('hex');

        const qs = new URLSearchParams({
          batchId: targetBatchId,
          contentId: cid,
          subjectId,
          batch_id: targetBatchId,
          video_id: cid,
          subject_id: subjectId,
        });

        const res = await fetch(`${STUDYPARCHAM_VIDEO_API}?${qs.toString()}`, {
          signal: controller.signal,
          headers: {
            'x-sp-time': ts,
            'x-sp-signature': sig,
            Origin: 'https://pw.studyparcham.in',
            Referer: 'https://pw.studyparcham.in/',
            Accept: 'application/json, text/plain, */*',
            'User-Agent': DEFAULT_UA,
          },
        });

        const rawText = await res.text().catch(() => '');
        if (res.status === 403 && /cloudflare|attention required|just a moment/i.test(rawText)) {
          sawCloudflareBlock = true;
          recordUpstreamFailure('studyparcham_video', 'Cloudflare 403', true);
          throw new Error('Cloudflare 403');
        }
        let json: any = null;
        try {
          json = JSON.parse(rawText);
        } catch {
          json = null;
        }
        if (!res.ok || !json) {
          const debugApi2 = json?.debug_errors?.api2 || json?.debug_errors?.api1 || null;
          const innerStatus = Number(debugApi2?.http_status || 0);
          const innerErrMsg = String(
            debugApi2?.payload?.error || debugApi2?.reason || json?.error || ''
          );
          if (/batch not found/i.test(innerErrMsg) || innerStatus === 404) {
            sawBatchNotFound = true;
          }
          const isPerItemUnavailable =
            Boolean(json) &&
            res.status === 500 &&
            (innerStatus === 404 ||
              innerStatus === 403 ||
              /batch not found|pw_api_failed|missing video_url|video source failed/i.test(innerErrMsg));
          if (/pw_api_failed:403/i.test(innerErrMsg) || innerStatus === 403) {
            sawTransientPw403 = true;
          }
          const err = new Error(`HTTP ${res.status}`);
          (err as any).httpStatus = res.status;
          (err as any).isPerItemUnavailable = isPerItemUnavailable;
          throw err;
        }

        return parseSpStreamJson(json, cid, targetBatchId);
      } catch (err: any) {
        const st = Number(err?.httpStatus || 0);
        const isClientNotFound =
          Boolean(err?.isPerItemUnavailable) ||
          (st >= 400 && st < 500 && st !== 429 && st !== 403);
        if (err?.name !== 'AbortError' && err?.message !== 'Empty stream url' && !isClientNotFound) {
          sawHardUpstreamError = true;
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }
    };

    const tryFetchEndpoint = async (
      cid: string,
      targetBatchId = batchId
    ): Promise<StudyParchamVideoStreamResult | null> => {
      if (
        !/^[a-f0-9]{24}$/i.test(targetBatchId) ||
        !/^[a-f0-9]{24}$/i.test(subjectId) ||
        !/^[a-f0-9]{24}$/i.test(cid)
      ) {
        return null;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const ts = Math.floor(Date.now() / 1000).toString();
        const sig = crypto
          .createHmac('sha256', SP_VIDEO_SECRET)
          .update(`${ts}${SP_VIDEO_SECRET}`)
          .digest('hex');
        const qs = new URLSearchParams({
          batchId: targetBatchId,
          subjectId,
          videoId: cid,
        });
        const res = await fetch(`https://pw.studyparcham.in/api/fetch?${qs.toString()}`, {
          signal: controller.signal,
          headers: {
            'x-sp-time': ts,
            'x-sp-signature': sig,
            Origin: 'https://pw.studyparcham.in',
            Referer: 'https://pw.studyparcham.in/player.html',
            Accept: 'application/json, text/plain, */*',
            'User-Agent': DEFAULT_UA,
          },
        });
        if (!res.ok) return null;
        const json = await res.json().catch(() => null);
        if (!json) return null;
        return parseSpStreamJson(json, cid, targetBatchId);
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    const primaryIsKnownUnmapped = isBatchKnownUnmapped(batchId);
    if (primaryIsKnownUnmapped) {
      sawBatchNotFound = true;
    } else {
      // Pass 1: race all distinct candidateIds concurrently against the primary batchId
      try {
        return await Promise.any(candidateIds.map((cid) => tryCandidate(cid, batchId, 9000)));
      } catch {
        // All candidates in pass 1 failed
      }
      if (sawBatchNotFound) {
        unmappedBatchCache.set(batchId, Date.now() + 30 * 60 * 1000);
      }
    }

    // Pass 1b: race primary videoIds against clubbed + verified active StudyParcham batches (unlocks all isFree/shared lectures)
    if (!sawCloudflareBlock) {
      const fallbackBatches = Array.from(
        new Set([
          ...extraBatchIds,
          ...SP_ACTIVE_FALLBACK_BATCH_IDS,
        ])
      ).filter((bid) => bid !== batchId);
      if (fallbackBatches.length > 0) {
        try {
          const primaryIds = candidateIds.slice(0, 2);
          const tasks: Array<Promise<StudyParchamVideoStreamResult>> = [];
          for (const fbBatch of fallbackBatches) {
            for (const cid of primaryIds) {
              tasks.push(tryCandidate(cid, fbBatch, 28000));
            }
          }
          const winner = await Promise.any(tasks);
          if (!primaryIsKnownUnmapped) {
            unmappedBatchCache.set(batchId, Date.now() + 30 * 60 * 1000);
          }
          return winner;
        } catch {
          // fallback pool did not resolve (likely paid lecture not enrolled in public pool)
        }
      }
    }

    // Fallback to StudyParcham /api/fetch across all 24-hex candidate IDs if /api/video/ missed
    if (!sawCloudflareBlock && !sawBatchNotFound) {
      const hexCandidates = candidateIds.filter((c) => /^[a-f0-9]{24}$/i.test(c));
      for (const hCid of hexCandidates) {
        const fetchHit = await tryFetchEndpoint(hCid, batchId);
        if (fetchHit) return fetchHit;
      }
    }

    // Pass 2: retry primary ID once on transient upstream/abort/token-rotation miss (not Cloudflare block or missing batch)
    if (
      !sawCloudflareBlock &&
      !sawBatchNotFound &&
      (sawHardUpstreamError || sawTransientPw403) &&
      !isCircuitOpen('studyparcham_video')
    ) {
      try {
        return await tryCandidate(candidateIds[0], batchId, 8500);
      } catch {
        // exhausted
      }
    }

    if (sawHardUpstreamError && !sawCloudflareBlock) {
      recordUpstreamFailure('studyparcham_video', 'StudyParcham video upstream unavailable');
    }
    return { ok: false, url: '', signedQuery: '' };
  })().finally(() => {
    spStreamInFlight.delete(inFlightKey);
  });

  spStreamInFlight.set(inFlightKey, workPromise);
  return workPromise;
}

function attachSigQueryToUrl(rawUrl: string, sigQuery: string): string {
  if (!sigQuery) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    // Strip old CloudFront auth params first so Policy-based and Expires-based signatures never conflict
    for (const authKey of ['Expires', 'Policy', 'Signature', 'Key-Pair-Id']) {
      parsed.searchParams.delete(authKey);
    }
    const sigParams = new URLSearchParams(sigQuery.startsWith('?') ? sigQuery.slice(1) : sigQuery);
    sigParams.forEach((v, k) => {
      parsed.searchParams.set(k, v);
    });
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function applyCachedStudyParchamSig(rawUrl: string): string {
  const cfRoot = getCfRootFromUrl(rawUrl);
  if (!cfRoot) return rawUrl;
  const cached = cfSigCache.get(cfRoot);
  if (!cached || !cached.signedQuery) return rawUrl;
  const remainingMs = cached.expiresAt - Date.now();
  // Proactively refresh CloudFront signature in background 35s before expiry so 2-min mark never stalls
  if (remainingMs < 35000 && !cfRefreshInFlight.has(cfRoot)) {
    void refreshStudyParchamSigForUrl(rawUrl, true);
  }
  if (remainingMs > 8000) {
    return attachSigQueryToUrl(rawUrl, cached.signedQuery);
  }
  return rawUrl;
}

export async function refreshStudyParchamSigForUrl(
  rawUrl: string,
  forceRefresh = true
): Promise<string | null> {
  const cfRoot = getCfRootFromUrl(rawUrl);
  if (!cfRoot) return null;
  const cached = cfSigCache.get(cfRoot);
  if (!cached) return null;

  // If another concurrent segment request already refreshed within last 8s and caller didn't fail with it, reuse
  if (!forceRefresh && Date.now() - cached.refreshedAt < 8000 && cached.signedQuery) {
    return attachSigQueryToUrl(rawUrl, cached.signedQuery);
  }

  const existingRefresh = cfRefreshInFlight.get(cfRoot);
  if (existingRefresh) {
    const refreshedSig = await existingRefresh;
    return refreshedSig ? attachSigQueryToUrl(rawUrl, refreshedSig) : null;
  }

  const refreshPromise = (async (): Promise<string | null> => {
    try {
      const fresh = await resolveStudyParchamVideoStream({
        batchId: cached.batchId,
        subjectId: cached.subjectId,
        videoId: cached.videoId,
        forceRefresh: true,
      });
      if (fresh.ok && fresh.signedQuery) {
        return fresh.signedQuery;
      }
      return null;
    } catch {
      return null;
    }
  })().finally(() => {
    cfRefreshInFlight.delete(cfRoot);
  });

  cfRefreshInFlight.set(cfRoot, refreshPromise);
  const nextSig = await refreshPromise;
  return nextSig ? attachSigQueryToUrl(rawUrl, nextSig) : null;
}

function makePwVaultKey(action: string, params: Record<string, any>): string {
  const ordered = Object.keys(params || {})
    .sort()
    .map((k) => `${k}=${String(params[k] ?? '')}`)
    .join('&');
  return `sp_pw:${action}:${ordered}`;
}

export async function callStudyParchamPw<T = any>(
  action: string,
  params: Record<string, any> = {},
  method: 'GET' | 'POST' = 'GET',
  payload: any = null,
  timeoutMs = 16000
): Promise<StudyParchamResult<T>> {
  const vaultKey = method === 'GET' ? makePwVaultKey(action, params) : '';

  if (isCircuitOpen('studyparcham_pw')) {
    if (vaultKey) {
      const snap = readVaultJson<{ inner: T; raw: any }>(vaultKey);
      if (snap?.data?.inner !== undefined) {
        return {
          ok: true,
          status: 200,
          data: snap.data.inner,
          raw: snap.data.raw,
          errorText: '',
          fromVault: true,
        };
      }
    }
    return {
      ok: false,
      status: 503,
      data: null,
      raw: null,
      errorText: 'StudyParcham mirror is temporarily paused (circuit open)',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(STUDYPARCHAM_PW_API, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain, */*',
        Origin: 'https://pw.studyparcham.in',
        Referer: 'https://pw.studyparcham.in/',
        'User-Agent': DEFAULT_UA,
      },
      body: JSON.stringify({ action, params, method, payload }),
    });

    const text = await res.text().catch(() => '');
    if (res.status === 403 && /cloudflare|attention required|just a moment/i.test(text)) {
      recordUpstreamFailure('studyparcham_pw', 'Cloudflare 403', true);
    }

    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }

    const innerStatus = Number(
      json?.statusCode || json?.httpStatus || json?.data?.statusCode || json?.data?.httpStatus || 0
    );
    const hasInnerError =
      innerStatus >= 400 ||
      (json?.data && typeof json.data === 'object' && !Array.isArray(json.data) && json.data.success === false);

    if (!res.ok || !json || json.success === false || hasInnerError) {
      if (res.status >= 502 || !json) {
        recordUpstreamFailure('studyparcham_pw', `HTTP ${res.status}`);
      }
      if (vaultKey) {
        const snap = readVaultJson<{ inner: T; raw: any }>(vaultKey);
        if (snap?.data?.inner !== undefined) {
          return {
            ok: true,
            status: 200,
            data: snap.data.inner,
            raw: snap.data.raw,
            errorText: '',
            fromVault: true,
          };
        }
      }
      return {
        ok: false,
        status: innerStatus >= 400 ? innerStatus : json?.statusCode || res.status || 502,
        data: null,
        raw: json,
        errorText:
          json?.data?.message ||
          json?.error?.message ||
          json?.message ||
          (text && !text.startsWith('<') ? text.slice(0, 200) : `StudyParcham error (${res.status})`),
      };
    }

    recordUpstreamSuccess('studyparcham_pw');
    const inner = json.data !== undefined ? json.data : json;
    if (action === 'pw_btch_dtl' && params?.batchId && inner && (inner._id || inner.name || Array.isArray(inner.subjects))) {
      batchDetailsCache.set(String(params.batchId), { details: inner, savedAt: Date.now() });
    }
    if (vaultKey && inner !== undefined && inner !== null) {
      writeVaultJson(vaultKey, { inner, raw: json });
    }

    return {
      ok: true,
      status: json.statusCode || res.status || 200,
      data: inner as T,
      raw: json,
      errorText: '',
    };
  } catch (err: any) {
    recordUpstreamFailure('studyparcham_pw', err?.message || 'Network error');
    if (vaultKey) {
      const snap = readVaultJson<{ inner: T; raw: any }>(vaultKey);
      if (snap?.data?.inner !== undefined) {
        return {
          ok: true,
          status: 200,
          data: snap.data.inner,
          raw: snap.data.raw,
          errorText: '',
          fromVault: true,
        };
      }
    }
    return {
      ok: false,
      status: err?.name === 'AbortError' ? 504 : 502,
      data: null,
      raw: null,
      errorText: err?.message || 'StudyParcham network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callStudyParchamPi<T = any>(
  action: string,
  params: Record<string, any> = {},
  method: 'GET' | 'POST' = 'GET',
  payload: any = null,
  timeoutMs = 15000
): Promise<StudyParchamResult<T>> {
  const vaultKey = method === 'GET' ? `sp_pi:${makePwVaultKey(action, params)}` : '';
  if (isCircuitOpen('studyparcham_pi')) {
    if (vaultKey) {
      const snap = readVaultJson<{ inner: T; raw: any }>(vaultKey);
      if (snap?.data?.inner !== undefined) {
        return { ok: true, status: 200, data: snap.data.inner, raw: snap.data.raw, errorText: '', fromVault: true };
      }
    }
    return { ok: false, status: 503, data: null, raw: null, errorText: 'Pi mirror paused' };
  }

  let lastStatus = 502;
  let lastJson: any = null;
  let lastErrorText = 'StudyParcham Pi network error';

  for (const host of STUDYPARCHAM_PI_HOSTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(host.api, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/plain, */*',
          Origin: host.origin,
          Referer: host.referer,
          'User-Agent': DEFAULT_UA,
        },
        body: JSON.stringify({ action, params, method, payload }),
      });
      const text = await res.text().catch(() => '');
      let json: any = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      if (!res.ok || !json || json.success === false || json.code === 401) {
        lastStatus = json?.httpStatus || json?.statusCode || res.status || 502;
        lastJson = json;
        lastErrorText = json?.message || `StudyParcham Pi error (${res.status})`;
        continue;
      }
      recordUpstreamSuccess('studyparcham_pi');
      const inner = (json.data !== undefined ? json.data : json) as T;
      if (vaultKey && inner !== undefined && inner !== null) {
        writeVaultJson(vaultKey, { inner, raw: json });
      }
      return {
        ok: true,
        status: res.status || 200,
        data: inner,
        raw: json,
        errorText: '',
      };
    } catch (err: any) {
      lastStatus = 502;
      lastErrorText = err?.message || 'StudyParcham Pi network error';
    } finally {
      clearTimeout(timer);
    }
  }

  recordUpstreamFailure('studyparcham_pi', lastErrorText);
  if (vaultKey) {
    const snap = readVaultJson<{ inner: T; raw: any }>(vaultKey);
    if (snap?.data?.inner !== undefined) {
      return { ok: true, status: 200, data: snap.data.inner, raw: snap.data.raw, errorText: '', fromVault: true };
    }
  }
  return {
    ok: false,
    status: lastStatus,
    data: null,
    raw: lastJson,
    errorText: lastErrorText,
  };
}

const batchDetailsInFlight = new Map<string, Promise<any | null>>();

function isValidBatchDetailsObject(d: any): boolean {
  if (!d || typeof d !== 'object') return false;
  const st = Number(d.statusCode || d.httpStatus || 0);
  if (st >= 400) return false;
  return Boolean(d._id || d.name || (Array.isArray(d.subjects) && d.subjects.length > 0));
}

export async function getStudyParchamBatchDetails(batchId: string): Promise<any | null> {
  const cached = batchDetailsCache.get(batchId);
  if (cached && Date.now() - cached.savedAt < BATCH_DETAILS_CACHE_MS && isValidBatchDetailsObject(cached.details)) {
    return cached.details;
  }
  const existing = batchDetailsInFlight.get(batchId);
  if (existing) {
    return existing;
  }
  const promise = (async () => {
    const res = await callStudyParchamPw('pw_btch_dtl', { batchId });
    if (res.ok && isValidBatchDetailsObject(res.data)) {
      batchDetailsCache.set(batchId, { details: res.data, savedAt: Date.now() });
      writeVaultJson(`batch_details:${batchId}`, res.data);
      return res.data;
    }

    // Fallback to public PenPencil explore details if StudyParcham batch lookup missed
    for (const suffix of ['?type=EXPLORE_LEAD', '']) {
      try {
        const ppRes = await fetch(
          `https://api.penpencil.co/v3/batches/${encodeURIComponent(batchId)}/details${suffix}`,
          {
            headers: {
              Accept: 'application/json, text/plain, */*',
              'Client-Id': '5eb393ee95fab7468a79d189',
              'Client-Type': 'WEB',
              Origin: 'https://www.pw.live',
              Referer: 'https://www.pw.live/',
              'User-Agent': DEFAULT_UA,
            },
            signal: AbortSignal.timeout(7000),
          }
        );
        if (ppRes.ok) {
          const ppJson = (await ppRes.json().catch(() => null)) as any;
          if (ppJson?.success && isValidBatchDetailsObject(ppJson?.data)) {
            batchDetailsCache.set(batchId, { details: ppJson.data, savedAt: Date.now() });
            writeVaultJson(`batch_details:${batchId}`, ppJson.data);
            return ppJson.data;
          }
        }
      } catch {
        // try next fallback
      }
    }

    const vault = readVaultJson<any>(`batch_details:${batchId}`);
    if (isValidBatchDetailsObject(vault?.data)) return vault!.data;
    return isValidBatchDetailsObject(cached?.details) ? cached!.details : null;
  })().finally(() => {
    batchDetailsInFlight.delete(batchId);
  });
  batchDetailsInFlight.set(batchId, promise);
  return promise;
}

export function resolveStudyParchamSubjectIdSync(
  batchId: string,
  subjectSlugOrId: string
): string {
  if (!subjectSlugOrId) return '';
  if (/^[a-f0-9]{24}$/i.test(subjectSlugOrId)) {
    return subjectSlugOrId;
  }
  const details =
    batchDetailsCache.get(batchId)?.details ||
    readVaultJson<any>(`batch_details:${batchId}`)?.data ||
    null;
  const subjects: any[] = Array.isArray(details?.subjects) ? details.subjects : [];
  const lower = subjectSlugOrId.toLowerCase();
  const matched = subjects.find(
    (s) =>
      String(s?._id || '') === subjectSlugOrId ||
      String(s?.slug || '').toLowerCase() === lower ||
      String(s?.subject || '').toLowerCase() === lower
  );
  return matched?._id ? String(matched._id) : subjectSlugOrId;
}

export async function resolveStudyParchamSubjectId(
  batchId: string,
  subjectSlugOrId: string
): Promise<string> {
  if (!subjectSlugOrId) return '';
  if (/^[a-f0-9]{24}$/i.test(subjectSlugOrId)) {
    return subjectSlugOrId;
  }
  const details = await getStudyParchamBatchDetails(batchId);
  const subjects: any[] = Array.isArray(details?.subjects) ? details.subjects : [];
  const lower = subjectSlugOrId.toLowerCase();
  const matched = subjects.find(
    (s) =>
      String(s?._id || '') === subjectSlugOrId ||
      String(s?.slug || '').toLowerCase() === lower ||
      String(s?.subject || '').toLowerCase() === lower
  );
  return matched?._id ? String(matched._id) : subjectSlugOrId;
}

export function cacheBatchDetailsForStudyParcham(batchId: string, details: any): void {
  if (batchId && details) {
    batchDetailsCache.set(batchId, { details, savedAt: Date.now() });
    writeVaultJson(`batch_details:${batchId}`, details);
  }
}

