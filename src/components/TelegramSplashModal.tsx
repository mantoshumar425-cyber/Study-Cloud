import React, { useEffect } from 'react';
import { ExternalLink, Send, Sparkles, X, CheckCircle2 } from 'lucide-react';
import { STUDY_CLOUD_TELEGRAM_URL } from '../services/batchService';
import { STUDY_CLOUD_LOGO } from './Sidebar';

interface TelegramSplashModalProps {
  open: boolean;
  onClose: () => void;
}

export const TelegramSplashModal: React.FC<TelegramSplashModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tg-splash-title"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-primary)] shadow-2xl"
      >
        {/* Top PW Indigo + Telegram Accent Band */}
        <div className="relative bg-gradient-to-br from-[#5A4BDA] via-[#4F46E5] to-[#229ED9] px-6 pt-7 pb-6 text-center text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Telegram popup"
            className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="mx-auto mb-3 flex items-center justify-center gap-3">
            <img
              src={STUDY_CLOUD_LOGO}
              alt="Study Cloud"
              className="h-14 w-14 rounded-2xl object-cover ring-2 ring-white/40 shadow-lg"
            />
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#229ED9] ring-2 ring-white/40 shadow-lg">
              <Send className="h-7 w-7 text-white -translate-x-0.5" />
            </div>
          </div>

          <h2
            id="tg-splash-title"
            className="font-['Sora'] text-xl sm:text-2xl font-extrabold tracking-tight"
          >
            Join Study Cloud Telegram
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-white/90">
            Official Channel · @study_cloud
          </p>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-center text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Daily batch updates, free class PDFs, DPP alerts, test reminders aur live announcements
            sabse pehle paane ke liye official Telegram join karein.
          </p>

          <div className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3.5 space-y-2 text-xs font-medium text-[var(--text-primary)]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Instant New Batch &amp; Lecture Notifications</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Daily PDF Notes, DPPs &amp; Exam Alerts</span>
            </div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
              <span>Direct Student Community Support (@study_cloud)</span>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <a
              href={STUDY_CLOUD_TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#229ED9] hover:bg-[#1c8ec4] px-4 text-sm font-bold text-white shadow-md transition active:scale-[0.98]"
            >
              <Send className="h-4 w-4" />
              <span>Join Telegram Now (@study_cloud)</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-85" />
            </a>

            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-full items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 text-xs sm:text-sm font-bold text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--text-primary)] transition"
            >
              Already Joined · Continue to Website
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
