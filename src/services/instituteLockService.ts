// Per-tab session store for Institute Lock (uses sessionStorage + in-memory, never localStorage, so tab close re-locks)

const INST_SESSION_STORAGE_KEY = 'sc_inst_session_v1';

let inMemoryToken = '';
let tokenExpiresAt = 0;
let unlockedExternalPortals: Record<string, string> = {};
let sessionHydrated = false;

const lockListeners = new Set<() => void>();

function hydrateFromSessionStorage() {
  if (sessionHydrated) return;
  sessionHydrated = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(INST_SESSION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      token?: string;
      expiresAt?: number;
      portals?: Record<string, string>;
    };
    const tok = String(parsed?.token || '').trim();
    const exp = Number(parsed?.expiresAt || 0);
    if (tok && (!exp || Date.now() < exp)) {
      inMemoryToken = tok;
      tokenExpiresAt = exp;
      if (parsed?.portals && typeof parsed.portals === 'object') {
        unlockedExternalPortals = parsed.portals;
      }
    } else {
      window.sessionStorage.removeItem(INST_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore sessionStorage errors
  }
}

function saveToSessionStorage() {
  if (typeof window === 'undefined') return;
  try {
    if (!inMemoryToken) {
      window.sessionStorage.removeItem(INST_SESSION_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      INST_SESSION_STORAGE_KEY,
      JSON.stringify({
        token: inMemoryToken,
        expiresAt: tokenExpiresAt,
        portals: unlockedExternalPortals,
      })
    );
  } catch {
    // ignore quota/private-mode errors
  }
}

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
  hydrateFromSessionStorage();
  if (!inMemoryToken) return false;
  if (tokenExpiresAt > 0 && Date.now() >= tokenExpiresAt) {
    inMemoryToken = '';
    tokenExpiresAt = 0;
    unlockedExternalPortals = {};
    saveToSessionStorage();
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
  hydrateFromSessionStorage();
  const wasUnlocked = Boolean(inMemoryToken);
  inMemoryToken = '';
  tokenExpiresAt = 0;
  unlockedExternalPortals = {};
  saveToSessionStorage();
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
    cache: 'no-store',
    credentials: 'same-origin',
    body: JSON.stringify({ password }),
  });

  const rawText = await res.text().catch(() => '');
  let data: any = {};
  try {
    data = rawText && !rawText.trim().startsWith('<') ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!res.ok || !data?.success || !data?.token) {
    const isServerIssue = res.status === 404 || res.status >= 500 || rawText.trim().startsWith('<');
    return {
      success: false,
      retryAfterSecs: data?.retryAfterSecs,
      message:
        data?.message ||
        (isServerIssue
          ? `Server temporarily unavailable (${res.status}). Please retry in a moment.`
          : 'Galat password! Dobara sahi password daalein.'),
    };
  }

  inMemoryToken = String(data.token);
  tokenExpiresAt = Number(data.expiresAt || Date.now() + 12 * 3600 * 1000);
  saveToSessionStorage();

  // Fetch protected external portal links now that token is issued
  try {
    const portalsRes = await fetch('/api/platform/institutes/portals', {
      headers: { 'X-Institute-Token': inMemoryToken },
      cache: 'no-store',
      credentials: 'same-origin',
    });
    const portalsJson = await portalsRes.json().catch(() => ({}));
    if (portalsRes.ok && portalsJson?.success && portalsJson?.urls) {
      unlockedExternalPortals = portalsJson.urls;
      saveToSessionStorage();
    }
  } catch {
    // non-fatal if offline or transient error
  }

  notifyLockListeners();
  return { success: true };
}

export function lockInstitutes(): void {
  clearInstituteLockState();
  void fetch('/api/platform/institutes/lock', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
  }).catch(() => {});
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

  const res = await fetch(input, {
    ...init,
    headers,
    credentials: init.credentials ?? 'same-origin',
    cache: init.cache ?? 'no-store',
  });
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
