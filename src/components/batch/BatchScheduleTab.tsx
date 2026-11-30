import React from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Loader2,
  Play,
  Radio,
} from 'lucide-react';
import { BatchSubject, ScheduledClassItem, WeeklyRoutineSlot } from '../../types';
import { resolveAttachmentUrl } from '../../services/batchService';
import { formatTimeRangeIst, getWeekBoundsMonToSun } from './batchHelpers';

interface BatchScheduleTabProps {
  todayStr: string;
  selectedScheduleDate: string;
  onSelectDate: (dateStr: string) => void;
  todayClasses: ScheduledClassItem[];
  weeklyClasses: ScheduledClassItem[];
  weeklyRoutine: WeeklyRoutineSlot[];
  loadingWeekly: boolean;
  weeklyError: string | null;
  scheduleSubjectFilter: string;
  onChangeSubjectFilter: (filter: string) => void;
  scheduleNoticeMsg: string | null;
  onClearNoticeMsg: () => void;
  subjects: BatchSubject[];
  onPlayScheduledClass: (cls: ScheduledClassItem) => void;
  onDownloadPdf: (itemKey: string, rawUrl: string, fileName: string) => void;
  onOpenSubjectFromRoutine: (subj: BatchSubject) => void;
}

export const BatchScheduleTab: React.FC<BatchScheduleTabProps> = ({
  todayStr,
  selectedScheduleDate,
  onSelectDate,
  todayClasses,
  weeklyClasses,
  weeklyRoutine,
  loadingWeekly,
  weeklyError,
  scheduleSubjectFilter,
  onChangeSubjectFilter,
  scheduleNoticeMsg,
  onClearNoticeMsg,
  subjects,
  onPlayScheduledClass,
  onDownloadPdf,
  onOpenSubjectFromRoutine,
}) => {
  const weekBounds = getWeekBoundsMonToSun(selectedScheduleDate);

  const combinedSource =
    selectedScheduleDate === todayStr
      ? [
          ...todayClasses,
          ...weeklyClasses.filter((w) => !todayClasses.some((t) => t._id === w._id)),
        ]
      : weeklyClasses;

  const subjectOptions = Array.from(
    new Set(combinedSource.map((c) => c.subjectName || 'General').filter(Boolean))
  );

  const dayClasses = combinedSource.filter((cls) => {
    const key = cls.dateKey || (cls.date ? cls.date.slice(0, 10) : '');
    const matchesDay =
      key === selectedScheduleDate ||
      (selectedScheduleDate === todayStr && todayClasses.some((t) => t._id === cls._id));
    const matchesSubj =
      scheduleSubjectFilter === 'all' ||
      (cls.subjectName || 'General') === scheduleSubjectFilter;
    return matchesDay && matchesSubj;
  });

  const selectedDow = new Date(`${selectedScheduleDate}T00:00:00Z`).getUTCDay();
  const dayRoutine = weeklyRoutine.filter((r) => {
    const matchesDow = r.weekday === selectedDow;
    const matchesSubj = scheduleSubjectFilter === 'all' || r.subjectName === scheduleSubjectFilter;
    return matchesDow && matchesSubj;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5">
        <div>
          <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)] flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[var(--primary-color)]" />
            <span>
              {selectedScheduleDate === todayStr
                ? "Today's Classes"
                : new Date(`${selectedScheduleDate}T00:00:00Z`).toLocaleDateString('en-IN', {
                    timeZone: 'UTC',
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short',
                  })}
            </span>
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 tabular-nums">
            Week: {weekBounds.startDate} to {weekBounds.endDate} (IST)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const d = new Date(`${selectedScheduleDate}T00:00:00Z`);
              d.setUTCDate(d.getUTCDate() - 7);
              onSelectDate(d.toISOString().slice(0, 10));
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
            title="Previous Week"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(todayStr)}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition whitespace-nowrap ${
              selectedScheduleDate === todayStr
                ? 'bg-[var(--primary-color)] text-white'
                : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)]'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => {
              const d = new Date(`${selectedScheduleDate}T00:00:00Z`);
              d.setUTCDate(d.getUTCDate() + 7);
              onSelectDate(d.toISOString().slice(0, 10));
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
            title="Next Week"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* 7-Day Strip */}
      <div className="grid grid-cols-7 gap-2">
        {weekBounds.days.map((day) => {
          const isSelected = selectedScheduleDate === day.dateStr;
          const isToday = day.dateStr === todayStr;
          const dayCount = weeklyClasses.filter(
            (c) =>
              (c.dateKey || (c.date ? c.date.slice(0, 10) : '')) === day.dateStr ||
              (isToday && todayClasses.some((tc) => tc._id === c._id))
          ).length;

          return (
            <button
              key={day.dateStr}
              type="button"
              onClick={() => {
                onSelectDate(day.dateStr);
                onClearNoticeMsg();
              }}
              className={`flex flex-col items-center justify-center rounded-2xl border py-3 px-1 transition ${
                isSelected
                  ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white shadow-md'
                  : isToday
                    ? 'border-[var(--primary-color)]/50 bg-[var(--card-bg)] text-[var(--text-primary)]'
                    : 'border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="text-[11px] font-bold uppercase">{day.dayShort}</span>
              <span className="mt-1 font-mono text-sm sm:text-base font-extrabold tabular-nums">
                {day.dayNum}
              </span>
              <span
                className={`mt-1 text-[10px] font-mono tabular-nums ${
                  dayCount > 0
                    ? isSelected
                      ? 'text-white/90'
                      : 'text-emerald-400'
                    : 'text-transparent'
                }`}
              >
                {dayCount > 0 ? `${dayCount}` : '0'}
              </span>
            </button>
          );
        })}
      </div>

      {subjectOptions.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => onChangeSubjectFilter('all')}
            className={`shrink-0 rounded-2xl px-4 py-2 text-xs font-bold transition whitespace-nowrap ${
              scheduleSubjectFilter === 'all'
                ? 'bg-[var(--primary-color)] text-white'
                : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)]'
            }`}
          >
            All Subjects
          </button>
          {subjectOptions.map((sName) => (
            <button
              key={sName}
              type="button"
              onClick={() => onChangeSubjectFilter(sName)}
              className={`shrink-0 rounded-2xl px-4 py-2 text-xs font-bold transition whitespace-nowrap ${
                scheduleSubjectFilter === sName
                  ? 'bg-[var(--primary-color)] text-white'
                  : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)]'
              }`}
            >
              {sName}
            </button>
          ))}
        </div>
      )}

      {scheduleNoticeMsg && (
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs sm:text-sm text-sky-300">
          {scheduleNoticeMsg}
        </div>
      )}

      {loadingWeekly ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--primary-color)]" />
          <span>Loading weekly schedule...</span>
        </div>
      ) : weeklyError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center text-sm text-red-300">
          {weeklyError}
        </div>
      ) : (
        <div className="space-y-4">
          {dayClasses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-10 text-center text-sm text-[var(--text-secondary)]">
              No live or uploaded class found on {selectedScheduleDate}.
              {dayRoutine.length > 0 && ' Check typical subject slots for this weekday below.'}
            </div>
          ) : (
            <div className="space-y-3">
              {dayClasses.map((cls, idx) => {
                const status = cls.liveStatus || 'COMPLETED';
                const statusColor =
                  status === 'LIVE'
                    ? 'text-red-400'
                    : status === 'UPCOMING'
                      ? 'text-sky-400'
                      : 'text-emerald-400';

                const firstAtt = cls.homeworkIds?.flatMap((h) => h.attachmentIds || [])[0];
                const firstAttUrl = firstAtt ? resolveAttachmentUrl(firstAtt) : '';

                return (
                  <div
                    key={`${cls._id}-${idx}`}
                    onClick={() => onPlayScheduledClass(cls)}
                    className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 cursor-pointer transition hover:border-[var(--primary-color)]/60"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`inline-flex items-center gap-1 font-bold ${statusColor}`}>
                          {status === 'LIVE' && <Radio className="h-3 w-3 animate-pulse" />}
                          {status === 'LIVE'
                            ? 'LIVE'
                            : status === 'UPCOMING'
                              ? 'Upcoming'
                              : 'Completed'}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-secondary)]">
                          ·
                        </span>
                        <span className="font-bold text-[var(--primary-color)]">
                          {cls.subjectName || 'General'}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-secondary)]">
                          ·
                        </span>
                        <span className="flex items-center gap-1 font-mono tabular-nums text-[var(--text-secondary)]">
                          <Clock className="h-3.5 w-3.5" />
                          {formatTimeRangeIst(cls.startTime, cls.endTime)}
                        </span>
                      </div>
                      <h4 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] line-clamp-2">
                        {cls.topic}
                      </h4>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {firstAttUrl && firstAtt && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDownloadPdf(
                              `ws-${cls._id}`,
                              firstAttUrl,
                              firstAtt.name || `${cls.topic}.pdf`
                            );
                          }}
                          className="flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Notes</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayScheduledClass(cls);
                        }}
                        className="sc-play-btn px-4 py-2 text-xs whitespace-nowrap"
                      >
                        <span className="sc-play-btn-badge h-5 w-5">
                          <Play className="h-3 w-3 fill-current ml-0.5" />
                        </span>
                        <span>{status === 'UPCOMING' ? 'Timing' : 'Watch'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {dayClasses.length === 0 && dayRoutine.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {dayRoutine.map((slot, idx) => (
                <button
                  key={`${slot.weekday}-${slot.subjectName}-${idx}`}
                  type="button"
                  onClick={() => {
                    const matchedSubj = subjects.find(
                      (s) =>
                        s.slug === slot.subjectSlug ||
                        s._id === slot.batchSubjectId ||
                        s.subject === slot.subjectName
                    );
                    if (matchedSubj) onOpenSubjectFromRoutine(matchedSubj);
                  }}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left hover:border-[var(--primary-color)] transition"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--primary-color)] truncate">
                      {slot.subjectName}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5 tabular-nums">
                      {formatTimeRangeIst(slot.startTime, slot.endTime)}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
