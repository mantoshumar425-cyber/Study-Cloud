import React, { useEffect, useRef, useState } from 'react';
import { Calendar, CalendarX2, Clock, Loader2, Play, User } from 'lucide-react';
import { BatchItem, ScheduledClassItem, WatchHistoryItem } from '../types';
import { fetchTodaySchedule } from '../services/batchService';

interface UpcomingEventsSectionProps {
  activeBatch: BatchItem | null;
  watchHistory: WatchHistoryItem[];
  onOpenWeeklySchedule: () => void;
  onResumeHistory: (item: WatchHistoryItem) => void;
  onOpenBatch: (batch: BatchItem) => void;
  onPlayScheduledClass?: (cls: ScheduledClassItem, batch: BatchItem) => void;
}

function formatTimeIst(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function formatRelativeLabel(cls: ScheduledClassItem): string {
  const ref = cls.startTime || cls.date;
  if (!ref) return 'Today';
  const start = new Date(ref).getTime();
  if (Number.isNaN(start)) return 'Today';
  const diffMins = Math.round((start - Date.now()) / 60000);
  if (diffMins > 0 && diffMins < 180) return `In ${diffMins}m`;
  if (diffMins <= 0 && diffMins > -180) return `${Math.abs(diffMins)}m ago`;
  return 'Today';
}

function getTeacherImage(cls: ScheduledClassItem): string {
  return cls.teacherImage || cls.teacherImages?.[0] || cls.videoDetails?.image || '';
}

function getTeacherName(cls: ScheduledClassItem): string {
  const names = Array.isArray(cls.teacherNames) ? cls.teacherNames.filter(Boolean) : [];
  if (names.length > 0) return names[0];
  return cls.subjectName || 'Study Cloud';
}

function getCardHeadline(cls: ScheduledClassItem): string {
  const subject = (cls.subjectName || '').trim();
  const teacher = Array.isArray(cls.teacherNames) ? cls.teacherNames[0] : '';
  if (subject && teacher) {
    return `${subject} by ${teacher}`;
  }
  return subject || cls.topic || 'Scheduled Class';
}

function getCardSubline(cls: ScheduledClassItem): string {
  if (cls.isCancelled) return 'Class Cancelled';
  return cls.topic || cls.topicName || 'Tap to open lecture';
}

function getTimeRange(cls: ScheduledClassItem): string {
  const s = formatTimeIst(cls.startTime || cls.date);
  const e = formatTimeIst(cls.endTime);
  if (s && e) return `${s} – ${e}`;
  if (s) return s;
  return 'Today';
}

function formatHistoryAgo(ts: number): string {
  const diffMins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const UpcomingEventsSection: React.FC<UpcomingEventsSectionProps> = ({
  activeBatch,
  watchHistory,
  onOpenWeeklySchedule,
  onResumeHistory,
  onOpenBatch,
  onPlayScheduledClass,
}) => {
  const [todayClasses, setTodayClasses] = useState<ScheduledClassItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [scrollThumbPct, setScrollThumbPct] = useState(0);
  const [thumbWidthPct, setThumbWidthPct] = useState(38);
  const railRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeBatch?.batch_id) {
      setTodayClasses([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const res = await fetchTodaySchedule(activeBatch.batch_id);
        if (cancelled) return;
        const list = Array.isArray(res?.classes) ? res.classes : [];
        setTodayClasses(list);
      } catch {
        if (!cancelled) setTodayClasses([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeBatch?.batch_id]);

  const useScheduleCards = todayClasses.length > 0;
  const historyCards = !useScheduleCards ? watchHistory.slice(0, 6) : [];
  const totalCount = useScheduleCards ? todayClasses.length : historyCards.length;

  const updateScrollIndicator = () => {
    const el = railRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setThumbWidthPct(100);
      setScrollThumbPct(0);
      return;
    }
    const visibleRatio = el.clientWidth / el.scrollWidth;
    const wPct = Math.max(24, Math.min(100, Math.round(visibleRatio * 100)));
    const progress = el.scrollLeft / maxScroll;
    setThumbWidthPct(wPct);
    setScrollThumbPct(Math.round(progress * (100 - wPct)));
  };

  useEffect(() => {
    const t = window.setTimeout(updateScrollIndicator, 60);
    window.addEventListener('resize', updateScrollIndicator);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', updateScrollIndicator);
    };
  }, [totalCount, loading]);

  const handleClassClick = (cls: ScheduledClassItem) => {
    if (!activeBatch) return;
    if (onPlayScheduledClass && !cls.isCancelled) {
      onPlayScheduledClass(cls, activeBatch);
    } else {
      onOpenBatch(activeBatch);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)]">
      <div className="p-4 sm:p-5 space-y-4">
        {/* Header Row: Accent Bar + Title + Weekly Schedule button */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="h-5 w-1 shrink-0 rounded-full bg-[#5B5CE6]"
            />
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--text-primary)] truncate">
              Upcoming Events ({totalCount})
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenWeeklySchedule}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 text-xs font-semibold text-[#5B5CE6] hover:border-[#5B5CE6]/60 hover:bg-[#5B5CE6]/6 transition active:scale-[0.98]"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Weekly Schedule</span>
          </button>
        </div>

        {/* Loading State */}
        {loading && totalCount === 0 ? (
          <div className="flex items-center gap-2.5 py-6 justify-center text-xs text-[var(--text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin text-[#5B5CE6]" />
            <span>Loading today&apos;s classes...</span>
          </div>
        ) : totalCount === 0 ? (
          /* Empty State */
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--bg-secondary)]/55 px-4 py-5 text-sm text-[var(--text-secondary)]">
            <CalendarX2 className="h-5 w-5 shrink-0 text-[var(--text-tertiary)]" />
            <span>Today&apos;s live events have ended</span>
          </div>
        ) : (
          /* Horizontal Scrollable Class Card Rail */
          <div
            ref={railRef}
            onScroll={updateScrollIndicator}
            className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-1 px-1"
          >
            {useScheduleCards
              ? todayClasses.map((cls) => {
                  const isLive = cls.liveStatus === 'LIVE';
                  const isUpcoming = cls.liveStatus === 'UPCOMING';
                  const teacherImg = getTeacherImage(cls);
                  const teacherName = getTeacherName(cls);
                  const headline = getCardHeadline(cls);
                  const subline = getCardSubline(cls);
                  const relLabel = formatRelativeLabel(cls);
                  const timeRange = getTimeRange(cls);

                  return (
                    <button
                      key={cls._id}
                      type="button"
                      onClick={() => handleClassClick(cls)}
                      className={`group flex w-[256px] sm:w-[276px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-[var(--card-bg)] text-left transition hover:shadow-md active:scale-[0.99] ${
                        isLive
                          ? 'border-rose-300 dark:border-rose-500/45'
                          : 'border-[var(--card-border)] hover:border-[#5B5CE6]/55'
                      }`}
                    >
                      {/* Top Teacher Thumbnail Band with Polka Dots */}
                      <div className="relative h-36 w-full overflow-hidden bg-[#eceef1] dark:bg-slate-800/80">
                        {/* Decorative Subtle Circles matching reference */}
                        <span
                          aria-hidden="true"
                          className="absolute -top-5 -left-4 h-16 w-16 rounded-full bg-slate-300/45 dark:bg-slate-600/30"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute top-6 left-[18%] h-4 w-4 rounded-full bg-slate-300/55 dark:bg-slate-600/35"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute top-3 left-1/2 -translate-x-1/2 h-24 w-24 rounded-full bg-slate-300/50 dark:bg-slate-600/30"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute top-12 -right-3 h-10 w-10 rounded-full bg-slate-300/45 dark:bg-slate-600/30"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute bottom-9 right-[22%] h-3.5 w-3.5 rounded-full bg-slate-300/60 dark:bg-slate-600/40"
                        />

                        {teacherImg ? (
                          <img
                            src={teacherImg}
                            alt={teacherName}
                            referrerPolicy="no-referrer"
                            className="relative z-10 mx-auto h-[calc(100%-28px)] w-auto max-w-[90%] object-contain object-bottom pt-2 group-hover:scale-[1.03] transition-transform"
                          />
                        ) : (
                          <div className="relative z-10 flex h-[calc(100%-28px)] items-center justify-center">
                            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-200 shadow-sm">
                              <User className="h-8 w-8" />
                            </span>
                          </div>
                        )}

                        {/* Solid Black Teacher Nameplate Bar */}
                        <div className="absolute bottom-0 left-0 right-0 z-20 bg-black/92 px-3 py-1.5 text-center text-[12px] font-bold text-white truncate">
                          {teacherName}
                        </div>
                      </div>

                      {/* Middle Info Body */}
                      <div className="flex-1 p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[11.5px] font-bold tabular-nums ${
                              isLive
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[#5B5CE6] dark:text-indigo-400'
                            }`}
                          >
                            {relLabel}
                          </span>

                          {isLive ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300 ring-1 ring-rose-200 dark:ring-rose-500/30">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                              Live
                            </span>
                          ) : cls.isCancelled ? (
                            <span className="inline-flex items-center rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-300 ring-1 ring-amber-200 dark:ring-amber-500/30">
                              Cancelled
                            </span>
                          ) : isUpcoming ? (
                            <span className="inline-flex items-center rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold text-[#5B5CE6] dark:text-indigo-300 ring-1 ring-indigo-200 dark:ring-indigo-500/30">
                              Upcoming
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-200 dark:ring-emerald-500/30">
                              Recorded
                            </span>
                          )}
                        </div>

                        <div className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">
                          {headline}
                        </div>

                        <div className="text-xs text-[var(--text-secondary)] truncate">
                          {subline}
                        </div>
                      </div>

                      {/* Footer Time Bar */}
                      <div className="flex items-center gap-1.5 border-t border-[var(--card-border)]/75 px-3.5 py-2.5 text-[12px] font-medium text-[var(--text-tertiary)] tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{timeRange}</span>
                      </div>
                    </button>
                  );
                })
              : historyCards.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onResumeHistory(item)}
                    className="group flex w-[256px] sm:w-[276px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-rose-200/80 dark:border-indigo-500/35 bg-[var(--card-bg)] text-left transition hover:shadow-md active:scale-[0.99]"
                  >
                    {/* Top Visual Band with Polka Dots */}
                    <div className="relative h-36 w-full overflow-hidden bg-[#eceef1] dark:bg-slate-800/80">
                      <span
                        aria-hidden="true"
                        className="absolute -top-5 -left-4 h-16 w-16 rounded-full bg-slate-300/45 dark:bg-slate-600/30"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-6 left-[18%] h-4 w-4 rounded-full bg-slate-300/55 dark:bg-slate-600/35"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-3 left-1/2 -translate-x-1/2 h-24 w-24 rounded-full bg-slate-300/50 dark:bg-slate-600/30"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-12 -right-3 h-10 w-10 rounded-full bg-slate-300/45 dark:bg-slate-600/30"
                      />

                      <div className="relative z-10 flex h-[calc(100%-28px)] items-center justify-center">
                        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#5B5CE6] text-white shadow-lg group-hover:scale-105 transition-transform">
                          <Play className="h-6 w-6 fill-current ml-0.5" />
                        </span>
                      </div>

                      {/* Solid Black Nameplate Bar */}
                      <div className="absolute bottom-0 left-0 right-0 z-20 bg-black/92 px-3 py-1.5 text-center text-[12px] font-bold text-white truncate">
                        {item.batchName || activeBatch?.name || 'Continue Learning'}
                      </div>
                    </div>

                    {/* Middle Body */}
                    <div className="flex-1 p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatHistoryAgo(item.watchedAt)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300 ring-1 ring-rose-200 dark:ring-rose-500/30">
                          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                          Continue
                        </span>
                      </div>

                      <div className="text-[13.5px] font-bold text-[var(--text-primary)] truncate">
                        {item.title}
                      </div>

                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {item.batchName || 'Tap to resume lecture'}
                      </div>
                    </div>

                    {/* Footer Progress Bar */}
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--card-border)]/75 px-3.5 py-2.5 text-[12px] font-medium text-[var(--text-tertiary)] tabular-nums">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.progressPercent || 0}% watched</span>
                      </span>
                    </div>
                  </button>
                ))}
          </div>
        )}
      </div>

      {/* Bottom Purple Scroll Indicator Bar matching screenshot */}
      {totalCount > 0 && (
        <div className="relative h-1 w-full bg-indigo-100/80 dark:bg-slate-800">
          <div
            className="absolute top-0 bottom-0 rounded-full bg-[#5B5CE6] transition-all duration-150"
            style={{
              width: `${thumbWidthPct}%`,
              left: `${scrollThumbPct}%`,
            }}
          />
        </div>
      )}
    </section>
  );
};
