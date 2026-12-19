import React, { useState } from 'react';
import { Flame, X, ChevronDown, ChevronUp } from 'lucide-react';

interface StudyStreakSheetProps {
  isOpen: boolean;
  streak: number;
  watchedMinutes: number;
  targetMinutes?: number;
  onClose: () => void;
  onCompleteStreak: () => void;
}

export const StudyStreakSheet: React.FC<StudyStreakSheetProps> = ({
  isOpen,
  streak,
  watchedMinutes,
  targetMinutes = 10,
  onClose,
  onCompleteStreak,
}) => {
  const [showInfo, setShowInfo] = useState(false);

  if (!isOpen) return null;

  const clampedMinutes = Math.min(targetMinutes, Math.max(0, watchedMinutes % targetMinutes === 0 && watchedMinutes > 0 && streak > 0 ? targetMinutes : watchedMinutes));
  const displayMinutes = Math.min(targetMinutes, Math.max(0, watchedMinutes >= targetMinutes && streak > 0 ? targetMinutes : clampedMinutes));
  const ratio = Math.min(1, displayMinutes / Math.max(1, targetMinutes));
  const isGoalMet = streak > 0 && watchedMinutes >= targetMinutes;

  const size = 148;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity"
      />

      {/* Floating centered X close button above bottom sheet */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close streak sheet"
        className="relative z-10 mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg hover:scale-105 active:scale-95 transition"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Bottom Sheet Panel */}
      <div className="relative z-10 w-full max-w-lg rounded-t-[28px] bg-[var(--card-bg)] px-6 pt-7 pb-8 text-center shadow-2xl border-t border-[var(--card-border)]">
        <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
          {isGoalMet ? `${streak}-Day Streak Active!` : streak > 0 ? 'Keep your Streak!' : 'Restart your Streak!'}
        </h2>

        {/* Circular Progress Ring */}
        <div className="mt-6 mb-5 flex justify-center">
          <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-700"
                strokeWidth={strokeWidth}
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={isGoalMet ? '#10b981' : '#f59e0b'}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={`mb-1 flex h-9 w-9 items-center justify-center rounded-full ${
                  isGoalMet
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                <Flame className="h-5 w-5 fill-current" />
              </span>
              <div className="font-mono text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                {displayMinutes}/{targetMinutes}
              </div>
              <div className="text-[11px] font-semibold text-[var(--text-tertiary)]">
                Minutes
              </div>
            </div>
          </div>
        </div>

        <p className="mx-auto max-w-xs text-sm text-[var(--text-secondary)] leading-relaxed">
          {isGoalMet
            ? 'Awesome consistency! Watch another lecture anytime to keep building XP and climb the leaderboard.'
            : `Watch ${targetMinutes} minutes of video today to keep your daily study streak alive!`}
        </p>

        {/* Actions */}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCompleteStreak();
            }}
            className="h-12 w-full rounded-xl bg-[#111827] dark:bg-indigo-600 text-sm font-bold text-white shadow-sm hover:opacity-92 transition active:scale-[0.99]"
          >
            {isGoalMet ? 'Watch More Lectures' : 'Complete My Streak'}
          </button>

          <button
            type="button"
            onClick={() => setShowInfo((prev) => !prev)}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-transparent text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
          >
            <span>What&apos;s a Streak?</span>
            {showInfo ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {showInfo && (
          <div className="mt-3 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3.5 text-left text-xs text-[var(--text-secondary)] space-y-1.5 leading-relaxed">
            <p className="font-semibold text-[var(--text-primary)]">How Study Streak Works</p>
            <p>
              Every day you study lectures in Study Cloud, your daily streak counter increases by 1 day.
            </p>
            <p>
              Current active streak: <strong className="text-[var(--text-primary)]">{streak} day{streak === 1 ? '' : 's'}</strong>. Total watched: <strong className="text-[var(--text-primary)]">{watchedMinutes} min</strong>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
