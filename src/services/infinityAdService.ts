import { InfinityAdConfig } from '../types';

const INFINITY_UNLOCK_STORAGE_KEY = 'studycloud_infinity_unlock_v1';

export interface InfinityUnlockRecord {
  unlocked: boolean;
  expiresAt: number;
}

export function getLocalInfinityUnlock(): InfinityUnlockRecord {
  try {
    const raw = localStorage.getItem(INFINITY_UNLOCK_STORAGE_KEY);
    if (!raw) return { unlocked: false, expiresAt: 0 };
    const parsed = JSON.parse(raw);
    const expiresAt = Number(parsed?.expiresAt || 0);
    if (expiresAt > Date.now()) {
      return { unlocked: true, expiresAt };
    }
    return { unlocked: false, expiresAt: 0 };
  } catch {
    return { unlocked: false, expiresAt: 0 };
  }
}

export function saveLocalInfinityUnlock(expiresAt: number): void {
  try {
    localStorage.setItem(INFINITY_UNLOCK_STORAGE_KEY, JSON.stringify({ expiresAt }));
    window.dispatchEvent(new CustomEvent('studycloud-infinity-unlocked', { detail: { expiresAt } }));
  } catch {
    // ignore storage errors
  }
}

export function formatRemainingUnlockTime(expiresAt: number): string {
  const diffMs = Math.max(0, expiresAt - Date.now());
  if (diffMs <= 0) return 'Expired';
  const totalMins = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours >= 1) return `${hours}h ${mins}m left`;
  return `${mins}m left`;
}

export async function fetchInfinityAdStatus(idToken?: string): Promise<{
  config: InfinityAdConfig;
  unlocked: boolean;
  expiresAt: number;
}> {
  const headers: Record<string, string> = {};
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  const res = await fetch('/api/platform/ads/config', { headers });
  const data = await res.json();
  const config: InfinityAdConfig = data?.config || {
    enabled: true,
    provider: 'smartlink',
    sponsorTitle: 'Study Cloud Sponsor Ad · Free 24h Infinity Pro',
    sponsorSubtitle:
      'Watch a short sponsor ad to support Study Cloud and unlock Khazana, Complimentary Batches & Test Pass free.',
    adClickUrl: '',
    bannerImageUrl: '',
    adsenseClientId: '',
    adsenseSlotId: '',
    countdownSeconds: 10,
    unlockHours: 24,
    shortenerEnabled: true,
    shortenerUrl: 'https://arolinks.com/GJ0oyP',
  };

  const serverUnlocked = Boolean(data?.unlockStatus?.unlocked);
  const serverExp = Number(data?.unlockStatus?.expiresAt || 0);
  if (serverUnlocked && serverExp > Date.now()) {
    saveLocalInfinityUnlock(serverExp);
    return { config, unlocked: true, expiresAt: serverExp };
  }

  if (!config.enabled) {
    return { config, unlocked: true, expiresAt: Date.now() + 24 * 3600 * 1000 };
  }

  const local = getLocalInfinityUnlock();
  return {
    config,
    unlocked: local.unlocked,
    expiresAt: local.expiresAt,
  };
}

export async function notifyRewardedAdStart(): Promise<void> {
  try {
    await fetch('/api/platform/ads/start', { method: 'POST' });
  } catch {
    // non-fatal telemetry
  }
}

export async function claimInfinityAdUnlock(
  watchedSeconds: number,
  idToken?: string
): Promise<{ unlocked: boolean; expiresAt: number; unlockHours: number }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  const res = await fetch('/api/platform/infinity/unlock', {
    method: 'POST',
    headers,
    body: JSON.stringify({ watchedSeconds }),
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Could not verify rewarded ad.');
  }
  const expiresAt = Number(data.expiresAt || Date.now() + 24 * 3600 * 1000);
  saveLocalInfinityUnlock(expiresAt);
  return {
    unlocked: true,
    expiresAt,
    unlockHours: Number(data.unlockHours || 24),
  };
}

export async function generateKeyVerifyLink(): Promise<{
  verifyUrl: string;
  callbackUrl: string;
  usedExternalShortener: boolean;
  sampleKey?: string;
  unlockHours: number;
}> {
  const res = await fetch('/api/platform/infinity/generate-key-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: typeof window !== 'undefined' ? window.location.origin : '',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Could not generate key link.');
  }
  return data;
}

export async function verifyInfinityAccessKey(
  key: string,
  idToken?: string
): Promise<{ unlocked: boolean; expiresAt: number; unlockHours: number }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  const res = await fetch('/api/platform/infinity/verify-key', {
    method: 'POST',
    headers,
    body: JSON.stringify({ key: key.trim() }),
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Invalid or expired Access Key.');
  }
  const expiresAt = Number(data.expiresAt || Date.now() + 24 * 3600 * 1000);
  saveLocalInfinityUnlock(expiresAt);
  return {
    unlocked: true,
    expiresAt,
    unlockHours: Number(data.unlockHours || 24),
  };
}
