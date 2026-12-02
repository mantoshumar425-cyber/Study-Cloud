import React, { useState } from 'react';
import { BellRing, CheckCircle2, Clock, Download, Play, Radio, User } from 'lucide-react';
import { getScheduledTimingMeta, upgradeTeacherPhotoHd } from './batchHelpers';

export interface UpcomingClassCardProps {
  title: string;
  subjectName: string;
  teacherName?: string;
  teacherImage?: string;
  startTime?: string;
  endTime?: string;
  liveStatus?: 'LIVE' | 'UPCOMING' | 'COMPLETED';
  hasNotes?: boolean;
  isReminderActive?: boolean;
  onCardClick: () => void;
  onHoverPrefetch?: () => void;
  onDownloadNotes?: () => void;
  onToggleReminder?: () => void;
}

function getSubjectBannerGradient(subjectName: string): string {
  const s = subjectName.toLowerCase();
  if (s.includes('math')) return 'from-[#312E81] via-[#4338CA] to-[#1E1B4B]';
  if (s.includes('phys')) return 'from-[#1E3A8A] via-[#2563EB] to-[#0F172A]';
  if (s.includes('chem')) return 'from-[#065F46] via-[#059669] to-[#064E3B]';
  if (s.includes('bio') || s.includes('botany') || s.includes('zoology')) {
    return 'from-[#701A75] via-[#9333EA] to-[#3B0764]';
  }
  return 'from-[#312E81] via-[#5A4BDA] to-[#1E1B4B]';
}

export const UpcomingClassCard: React.FC<UpcomingClassCardProps> = ({
  title,
  subjectName,
  teacherName,
  teacherImage,
  startTime,
  endTime,
  liveStatus = 'UPCOMING',
  hasNotes = false,
  isReminderActive = false,
  onCardClick,
  onHoverPrefetch,
  onDownloadNotes,
  onToggleReminder,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const displayTeacher = teacherName?.trim() || `${subjectName || 'Batch'} Faculty`;
  const timing = getScheduledTimingMeta(startTime, endTime, liveStatus);
  const initials = (teacherName || subjectName || 'SC')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const hdTeacherImage = upgradeTeacherPhotoHd(teacherImage);
  const showImg = Boolean(hdTeacherImage) && !imgFailed;
  const bannerGradient = getSubjectBannerGradient(subjectName || '');

  const statusTagClass =
    liveStatus === 'LIVE'
      ? 'bg-rose-600 text-white'
      : liveStatus === 'UPCOMING'
        ? 'bg-[#5A4BDA] text-white'
        : 'bg-emerald-600 text-white';

  const statusLabel =
    liveStatus === 'LIVE'
      ? 'LIVE NOW'
      : liveStatus === 'UPCOMING'
        ? 'UPCOMING'
        : 'COMPLETED';

  return (
    <article
      onMouseEnter={onHoverPrefetch}
      onTouchStart={onHoverPrefetch}
      onClick={onCardClick}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)] hover:border-[var(--primary-color)] hover:shadow-lg transition cursor-pointer"
    >
      {/* PW-Style Full-Frame HD Teacher Portrait & Scheduled Time Banner */}
      <div className={`relative h-52 sm:h-56 w-full overflow-hidden bg-gradient-to-br ${bannerGradient}`}>
        {showImg ? (
          <>
            {/* Ambient studio depth fill behind crisp full-frame portrait */}
            <img
              src={hdTeacherImage}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-xl"
            />
            <div className="relative flex h-full w-full items-end justify-center px-3 pt-9 pb-9">
              <img
                src={hdTeacherImage}
                alt={displayTeacher}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-contain object-bottom drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)] transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-white/95">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/35 bg-white/15 font-['Sora'] text-2xl font-extrabold shadow-inner backdrop-blur-sm">
              {initials || <User className="h-8 w-8" />}
            </div>
            <span className="text-xs font-bold tracking-wide text-white/85">
              {displayTeacher}
            </span>
          </div>
        )}

        {/* Scrim for guaranteed legible overlay text without hiding teacher portrait */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-slate-950/60 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-transparent" />

        {/* Top Row: Live/Upcoming Status & Subject Name */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider shadow-sm ${statusTagClass}`}
          >
            {liveStatus === 'LIVE' ? (
              <Radio className="h-3 w-3" />
            ) : liveStatus === 'UPCOMING' ? (
              <Clock className="h-3 w-3" />
            ) : (
              <CheckCircle2 className="h-3 w-3" />
            )}
            <span>{statusLabel}</span>
          </span>

          <span className="truncate max-w-[55%] rounded-lg bg-black/60 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
            {subjectName || 'Class'}
          </span>
        </div>

        {/* Bottom Overlay: Scheduled Timing Strip & Countdown */}
        <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-white/80 truncate">
              {timing.dayLabel} · {displayTeacher}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs sm:text-sm font-extrabold tabular-nums">
              <Clock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="truncate">{timing.timeRange}</span>
            </div>
          </div>

          <span className="shrink-0 rounded-lg bg-white/15 px-2 py-1 font-mono text-[10px] font-bold text-white backdrop-blur-sm border border-white/15">
            {timing.countdownLabel}
          </span>
        </div>
      </div>

      {/* Card Body: Topic + Actions */}
      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5 sm:p-4">
        <div className="space-y-1">
          <h4 className="font-['Sora'] text-sm sm:text-[15px] font-extrabold text-[var(--text-primary)] line-clamp-2 leading-snug group-hover:text-[var(--primary-color)] transition">
            {title}
          </h4>
          <p className="text-xs text-[var(--text-secondary)] truncate">
            By <span className="font-semibold text-[var(--text-primary)]">{displayTeacher}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{timing.startTimeOnly} IST</span>
          </p>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[var(--card-border)]">
          {hasNotes && onDownloadNotes && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDownloadNotes();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-emerald-500" />
              <span>Notes</span>
            </button>
          )}

          {liveStatus === 'UPCOMING' && onToggleReminder ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleReminder();
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition whitespace-nowrap ${
                isReminderActive
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                  : 'bg-[var(--primary-color)] text-white hover:opacity-95 shadow-sm'
              }`}
            >
              <BellRing className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isReminderActive ? 'Reminder Set' : `Notify · ${timing.startTimeOnly}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCardClick();
              }}
              className="sc-card-cta flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current shrink-0" />
              <span>
                {liveStatus === 'LIVE'
                  ? 'Join Live Class'
                  : liveStatus === 'UPCOMING'
                    ? `Starts ${timing.startTimeOnly}`
                    : 'Watch Class'}
              </span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
