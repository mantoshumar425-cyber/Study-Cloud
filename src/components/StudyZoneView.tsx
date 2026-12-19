import React, { useState } from 'react';
import {
  AlarmClock,
  Bell,
  Bookmark,
  Bot,
  Building2,
  CalendarX2,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  FileText,
  Flame,
  Gem,
  Gift,
  Heart,
  History,
  LayoutGrid,
  MonitorPlay,
  MoreVertical,
  Play,
  BookOpen,
  Share2,
  Star,
  BookOpenCheck,
  X,
} from 'lucide-react';
import { BatchItem, NavTab, WatchHistoryItem } from '../types';
import { StudyStreakSheet } from './StudyStreakSheet';

interface StudyZoneViewProps {
  activeBatch: BatchItem | null;
  enrolledBatches: BatchItem[];
  starredIds: string[];
  watchHistory: WatchHistoryItem[];
  xp: number;
  streak: number;
  watchedMinutes?: number;
  unreadNotifications: number;
  downloadsCount: number;
  onOpenSwitcher: () => void;
  onOpenBatch: (batch: BatchItem) => void;
  onToggleStar: (batchId: string) => void;
  onNavigateTab: (tab: NavTab) => void;
  onResumeHistory: (item: WatchHistoryItem) => void;
}

const QUICK_ACTION_TILES = [
  {
    id: 'classes',
    label: 'All Classes',
    img: '/assets/aistudio/Screenshot_2026_1219_215204_78997b47.png',
  },
  {
    id: 'tests',
    label: 'All Tests',
    img: '/assets/aistudio/Screenshot_2026_1219_215224_2d1414b6.png',
  },
  {
    id: 'doubts',
    label: 'My Doubts',
    img: '/assets/aistudio/Screenshot_2026_1219_215249_7479468d.png',
  },
  {
    id: 'pi',
    label: 'Pi',
    img: '/assets/aistudio/Screenshot_2026_1219_215317_b458ae4c.png',
  },
  {
    id: 'pyq',
    label: 'PYQ Practice',
    img: '/assets/aistudio/Screenshot_2026_1219_215300_a7d37a3a.png',
  },
] as const;

