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
  const matchedSubj = subjects.find(
    (s) =>
      (item.batchSubjectId && s._id === item.batchSubjectId) ||
      (item.subjectSlug && (s.slug === item.subjectSlug || s._id === item.subjectSlug)) ||
      (item.subjectName && s.subject.toLowerCase() === item.subjectName.toLowerCase())
  );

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
  const teacherImage =
    item.teacherImage ||
    (item.teacherImages && item.teacherImages.length > 0 ? item.teacherImages[0] : '') ||
    subjTeacherImage ||
    item.videoDetails?.image ||
    '';

  return { teacherName, teacherImage };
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

