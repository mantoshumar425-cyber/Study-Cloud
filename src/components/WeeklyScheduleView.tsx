import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  Play,
  X,
} from 'lucide-react';
import { BatchItem, ScheduledClassItem } from '../types';
import { fetchWeeklySchedule } from '../services/batchService';

interface WeeklyScheduleViewProps {
  activeBatch: BatchItem | null;
  xp: number;
  onBack: () => void;
  onOpenLeaderboard: () => void;
  onOpenBatch: (batch: BatchItem) => void;
  onPlayScheduledClass?: (cls: ScheduledClassItem, batch: BatchItem) => void;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0 = Sun, 1 = Mon
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function formatClassTime(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** Crisp pastel clock & leaves empty-state illustration matching the screenshot. */
const EmptyDayClockIllustration: React.FC = () => (
  <svg
    viewBox="0 0 220 150"
    className="h-36 w-52 select-none"
    fill="none"
    aria-hidden="true"
  >
    {/* Soft lavender cloud blob */}
    <ellipse cx="110" cy="78" rx="68" ry="44" fill="#E3E6FF" />
    <circle cx="62" cy="84" r="24" fill="#E3E6FF" />
    <circle cx="158" cy="76" r="22" fill="#E3E6FF" />
    <circle cx="136" cy="48" r="18" fill="#EEF0FF" />
    {/* Soft pastel leaves on left */}
    <path d="M58 95 C38 82, 34 62, 50 56 C62 66, 62 84, 58 95 Z" fill="#FDE047" />
    <path d="M56 97 C42 96, 30 86, 34 74 C48 76, 56 86, 56 97 Z" fill="#22D3EE" />
    <path d="M62 96 C48 106, 36 104, 34 94 C48 88, 58 90, 62 96 Z" fill="#C084FC" />
    {/* Small accent triangle */}
    <polygon points="104,24 114,24 109,32" fill="#FACC15" />
    {/* Outer clock shadow ring */}
    <circle cx="112" cy="82" r="44" fill="#38BDF8" fillOpacity="0.16" />
    {/* Clock body */}
    <circle cx="112" cy="78" r="40" fill="#FFFFFF" stroke="#06B6D4" strokeWidth="3.5" />
    {/* Tick marks */}
    <line x1="112" y1="45" x2="112" y2="51" stroke="#06B6D4" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="112" y1="105" x2="112" y2="111" stroke="#06B6D4" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="79" y1="78" x2="85" y2="78" stroke="#06B6D4" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="139" y1="78" x2="145" y2="78" stroke="#06B6D4" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="89" y1="55" x2="93" y2="59" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
    <line x1="135" y1="55" x2="131" y2="59" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
    <line x1="89" y1="101" x2="93" y2="97" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
    <line x1="135" y1="101" x2="131" y2="97" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
    {/* Clock hands */}
    <line x1="112" y1="78" x2="100" y2="66" stroke="#F472B6" strokeWidth="2.6" strokeLinecap="round" />
    <line x1="112" y1="78" x2="122" y2="54" stroke="#60A5FA" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="112" cy="78" r="3.2" fill="#0EA5E9" />
  </svg>
);

export const WeeklyScheduleView: React.FC<WeeklyScheduleViewProps> = ({
  activeBatch,
  xp,
  onBack,
  onOpenLeaderboard,
  onOpenBatch,
  onPlayScheduledClass,
}) => {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [showMonthMenu, setShowMonthMenu] = useState(false);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [classes, setClasses] = useState<ScheduledClassItem[]>([]);
  const [loading, setLoading] = useState(false);

  const weekStart = useMemo(() => getMondayOfWeek(selectedDate), [selectedDate]);
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      return d;
    });
  }, [weekStart]);

  const startKey = toDateKey(weekDays[0]);
  const endKey = toDateKey(weekDays[6]);
  const selectedKey = toDateKey(selectedDate);

  useEffect(() => {
    let active = true;
    if (!activeBatch?.batch_id) {
      setClasses([]);
      return;
    }
    setLoading(true);
    fetchWeeklySchedule(activeBatch.batch_id, startKey, endKey, 1)
      .then((res) => {
        if (!active) return;
        setClasses(Array.isArray(res?.classes) ? res.classes : []);
      })
      .catch(() => {
        if (!active) return;
        setClasses([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeBatch?.batch_id, startKey, endKey]);

  const availableSubjects = useMemo(() => {
    const s = new Set<string>();
    classes.forEach((c) => {
      if (c.subjectName) s.add(c.subjectName);
    });
    return Array.from(s).sort();
  }, [classes]);

  const dayClasses = useMemo(() => {
    return classes.filter((c) => {
      const rawKey = c.dateKey || (c.date ? c.date.slice(0, 10) : '');
      const matchesDay = rawKey ? rawKey === selectedKey : false;
      const matchesSubject = subjectFilter === 'all' || c.subjectName === subjectFilter;
      return matchesDay && matchesSubject;
    });
  }, [classes, selectedKey, subjectFilter]);

  const shiftWeek = (deltaWeeks: number) => {
    setSelectedDate((prev) => {
      const next = new Date(prev);
      next.setDate(prev.getDate() + deltaWeeks * 7);
      return next;
    });
  };

  const monthYearLabel = `${MONTH_NAMES[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`;

  return (
    <div className="min-h-[calc(100dvh-4rem)] w-full bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      {/* Top Bar matching Screenshot */}
      <header className="sticky top-0 z-20 border-b border-[var(--card-border)] bg-[var(--bg-primary)]">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              aria-label="Back"
            >
              <ChevronLeft className="h-6 w-6 stroke-[2]" />
            </button>
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] truncate">
              Weekly Schedule
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 text-sm font-bold text-[var(--text-primary)] shadow-sm hover:border-[#5B5CE6]/50 transition"
              title="Open Leaderboard"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-sky-100 to-indigo-200 text-[8.5px] font-black tracking-tighter text-slate-900">
                XP
              </span>
              <span className="font-mono tabular-nums text-[13px]">{xp}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFilterBar((v) => !v)}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                showFilterBar || subjectFilter !== 'all'
                  ? 'bg-[#5B5CE6]/12 text-[#5B5CE6]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
              }`}
              title="Filter by subject"
              aria-label="Filter schedule"
            >
              <Filter className="h-5 w-5 stroke-[1.8]" />
            </button>
          </div>
        </div>
      </header>

      {/* Month & 7-Day Week Strip */}
      <section className="border-b border-[var(--card-border)] bg-[var(--bg-primary)]">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-3 pb-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2 relative">
            <button
              type="button"
              onClick={() => setShowMonthMenu((v) => !v)}
              className="inline-flex items-center gap-1 text-base font-bold text-[var(--text-primary)] hover:text-[#5B5CE6] transition"
            >
              <span>{monthYearLabel}</span>
              <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftWeek(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Previous week"
              >
                <ChevronLeft className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(new Date())}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-[#5B5CE6] hover:bg-[#5B5CE6]/10"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftWeek(1)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Next week"
              >
                <ChevronRight className="h-4.5 w-4.5" />
              </button>
            </div>

            {showMonthMenu && (
              <div className="absolute left-0 top-9 z-30 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-2 shadow-xl">
                <input
                  type="date"
                  value={selectedKey}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [yy, mm, dd] = e.target.value.split('-').map(Number);
                      setSelectedDate(new Date(yy, mm - 1, dd));
                    }
                    setShowMonthMenu(false);
                  }}
                  className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)] focus:outline-none"
                />
              </div>
            )}
          </div>

          {showFilterBar && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
              <button
                type="button"
                onClick={() => setSubjectFilter('all')}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border transition ${
                  subjectFilter === 'all'
                    ? 'border-[#5B5CE6] bg-[#5B5CE6] text-white'
                    : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                }`}
              >
                All Subjects
              </button>
              {availableSubjects.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSubjectFilter(sub)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold border transition ${
                    subjectFilter === sub
                      ? 'border-[#5B5CE6] bg-[#5B5CE6] text-white'
                      : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                  }`}
                >
                  {sub}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setSubjectFilter('all');
                  setShowFilterBar(false);
                }}
                className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                aria-label="Close filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* 7-Day Selector */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {weekDays.map((dayObj, idx) => {
              const key = toDateKey(dayObj);
              const isSelected = key === selectedKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDate(dayObj)}
                  className="flex flex-col items-center gap-2 py-1 focus:outline-none group"
                >
                  <span
                    className={`text-xs sm:text-[13px] font-semibold transition-colors ${
                      isSelected
                        ? 'text-[#5B5CE6]'
                        : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {DAY_LABELS[idx]}
                  </span>
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-full font-mono text-[15px] font-semibold tabular-nums transition ${
                      isSelected
                        ? 'bg-[#3B3C46] dark:bg-[#5B5CE6] text-white shadow-sm'
                        : 'text-[var(--text-primary)] group-hover:bg-[var(--bg-secondary)]'
                    }`}
                  >
                    {dayObj.getDate()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 sm:px-6 py-6">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-sm text-[var(--text-secondary)]">
            <div className="h-8 w-8 rounded-full border-[3px] border-[#5B5CE6]/20 border-t-[#5B5CE6] animate-spin" />
            <span>Loading weekly schedule...</span>
          </div>
        ) : dayClasses.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <EmptyDayClockIllustration />
            <p className="font-display text-lg font-bold text-[var(--text-primary)] leading-snug">
              No events scheduled
              <br />
              for the day!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {dayClasses.map((cls) => {
              const timeStr = formatClassTime(cls.startTime);
              const isLive = cls.liveStatus === 'LIVE';
              return (
                <button
                  key={cls._id}
                  type="button"
                  onClick={() => {
                    if (activeBatch && onPlayScheduledClass) {
                      onPlayScheduledClass(cls, activeBatch);
                    } else if (activeBatch) {
                      onOpenBatch(activeBatch);
                    }
                  }}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left shadow-sm hover:border-[#5B5CE6]/50 transition"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#5B5CE6]/12 text-[#5B5CE6]">
                    <Play className="h-5 w-5 fill-current ml-0.5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 text-[11px] font-semibold">
                      <span className={isLive ? 'text-rose-500' : 'text-[#5B5CE6]'}>
                        {isLive ? 'LIVE NOW' : cls.liveStatus || 'Scheduled'}
                      </span>
                      {timeStr && <span className="text-[var(--text-tertiary)]">· {timeStr}</span>}
                      {cls.subjectName && (
                        <span className="text-[var(--text-tertiary)] truncate">· {cls.subjectName}</span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {cls.topic}
                    </div>
                    {cls.teacherNames && cls.teacherNames.length > 0 && (
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {cls.teacherNames.join(', ')}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