export const StudyZoneView: React.FC<StudyZoneViewProps> = ({
  activeBatch,
  enrolledBatches,
  starredIds,
  watchHistory,
  xp,
  streak,
  watchedMinutes = 0,
  unreadNotifications,
  downloadsCount,
  onOpenSwitcher,
  onOpenBatch,
  onToggleStar,
  onNavigateTab,
  onResumeHistory,
}) => {
  const [showMoreZone, setShowMoreZone] = useState(false);
  const [showBatchMenu, setShowBatchMenu] = useState(false);
  const [showStreakSheet, setShowStreakSheet] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  const isCurrentStarred = activeBatch ? starredIds.includes(activeBatch.batch_id) : false;
  const recentItem = watchHistory[0] || null;

  const handleShareActiveBatch = async () => {
    setShowBatchMenu(false);
    if (!activeBatch) {
      onNavigateTab('refer-earn');
      return;
    }
    const url = `${window.location.origin}/?batch_id=${encodeURIComponent(activeBatch.batch_id)}`;
    const text = `Check out ${activeBatch.name} on Study Cloud: ${url}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: activeBatch.name, text, url });
        return;
      } catch {
        // cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareToast('Batch link copied!');
      setTimeout(() => setShareToast(null), 2200);
    } catch {
      setShareToast('Could not copy link.');
      setTimeout(() => setShareToast(null), 2200);
    }
  };

  const handleQuickAction = (id: (typeof QUICK_ACTION_TILES)[number]['id']) => {
    if (id === 'classes') {
      if (activeBatch) {
        onOpenBatch(activeBatch);
      } else {
        onNavigateTab('batches');
      }
    } else if (id === 'tests') {
      onNavigateTab('test');
    } else if (id === 'doubts') {
      onNavigateTab('doubts');
    } else if (id === 'pi') {
      onNavigateTab('pi');
    } else if (id === 'pyq') {
      onNavigateTab('dpp');
    }
  };

  const primaryZoneItems = [
    {
      id: 'my-batches',
      label: 'My Batches',
      icon: MonitorPlay,
      onClick: onOpenSwitcher,
      sub: enrolledBatches.length > 0 ? `${enrolledBatches.length} enrolled` : undefined,
    },
    {
      id: 'downloads',
      label: 'My Downloads',
      icon: Download,
      onClick: () => onNavigateTab('downloads'),
      sub: downloadsCount > 0 ? `${downloadsCount} saved` : undefined,
    },
    {
      id: 'ai-guru',
      label: 'AI Guru',
      icon: Bot,
      onClick: () => onNavigateTab('ai-guru'),
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutGrid,
      onClick: () => onNavigateTab('dashboard'),
    },
    {
      id: 'history',
      label: 'My History',
      icon: History,
      onClick: () => onNavigateTab('history'),
    },
    {
      id: 'bookmarks',
      label: 'Bookmarks',
      icon: Bookmark,
      onClick: () => onNavigateTab('favorites'),
    },
  ];

  const extraZoneItems = [
    {
      id: 'pdf-bank',
      label: 'PDF Bank',
      icon: FileText,
      onClick: () => onNavigateTab('pdf-bank'),
    },
    {
      id: 'study-timer',
      label: 'Study Timer',
      icon: AlarmClock,
      onClick: () => onNavigateTab('study-timer'),
    },
    {
      id: 'khazana',
      label: 'Khazana',
      icon: Gem,
      onClick: () => onNavigateTab('khazana'),
    },
    {
      id: 'books',
      label: 'Free Books',
      icon: BookOpen,
      onClick: () => onNavigateTab('books'),
    },
    {
      id: 'dpp',
      label: 'Daily DPP',
      icon: BookOpenCheck,
      onClick: () => onNavigateTab('dpp'),
    },
    {
      id: 'institutes',
      label: 'Institutes',
      icon: Building2,
      onClick: () => onNavigateTab('institutes'),
    },
  ];

  const displayedZoneItems = showMoreZone
    ? [...primaryZoneItems, ...extraZoneItems]
    : primaryZoneItems;

  return (
    <div className="w-full pb-10">
      {/* Dark Navy Active Batch Header Band (matching user screenshot) */}
      <section className="relative bg-[#0d0a24] text-white overflow-hidden">
        {/* Subtle diagonal line pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(125deg, #ffffff 0px, #ffffff 1px, transparent 1px, transparent 22px)',
          }}
        />
        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 pt-3.5 pb-5 space-y-4">
          {/* Status Strip: Gift, Streak, XP, Bell (matching Screenshot 10) */}
          <div className="flex items-center justify-end gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => onNavigateTab('refer-earn')}
              className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10 transition"
              title="Refer & Share"
              aria-label="Refer and Share"
            >
              <Gift className="h-5 w-5 text-amber-400" />
            </button>

            <button
              type="button"
              onClick={() => setShowStreakSheet(true)}
              className="flex items-center gap-1.5 rounded-full hover:bg-white/10 px-1.5 py-1 transition"
              title="Daily Study Streak"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-emerald-400/70 bg-white/5">
                <Flame className="h-3.5 w-3.5 text-neutral-300" />
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-white">
                {streak}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('leaderboard')}
              className="flex items-center gap-1.5 rounded-full hover:bg-white/10 px-1.5 py-1 transition"
              title="XP Leaderboard"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-sky-100 to-indigo-200 text-[9px] font-black tracking-tighter text-slate-900 shadow-sm">
                XP
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-white">
                {xp}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('notifications')}
              className="relative flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10 transition"
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5 text-white" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[#0d0a24]" />
              )}
            </button>
          </div>

          {/* Active Batch Switcher Row */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onOpenSwitcher}
              className="group min-w-0 flex-1 text-left focus:outline-none"
            >
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-indigo-200/75">
                Your Batch
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white truncate">
                  {activeBatch ? activeBatch.name : 'Select or Enroll a Batch'}
                </span>
                <ChevronDown className="h-5 w-5 shrink-0 text-indigo-200 group-hover:translate-y-0.5 transition-transform" />
              </div>
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowBatchMenu(true)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/10 transition"
                aria-label="Batch options"
              >
                <MoreVertical className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Stack */}
      <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-5 space-y-7">
        {/* Quick Action Squircle Icons Row (matching Screenshots 3–8) */}
        <section className="grid grid-cols-4 sm:grid-cols-5 gap-x-2 gap-y-4">
          {QUICK_ACTION_TILES.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => handleQuickAction(tile.id)}
              className="group flex flex-col items-center gap-2 focus:outline-none"
            >
              <div className="flex h-16 w-16 sm:h-[72px] sm:w-[72px] items-center justify-center overflow-hidden rounded-[22px] bg-[#f7f7f9] shadow-[0_1px_3px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.04] group-hover:scale-105 group-active:scale-95 transition-transform">
                <img
                  src={tile.img}
                  alt={tile.label}
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="text-[12px] sm:text-[13px] font-semibold text-[var(--text-primary)] leading-tight text-center">
                {tile.label}
              </span>
            </button>
          ))}
        </section>

        {/* Upcoming Events Section (matching Screenshot 3) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Upcoming Events ({recentItem ? 1 : 0})
            </h2>
            {activeBatch && (
              <button
                type="button"
                onClick={() => onOpenBatch(activeBatch)}
                className="text-xs font-semibold text-[var(--primary-color)] hover:underline"
              >
                Open Batch
              </button>
            )}
          </div>

          {recentItem ? (
            <button
              type="button"
              onClick={() => onResumeHistory(recentItem)}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-color)]/12 text-[var(--primary-color)]">
                <Play className="h-5 w-5 fill-current ml-0.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-[var(--primary-color)]">
                  Continue Watching · {recentItem.progressPercent || 0}% done
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {recentItem.title}
                </div>
                {recentItem.batchName && (
                  <div className="text-[11px] text-[var(--text-tertiary)] truncate">
                    {recentItem.batchName}
                  </div>
                )}
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] py-1">
              <CalendarX2 className="h-5 w-5 text-[var(--text-tertiary)] shrink-0" />
              <span>Today&apos;s live events have ended</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab('weekly-schedule')}
            className="h-11 w-full rounded-xl border border-[#5B5CE6] bg-transparent text-sm font-semibold text-[#5B5CE6] hover:bg-[#5B5CE6]/8 transition active:scale-[0.99]"
          >
            View Weekly Schedule
          </button>
        </section>

        {/* My Study Zone 3-Column Grid (matching Screenshots 1 & 2) */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
            My Study Zone
          </h2>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {displayedZoneItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-5 sm:py-6 text-center shadow-[0_1px_4px_rgba(0,0,0,0.03)] hover:border-[var(--primary-color)]/50 hover:shadow-md transition active:scale-[0.98]"
                >
                  <Icon className="h-7 w-7 text-[var(--text-primary)] stroke-[1.6] group-hover:text-[var(--primary-color)] transition-colors" />
                  <span className="text-[12px] sm:text-[13.5px] font-semibold text-[var(--text-primary)] leading-tight truncate max-w-full px-1">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setShowMoreZone((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--card-border)] px-5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/50 transition"
            >
              <span>{showMoreZone ? 'Show less' : 'Show more'}</span>
              {showMoreZone ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>
        </section>

        {/* Explore All Batches Banner Card */}
        <section className="rounded-2xl border border-[var(--card-border)] bg-gradient-to-br from-[#5B5CE6]/12 via-[var(--card-bg)] to-indigo-500/8 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[var(--card-shadow)]">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--primary-color)]">
              Explore &amp; Enroll
            </div>
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Discover 18,000+ Free Batches
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Browse JEE, NEET, BPSC, Boards &amp; UPSC batches separately and enroll into your study zone.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('batches')}
            className="shrink-0 rounded-xl bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-92 transition active:scale-[0.98]"
          >
            Browse Batches
          </button>
        </section>

        {/* Motivational Footer Line */}
        <footer className="pt-2 pb-4 space-y-1.5">
          <p className="font-display text-2xl sm:text-3xl font-bold leading-snug text-[var(--text-tertiary)]/75">
            Padhlo chahe kahi se,
            <br />
            Manzil milegi yahi se...
          </p>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] pt-1">
            <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
            <span>From Study Cloud</span>
          </div>
        </footer>
      </div>

      {/* Share toast */}
      {shareToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#111827] px-4 py-2 text-xs font-bold text-white shadow-lg">
          {shareToast}
        </div>
      )}

      {/* 3-Dots Batch Options Bottom Sheet */}
      {showBatchMenu && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div
            onClick={() => setShowBatchMenu(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10 mx-auto w-full max-w-lg rounded-t-[26px] border-t border-[var(--card-border)] bg-[var(--card-bg)] px-4 pt-3.5 pb-6 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--card-border)]" />
            <div className="flex items-center justify-between pb-3 border-b border-[var(--card-border)] px-1">
              <div className="min-w-0 pr-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Batch Options
                </div>
                <div className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                  {activeBatch ? activeBatch.name : 'Study Cloud'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchMenu(false)}
                aria-label="Close options"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--bg-secondary)]"
              >
                <X className="h-4 w-4 text-[var(--text-secondary)]" />
              </button>
            </div>

            <div className="mt-2 space-y-1">
              {activeBatch && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBatchMenu(false);
                      onNavigateTab('batch-description');
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
                  >
                    <BookOpen className="h-5 w-5 text-[var(--primary-color)]" />
                    <span>Batch Description</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareActiveBatch()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
                  >
                    <Share2 className="h-5 w-5 text-[var(--primary-color)]" />
                    <span>Share Batch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBatchMenu(false);
                      onToggleStar(activeBatch.batch_id);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        isCurrentStarred
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-[var(--text-tertiary)]'
                      }`}
                    />
                    <span>{isCurrentStarred ? 'Unstar Batch' : 'Star Batch'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowBatchMenu(false);
                  onOpenSwitcher();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              >
                <MonitorPlay className="h-5 w-5 text-[var(--primary-color)]" />
                <span>Switch / Enroll Batch</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBatchMenu(false);
                  onNavigateTab('batches');
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              >
                <Compass className="h-5 w-5 text-[var(--primary-color)]" />
                <span>Browse All Batches</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Streak Bottom Sheet */}
      <StudyStreakSheet
        isOpen={showStreakSheet}
        streak={streak}
        watchedMinutes={watchedMinutes}
        onClose={() => setShowStreakSheet(false)}
        onCompleteStreak={() => {
          if (recentItem) {
            onResumeHistory(recentItem);
          } else if (activeBatch) {
            onOpenBatch(activeBatch);
          } else {
            onNavigateTab('batches');
          }
        }}
      />
    </div>
  );
};
