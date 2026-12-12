// In-memory only session store for Institute Lock (never written to localStorage/sessionStorage)

let inMemoryToken = '';
let tokenExpiresAt = 0;
let unlockedExternalPortals: Record<string, string> = {};

const lockListeners = new Set<() => void>();

function notifyLockListeners() {
  for (const cb of lockListeners) {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  }
}

export function isInstituteUnlocked(): boolean {
  if (!inMemoryToken) return false;
  if (tokenExpiresAt > 0 && Date.now() >= tokenExpiresAt) {
    inMemoryToken = '';
    tokenExpiresAt = 0;
    unlockedExternalPortals = {};
    return false;
  }
  return true;
}

export function getInstituteToken(): string {
  return isInstituteUnlocked() ? inMemoryToken : '';
}

export function getInstituteAuthHeaders(): Record<string, string> {
  const tok = getInstituteToken();
  return tok ? { 'X-Institute-Token': tok } : {};
}

export function getUnlockedPortalUrl(portalId: string): string {
  if (!isInstituteUnlocked()) return '';
  return unlockedExternalPortals[portalId] || '';
}

export function subscribeInstituteLock(cb: () => void): () => void {
  lockListeners.add(cb);
  return () => {
    lockListeners.delete(cb);
  };
}

export function clearInstituteLockState(): void {
  const wasUnlocked = Boolean(inMemoryToken);
  inMemoryToken = '';
  tokenExpiresAt = 0;
  unlockedExternalPortals = {};
  if (wasUnlocked) {
    notifyLockListeners();
  }
}

export async function unlockInstitutes(
  password: string
): Promise<{ success: boolean; message?: string; retryAfterSecs?: number }> {
  const res = await fetch('/api/platform/institutes/unlock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data?.token) {
    return {
      success: false,
      retryAfterSecs: data?.retryAfterSecs,
      message: data?.message || 'Galat password! Dobara sahi password daalein.',
    };
  }

  inMemoryToken = String(data.token);
  tokenExpiresAt = Number(data.expiresAt || Date.now() + 12 * 3600 * 1000);

  // Fetch protected external portal links now that token is issued
  try {
    const portalsRes = await fetch('/api/platform/institutes/portals', {
      headers: { 'X-Institute-Token': inMemoryToken },
    });
    const portalsJson = await portalsRes.json().catch(() => ({}));
    if (portalsRes.ok && portalsJson?.success && portalsJson?.urls) {
      unlockedExternalPortals = portalsJson.urls;
    }
  } catch {
    // non-fatal if offline or transient error
  }

  notifyLockListeners();
  return { success: true };
}

export function lockInstitutes(): void {
  clearInstituteLockState();
  void fetch('/api/platform/institutes/lock', { method: 'POST' }).catch(() => {});
}

export async function instituteFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const tok = getInstituteToken();
  if (tok && !headers.has('X-Institute-Token')) {
    headers.set('X-Institute-Token', tok);
  }

  const res = await fetch(input, { ...init, headers });
  if (res.status === 401) {
    const cloned = res.clone();
    const json = await cloned.json().catch(() => null);
    if (json?.code === 'INSTITUTE_LOCKED') {
      clearInstituteLockState();
    }
  }
  return res;
}

export async function signInstituteProxyUrlClient(
  proxyUrl: string,
  ref: string
): Promise<string> {
  if (!proxyUrl || (!proxyUrl.startsWith('/api/hls-proxy') && !proxyUrl.startsWith('/api/pdf-proxy'))) {
    return proxyUrl;
  }
  if (/[?&]itok=/.test(proxyUrl)) {
    return proxyUrl;
  }
  try {
    const res = await instituteFetch('/api/platform/institutes/sign-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proxyUrl, ref }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success && data?.signedUrl) {
      return String(data.signedUrl);
    }
  } catch {
    // fallback to raw proxy URL
  }
  return proxyUrl;
}
