import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  History,
  Info,
  Trophy,
  RefreshCw,
  X,
  Check,
  User,
} from 'lucide-react';
import { AdventureState, LeaderboardEntry } from '../types';
import {
  fetchLeaderboard,
  getAdventureMetrics,
  getLeaderboardProfile,
  saveLeaderboardProfile,
  syncLeaderboardScore,
} from '../services/adventureService';
import { useAuth } from '../contexts/AuthContext';

interface AirRankingEntry {
  userId: string;
  studentName: string;
  totalScore: number;
  totalMaxScore: number;
  testsTaken: number;
  avgAccuracy: number;
  lastAttemptAt: number;
  airRank: number;
  percentile: number;
}

interface LeaderboardViewProps {
  adventureState: AdventureState;
  onBrowseBatches: () => void;
  onAttemptTests?: () => void;
  onBack?: () => void;
}

const EXAM_OPTIONS = ['IIT-JEE', 'NEET', 'Class 12', 'Class 11', 'Class 10', 'UPSC', 'All Exams'];

/** Crisp SVG shield badge matching screenshot's level progression icons. */
const LevelShieldBadge: React.FC<{
  level: number;
  palette: 'purple' | 'green' | 'blue' | 'gold';
  active?: boolean;
}> = ({ level, palette, active = false }) => {
  const colors = {
    purple: { outer: '#4C1D95', inner: '#7C3AED', wing: '#6D28D9', ribbon: '#EC4899' },
    green: { outer: '#4D7C0F', inner: '#84CC16', wing: '#65A30D', ribbon: '#F43F5E' },
    blue: { outer: '#0369A1', inner: '#38BDF8', wing: '#0284C7', ribbon: '#A855F7' },
    gold: { outer: '#B45309', inner: '#FBBF24', wing: '#F59E0B', ribbon: '#E11D48' },
  }[palette];

  return (
    <svg
      viewBox="0 0 80 86"
      className={active ? 'h-20 w-20 drop-shadow-[0_6px_14px_rgba(245,158,11,0.38)]' : 'h-12 w-12 opacity-95'}
      aria-label={`Level ${level}`}
    >
      {/* Side wings */}
      <path d="M18 28 L4 22 L10 38 L22 44 Z" fill={colors.wing} />
      <path d="M62 28 L76 22 L70 38 L58 44 Z" fill={colors.wing} />
      {/* Bottom ribbon */}
      <path d="M24 58 L28 78 L40 70 L52 78 L56 58 Z" fill={colors.ribbon} />
      {/* Top star / crown tip */}
      <polygon points="40,4 45,15 56,16 46,23 40,20 34,23 24,16 35,15" fill={colors.inner} />
      {/* Hexagon shield body */}
      <polygon
        points="40,14 62,26 62,50 40,64 18,50 18,26"
        fill={colors.outer}
        stroke="#FFFFFF"
        strokeWidth="2.5"
      />
      <polygon
        points="40,19 57,29 57,47 40,59 23,47 23,29"
        fill={colors.inner}
      />
      <text
        x="40"
        y="46"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={active ? '21' : '22'}
        fontWeight="800"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {level}
      </text>
    </svg>
  );
};

/** Gold hexagon rank icon matching screenshot list row. */
const RankHexBadge: React.FC<{ rank: number }> = ({ rank }) => {
  const fill =
    rank === 1 ? '#F59E0B' : rank === 2 ? '#94A3B8' : rank === 3 ? '#EA580C' : '#CBD5E1';
  const stroke =
    rank === 1 ? '#D97706' : rank === 2 ? '#64748B' : rank === 3 ? '#C2410C' : '#94A3B8';
  return (
    <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
      <svg viewBox="0 0 36 36" className="h-8 w-8" aria-hidden="true">
        <polygon
          points="18,2 32,10 32,26 18,34 4,26 4,10"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
        />
      </svg>
      <span className="absolute font-mono text-xs font-extrabold text-white">{rank}</span>
    </div>
  );
};

