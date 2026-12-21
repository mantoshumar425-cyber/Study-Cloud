import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Play,
  Target,
  Trash2,
  Video,
} from 'lucide-react';
import { WatchHistoryItem } from '../types';

interface WatchHistoryViewProps {
  history: WatchHistoryItem[];
  xp?: number;
  onBack?: () => void;
  onPlayItem: (item: WatchHistoryItem) => void;
  onDeleteItem?: (id: string) => void;
  onClearHistory: () => void;
  onBrowseBatches: () => void;
  onOpenNotes?: (item: WatchHistoryItem) => void;
  onOpenDpp?: () => void;
}

type HistoryTab = 'videos' | 'practice';
type DateGroupKey = 'TODAY' | 'YESTERDAY' | 'OLDER';

const isPracticeItem = (item: WatchHistoryItem): boolean => {
  const hay = `${item.playType || ''} ${item.title || ''}`;
  return /\b(dpp|quiz|practice|mcq|test)\b/i.test(hay);
};

const getDateGroup = (timestamp: number): DateGroupKey => {
  const d = new Date(timestamp);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfItem = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

  if (startOfItem >= startOfToday) return 'TODAY';
  if (startOfItem >= startOfYesterday) return 'YESTERDAY';
  return 'OLDER';
};

const formatDurationShort = (secs?: number): string => {
  if (!secs || secs <= 0) return '';
  const totalMins = Math.max(1, Math.round(secs / 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
};

const XpBadge: React.FC<{ xp: number }> = ({ xp }) => (
  <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] pl-1.5 pr-3 py-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0">
    <svg viewBox="0 0 28 28" className="h-6 w-6 shrink-0" aria-hidden="true">
      <polygon
        points="14,1.5 25,7.5 25,20.5 14,26.5 3,20.5 3,7.5"
        fill="#DBEAFE"
        stroke="#93C5FD"
        strokeWidth="1.4"
      />
      <polygon
        points="14,4.2 22.6,8.9 22.6,19.1 14,23.8 5.4,19.1 5.4,8.9"
        fill="#EFF6FF"
      />
      <text
        x="14"
        y="17.5"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="800"
        fill="#334155"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        XP
      </text>
    </svg>
    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums leading-none">
      {xp}
    </span>
  </div>
);

const EmptyHistoryIllustration: React.FC = () => (
  <svg viewBox="0 0 180 140" className="h-32 w-40 mx-auto" aria-hidden="true">
    <ellipse cx="90" cy="80" rx="68" ry="44" fill="#EDE9FE" opacity="0.65" />
    <path
      d="M36 42h34c4 0 7 2 9 6l3 6h56c5.5 0 10 4.5 10 10v40c0 5.5-4.5 10-10 10H36c-5.5 0-10-4.5-10-10V52c0-5.5 4.5-10 10-10Z"
      fill="#C4B5FD"
    />
    <path
      d="M30 62h120c4 0 7 3.5 6.4 7.5l-5.2 35c-.5 3.7-3.7 6.5-7.4 6.5H36.2c-3.7 0-6.9-2.8-7.4-6.5l-5.2-35C23 65.5 26 62 30 62Z"
      fill="#DDD6FE"
    />
    <rect x="48" y="48" width="58" height="32" rx="5" fill="#FFFFFF" opacity="0.92" />
    <rect x="56" y="57" width="32" height="4" rx="2" fill="#A78BFA" opacity="0.7" />
    <rect x="56" y="66" width="42" height="3.5" rx="1.75" fill="#CBD5E1" />
    <circle cx="116" cy="78" r="22" fill="#FFFFFF" stroke="#6366F1" strokeWidth="6" />
    <circle cx="116" cy="78" r="14" fill="#EEF2FF" />
    <path
      d="M111 73a6.5 6.5 0 0 1 8-1"
      stroke="#A5B4FC"
      strokeWidth="2.5"
      strokeLinecap="round"
      fill="none"
    />
    <line
      x1="132"
      y1="94"
      x2="149"
      y2="111"
      stroke="#4F46E5"
      strokeWidth="8"
      strokeLinecap="round"
    />
    <circle cx="40" cy="30" r="4" fill="#FDE047" />
    <circle cx="144" cy="36" r="3" fill="#6EE7B7" />
    <circle cx="152" cy="52" r="2.5" fill="#93C5FD" />
  </svg>
);

export const WatchHistoryView: React.FC<WatchHistoryViewProps> = ({
  history,
  xp = 0,
  onBack,
  onPlayItem,
  onDeleteItem,
  onClearHistory,
  onBrowseBatches,
  onOpenNotes,
  onOpenDpp,
}) => {
  const [activeTab, setActiveTab] = useState<HistoryTab>('videos');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [batchMenuOpen, setBatchMenuOpen] = useState(false);
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setBatchMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const uniqueBatches = useMemo(() => {
    const set = new Set<string>();
    history.forEach((item) => {
      const name = item.batchName?.trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [history]);

  const filteredItems = useMemo(() => {
    return history
      .filter((item) => {
        const isPrac = isPracticeItem(item);
        if (activeTab === 'practice' && !isPrac) return false;
        if (activeTab === 'videos' && isPrac) return false;
        if (batchFilter !== 'all' && (item.batchName?.trim() || '') !== batchFilter) return false;
        return true;
      })
      .sort((a, b) => (b.watchedAt || 0) - (a.watchedAt || 0));
  }, [history, activeTab, batchFilter]);

  const groupedItems = useMemo(() => {
    const groups: Record<DateGroupKey, WatchHistoryItem[]> = {
      TODAY: [],
      YESTERDAY: [],
      OLDER: [],
    };
    filteredItems.forEach((item) => {
      groups[getDateGroup(item.watchedAt || Date.now())].push(item);
    });
    return (['TODAY', 'YESTERDAY', 'OLDER'] as DateGroupKey[])
      .map((key) => ({ key, items: groups[key] }))
      .filter((g) => g.items.length > 0);
  }, [filteredItems]);

  const selectedBatchLabel =
    batchFilter === 'all'
      ? 'Batch'
      : batchFilter.length > 14
        ? `${batchFilter.slice(0, 14)}…`
        : batchFilter;

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-8">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack || onBrowseBatches}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition -ml-1.5"
            aria-label="Back"
          >
            <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
          </button>
          <h1 className="font-['Sora'] text-xl sm:text-[22px] font-extrabold text-slate-900 dark:text-white truncate">
            My History
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <XpBadge xp={xp} />
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setShowConfirmClear(true)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-500 dark:text-slate-300 hover:border-red-400/50 hover:text-red-500 transition"
              title="Clear history"
              aria-label="Clear history"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab('videos')}
          className={`rounded-full px-5 py-2 text-[13px] font-semibold transition whitespace-nowrap ${
            activeTab === 'videos'
              ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
              : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
          }`}
        >
          Videos
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('practice')}
          className={`rounded-full px-5 py-2 text-[13px] font-semibold transition whitespace-nowrap ${
            activeTab === 'practice'
              ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
              : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
          }`}
        >
          Practice
        </button>

        <span className="h-5 w-px bg-slate-200 dark:bg-white/15 mx-0.5" aria-hidden="true" />

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setBatchMenuOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition whitespace-nowrap ${
              batchFilter !== 'all'
                ? 'border-indigo-400/60 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            <span>{selectedBatchLabel}</span>
            <ChevronDown className="h-4 w-4 opacity-75" />
          </button>

          {batchMenuOpen && (
            <div className="absolute left-0 top-full mt-2 z-30 w-60 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1a1a22] p-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setBatchFilter('all');
                  setBatchMenuOpen(false);
                }}
                className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                  batchFilter === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                All Batches
              </button>
              {uniqueBatches.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-slate-400">
                  No batches in history yet
                </div>
              ) : (
                uniqueBatches.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      setBatchFilter(name);
                      setBatchMenuOpen(false);
                    }}
                    className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold truncate transition ${
                      batchFilter === name
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                    title={name}
                  >
                    {name}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {groupedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
          <EmptyHistoryIllustration />
          <h3 className="mt-3 font-['Sora'] text-lg font-extrabold text-slate-900 dark:text-white">
            {activeTab === 'practice' ? 'No practice history yet' : 'No content found'}
          </h3>
          <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">
            {batchFilter !== 'all'
              ? 'No items found for this batch filter.'
              : activeTab === 'practice'
                ? 'DPPs and quizzes you open will appear here'
                : 'Videos you watch will appear here'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {batchFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => setBatchFilter('all')}
                className="rounded-full bg-[#2B2B30] dark:bg-white px-5 py-2 text-xs font-bold text-white dark:text-slate-900 hover:opacity-90 transition"
              >
                Show All Batches
              </button>
            ) : activeTab === 'practice' && onOpenDpp ? (
              <button
                type="button"
                onClick={onOpenDpp}
                className="rounded-full bg-[#2B2B30] dark:bg-white px-5 py-2 text-xs font-bold text-white dark:text-slate-900 hover:opacity-90 transition"
              >
                Open Daily DPP
              </button>
            ) : (
              <button
                type="button"
                onClick={onBrowseBatches}
                className="rounded-full bg-[#2B2B30] dark:bg-white px-5 py-2 text-xs font-bold text-white dark:text-slate-900 hover:opacity-90 transition"
              >
                Explore Batches
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedItems.map(({ key, items }) => (
            <section key={key} className="space-y-3">
              <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {key}
              </h2>

              <div className="space-y-3.5">
                {items.map((item, idx) => {
                  const pct = Math.min(100, Math.max(0, Math.round(item.progressPercent || 0)));
                  const durLabel = formatDurationShort(item.duration);
                  const subtitleMeta =
                    durLabel ||
                    (pct > 0 ? `${pct}% done` : '');

                  if (activeTab === 'practice') {
                    return (
                      <div
                        key={`${item.id}-${idx}`}
                        className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] p-4 shadow-[0_1px_4px_rgba(15,23,42,0.04)] space-y-3.5"
                      >
                        <div className="flex items-start gap-3.5">
                          {/* Amber DPP / OBJ tile */}
                          <div className="relative h-[78px] w-[78px] shrink-0 rounded-2xl bg-[#FDE6BC] dark:bg-amber-900/40 flex items-center justify-center">
                            <span className="absolute -top-1 -left-0.5 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white tracking-tight shadow-sm">
                              OBJ
                            </span>
                            <div className="rounded-xl border border-slate-400/50 bg-white dark:bg-slate-900/90 px-2.5 py-1.5 shadow-sm">
                              <span className="text-[13px] font-extrabold tracking-tight text-slate-800 dark:text-amber-300">
                                DPP
                              </span>
                            </div>
                            <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white dark:border-[#16161e] bg-amber-500 text-white shadow-sm">
                              <Target className="h-3.5 w-3.5" />
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate">
                                {item.playType || 'DPP'}
                              </div>
                              {onDeleteItem && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteItem(item.id)}
                                  className="text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 transition shrink-0"
                                  title="Remove from history"
                                  aria-label="Remove from history"
                                >
                                  <CheckCircle2 className="h-5 w-5 stroke-[1.6]" />
                                </button>
                              )}
                            </div>

                            <h3 className="mt-1 font-['Sora'] text-[15px] font-bold leading-snug text-slate-900 dark:text-white line-clamp-2">
                              {item.title}
                            </h3>

                            {(item.batchName || subtitleMeta) && (
                              <div className="mt-1.5 text-[12px] text-slate-500 dark:text-slate-400 truncate">
                                {[item.batchName, subtitleMeta].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onPlayItem(item)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/8 dark:hover:bg-white/14 py-2.5 text-[13px] font-semibold text-slate-800 dark:text-white transition"
                        >
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                            <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                          </span>
                          <span>Resume</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] shadow-[0_1px_4px_rgba(15,23,42,0.04)]"
                    >
                      {/* Top thin emerald progress bar */}
                      <div className="h-[3.5px] w-full bg-slate-100 dark:bg-white/5">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${pct > 0 ? pct : 0}%` }}
                        />
                      </div>

                      <div className="p-4 space-y-3.5">
                        <div className="flex items-start gap-3.5">
                          {/* Pastel mint thumbnail square with bottom-right red play badge */}
                          <button
                            type="button"
                            onClick={() => onPlayItem(item)}
                            className="relative h-[78px] w-[78px] shrink-0 rounded-2xl bg-[#D1F5E3] dark:bg-emerald-950/60 flex items-center justify-center transition hover:brightness-95"
                            aria-label={`Watch ${item.title}`}
                          >
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/65 dark:bg-white/10 text-emerald-700 dark:text-emerald-300">
                              <Video className="h-6 w-6" />
                            </div>
                            <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white dark:border-[#16161e] bg-rose-500 text-white shadow-sm">
                              <Play className="h-3 w-3 fill-current ml-0.5" />
                            </span>
                          </button>

                          <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate">
                                Lecture · {item.batchName || 'Study Cloud'}
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteItem?.(item.id)}
                                disabled={!onDeleteItem}
                                className="text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 transition shrink-0"
                                title={onDeleteItem ? 'Remove from history' : 'Watched'}
                                aria-label={onDeleteItem ? 'Remove from history' : 'Watched'}
                              >
                                <CheckCircle2 className="h-5 w-5 stroke-[1.6]" />
                              </button>
                            </div>

                            <h3
                              onClick={() => onPlayItem(item)}
                              className="mt-1 cursor-pointer font-['Sora'] text-[15px] font-bold leading-snug text-slate-900 dark:text-white line-clamp-2 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                            >
                              {item.title}
                            </h3>

                            {subtitleMeta && (
                              <div className="mt-1.5 text-[12px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                                {subtitleMeta}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Bottom 2-button row */}
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => (onOpenNotes ? onOpenNotes(item) : onPlayItem(item))}
                            className="rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/8 dark:hover:bg-white/14 px-3 py-2.5 text-[13px] font-semibold text-slate-800 dark:text-slate-100 transition truncate"
                          >
                            Notes, DPP &amp; more
                          </button>

                          <button
                            type="button"
                            onClick={() => onPlayItem(item)}
                            className="flex items-center justify-center gap-2 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/8 dark:hover:bg-white/14 px-3 py-2.5 text-[13px] font-semibold text-slate-900 dark:text-white transition"
                          >
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                              <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                            </span>
                            <span>Watch</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Clear Confirmation Modal */}
      {showConfirmClear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-red-500 mb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                Clear Watch History?
              </h3>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Are you sure you want to clear your entire watch history? This action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowConfirmClear(false)}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setShowConfirmClear(false);
                }}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-red-700 transition"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
