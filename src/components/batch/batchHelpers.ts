import { AdventureState, BatchSubject } from '../../types';

export type BatchTopTab = 'description' | 'classes' | 'infinity' | 'tests' | 'schedule';
export type InfinitySubView = 'menu' | 'khazana' | 'complimentary';
export type ChapterContentTab = 'videos' | 'notes' | 'DppNotes' | 'DppVideos' | 'DppQuiz';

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

export function formatTimeOnlyIst(iso?: string): string {
  if (!iso) return 'Scheduled';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Scheduled';
  return new Date(ts).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function getScheduledTimingMeta(
  startIso?: string,
  endIso?: string,
  liveStatus?: 'LIVE' | 'UPCOMING' | 'COMPLETED'
): {
  timeRange: string;
  startTimeOnly: string;
  dayLabel: string;
  countdownLabel: string;
} {
  const timeRange = formatTimeRangeIst(startIso, endIso);
  const startTimeOnly = formatTimeOnlyIst(startIso);
  if (!startIso) {
    return {
      timeRange,
      startTimeOnly,
      dayLabel: 'Scheduled',
      countdownLabel: liveStatus === 'LIVE' ? 'Streaming Now' : 'Upcoming',
    };
  }
  const startTs = Date.parse(startIso);
  if (!Number.isFinite(startTs)) {
    return {
      timeRange,
      startTimeOnly,
      dayLabel: 'Scheduled',
      countdownLabel: liveStatus === 'LIVE' ? 'Streaming Now' : 'Upcoming',
    };
  }

  const todayIst = getIstTodayStr();
  const tomorrowIst = new Date(Date.now() + 330 * 60 * 1000 + 86400000).toISOString().slice(0, 10);
  const targetIst = new Date(startTs + 330 * 60 * 1000).toISOString().slice(0, 10);

  let dayLabel = new Date(startTs).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
  if (targetIst === todayIst) dayLabel = 'Today';
  else if (targetIst === tomorrowIst) dayLabel = 'Tomorrow';

  const diffMs = startTs - Date.now();
  let countdownLabel = '';
  if (liveStatus === 'LIVE') {
    countdownLabel = 'Live Now';
  } else if (liveStatus === 'UPCOMING' && diffMs > 0) {
    const mins = Math.round(diffMs / 60000);
    if (mins < 60) {
      countdownLabel = `Starts in ${Math.max(1, mins)}m`;
    } else if (mins < 24 * 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      countdownLabel = m > 0 ? `Starts in ${h}h ${m}m` : `Starts in ${h}h`;
    } else {
      const days = Math.round(mins / (24 * 60));
      countdownLabel = `In ${days} ${days === 1 ? 'day' : 'days'}`;
    }
  } else if (liveStatus === 'UPCOMING') {
    countdownLabel = `At ${startTimeOnly}`;
  } else {
    countdownLabel = 'Recorded Class';
  }

  return { timeRange, startTimeOnly, dayLabel, countdownLabel };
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

function normalizeSubjAlias(raw?: string): string {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'math' || s === 'maths' || s.includes('mathematic')) return 'mathematics';
  if (s === 'phy' || s.includes('physics')) return 'physics';
  if (s === 'chem' || s.includes('chemistry')) return 'chemistry';
  if (s === 'bio' || s.includes('biology')) return 'biology';
  if (s.includes('botany')) return 'botany';
  if (s.includes('zoology')) return 'zoology';
  if (s === 'eng' || s.includes('english')) return 'english';
  if (s === 'sst' || s.includes('social')) return 'social science';
  return s;
}

export function upgradeTeacherPhotoHd(rawUrl?: string): string {
  const s = String(rawUrl || '')
    .trim()
    .replace(/^https?:\/\/cors\.testfile\.eu\.org\//i, 'https://')
    .replace(/^http:\/\//i, 'https://');
  if (!s) return '';
  try {
    const u = new URL(s);
    ['w', 'h', 'width', 'height', 'resize', 'fit', 'q', 'quality', 'tr'].forEach((param) => {
      if (u.searchParams.has(param)) u.searchParams.delete(param);
    });
    return u.toString();
  } catch {
    return s;
  }
}

export function resolveScheduledTeacherVisual(
  item: {
    teacherImage?: string;
    teacherImages?: string[];
    teacherNames?: string[];
    batchSubjectId?: string;
    subjectSlug?: string;
    subjectName?: string;
    videoDetails?: { image?: string };
  },
  subjects: BatchSubject[]
): { teacherName: string; teacherImage: string } {
  const targetAlias = normalizeSubjAlias(item.subjectName);
  const matchedSubj =
    subjects.find(
      (s) =>
        (item.batchSubjectId && s._id === item.batchSubjectId) ||
        (item.subjectSlug && (s.slug === item.subjectSlug || s._id === item.subjectSlug)) ||
        (item.subjectName && s.subject.toLowerCase() === item.subjectName.toLowerCase())
    ) ||
    (targetAlias
      ? subjects.find((s) => normalizeSubjAlias(s.subject) === targetAlias)
      : undefined);

  let subjTeacherName = '';
  let subjTeacherImage = '';
  if (matchedSubj?.teacherIds && matchedSubj.teacherIds.length > 0) {
    const firstT = matchedSubj.teacherIds.find((t) => t?.imageId?.baseUrl && t?.imageId?.key) || matchedSubj.teacherIds[0];
    if (firstT) {
      subjTeacherName = `${firstT.firstName || ''} ${firstT.lastName || ''}`.trim();
      if (firstT.imageId?.baseUrl && firstT.imageId?.key) {
        const base = firstT.imageId.baseUrl;
        const key = firstT.imageId.key.replace(/^\//, '');
        subjTeacherImage = `${base.endsWith('/') ? base : `${base}/`}${key}`;
      }
    }
  }

  const teacherName =
    (item.teacherNames && item.teacherNames.length > 0 ? item.teacherNames[0] : '') ||
    subjTeacherName ||
    '';
  const rawImage =
    item.teacherImage ||
    (item.teacherImages && item.teacherImages.length > 0 ? item.teacherImages[0] : '') ||
    subjTeacherImage ||
    item.videoDetails?.image ||
    '';

  return { teacherName, teacherImage: upgradeTeacherPhotoHd(rawImage) };
}

export interface NoticeAttachmentItem {
  _id?: string;
  name: string;
  url: string;
  isImage: boolean;
  isPdf: boolean;
}

export function isImageAttachment(url: string, name = ''): boolean {
  const target = `${url} ${name}`;
  return /\.(png|jpe?g|webp|gif|bmp|svg)(\?|#|\s|$)/i.test(target);
}

function normalizeUrlFast(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/^https?:\/\/cors\.testfile\.eu\.org\//i, 'https://');
}

function resolveRawAttUrl(att: any): string {
  if (!att || typeof att !== 'object') return '';
  if (att.resolvedUrl) return normalizeUrlFast(att.resolvedUrl);
  if (att.url) return normalizeUrlFast(att.url);
  const base = normalizeUrlFast(att.baseUrl || '');
  const key = String(att.key || '').trim();
  if (!base || !key) return '';
  return `${base.endsWith('/') ? base : `${base}/`}${key.replace(/^\//, '')}`;
}

export function extractNoticeAttachments(ann: any): NoticeAttachmentItem[] {
  if (!ann || typeof ann !== 'object') return [];
  const candidates: any[] = [];
  if (Array.isArray(ann.resolvedAttachments)) candidates.push(...ann.resolvedAttachments);
  if (ann.attachment && typeof ann.attachment === 'object') candidates.push(ann.attachment);
  if (Array.isArray(ann.attachments)) candidates.push(...ann.attachments);
  if (Array.isArray(ann.attachmentIds)) candidates.push(...ann.attachmentIds);
  if (ann.image && typeof ann.image === 'object') candidates.push(ann.image);
  if (ann.imageId && typeof ann.imageId === 'object') candidates.push(ann.imageId);
  if (typeof ann.image === 'string' && ann.image.startsWith('http')) {
    candidates.push({ url: ann.image, name: 'Notice Image' });
  }
  if (typeof ann.attachmentUrl === 'string' && ann.attachmentUrl.startsWith('http')) {
    candidates.push({
      url: ann.attachmentUrl,
      name: ann.attachmentName || 'Notice Attachment',
    });
  }

  const seen = new Set<string>();
  const out: NoticeAttachmentItem[] = [];
  for (const item of candidates) {
    const url = resolveRawAttUrl(item);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const name = String(item?.name || 'Notice Attachment').trim() || 'Notice Attachment';
    const isImage = Boolean(item?.isImage) || isImageAttachment(url, name);
    const isPdf = !isImage && (Boolean(item?.isPdf) || /\.pdf(\?|#|$)/i.test(url) || /\.pdf$/i.test(name));
    out.push({
      _id: item?._id ? String(item._id) : undefined,
      name,
      url,
      isImage,
      isPdf: isPdf || !isImage,
    });
  }
  return out;
}

export function splitTextWithUrls(
  text: string
): Array<{ type: 'text' | 'url'; value: string }> {
  if (!text) return [];
  const regex = /(https?:\/\/[^\s<>()]+)/gi;
  const parts: Array<{ type: 'text' | 'url'; value: string }> = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    parts.push({ type: 'url', value: match[0] });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIdx) });
  }
  return parts;
}

