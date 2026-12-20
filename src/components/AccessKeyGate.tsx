import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  generateKeyVerifyLink,
  verifyInfinityAccessKey,
} from '../services/infinityAdService';
import { useAuth } from '../contexts/AuthContext';

interface AccessKeyGateProps {
  title?: string;
  subtitle?: string;
  onUnlocked: (expiresAt: number) => void;
  onBack?: () => void;
}

const DEFAULT_KEY_LINK = 'https://arolinks.com/GJ0oyP';

export const AccessKeyGate: React.FC<AccessKeyGateProps> = ({
  title = '24-Hour Access Key Required',
  subtitle = 'PW ya Next Toppers open karne ke liye pehle 24 ghante wali free access key generate karke verify karein.',
  onUnlocked,
  onBack,
}) => {
  const { getIdToken } = useAuth();
  const [generatingLink, setGeneratingLink] = useState(false);
  const [verifyUrl, setVerifyUrl] = useState('');
  const [unlockHours, setUnlockHours] = useState(24);
  const [keyInput, setKeyInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerateLink = async () => {
    setErrorMsg(null);
    setGeneratingLink(true);
    try {
      const res = await generateKeyVerifyLink();
      setVerifyUrl(res.verifyUrl || DEFAULT_KEY_LINK);
      setUnlockHours(res.unlockHours || 24);
    } catch {
      setVerifyUrl(DEFAULT_KEY_LINK);
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleVerifyKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) {
      setErrorMsg('Please apni verified 24-hour Access Key paste karein.');
      return;
    }
    setErrorMsg(null);
    setVerifying(true);
    try {
      const token = await getIdToken().catch(() => undefined);
      const res = await verifyInfinityAccessKey(trimmed, token || undefined);
      setKeyInput('');
      onUnlocked(res.expiresAt);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Invalid ya expired key. Dobara link open karke fresh 24h key generate karein.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center px-3 py-8">
      <div className="w-full rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 sm:p-8 shadow-xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[#5A4BDA]/12 text-[#5A4BDA] ring-1 ring-[#5A4BDA]/25">
            <KeyRound className="h-7 w-7" />
            <span className="absolute -right-1.5 -bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-white shadow">
              <Lock className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#5A4BDA]">
              <Clock className="h-3.5 w-3.5" />
              <span>Valid for {unlockHours} Hours</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Step 1: Generate / Open AroLinks Shortener */}
        <div className="space-y-3">
          {!verifyUrl ? (
            <button
              type="button"
              disabled={generatingLink}
              onClick={() => void handleGenerateLink()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5A4BDA] hover:bg-[#4B3CC4] px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition disabled:opacity-60"
            >
              {generatingLink ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating {unlockHours}h Key Link...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>Generate {unlockHours}h Access Key</span>
                </>
              )}
            </button>
          ) : (
            <div className="space-y-2 rounded-2xl border border-[#5A4BDA]/30 bg-[#5A4BDA]/6 p-3.5">
              <div className="text-[11px] font-bold text-[var(--text-secondary)]">
                Step 1: Shortener link open karke apni key lein
              </div>
              <a
                href={verifyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-sm transition"
              >
                <span>Open Key Link &amp; Verify</span>
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          )}

          {/* Step 2: Paste & Verify Key */}
          <form onSubmit={handleVerifyKey} className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <label
                htmlFor="access-key-input"
                className="block text-xs font-bold text-[var(--text-secondary)]"
              >
                Step 2: Paste {unlockHours}h Access Key
              </label>
              <input
                id="access-key-input"
                type="text"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                autoComplete="off"
                placeholder="Paste verified key here (e.g. SC-...)"
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-3 text-xs sm:text-sm font-mono font-semibold text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[#5A4BDA] focus:outline-none focus:ring-2 focus:ring-[#5A4BDA]/20 transition"
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-500">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying || !keyInput.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#111827] dark:bg-[#5A4BDA] hover:opacity-92 px-5 py-3 text-sm font-extrabold text-white shadow-md transition disabled:opacity-55"
            >
              {verifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying Key...</span>
                </>
              ) : (
                <>
                  <Unlock className="h-4 w-4" />
                  <span>Verify &amp; Unlock ({unlockHours}h)</span>
                </>
              )}
            </button>
          </form>
        </div>

        <div className="border-t border-[var(--card-border)] pt-3.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-tertiary)]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>One key unlocks PW &amp; Next Toppers</span>
          </span>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 font-bold text-[var(--text-secondary)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