function getDaysUntilWeeklyReset(): number {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const daysLeft = day === 0 ? 1 : 8 - day;
  return Math.max(1, Math.min(7, daysLeft));
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  adventureState,
  onBrowseBatches,
  onAttemptTests,
  onBack,
}) => {
  const { user, profile } = useAuth();
  const initialProfile = useMemo(() => getLeaderboardProfile(), []);
  const myMetrics = useMemo(() => getAdventureMetrics(adventureState), [adventureState]);

  const [boardMode, setBoardMode] = useState<'weekly' | 'total' | 'air'>('weekly');
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showModeDrawer, setShowModeDrawer] = useState(false);
  const [playerName, setPlayerName] = useState(profile?.displayName || initialProfile.name);
  const [playerExam, setPlayerExam] = useState(profile?.targetExam || initialProfile.exam);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [airEntries, setAirEntries] = useState<AirRankingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (profile?.displayName) setPlayerName(profile.displayName);
    if (profile?.targetExam && EXAM_OPTIONS.includes(profile.targetExam)) {
      setPlayerExam(profile.targetExam);
    }
  }, [profile]);

  const loadAndSync = useCallback(async () => {
    setLoading(true);
    try {
      await syncLeaderboardScore(adventureState);
      const [xpData, airRes] = await Promise.all([
        fetchLeaderboard('all'),
        fetch('/api/platform/air-rankings').then((r) => r.json()).catch(() => null),
      ]);
      setEntries(Array.isArray(xpData?.entries) ? xpData.entries : []);
      if (airRes?.success && Array.isArray(airRes.rankings)) {
        setAirEntries(airRes.rankings);
      }
    } catch {
      // keep existing state cleanly
    } finally {
      setLoading(false);
    }
  }, [adventureState]);

  useEffect(() => {
    void loadAndSync();
  }, [loadAndSync]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = saveLeaderboardProfile({ name: playerName, exam: playerExam });
      setPlayerName(updated.name);
      setPlayerExam(updated.exam);
      await syncLeaderboardScore(adventureState);
      const data = await fetchLeaderboard('all');
      setEntries(Array.isArray(data?.entries) ? data.entries : []);
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const displayName = (profile?.displayName || playerName || 'Student').trim();

  const visibleXpEntries = useMemo(() => {
    if (boardMode === 'weekly') {
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const filtered = entries
        .filter((e) => !e.updatedAt || e.updatedAt >= weekAgo)
        .map((e) => ({
          ...e,
          displayXp: e.weeklyXp ?? e.xp,
        }))
        .sort((a, b) => b.displayXp - a.displayXp);
      return filtered;
    }
    return entries
      .map((e) => ({ ...e, displayXp: e.xp }))
      .sort((a, b) => b.displayXp - a.displayXp);
  }, [entries, boardMode]);

  // Always show user's real row even before backend sync returns it
  const myIndex = visibleXpEntries.findIndex((item) => item.playerId === initialProfile.playerId);
  const myAirEntry = user ? airEntries.find((a) => a.userId === user.uid) : null;
  const myRank =
    boardMode === 'air'
      ? myAirEntry?.airRank || 1
      : myIndex >= 0
        ? myIndex + 1
        : 1;

  // Compute dot position along 30..1 track (left=30, mid=15, right=1)
  const clampedRank = Math.max(1, Math.min(30, myRank));
  const dotPercent = ((30 - clampedRank) / 29) * 100;
  const daysLeft = getDaysUntilWeeklyReset();
  const displayLevel = Math.max(1, myMetrics.level || 1);

  const shieldLevels = [
    { level: Math.max(1, displayLevel - 3), palette: 'purple' as const },
    { level: Math.max(1, displayLevel - 2), palette: 'green' as const },
    { level: Math.max(1, displayLevel - 1), palette: 'blue' as const },
  ];

  const rowsToRender =
    visibleXpEntries.length > 0
      ? visibleXpEntries
      : [
          {
            playerId: initialProfile.playerId,
            name: displayName,
            xp: myMetrics.xp,
            displayXp: myMetrics.xp,
            level: displayLevel,
            rank: myMetrics.rank,
            exam: playerExam,
            currentStreak: myMetrics.currentStreak,
            completedCount: 0,
            updatedAt: Date.now(),
          },
        ];

  return (
    <div className="min-h-[calc(100dvh-4rem)] w-full bg-[var(--bg-primary)] text-[var(--text-primary)] pb-12">
      {/* Top Header Bar matching Screenshot */}
      <header className="sticky top-0 z-20 border-b border-[var(--card-border)] bg-[var(--bg-primary)]">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack || onBrowseBatches}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              aria-label="Back"
            >
              <ChevronLeft className="h-6 w-6 stroke-[2]" />
            </button>
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] truncate">
              Leaderboard
            </h1>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setBoardMode((m) => (m === 'weekly' ? 'total' : 'weekly'))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              title="Toggle Weekly / All-Time History"
              aria-label="Toggle history"
            >
              <History className="h-5 w-5 stroke-[1.9]" />
            </button>
            <button
              type="button"
              onClick={() => setShowModeDrawer((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-amber-500 hover:bg-amber-500/10 transition"
              title="Leaderboard Modes & Profile"
              aria-label="Leaderboard Modes"
            >
              <Trophy className="h-5 w-5 fill-amber-400 text-amber-500" />
            </button>
            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              title="How Leaderboard Works"
              aria-label="Leaderboard info"
            >
              <Info className="h-5 w-5 stroke-[1.9]" />
            </button>
          </div>
        </div>
      </header>

      {/* Podium Shield Showcase Band (matching Screenshot) */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#edf5ff] via-[#f4f9ff] to-[var(--bg-primary)] dark:from-[#101829] dark:via-[#111b30] dark:to-[var(--bg-primary)] pt-5 pb-6">
        <div className="mx-auto flex max-w-2xl items-center justify-center gap-3 sm:gap-6 px-4">
          {shieldLevels.map((item, idx) => (
            <div key={`${item.palette}-${idx}`} className="flex flex-col items-center opacity-90">
              <LevelShieldBadge level={item.level} palette={item.palette} />
            </div>
          ))}

          {/* Active Level inside vertical glowing pedestal beam */}
          <div className="relative flex flex-col items-center px-3">
            {/* Top Emitter Cap */}
            <div className="h-3.5 w-24 rounded-full bg-gradient-to-r from-[#2c4d69] via-[#537895] to-[#2c4d69] border-b-2 border-[#facc15] shadow-sm z-10" />
            {/* Vertical Golden Light Beam */}
            <div className="relative flex flex-col items-center justify-center py-4 px-5 bg-gradient-to-b from-amber-300/45 via-amber-200/35 to-amber-300/45">
              <LevelShieldBadge level={displayLevel} palette="gold" active />
              <div className="mt-1.5 font-display text-base font-extrabold text-slate-900 dark:text-amber-100 whitespace-nowrap">
                Level {displayLevel}
              </div>
            </div>
            {/* Bottom Pedestal Platform */}
            <div className="relative flex flex-col items-center -mt-1 z-10">
              <div className="h-3 w-24 rounded-full bg-gradient-to-r from-[#38bdf8] via-[#fde047] to-[#38bdf8] border border-[#0e7490]/50 shadow-sm" />
              <div className="h-3.5 w-28 -mt-1.5 rounded-full bg-gradient-to-r from-[#1e3a5f] via-[#3b5b7a] to-[#1e3a5f] shadow-md" />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-2xl px-4 sm:px-6 space-y-5">
        {/* Summary Card: Updates in X days + Demotion / Safety Zone Track */}
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_6px_22px_rgba(15,23,42,0.06)] overflow-hidden">
          <div className="relative m-3 mb-0 rounded-xl border border-[#bfdbfe]/80 dark:border-sky-500/30 bg-gradient-to-b from-[#eff6ff] to-[#f8fbff] dark:from-sky-950/50 dark:to-slate-900/40 px-4 py-3 text-center">
            <div className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
              Leaderboard updates in
            </div>
            <div className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {daysLeft} {daysLeft === 1 ? 'day' : 'days'}
            </div>
            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="absolute right-3 top-3 text-slate-500 hover:text-slate-800 dark:text-slate-400"
              aria-label="Info"
            >
              <Info className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Demotion / Safety Zones */}
          <div className="relative pt-4 pb-3 px-0">
            <div className="grid grid-cols-2">
              <div className="bg-gradient-to-b from-white via-rose-50/60 to-rose-100/75 dark:from-transparent dark:to-rose-950/35 px-3 pt-1 pb-5 text-center">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Demotion zone
                </span>
              </div>
              <div className="relative bg-gradient-to-b from-white via-sky-50/50 to-amber-50/80 dark:from-transparent dark:to-sky-950/35 px-3 pt-1 pb-5 text-center">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Safety zone
                </span>
                <div className="mt-2.5 rounded-lg border-2 border-[#0284C7] bg-[#e0f2fe]/80 dark:bg-sky-900/60 py-1.5 font-display text-sm font-bold text-slate-900 dark:text-white shadow-sm">
                  Rank: {myRank}
                </div>
              </div>
            </div>

            {/* Colored Rank Track */}
            <div className="relative h-2 w-full flex">
              <div className="h-full w-1/2 bg-gradient-to-r from-[#f43f5e] to-[#f87171]" />
              <div className="h-full w-1/2 bg-gradient-to-r from-[#fbbf24] to-[#fcd34d]" />
              {/* Blue Rank Marker Dot */}
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-4 w-4 rounded-full bg-[#38BDF8] ring-2 ring-white shadow-md transition-all duration-300"
                style={{ left: `${Math.max(4, Math.min(96, dotPercent))}%` }}
              />
            </div>

            {/* Track Scale Labels */}
            <div className="flex items-center justify-between px-3 pt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              <span>30</span>
              <span>Ranks</span>
              <span>15</span>
              <span>Ranks</span>
              <span>1</span>
            </div>
          </div>
        </section>

        {/* Optional Mode & Profile Edit Drawer (opened via Trophy icon) */}
        {showModeDrawer && (
          <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Leaderboard View &amp; Profile
              </span>
              <button
                type="button"
                onClick={() => setShowModeDrawer(false)}
                className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'total', label: 'All-Time' },
                  { id: 'air', label: 'Test AIR' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBoardMode(m.id)}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    boardMode === m.id
                      ? 'bg-[#5B5CE6] text-white'
                      : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <form onSubmit={handleSaveProfile} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
                <input
                  type="text"
                  maxLength={32}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Display name"
                  className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[#5B5CE6]"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B5CE6] px-4 py-2 text-xs font-bold text-white"
              >
                {savedToast ? <Check className="h-3.5 w-3.5" /> : <RefreshCw className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`} />}
                <span>{savedToast ? 'Saved' : 'Save & Sync'}</span>
              </button>
            </form>
          </section>
        )}

        {/* Ranked List Rows (matching Screenshot) */}
        {boardMode === 'air' ? (
          <section className="space-y-2.5">
            {airEntries.length === 0 ? (
              <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center space-y-2.5">
                <p className="text-sm font-bold text-[var(--text-primary)]">No test attempts recorded yet</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Attempt any test series to appear in the All-India Test Rank board.
                </p>
                {onAttemptTests && (
                  <button
                    type="button"
                    onClick={onAttemptTests}
                    className="rounded-xl bg-[#5B5CE6] px-4 py-2 text-xs font-bold text-white"
                  >
                    Open Tests
                  </button>
                )}
              </div>
            ) : (
              airEntries.map((item) => {
                const isMe = user?.uid === item.userId;
                return (
                  <div
                    key={item.userId}
                    className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 ${
                      isMe
                        ? 'border-2 border-[#38BDF8] bg-[#e0f2fe]/70 dark:bg-sky-950/50 shadow-sm'
                        : 'border border-[var(--card-border)] bg-[var(--card-bg)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <RankHexBadge rank={item.airRank} />
                      <div className="min-w-0">
                        <div className="font-display text-[15px] font-bold text-[var(--text-primary)] truncate">
                          {item.studentName} {isMe ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {item.percentile}%ile · {item.avgAccuracy}% accuracy
                        </div>
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                      {item.totalScore}/{item.totalMaxScore}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        ) : (
          <section className="space-y-2.5">
            {loading && visibleXpEntries.length === 0 && (
              <div className="py-2 text-center text-xs text-[var(--text-tertiary)]">
                Syncing rankings...
              </div>
            )}
            {rowsToRender.map((entry, idx) => {
              const isMe = entry.playerId === initialProfile.playerId;
              return (
                <div
                  key={entry.playerId}
                  className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition ${
                    isMe
                      ? 'border-2 border-[#38BDF8] bg-[#e0f2fe]/70 dark:bg-sky-950/50 shadow-sm'
                      : 'border border-[var(--card-border)] bg-[var(--card-bg)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <RankHexBadge rank={idx + 1} />
                    <span className="font-display text-[15px] font-bold text-[var(--text-primary)] truncate">
                      {entry.name} {isMe ? '(You)' : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                      {entry.displayXp.toLocaleString()}
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-sky-100 to-indigo-200 text-[9px] font-black tracking-tighter text-slate-900 shadow-xs">
                      XP
                    </span>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>

      {/* Info Modal */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                How Leaderboard Works
              </h2>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <ul className="space-y-1.5 text-xs text-[var(--text-secondary)] list-disc pl-4">
              <li>Watch lectures, solve DPPs, and attempt tests to earn XP.</li>
              <li>Top ranks stay in the Safety zone and advance your Level shield.</li>
              <li>Weekly rankings reset every Monday automatically.</li>
            </ul>
            <button
              type="button"
              onClick={() => setShowInfoModal(false)}
              className="w-full rounded-xl bg-[#5B5CE6] py-2.5 text-xs font-bold text-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
