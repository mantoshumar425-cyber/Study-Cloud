import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  Gem,
  KeyRound,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { InfinityAdConfig } from '../types';
import {
  claimInfinityAdUnlock,
  fetchInfinityAdStatus,
  generateKeyVerifyLink,
  notifyRewardedAdStart,
  verifyInfinityAccessKey,
} from '../services/infinityAdService';
import { useAuth } from '../contexts/AuthContext';

interface InfinityAdGateModalProps {
  open: boolean;
  featureLabel?: string;
  onClose: () => void;
  onUnlocked: (expiresAt: number) => void;
}

type AdPhase = 'intro' | 'watching' | 'ready' | 'claiming';
type UnlockMode = 'ad' | 'key';

function isValidAdSense(clientId: string, slotId: string): boolean {
  return /^ca-pub-\d{10,20}$/.test(clientId) && /^\d{5,20}$/.test(slotId);
}

export const InfinityAdGateModal: React.FC<InfinityAdGateModalProps> = ({
  open,
  featureLabel = 'Infinity Pro',
  onClose,
  onUnlocked,
}) => {
  const { getIdToken } = useAuth();
  const [config, setConfig] = useState<InfinityAdConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [phase, setPhase] = useState<AdPhase>('intro');
  const [unlockMode, setUnlockMode] = useState<UnlockMode>('ad');
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Key verification / shortener state
  const [generatingLink, setGeneratingLink] = useState(false);
  const [generatedVerifyUrl, setGeneratedVerifyUrl] = useState('');
  const [sampleKey, setSampleKey] = useState('');
  const [usedExternalShortener, setUsedExternalShortener] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [copiedSample, setCopiedSample] = useState(false);

  const adsenseLoadedRef = useRef(false);
  const onUnlockedRef = useRef(onUnlocked);
  onUnlockedRef.current = onUnlocked;

  useEffect(() => {
    if (!open) return;
    setPhase('intro');
    setUnlockMode('ad');
    setError(null);
    setElapsedSeconds(0);
    setGeneratedVerifyUrl('');
    setSampleKey('');
    setKeyInput('');
    setCopiedSample(false);
    setLoadingConfig(true);

    let cancelled = false;
    (async () => {
      try {
        const token = await getIdToken().catch(() => undefined);
        const status = await fetchInfinityAdStatus(token || undefined);
        if (cancelled) return;
        setConfig(status.config);
        setSecondsLeft(status.config.countdownSeconds || 10);
        if (status.unlocked) {
          onUnlockedRef.current(status.expiresAt);
        }
      } catch {
        if (!cancelled) {
          setConfig({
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
          });
          setSecondsLeft(10);
        }
      } finally {
        if (!cancelled) setLoadingConfig(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, getIdToken]);

  // Countdown ticker while ad is active
  useEffect(() => {
    if (!open || phase !== 'watching') return;
    if (secondsLeft <= 0) {
      setPhase('ready');
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [open, phase, secondsLeft]);

  // Load Google AdSense slot dynamically when provider === 'adsense' and valid IDs exist
  useEffect(() => {
    if (!open || phase !== 'watching' || !config) return;
    if (config.provider !== 'adsense') return;
    if (!isValidAdSense(config.adsenseClientId, config.adsenseSlotId)) return;

    const existingScript = document.querySelector(
      `script[data-sc-adsense="${config.adsenseClientId}"]`
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.dataset.scAdsense = config.adsenseClientId;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        config.adsenseClientId
      )}`;
      document.head.appendChild(script);
    }

    if (!adsenseLoadedRef.current) {
      adsenseLoadedRef.current = true;
      try {
        ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
      } catch {
        // ignore AdSense script block if adblocker is active
      }
    }
  }, [open, phase, config]);

  if (!open) return null;

  const totalSec = Math.max(5, config?.countdownSeconds || 10);
  const progressPct = Math.min(100, Math.round(((totalSec - secondsLeft) / totalSec) * 100));
  const hasSponsorLink = Boolean(config?.adClickUrl);
  const shortenerEnabled = config?.shortenerEnabled !== false;

  const handleStartAd = () => {
    setError(null);
    setSecondsLeft(totalSec);
    setElapsedSeconds(0);
    setPhase('watching');
    void notifyRewardedAdStart();
  };

  const handleClaimUnlock = async () => {
    setError(null);
    setPhase('claiming');
    try {
      const token = await getIdToken().catch(() => undefined);
      const res = await claimInfinityAdUnlock(Math.max(elapsedSeconds, totalSec), token || undefined);
      onUnlocked(res.expiresAt);
    } catch (e: any) {
      setError(e?.message || 'Could not claim Infinity Pro unlock.');
      setPhase('ready');
    }
  };

  const handleGenerateKeyLink = async () => {
    setError(null);
    setGeneratingLink(true);
    try {
      const res = await generateKeyVerifyLink();
      setGeneratedVerifyUrl(res.verifyUrl);
      setUsedExternalShortener(res.usedExternalShortener);
      setSampleKey(res.sampleKey || '');
    } catch (e: any) {
      setError(e?.message || 'Could not generate key verification link.');
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleVerifyKeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) {
      setError('Please enter your verification access key.');
      return;
    }
    setError(null);
    setVerifyingKey(true);
    try {
      const token = await getIdToken().catch(() => undefined);
      const res = await verifyInfinityAccessKey(keyInput.trim(), token || undefined);
      onUnlocked(res.expiresAt);
    } catch (e: any) {
      setError(e?.message || 'Invalid or expired Access Key.');
    } finally {
      setVerifyingKey(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
      >
        {/* Top Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#312E81] via-[#5A4BDA] to-[#4338CA] px-5 py-4 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-300">
                <Crown className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Infinity Pro Access · Free Pass
                </div>
                <h3 className="text-base sm:text-lg font-extrabold truncate">
                  Unlock {featureLabel}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ad gate"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {loadingConfig ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
              <span>Preparing Unlock Options...</span>
            </div>
          ) : phase === 'intro' ? (
            <>
              {shortenerEnabled && (
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUnlockMode('ad');
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition whitespace-nowrap ${
                      unlockMode === 'ad'
                        ? 'bg-[#5A4BDA] text-white shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Watch Sponsor Ad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUnlockMode('key');
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition whitespace-nowrap ${
                      unlockMode === 'key'
                        ? 'bg-[#5A4BDA] text-white shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Verify 24h Key</span>
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-4 space-y-2.5">
                <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                  {unlockMode === 'key'
                    ? `Generate a free ${config?.unlockHours || 24}-hour Access Key via short verification link and paste it below to unlock Infinity Pro.`
                    : config?.sponsorSubtitle ||
                      'Ek chhota sponsor ad dekh kar aap Study Cloud Creator ko support kar sakte hain aur Infinity Pro ke saare premium features free me unlock kar sakte hain.'}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="flex items-center gap-1.5 text-[var(--text-primary)] font-semibold">
                    <Gem className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span>Khazana Recorded Vault</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[var(--text-primary)] font-semibold">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                    <span>Complimentary Batches</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[var(--text-primary)] font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    <span>Test Pass &amp; Mock CBT</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[var(--text-primary)] font-semibold">
                    <Clock className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span>{config?.unlockHours || 24} Hours Free Validity</span>
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-500 font-semibold text-center">
                  {error}
                </div>
              )}

              {unlockMode === 'ad' ? (
                hasSponsorLink ? (
                  <a
                    href={config!.adClickUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleStartAd}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5A4BDA] hover:bg-[#4B3CC4] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg transition whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Watch Sponsor Ad ({totalSec}s) &amp; Unlock</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-85" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartAd}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5A4BDA] hover:bg-[#4B3CC4] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg transition whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Watch Ad ({totalSec}s) &amp; Unlock Infinity Pro</span>
                  </button>
                )
              ) : (
                <div className="space-y-3">
                  {!generatedVerifyUrl ? (
                    <button
                      type="button"
                      disabled={generatingLink}
                      onClick={() => void handleGenerateKeyLink()}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5A4BDA] hover:bg-[#4B3CC4] px-5 py-3 text-sm font-extrabold text-white shadow-lg transition whitespace-nowrap disabled:opacity-60"
                    >
                      {generatingLink ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Generating Verification Link...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="h-4 w-4" />
                          <span>Generate 24h Access Key Link</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="space-y-2.5 rounded-2xl border border-[#5A4BDA]/30 bg-[#5A4BDA]/5 p-3.5">
                      <a
                        href={generatedVerifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm transition whitespace-nowrap"
                      >
                        <span>
                          {usedExternalShortener
                            ? 'Open Shortener Link & Verify'
                            : 'Open Auto-Verify Link'}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>

                      {sampleKey && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-xs">
                          <div className="min-w-0 truncate font-mono font-bold text-[var(--text-primary)]">
                            {sampleKey}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setKeyInput(sampleKey);
                                navigator.clipboard?.writeText(sampleKey).catch(() => {});
                                setCopiedSample(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-secondary)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary-color)] hover:opacity-85 whitespace-nowrap"
                            >
                              <Copy className="h-3 w-3" />
                              <span>{copiedSample ? 'Filled' : 'Use Key'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleVerifyKeySubmit} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder="Paste verified key here (e.g. SC-...)"
                      className="flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={verifyingKey}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5A4BDA] hover:bg-[#4B3CC4] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition whitespace-nowrap disabled:opacity-60"
                    >
                      {verifyingKey ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Unlock className="h-3.5 w-3.5" />
                      )}
                      <span>Verify Key</span>
                    </button>
                  </form>
                </div>
              )}

              <p className="text-center text-[11px] text-[var(--text-tertiary)]">
                100% Free for students · No payment or card required
              </p>
            </>
          ) : (
            /* WATCHING / READY / CLAIMING AD VIEW */
            <div className="space-y-4">
              {/* Countdown Progress Header */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[var(--text-secondary)]">
                    {phase === 'ready'
                      ? 'Ad Completed · Reward Ready!'
                      : 'Sponsor Ad Playing — Please wait...'}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--primary-color)]">
                    {phase === 'ready' ? '0s' : `${secondsLeft}s remaining`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#5A4BDA] to-emerald-500 transition-all duration-700"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Ad Creative Display Slot */}
              <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-4 text-center space-y-3">
                <div className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
                  Sponsored Ad
                </div>

                {config?.provider === 'adsense' &&
                isValidAdSense(config.adsenseClientId, config.adsenseSlotId) ? (
                  <div className="min-h-[140px] flex items-center justify-center overflow-hidden rounded-xl bg-[var(--card-bg)] p-2">
                    <ins
                      className="adsbygoogle"
                      style={{ display: 'block', width: '100%', minHeight: '120px' }}
                      data-ad-client={config.adsenseClientId}
                      data-ad-slot={config.adsenseSlotId}
                      data-ad-format="auto"
                      data-full-width-responsive="true"
                    />
                  </div>
                ) : config?.bannerImageUrl ? (
                  <div className="overflow-hidden rounded-xl border border-[var(--card-border)] bg-slate-950">
                    {hasSponsorLink ? (
                      <a
                        href={config.adClickUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block"
                      >
                        <img
                          src={config.bannerImageUrl}
                          alt={config.sponsorTitle}
                          referrerPolicy="no-referrer"
                          className="max-h-48 w-full object-contain mx-auto"
                        />
                      </a>
                    ) : (
                      <img
                        src={config.bannerImageUrl}
                        alt={config.sponsorTitle}
                        referrerPolicy="no-referrer"
                        className="max-h-48 w-full object-contain mx-auto"
                      />
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#1E1B4B] p-5 text-white space-y-2">
                    <div className="font-['Sora'] text-sm sm:text-base font-extrabold">
                      {config?.sponsorTitle || 'Study Cloud Infinity Pro Sponsor'}
                    </div>
                    <p className="text-xs text-indigo-100/90 leading-relaxed">
                      {config?.sponsorSubtitle}
                    </p>
                    {hasSponsorLink && (
                      <a
                        href={config!.adClickUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition whitespace-nowrap"
                      >
                        <span>Visit Sponsor Page</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-500 font-semibold text-center">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={phase !== 'ready'}
                onClick={() => void handleClaimUnlock()}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-extrabold shadow-lg transition whitespace-nowrap ${
                  phase === 'ready'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                    : 'bg-[var(--bg-secondary)] text-[var(--text-tertiary)] border border-[var(--card-border)] cursor-not-allowed'
                }`}
              >
                {phase === 'claiming' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Unlocking Infinity Pro...</span>
                  </>
                ) : phase === 'ready' ? (
                  <>
                    <Unlock className="h-4 w-4" />
                    <span>Claim &amp; Unlock Infinity Pro ({config?.unlockHours || 24}h Free)</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Unlocking in {secondsLeft}s...</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
