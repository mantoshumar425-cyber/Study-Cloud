import React from 'react';
import { X, Compass, Flame, Trophy, PlayCircle, Send } from 'lucide-react';

import { STUDY_CLOUD_LOGO } from './Sidebar';
import { STUDY_CLOUD_TELEGRAM_URL } from '../services/batchService';

interface AboutModalProps {
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-sm rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center shadow-2xl">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] transition"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto mb-3.5 flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl shadow-xl ring-1 ring-slate-200 dark:ring-white/15">
          <img
            src={STUDY_CLOUD_LOGO}
            alt="Study Cloud Logo"
            className="h-full w-full object-cover"
          />
        </div>

        <h3 className="font-['Sora'] text-xl font-extrabold text-[var(--text-primary)]">
          Study Cloud
        </h3>
        <p className="mt-1 text-xs font-semibold text-[var(--primary-color)]">
          Learn · Practice · Grow
        </p>

        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          Distraction-free lecture player with Khazana archive, CBT practice tests, Pi study
          sandbox, Community lounge, Study Cloud AI, and daily learning streak tracking.
        </p>

        <div className="mt-5 space-y-2 text-left text-xs">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3">
            <PlayCircle className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="text-[var(--text-primary)] font-medium">
              Direct HD lecture & audio-only playback
            </span>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3">
            <Compass className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="text-[var(--text-primary)] font-medium">
              Stage-by-stage Batch Adventure paths
            </span>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3">
            <Flame className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="text-[var(--text-primary)] font-medium">
              Daily study streak & XP rank progression
            </span>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          <a
            href={STUDY_CLOUD_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#229ED9] py-2.5 text-xs font-bold text-white shadow-md hover:opacity-95 transition"
          >
            <Send className="h-4 w-4" />
            <span>Join Official Telegram (@study_cloud)</span>
          </a>

          <button
            onClick={onClose}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] py-2.5 text-xs font-bold text-white shadow-md hover:opacity-90 transition"
          >
            <Trophy className="h-4 w-4" />
            <span>Continue Studying</span>
          </button>
        </div>

        <div className="mt-4 pt-3.5 border-t border-[var(--card-border)] space-y-1.5 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center justify-center gap-2.5 font-semibold">
            <a href="/privacy-policy.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--primary-color)] hover:underline">
              Privacy Policy
            </a>
            <span aria-hidden="true">·</span>
            <a href="/disclaimer.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--primary-color)] hover:underline">
              Disclaimer
            </a>
            <span aria-hidden="true">·</span>
            <a href="/terms-and-conditions.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--primary-color)] hover:underline">
              Terms
            </a>
          </div>
          <div className="text-[10.5px] opacity-80">
            Copyright &copy; 2026 Study Cloud. All rights reserved.
          </div>
        </div>
      </div>
    </div>
  );
};
