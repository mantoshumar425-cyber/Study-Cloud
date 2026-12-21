import React, { useEffect, useState } from 'react';
import { Check, PartyPopper, Sparkles, Target } from 'lucide-react';

interface NewYearBannerProps {
  onCelebrate: () => void;
}

const GOAL_STORAGE_KEY = 'studycloud_new_year_2027_goal_v1';
const TARGET_2027 = new Date('2027-01-01T00:00:00').getTime();

const PRESET_GOALS = [
  'Crack JEE / NEET 2027',
  'Score 95%+ in Boards',
  'Keep a 30-Day Streak',
  'Finish All Backlogs',
];

function getCountdown() {
  const diff = Math.max(0, TARGET_2027 - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { diff, days, hours, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export const NewYearBanner: React.FC<NewYearBannerProps> = ({ onCelebrate }) => {
  const [countdown, setCountdown] = useState(getCountdown);
  const [goal, setGoal] = useState<string>(() => {
    try {
      return localStorage.getItem(GOAL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [editingGoal, setEditingGoal] = useState(false);
  const [draftGoal, setDraftGoal] = useState(goal);

  useEffect(() => {
    const id = window.setInterval(() => setCountdown(getCountdown()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const saveGoal = (value: string) => {
    const cleaned = value.trim().slice(0, 60);
    setGoal(cleaned);
    setDraftGoal(cleaned);
    setEditingGoal(false);
    try {
      if (cleaned) {
        localStorage.setItem(GOAL_STORAGE_KEY, cleaned);
      } else {
        localStorage.removeItem(GOAL_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const is2027Here = countdown.diff <= 0;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#0f0c29] via-[#1c164d] to-[#2e1065] p-4 sm:p-5 text-white shadow-[0_14px_34px_-16px_rgba(30,27,75,0.65)]">
      {/* Subtle golden glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-10 h-36 w-36 rounded-full bg-amber-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 -left-10 h-36 w-36 rounded-full bg-indigo-400/25 blur-3xl"
      />

      {/* Twinkling star accents */}
      <span
        aria-hidden="true"
        className="ny-twinkle pointer-events-none absolute top-4 right-16 h-1.5 w-1.5 rounded-full bg-amber-200"
      />
      <span
        aria-hidden="true"
        className="ny-twinkle-delay pointer-events-none absolute bottom-6 right-8 h-1 w-1 rounded-full bg-amber-300"
      />
      <span
        aria-hidden="true"
        className="ny-twinkle-slow pointer-events-none absolute top-8 left-1/2 h-1 w-1 rounded-full bg-white/80"
      />

      <div className="relative flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{is2027Here ? 'New Year Celebration' : 'Countdown to 2027'}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
              <span className="text-white">Happy New Year </span>
              <span className="ny-gold-text">2027</span>
            </h2>
            <p className="text-xs sm:text-[13px] text-indigo-100/85 max-w-md">
              {is2027Here
                ? 'Naya saal, nayi energy — make 2027 your strongest academic year yet.'
                : 'Naya saal, nayi shuruaat — lock in your 2027 study target and build momentum today.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onCelebrate}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 shadow-md hover:brightness-105 active:scale-[0.97] transition"
          >
            <PartyPopper className="h-4 w-4" />
            <span>Celebrate</span>
          </button>
        </div>

        {/* Live Countdown Boxes */}
        {!is2027Here && (
          <div className="grid grid-cols-4 gap-2 sm:gap-3 max-w-sm">
            {[
              { label: 'Days', value: pad2(countdown.days) },
              { label: 'Hours', value: pad2(countdown.hours) },
              { label: 'Mins', value: pad2(countdown.minutes) },
              { label: 'Secs', value: pad2(countdown.seconds) },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/12 bg-white/8 backdrop-blur-sm py-2 px-1 text-center"
              >
                <div className="font-mono text-lg sm:text-xl font-extrabold tabular-nums text-amber-300 leading-none">
                  {item.value}
                </div>
                <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-indigo-200/80">
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 2027 Study Resolution */}
        <div className="border-t border-white/12 pt-3">
          {editingGoal ? (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={draftGoal}
                  onChange={(e) => setDraftGoal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveGoal(draftGoal);
                  }}
                  placeholder="Write your 2027 study goal..."
                  className="min-w-0 flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs sm:text-sm text-white placeholder-indigo-200/60 focus:border-amber-300 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => saveGoal(draftGoal)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Save</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_GOALS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => saveGoal(preset)}
                    className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-indigo-100 hover:border-amber-300/60 hover:text-amber-200 transition"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2 text-xs sm:text-[13px]">
                <Target className="h-4 w-4 shrink-0 text-amber-300" />
                <span className="truncate text-indigo-100">
                  {goal ? (
                    <>
                      <span className="text-indigo-200/75">2027 Goal: </span>
                      <strong className="text-white">{goal}</strong>
                    </>
                  ) : (
                    'Set your 2027 study resolution'
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftGoal(goal);
                  setEditingGoal(true);
                }}
                className="shrink-0 text-xs font-bold text-amber-300 hover:text-amber-200 transition"
              >
                {goal ? 'Edit' : 'Set Goal'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
