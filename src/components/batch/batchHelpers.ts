import { AdventureState, BatchSubject } from '../../types';

export type BatchTopTab = 'description' | 'classes' | 'infinity' | 'tests' | 'schedule';
export type InfinitySubView = 'menu' | 'khazana' | 'complimentary';
export type ChapterContentTab = 'videos' | 'notes' | 'DppNotes' | 'DppVideos';

export function getIstTodayStr(): string {
  const nowIst = new Date(Date.now() + 330 * 60 * 1000);
  return nowIst.toISOString().slice(0, 10);
}

export function getWeekBoundsMonToSun(anchorDateStr: string): {
  startDate: string;
  endDate: string;
  days: Array<{ dateStr: string; dayShort: string; dayNum: string; weekday: number }>;
} {
  const [y, m, d] = anchorDateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const dow = utcDate.getUTCDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const mon = new Date(utcDate.getTime() + diffToMon * 86400000);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days: Array<{ dateStr: string; dayShort: string; dayNum: string; weekday: number }> = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(mon.getTime() + i * 86400000);
    const dateStr = cur.toISOString().slice(0, 10);
    const wd = cur.getUTCDay();
    days.push({
      dateStr,
      dayShort: dayNames[wd],
      dayNum: String(cur.getUTCDate()),
      weekday: wd,
    });
  }
  return {
    startDate: days[0].dateStr,
    endDate: days[6].dateStr,
    days,
  };
}

export function formatTimeRangeIst(startIso?: string, endIso?: string): string {
  if (!startIso) return 'Scheduled';
  const fmt = (iso: string) => {
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return '';
    return new Date(ts).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };
  const s = fmt(startIso);
  const e = endIso ? fmt(endIso) : '';
  return e ? `${s} - ${e}` : s;
}

export function formatDisplayDate(raw?: string): string {
  if (!raw) return '';
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return String(raw);
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function stripHtmlTags(raw?: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getSubjectSlugOrId(subj: BatchSubject): string {
  return subj.slug || subj._id;
}

export function getSubjectCompletedCount(
  adventureState: AdventureState,
  batchId: string,
  subject: BatchSubject
): number {
  const keySlug = subject.slug || subject._id;
  let count = 0;
  for (const rec of Object.values(adventureState.completedLectures || {})) {
    if (
      rec.batchId === batchId &&
      (rec.subjectId === keySlug || rec.subjectId === subject._id || rec.subjectId === subject.slug)
    ) {
      count++;
    }
  }
  return count;
}

export function getTeacherNamesLine(subj: BatchSubject): string {
  const names = (subj.teacherIds || [])
    .map((t) => `${t.firstName || ''} ${t.lastName || ''}`.trim())
    .filter(Boolean);
  return names.join(', ');
}
