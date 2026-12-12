import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { unlockInstitutes } from '../services/instituteLockService';

interface InstituteLockGateProps {
  title?: string;
  subtitle?: string;
  onUnlocked?: () => void;
  onBack?: () => void;
}

export const InstituteLockGate: React.FC<InstituteLockGateProps> = ({
  title = 'Protected Institutes Vault',
  subtitle = 'Next Toppers, Selection Way, PW Backup, RWA, Free Books aur sabhi coaching institutes password-protected hain. Access karne ke liye password daalein.',
  onUnlocked,
  onBack,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || submitting) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await unlockInstitutes(password);
      if (!result.success) {
        setErrorMsg(result.message || 'Galat password! Dobara sahi password daalein.');
        return;
      }
      setPassword('');
      onUnlocked?.();
    } catch {
      setErrorMsg('Server se connect nahi ho paya. Please dubara try karein.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center px-3 py-8">
      <div className="w-full rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 sm:p-8 shadow-xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--primary-color)]/12 text-[var(--primary-color)] ring-1 ring-[var(--primary-color)]/25">
            <Lock className="h-7 w-7" />
            <span className="absolute -right-1.5 -bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
              <KeyRound className="h-3.5 w-3.5" />
              <span>Server-Enforced Lock</span>
            </div>
            <h1 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
              {title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {subtitle}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="institute-lock-password"
              className="block text-xs font-bold text-[var(--text-secondary)]"
            >
              Institute Access Password
            </label>
            <div className="relative">
              <input
                id="institute-lock-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="off"
                autoFocus
                placeholder="Enter access password..."
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-3 pl-4 pr-11 text-sm font-semibold text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/20 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-500">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !password.trim()}
            className="sc-card-cta flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold shadow-md transition disabled:opacity-55 whitespace-nowrap"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                <span>Unlock All Institutes</span>
              </>
            )}
          </button>
        </form>

        <div className="border-t border-[var(--card-border)] pt-3.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-tertiary)]">
          <span>Session re-locks on tab close</span>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 font-bold text-[var(--text-secondary)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Batches</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
