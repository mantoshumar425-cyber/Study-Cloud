import { useEffect, useState } from 'react';
import { ResolvedStream } from '../types';
import { resolveVideoStream, safeReadJson } from './batchService';
import {
  DownloadSourceBranch,
  exportMediaToDeviceGallery,
  getOfflineLectureRecord,
  OfflineLectureMeta,
  saveOfflineLecture,
} from './offlineLectureDb';
import {
  DownloadHistoryStatus,
  DownloadRetryTarget,
  upsertDownloadHistory,
} from './downloadHistoryDb';
import {
  downloadLectureInBrowser,
  inspectUrlInBrowserFallback,
} from './clientLectureDownloader';
import { instituteFetch } from './instituteLockService';

export type DownloadSaveTarget = 'both' | 'app' | 'gallery';

export interface LectureDownloadTarget {
  batchId: string;
  batchName?: string;
  programId?: string;
  subjectId: string;
  subjectName?: string;
  topicId: string;
  videoId: string;
  findKey?: string;
  videoDetailsId?: string;
  parentScheduleId?: string;
  typeId?: string;
  title: string;
  videoImg?: string;
  videoType?: string;
  playType?: string;
  rawVideoUrl?: string;
  isLive?: boolean;
  urlType?: string;
  branch?: DownloadSourceBranch;
  instituteName?: string;
  ref?: string;
  isPdf?: boolean;
  resolvedStream?: ResolvedStream | null;
}

export interface LectureDownloadOption {
  id: string;
  label: string;
  subLabel: string;
  qualityTag: string;
  format: 'mp4' | 'm4a' | 'pdf';
  url: string;
  estimatedMb?: number;
  isDirectMp4?: boolean;
  isPdf?: boolean;
}

export type DownloadJobStatus =
  | 'queued'
  | 'preparing'
  | 'downloading'
  | 'finalizing'
  | 'ready'
  | 'error'
  | 'cancelled';

export interface LectureDownloadJobState {
  id: string;
  title: string;
  batchName?: string;
  subjectName?: string;
  branch?: DownloadSourceBranch;
  instituteName?: string;
  thumbnail?: string;
  qualityLabel: string;
  preferredQuality?: string;
  format: 'mp4' | 'm4a' | 'pdf';
  fileName: string;
  status: DownloadJobStatus;
  percent: number;
  downloadedBytes: number;
  speedBytesPerSec?: number;
  etaSecs?: number;
  activeWorkers?: number;
  targetWorkers?: number;
  engineMode?: 'direct' | 'proxy';
  totalDurationSecs: number;
  processedSecs: number;
  error?: string | null;
  inAppWarning?: string | null;
  autoSaved?: boolean;
  saveTarget: DownloadSaveTarget;
  savedInApp?: boolean;
  offlineId?: string;
  galleryBlobUrl?: string;
  savingToGallery?: boolean;
  startedAt?: number;
  retryTarget?: LectureDownloadTarget;
  retryOption?: LectureDownloadOption;
}

const INSTITUTE_NAME_MAP: Record<string, string> = {
  'next-toppers': 'Next Toppers',
  nt: 'Next Toppers',
  rwa: 'Rojgar With Ankit',
  'selection-way': 'Selection Bee',
  'mission-jeet': 'Mission Jeet',
  'yes-officer': 'Yes Officer',
  'study-fun': 'Science & Fun',
  futurekul: 'Futurekul',
  'master-sahab': 'Master Sahab',
  vibrant: 'Vibrant Academy',
  'sachin-academy': 'Sachin Academy',
};

function isNextToppersTarget(target?: Partial<LectureDownloadTarget> | null): boolean {
  return Boolean(
    target &&
      (target.branch === 'next-toppers' ||
        target.ref === 'nt' ||
        target.batchId?.startsWith('nt_') ||
        target.videoType === 'nexttoppers')
  );
}

function detectSourceBranch(
  target?: Partial<LectureDownloadTarget> | null,
  urlHint = ''
): { branch: DownloadSourceBranch; instituteName?: string; ref?: string } {
  if (target?.branch === 'direct' || target?.batchId === 'direct-url') {
    return { branch: 'direct', instituteName: 'Direct Link', ref: target?.ref };
  }
  if (
    isNextToppersTarget(target) ||
    /ref=nt|studybeepro|dylnd2lqy6eys|nexttoppers/i.test(urlHint)
  ) {
    return { branch: 'next-toppers', instituteName: 'Next Toppers', ref: target?.ref || 'nt' };
  }
  if (
    target?.branch === 'institute' ||
    target?.batchId?.startsWith('inst_') ||
    target?.videoType === 'institute' ||
    (target?.ref && INSTITUTE_NAME_MAP[target.ref])
  ) {
    const inferredRef =
      target?.ref ||
      (target?.batchId?.startsWith('inst_') ? target.batchId.slice(5).split('_')[0] : '');
    const instName =
      target?.instituteName ||
      (inferredRef ? INSTITUTE_NAME_MAP[inferredRef] || inferredRef : 'Institute');
    return { branch: 'institute', instituteName: instName, ref: inferredRef || undefined };
  }
  return { branch: target?.branch || 'pw', instituteName: target?.instituteName, ref: target?.ref };
}

function toRetryTarget(target?: LectureDownloadTarget | null): DownloadRetryTarget | undefined {
  if (!target) return undefined;
  const { resolvedStream: _rs, ...rest } = target;
  return rest;
}

function buildSafeFileName(title: string, qualityLabel: string, format: 'mp4' | 'm4a' | 'pdf'): string {
  const safeTitle =
    String(title || 'Study Lecture')
      .replace(/[/\\?%*:|"<>]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'Study_File';
  if (format === 'pdf') {
    return safeTitle.toLowerCase().endsWith('.pdf') ? safeTitle : `${safeTitle}.pdf`;
  }
  return `${safeTitle} (${qualityLabel}).${format}`;
}

function recordJobHistory(
  job: LectureDownloadJobState,
  status: DownloadHistoryStatus,
  overrides?: {
    sizeBytes?: number;
    durationSecs?: number;
    savedInApp?: boolean;
    error?: string | null;
    completedAt?: number;
  }
) {
  const now = Date.now();
  upsertDownloadHistory({
    id: job.id,
    title: job.title,
    batchName: job.batchName,
    subjectName: job.subjectName,
    branch: job.branch,
    instituteName: job.instituteName,
    thumbnail: job.thumbnail,
    qualityLabel: job.qualityLabel,
    format: job.format,
    fileName: job.fileName,
    sizeBytes: overrides?.sizeBytes ?? job.downloadedBytes ?? 0,
    durationSecs: overrides?.durationSecs ?? job.totalDurationSecs ?? 0,
    saveTarget: job.saveTarget,
    savedInApp: overrides?.savedInApp ?? job.savedInApp ?? false,
    status,
    error: overrides?.error !== undefined ? overrides.error : job.error,
    startedAt: job.startedAt || now,
    completedAt: overrides?.completedAt ?? (status === 'downloaded' ? now : undefined),
    updatedAt: now,
    retryTarget: toRetryTarget(job.retryTarget),
  });
}

interface ManagerState {
  target: LectureDownloadTarget | null;
  inspecting: boolean;
  inspectError: string | null;
  isYoutubeNotice: boolean;
  youtubeUrl?: string;
  durationSecs: number;
  options: LectureDownloadOption[];
  jobs: LectureDownloadJobState[];
  queueOpen: boolean;
  saveTarget: DownloadSaveTarget;
  maxConcurrent: 1 | 2 | 3;
  queuePaused: boolean;
}

const SAVE_TARGET_KEY = 'sc_dl_save_target_v1';
const MAX_CONCURRENT_KEY = 'sc_dl_max_concurrent_v1';

function loadInitialSaveTarget(): DownloadSaveTarget {
  try {
    const raw = localStorage.getItem(SAVE_TARGET_KEY);
    if (raw === 'both' || raw === 'app' || raw === 'gallery') return raw;
  } catch {
    // ignore storage errors
  }
  return 'app';
}

function loadInitialMaxConcurrent(): 1 | 2 | 3 {
  try {
    const n = Number(localStorage.getItem(MAX_CONCURRENT_KEY));
    if (n === 1 || n === 2 || n === 3) return n;
  } catch {
    // ignore
  }
  return 2;
}

let state: ManagerState = {
  target: null,
  inspecting: false,
  inspectError: null,
  isYoutubeNotice: false,
  youtubeUrl: undefined,
  durationSecs: 0,
  options: [],
  jobs: [],
  queueOpen: false,
  saveTarget: loadInitialSaveTarget(),
  maxConcurrent: loadInitialMaxConcurrent(),
  queuePaused: false,
};

const listeners = new Set<() => void>();
const activeAbortControllers = new Map<string, AbortController>();
const transientJobBlobs = new Map<string, Blob>();
let navigateToDownloadsHandler: (() => void) | null = null;
let playOfflineHandler: ((meta: OfflineLectureMeta) => void) | null = null;
let isSchedulingQueue = false;

export function registerDownloadActionHandlers(handlers: {
  onOpenDownloadsTab?: () => void;
  onPlayOffline?: (meta: OfflineLectureMeta) => void;
}) {
  if (handlers.onOpenDownloadsTab) navigateToDownloadsHandler = handlers.onOpenDownloadsTab;
  if (handlers.onPlayOffline) playOfflineHandler = handlers.onPlayOffline;
}

export function openDownloadsTab(): void {
  setDownloadQueueOpen(false);
  navigateToDownloadsHandler?.();
}

export function playOfflineById(meta: OfflineLectureMeta): void {
  setDownloadQueueOpen(false);
  playOfflineHandler?.(meta);
}

function emit() {
  for (const fn of listeners) fn();
}

function setState(patch: Partial<ManagerState>) {
  state = { ...state, ...patch };
  emit();
}

export function setDownloadSaveTarget(target: DownloadSaveTarget): void {
  try {
    localStorage.setItem(SAVE_TARGET_KEY, target);
  } catch {
    // ignore
  }
  setState({ saveTarget: target });
}

export function setMaxConcurrentDownloads(count: 1 | 2 | 3): void {
  try {
    localStorage.setItem(MAX_CONCURRENT_KEY, String(count));
  } catch {
    // ignore
  }
  setState({ maxConcurrent: count });
  void scheduleQueue();
}

export function pauseDownloadQueue(): void {
  setState({ queuePaused: true });
}

export function resumeDownloadQueue(): void {
  setState({ queuePaused: false });
  void scheduleQueue();
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export function formatSpeed(bytesPerSec?: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return '';
  const mbps = bytesPerSec / (1024 * 1024);
  if (mbps >= 1) return `${mbps.toFixed(1)} MB/s`;
  const kbps = Math.max(1, Math.round(bytesPerSec / 1024));
  return `${kbps} KB/s`;
}

export function formatEta(etaSecs?: number): string {
  if (!etaSecs || etaSecs <= 0) return '';
  if (etaSecs < 60) return `${etaSecs}s left`;
  const m = Math.floor(etaSecs / 60);
  const s = etaSecs % 60;
  return `${m}m ${s}s left`;
}

export async function saveJobToGallery(jobId: string, forceShareSheet = false): Promise<void> {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const fileName = job.fileName || 'lecture.mp4';
  const mimeType =
    job.format === 'pdf'
      ? 'application/pdf'
      : job.format === 'm4a'
      ? 'audio/mp4'
      : 'video/mp4';

  if (job.offlineId) {
    const rec = await getOfflineLectureRecord(job.offlineId);
    if (rec?.blob) {
      let galleryBlobUrl = job.galleryBlobUrl;
      if (!galleryBlobUrl) {
        galleryBlobUrl = URL.createObjectURL(rec.blob);
        setState({
          jobs: state.jobs.map((j) =>
            j.id === jobId ? { ...j, galleryBlobUrl, inAppWarning: null } : j
          ),
        });
      }
      await exportMediaToDeviceGallery({
        blob: rec.blob,
        blobUrl: galleryBlobUrl,
        fileName: rec.fileName,
        mimeType: rec.mimeType,
        title: rec.title,
        forceShareSheet,
      });
      return;
    }
  }

  const transientBlob = transientJobBlobs.get(jobId);
  if (transientBlob) {
    const galleryBlobUrl = job.galleryBlobUrl || URL.createObjectURL(transientBlob);
    if (!job.galleryBlobUrl) {
      setState({
        jobs: state.jobs.map((j) =>
          j.id === jobId ? { ...j, galleryBlobUrl, inAppWarning: null } : j
        ),
      });
    }
    await exportMediaToDeviceGallery({
      blob: transientBlob,
      blobUrl: galleryBlobUrl,
      fileName,
      mimeType,
      title: job.title || fileName,
      forceShareSheet,
    });
    return;
  }

  if (job.galleryBlobUrl && !forceShareSheet) {
    await exportMediaToDeviceGallery({
      blobUrl: job.galleryBlobUrl,
      fileName,
      mimeType,
      title: job.title || fileName,
    });
    return;
  }

  setState({
    jobs: state.jobs.map((j) =>
      j.id === jobId
        ? {
            ...j,
            savingToGallery: false,
            inAppWarning: 'File expire ho chuki hai — Retry dabakar fir se download karein.',
          }
        : j
    ),
  });
}

async function resolveAndInspectTarget(
  target: LectureDownloadTarget,
  useCached: boolean
): Promise<
  | { isYoutube: true; stream: ResolvedStream; json: null }
  | {
      isYoutube: false;
      stream: ResolvedStream;
      json: { durationSecs: number; options: LectureDownloadOption[]; suggestedTitle?: string };
    }
> {
  if (target.isPdf && target.rawVideoUrl) {
    return {
      isYoutube: false,
      stream: {
        success: true,
        isYoutube: false,
        hlsUrl: target.rawVideoUrl,
        rawUrl: target.rawVideoUrl,
        attachments: [],
      },
      json: {
        durationSecs: 0,
        options: [
          {
            id: 'pdf-doc',
            label: 'PDF Notes / Document',
            subLabel: 'Offline Vault + Device',
            qualityTag: 'PDF',
            format: 'pdf',
            url: target.rawVideoUrl,
            isPdf: true,
          },
        ],
      },
    };
  }

  const isNt = isNextToppersTarget(target);
  const isInst = Boolean(target.batchId?.startsWith('inst_') || target.videoType === 'institute');
  const instId = isInst ? target.ref || target.batchId.slice(5).split('_')[0] : '';
  let stream: ResolvedStream;

  if (useCached && target.resolvedStream) {
    stream = target.resolvedStream;
  } else if (isInst && instId) {
    const rest = target.batchId.slice(5);
    const sepIdx = rest.indexOf('_');
    const courseId = sepIdx > 0 ? rest.slice(sepIdx + 1) : '';
    let rawUrl = useCached ? (target.rawVideoUrl || '').trim() : '';
    let ytEmbed: string | undefined;
    let isYoutube = false;
    let isDirectMp4 = false;

    if (!rawUrl && courseId && target.videoId) {
      const instRes = await instituteFetch(
        `/api/platform/institute/${encodeURIComponent(
          instId
        )}/resolve?courseId=${encodeURIComponent(courseId)}&contentId=${encodeURIComponent(
          target.videoId
        )}${useCached ? '' : '&refresh=1'}`
      );
      const instData = await safeReadJson<any>(instRes, 'Unable to resolve institute lecture');
      if (!instData.success || !instData.fileUrl) {
        throw new Error(instData.message || 'Lecture link unavailable right now.');
      }
      rawUrl = instData.fileUrl;
      isYoutube = Boolean(instData.isYoutube);
      ytEmbed = instData.youtubeEmbedUrl;
      isDirectMp4 = Boolean(instData.isDirectMp4 || /\.(mp4|webm)(\?|$)/i.test(rawUrl));
    } else if (rawUrl) {
      const ytMatch = rawUrl.match(
        /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
      );
      if (ytMatch?.[1]) {
        isYoutube = true;
        ytEmbed = `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&rel=0&modestbranding=1`;
      }
      isDirectMp4 = /\.(mp4|webm)(\?|$)/i.test(rawUrl);
    }

    stream = {
      success: true,
      isYoutube,
      youtubeEmbedUrl: ytEmbed,
      isDirectMp4,
      hlsUrl: rawUrl,
      streamUrl: rawUrl,
      rawUrl,
      attachments: [],
    };
  } else if (isNt) {
    const courseId = target.batchId.replace(/^nt_/, '');
    let rawUrl = useCached ? (target.rawVideoUrl || '').trim() : '';
    let ytEmbed: string | undefined;
    let isYoutube = false;
    let isDirectMp4 = false;

    if (!rawUrl && courseId && target.videoId) {
      const ntRes = await instituteFetch(
        `/api/platform/next-toppers/resolve?courseId=${encodeURIComponent(
          courseId
        )}&contentId=${encodeURIComponent(target.videoId)}${useCached ? '' : '&refresh=1'}`
      );
      const ntData = await safeReadJson<any>(ntRes, 'Unable to resolve Next Toppers lecture');
      if (!ntData.success || !ntData.fileUrl) {
        throw new Error(ntData.message || 'Next Toppers lecture link unavailable right now.');
      }
      rawUrl = ntData.fileUrl;
      isYoutube = Boolean(ntData.isYoutube);
      ytEmbed = ntData.youtubeEmbedUrl;
      isDirectMp4 = Boolean(ntData.isDirectMp4 || /\.mp4(\?|$)/i.test(rawUrl));
    } else if (rawUrl) {
      const ytMatch = rawUrl.match(
        /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
      );
      if (ytMatch?.[1]) {
        isYoutube = true;
        ytEmbed = `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&rel=0&modestbranding=1`;
      }
      isDirectMp4 = /\.mp4(\?|$)/i.test(rawUrl);
    }

    stream = {
      success: true,
      isYoutube,
      youtubeEmbedUrl: ytEmbed,
      isDirectMp4,
      hlsUrl: rawUrl,
      streamUrl: rawUrl,
      rawUrl,
      attachments: [],
    };
  } else if (target.batchId === 'direct-url' && target.rawVideoUrl) {
    stream = {
      success: true,
      isYoutube: false,
      isDirectMp4: /\.mp4(\?|$)/i.test(target.rawVideoUrl),
      hlsUrl: target.rawVideoUrl,
      streamUrl: target.rawVideoUrl,
      rawUrl: target.rawVideoUrl,
      attachments: [],
    };
  } else {
    stream = await resolveVideoStream({
      batchId: target.batchId,
      programId: target.programId,
      subjectId: target.subjectId,
      topicId: target.topicId,
      videoId: target.videoId,
      findKey: target.findKey,
      videoDetailsId: target.videoDetailsId,
      parentScheduleId: target.parentScheduleId,
      typeId: target.typeId,
      videoName: target.title,
      videoImg: target.videoImg,
      videoType: target.videoType || 'new',
      playType: target.playType || 'Lecture',
      videoUrl: target.rawVideoUrl,
      isLive: target.isLive,
      urlType: target.urlType,
    });
  }

  if (stream.isYoutube) {
    return { isYoutube: true as const, stream, json: null };
  }

  const hlsUrl = stream.hlsUrl || stream.rawUrl || stream.streamUrl || '';
  if (!hlsUrl) {
    throw new Error('Is lecture ka video link abhi available nahi hai.');
  }

  const qs = new URLSearchParams({
    hls_url: hlsUrl,
    is_direct_mp4: stream.isDirectMp4 ? '1' : '0',
  });
  if (stream.dashUrl) qs.set('dash_url', stream.dashUrl);
  if (target.ref) {
    qs.set('ref', target.ref);
  } else if (isInst && instId) {
    qs.set('ref', instId);
  } else if (isNt || /studybeepro|dylnd2lqy6eys|nexttoppers/i.test(hlsUrl)) {
    qs.set('ref', 'nt');
  }

  const resolvedRef = qs.get('ref') || undefined;
  try {
    const res = await instituteFetch(`/api/lecture-download/inspect?${qs.toString()}`);
    const json = await safeReadJson<any>(res, 'Could not inspect video qualities');
    if (json?.success) {
      return { isYoutube: false as const, stream, json };
    }
    if (res.status === 401 || json?.code === 'INSTITUTE_LOCKED') {
      throw new Error(json?.message || 'Institutes are password locked.');
    }
    // Fall back to direct browser inspection if server inspect returned an error
    const fallback = await inspectUrlInBrowserFallback({
      url: hlsUrl,
      isDirectMp4: Boolean(stream.isDirectMp4),
      ref: resolvedRef,
    });
    return { isYoutube: false as const, stream, json: fallback };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (/INSTITUTE_LOCKED|password locked|401/i.test(msg)) {
      throw err;
    }
    try {
      const fallback = await inspectUrlInBrowserFallback({
        url: hlsUrl,
        isDirectMp4: Boolean(stream.isDirectMp4),
        ref: resolvedRef,
      });
      return { isYoutube: false as const, stream, json: fallback };
    } catch {
      throw err;
    }
  }
}

function selectPreferredOption(
  options: LectureDownloadOption[],
  preferredQuality?: string
): LectureDownloadOption | null {
  if (!options.length) return null;
  const pref = (preferredQuality || '480p').toLowerCase();

  if (pref === 'pdf') {
    return options.find((o) => o.format === 'pdf') || options[0];
  }
  if (pref === 'm4a' || pref === 'audio') {
    return options.find((o) => o.format === 'm4a') || options[0];
  }

  const mp4Options = options.filter((o) => o.format === 'mp4');
  if (!mp4Options.length) return options[0];

  const desiredHeight = parseInt(pref, 10);
  if (Number.isFinite(desiredHeight) && desiredHeight > 0) {
    let best = mp4Options[0];
    let bestDiff = Math.abs((parseInt(best.qualityTag, 10) || 480) - desiredHeight);
    for (const opt of mp4Options) {
      const h = parseInt(opt.qualityTag, 10) || 480;
      const diff = Math.abs(h - desiredHeight);
      if (diff < bestDiff) {
        best = opt;
        bestDiff = diff;
      }
    }
    return best;
  }

  return mp4Options[mp4Options.length - 1];
}

export async function openLectureDownloadModal(target: LectureDownloadTarget): Promise<void> {
  setState({
    target,
    inspecting: true,
    inspectError: null,
    isYoutubeNotice: false,
    youtubeUrl: undefined,
    durationSecs: 0,
    options: [],
  });

  try {
    let inspected;
    try {
      inspected = await resolveAndInspectTarget(target, true);
    } catch (firstErr) {
      if (target.resolvedStream) {
        inspected = await resolveAndInspectTarget(target, false);
      } else {
        throw firstErr;
      }
    }

    if (inspected.isYoutube) {
      setState({
        inspecting: false,
        isYoutubeNotice: true,
        youtubeUrl: inspected.stream.rawUrl || inspected.stream.youtubeEmbedUrl,
      });
      return;
    }

    setState({
      inspecting: false,
      durationSecs: Number(inspected.json.durationSecs || 0),
      options: Array.isArray(inspected.json.options) ? inspected.json.options : [],
    });
  } catch (err: any) {
    setState({
      inspecting: false,
      inspectError: err?.message || 'Could not prepare lecture download options.',
    });
  }
}

export function closeLectureDownloadModal(): void {
  setState({ target: null, inspecting: false, inspectError: null, options: [] });
}

function updateJob(jobId: string, updater: (job: LectureDownloadJobState) => LectureDownloadJobState) {
  setState({
    jobs: state.jobs.map((j) => (j.id === jobId ? updater(j) : j)),
  });
}

async function executeJob(jobId: string): Promise<void> {
  const snapshotJob = state.jobs.find((j) => j.id === jobId);
  if (!snapshotJob || snapshotJob.status === 'cancelled') return;

  const abortController = new AbortController();
  activeAbortControllers.set(jobId, abortController);
  const startedAt = Date.now();

  let activeOption = snapshotJob.retryOption;
  let durationSecs = snapshotJob.totalDurationSecs || 0;
  let workingTarget = snapshotJob.retryTarget;

  try {
    // If bulk-queued without pre-inspected stream URL, resolve & pick preferred quality now
    if (!activeOption && workingTarget) {
      updateJob(jobId, (j) => ({
        ...j,
        status: 'preparing',
        percent: 1,
        startedAt,
        error: null,
      }));

      const inspected = await resolveAndInspectTarget(workingTarget, false);
      if (abortController.signal.aborted) return;

      if (inspected.isYoutube) {
        throw new Error('YouTube stream lectures offline download support nahi karte — YouTube player mein dekhein.');
      }

      const opts = Array.isArray(inspected.json.options) ? inspected.json.options : [];
      const chosen = selectPreferredOption(opts, snapshotJob.preferredQuality || snapshotJob.qualityLabel);
      if (!chosen) {
        throw new Error('Is lecture ke liye downloadable stream nahi mila.');
      }

      activeOption = chosen;
      durationSecs = Number(inspected.json.durationSecs || 0);
      const nextQualityLabel = chosen.qualityTag || chosen.label;
      const nextFileName = buildSafeFileName(snapshotJob.title, nextQualityLabel, chosen.format);

      updateJob(jobId, (j) => ({
        ...j,
        status: 'downloading',
        qualityLabel: nextQualityLabel,
        format: chosen.format,
        fileName: nextFileName,
        totalDurationSecs: durationSecs,
        retryOption: chosen,
      }));
    } else {
      updateJob(jobId, (j) => ({
        ...j,
        status: 'downloading',
        percent: Math.max(1, j.percent),
        startedAt,
        error: null,
      }));
    }

    if (!activeOption) {
      throw new Error('Download stream missing.');
    }

    const latestJob = state.jobs.find((j) => j.id === jobId) || snapshotJob;
    let lastUiUpdateAt = 0;

    const result = await downloadLectureInBrowser({
      url: activeOption.url,
      format: activeOption.format,
      isDirectMp4: Boolean(activeOption.isDirectMp4),
      durationSecs,
      preferredQuality: latestJob.preferredQuality || latestJob.qualityLabel,
      fileName: latestJob.fileName,
      ref: latestJob.retryTarget?.ref || (latestJob.branch === 'next-toppers' ? 'nt' : undefined),
      signal: abortController.signal,
      onProgress: (p) => {
        if (abortController.signal.aborted) return;
        const now = Date.now();
        if (now - lastUiUpdateAt < 120 && p.percent < 95) return;
        lastUiUpdateAt = now;
        updateJob(jobId, (j) => ({
          ...j,
          status: 'downloading',
          percent: p.percent,
          downloadedBytes: p.downloadedBytes,
          processedSecs: p.processedSecs,
          totalDurationSecs: p.totalDurationSecs || j.totalDurationSecs,
          speedBytesPerSec: p.speedBytesPerSec ?? j.speedBytesPerSec,
          etaSecs: p.etaSecs,
          activeWorkers: p.activeWorkers ?? j.activeWorkers,
          targetWorkers: p.targetWorkers ?? j.targetWorkers,
          engineMode: p.engineMode ?? j.engineMode,
        }));
      },
    });

    if (abortController.signal.aborted) return;

    const currentBeforeFinalize = state.jobs.find((j) => j.id === jobId) || latestJob;
    const wantsInApp = currentBeforeFinalize.saveTarget === 'app' || currentBeforeFinalize.saveTarget === 'both';
    const wantsGallery =
      currentBeforeFinalize.saveTarget === 'gallery' || currentBeforeFinalize.saveTarget === 'both';

    updateJob(jobId, (j) => ({
      ...j,
      status: 'finalizing',
      percent: 97,
      downloadedBytes: result.sizeBytes,
      totalDurationSecs: result.durationSecs || j.totalDurationSecs,
      speedBytesPerSec: undefined,
      etaSecs: undefined,
      activeWorkers: undefined,
      targetWorkers: undefined,
    }));

    const galleryBlobUrl = wantsGallery ? URL.createObjectURL(result.blob) : undefined;
    transientJobBlobs.set(jobId, result.blob);

    let savedOfflineOk = false;
    let inAppWarning: string | null = null;

    if (wantsInApp) {
      try {
        await saveOfflineLecture({
          id: jobId,
          title: currentBeforeFinalize.title,
          batchName: currentBeforeFinalize.batchName,
          subjectName: currentBeforeFinalize.subjectName,
          branch: currentBeforeFinalize.branch,
          instituteName: currentBeforeFinalize.instituteName,
          qualityLabel: currentBeforeFinalize.qualityLabel,
          format: currentBeforeFinalize.format,
          fileName: currentBeforeFinalize.fileName,
          sizeBytes: result.sizeBytes,
          durationSecs: result.durationSecs || durationSecs,
          thumbnail: currentBeforeFinalize.thumbnail,
          savedAt: Date.now(),
          mimeType: result.mimeType,
          blob: result.blob,
        });
        savedOfflineOk = true;
      } catch (idbErr: any) {
        savedOfflineOk = false;
        const isQuota =
          idbErr?.name === 'QuotaExceededError' ||
          String(idbErr?.message || '').toLowerCase().includes('quota');
        inAppWarning = isQuota
          ? 'Browser storage full hai — niche Gallery button se phone mein save karein.'
          : 'In-App vault save blocked — niche Gallery button se save karein.';
      }
    }

    const completedSnapshot: LectureDownloadJobState = {
      ...currentBeforeFinalize,
      status: 'ready',
      percent: 100,
      downloadedBytes: result.sizeBytes,
      totalDurationSecs: result.durationSecs || durationSecs,
      processedSecs: result.durationSecs || durationSecs,
      speedBytesPerSec: undefined,
      etaSecs: undefined,
      autoSaved: true,
      savedInApp: savedOfflineOk,
      inAppWarning,
      offlineId: savedOfflineOk ? jobId : undefined,
      galleryBlobUrl,
    };

    updateJob(jobId, () => completedSnapshot);

    recordJobHistory(completedSnapshot, 'downloaded', {
      sizeBytes: result.sizeBytes,
      durationSecs: result.durationSecs || durationSecs,
      savedInApp: savedOfflineOk,
      error: null,
      completedAt: Date.now(),
    });

    if (wantsGallery) {
      try {
        await exportMediaToDeviceGallery({
          blob: result.blob,
          blobUrl: galleryBlobUrl,
          fileName: currentBeforeFinalize.fileName,
          mimeType: result.mimeType,
          title: currentBeforeFinalize.title,
        });
      } catch {
        // User has instant local blob Gallery button on the card
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || abortController.signal.aborted) {
      return;
    }
    const errMsg = err?.message || 'Download failed';
    const currentOnError = state.jobs.find((j) => j.id === jobId) || snapshotJob;
    const errSnapshot: LectureDownloadJobState = {
      ...currentOnError,
      status: 'error',
      percent: 0,
      speedBytesPerSec: undefined,
      etaSecs: undefined,
      error: errMsg,
    };
    setState({
      jobs: state.jobs.map((j) => (j.id === jobId ? errSnapshot : j)),
      queueOpen: true,
    });
    recordJobHistory(errSnapshot, 'failed', { error: errMsg });
  } finally {
    activeAbortControllers.delete(jobId);
    void scheduleQueue();
  }
}

async function scheduleQueue(): Promise<void> {
  if (isSchedulingQueue) return;
  isSchedulingQueue = true;
  try {
    while (!state.queuePaused) {
      const runningCount = state.jobs.filter(
        (j) => j.status === 'preparing' || j.status === 'downloading' || j.status === 'finalizing'
      ).length;
      if (runningCount >= state.maxConcurrent) break;

      // Jobs are ordered newest-first in display, so pick oldest 'queued' at the end (FIFO)
      const nextQueued = [...state.jobs].reverse().find((j) => j.status === 'queued');
      if (!nextQueued) break;

      updateJob(nextQueued.id, (j) => ({
        ...j,
        status: j.retryOption ? 'downloading' : 'preparing',
        percent: Math.max(1, j.percent),
      }));

      void executeJob(nextQueued.id);
    }
  } finally {
    isSchedulingQueue = false;
  }
}

export async function startLectureDownload(
  option: LectureDownloadOption,
  overrideTarget?: LectureDownloadTarget | null
): Promise<void> {
  const currentTarget = overrideTarget ?? state.target;
  const sourceInfo = detectSourceBranch(currentTarget, option.url);
  const title = currentTarget?.title || (sourceInfo.branch === 'next-toppers' ? 'Next Toppers Lecture' : 'Study Lecture');
  const durationSecs = state.durationSecs || 0;
  const saveTarget = state.saveTarget;
  const qualityLabel = option.qualityTag || option.label;
  const fileName = buildSafeFileName(title, qualityLabel, option.format);
  const jobId = `dl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  if (!overrideTarget) {
    closeLectureDownloadModal();
  }

  const newJob: LectureDownloadJobState = {
    id: jobId,
    title,
    batchName: currentTarget?.batchName,
    subjectName: currentTarget?.subjectName,
    branch: sourceInfo.branch,
    instituteName: sourceInfo.instituteName,
    thumbnail: currentTarget?.videoImg,
    qualityLabel,
    preferredQuality: qualityLabel,
    format: option.format,
    fileName,
    status: 'queued',
    percent: 0,
    downloadedBytes: 0,
    totalDurationSecs: durationSecs,
    processedSecs: 0,
    autoSaved: false,
    saveTarget,
    startedAt: Date.now(),
    retryTarget: currentTarget
      ? { ...currentTarget, ref: sourceInfo.ref, branch: sourceInfo.branch, instituteName: sourceInfo.instituteName }
      : undefined,
    retryOption: option,
  };

  setState({ jobs: [newJob, ...state.jobs], queueOpen: true, queuePaused: false });
  void scheduleQueue();
}

export async function enqueueDirectDownloadOption(params: {
  title: string;
  option: LectureDownloadOption;
  durationSecs?: number;
  batchName?: string;
  subjectName?: string;
  ref?: string;
  thumbnail?: string;
}): Promise<string> {
  const { title, option, durationSecs = 0, batchName, subjectName, ref, thumbnail } = params;
  const target: LectureDownloadTarget = {
    batchId: 'direct-url',
    batchName: batchName || 'Direct Link Grabber',
    subjectId: 'direct',
    subjectName: subjectName || option.qualityTag,
    topicId: 'direct',
    videoId: `url_${Date.now().toString(36)}`,
    title,
    videoImg: thumbnail,
    rawVideoUrl: option.url,
    branch: 'direct',
    instituteName: 'Direct Link',
    ref,
    isPdf: option.format === 'pdf',
  };
  const qualityLabel = option.qualityTag || option.label;
  const fileName = buildSafeFileName(title, qualityLabel, option.format);
  const jobId = `dl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const newJob: LectureDownloadJobState = {
    id: jobId,
    title,
    batchName: target.batchName,
    subjectName: target.subjectName,
    branch: 'direct',
    instituteName: 'Direct Link',
    thumbnail,
    qualityLabel,
    preferredQuality: qualityLabel,
    format: option.format,
    fileName,
    status: 'queued',
    percent: 0,
    downloadedBytes: 0,
    totalDurationSecs: durationSecs,
    processedSecs: 0,
    autoSaved: false,
    saveTarget: state.saveTarget,
    startedAt: Date.now(),
    retryTarget: target,
    retryOption: option,
  };

  setState({ jobs: [newJob, ...state.jobs], queueOpen: true, queuePaused: false });
  void scheduleQueue();
  return jobId;
}

export async function enqueueBulkDownloads(
  targets: LectureDownloadTarget[],
  preferredQuality: '360p' | '480p' | '720p' | '1080p' | 'm4a' = '480p'
): Promise<{ queuedCount: number }> {
  if (!targets.length) return { queuedCount: 0 };

  const createdJobs: LectureDownloadJobState[] = [];
  const nowBase = Date.now();

  targets.forEach((rawTarget, idx) => {
    const sourceInfo = detectSourceBranch(rawTarget, rawTarget.rawVideoUrl || '');
    const isPdf = Boolean(rawTarget.isPdf);
    const format: 'mp4' | 'm4a' | 'pdf' = isPdf
      ? 'pdf'
      : preferredQuality === 'm4a'
      ? 'm4a'
      : 'mp4';
    const qualityLabel = isPdf
      ? 'PDF'
      : preferredQuality === 'm4a'
      ? 'Audio'
      : preferredQuality;
    const jobId = `dl_${(nowBase + idx).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const fileName = buildSafeFileName(rawTarget.title, qualityLabel, format);

    const retryOption: LectureDownloadOption | undefined =
      isPdf && rawTarget.rawVideoUrl
        ? {
            id: 'pdf-doc',
            label: 'PDF Notes / Document',
            subLabel: 'Offline Vault + Device',
            qualityTag: 'PDF',
            format: 'pdf',
            url: rawTarget.rawVideoUrl,
            isPdf: true,
          }
        : undefined;

    createdJobs.push({
      id: jobId,
      title: rawTarget.title,
      batchName: rawTarget.batchName,
      subjectName: rawTarget.subjectName,
      branch: sourceInfo.branch,
      instituteName: sourceInfo.instituteName,
      thumbnail: rawTarget.videoImg,
      qualityLabel,
      preferredQuality,
      format,
      fileName,
      status: 'queued',
      percent: 0,
      downloadedBytes: 0,
      totalDurationSecs: 0,
      processedSecs: 0,
      autoSaved: false,
      saveTarget: state.saveTarget,
      startedAt: nowBase + idx,
      retryTarget: {
        ...rawTarget,
        branch: sourceInfo.branch,
        instituteName: sourceInfo.instituteName,
        ref: sourceInfo.ref,
      },
      retryOption,
    });
  });

  // Insert in reverse so index 0 sits at the tail of `jobs` (picked first by FIFO reverse lookup)
  // OR preserve intuitive display order while FIFO runs cleanly
  setState({
    jobs: [...createdJobs.reverse(), ...state.jobs],
    queueOpen: true,
    queuePaused: false,
  });
  void scheduleQueue();
  return { queuedCount: createdJobs.length };
}

export function promoteQueuedDownload(jobId: string): void {
  const idx = state.jobs.findIndex((j) => j.id === jobId);
  if (idx < 0 || state.jobs[idx].status !== 'queued') return;
  const target = state.jobs[idx];
  const without = state.jobs.filter((j) => j.id !== jobId);
  // Since scheduleQueue picks oldest queued from the end (FIFO reverse), placing at the end runs it next
  setState({ jobs: [...without, target], queuePaused: false });
  void scheduleQueue();
}

export async function retryLectureDownload(jobId: string): Promise<void> {
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return;

  if (job.retryTarget || job.retryOption) {
    updateJob(jobId, (j) => ({
      ...j,
      status: 'queued',
      percent: 0,
      downloadedBytes: 0,
      speedBytesPerSec: undefined,
      etaSecs: undefined,
      error: null,
    }));
    setState({ queuePaused: false });
    void scheduleQueue();
    return;
  }

  await cancelLectureDownload(jobId);
}

export async function retryAllFailedDownloads(): Promise<void> {
  const hasFailed = state.jobs.some((j) => j.status === 'error');
  if (!hasFailed) return;
  setState({
    queuePaused: false,
    jobs: state.jobs.map((j) =>
      j.status === 'error'
        ? {
            ...j,
            status: 'queued',
            percent: 0,
            downloadedBytes: 0,
            speedBytesPerSec: undefined,
            etaSecs: undefined,
            error: null,
          }
        : j
    ),
  });
  void scheduleQueue();
}

export async function cancelLectureDownload(jobId: string): Promise<void> {
  const controller = activeAbortControllers.get(jobId);
  if (controller) {
    controller.abort();
    activeAbortControllers.delete(jobId);
  }
  transientJobBlobs.delete(jobId);

  const existing = state.jobs.find((j) => j.id === jobId);
  if (
    existing &&
    (existing.status === 'preparing' ||
      existing.status === 'downloading' ||
      existing.status === 'finalizing' ||
      existing.status === 'queued')
  ) {
    recordJobHistory(existing, 'cancelled');
  }
  if (existing?.galleryBlobUrl) {
    try {
      URL.revokeObjectURL(existing.galleryBlobUrl);
    } catch {
      // ignore
    }
  }
  setState({
    jobs: state.jobs.filter((j) => j.id !== jobId),
  });
  void scheduleQueue();
}

export async function cancelAllActiveDownloads(): Promise<void> {
  const activeOrQueued = state.jobs.filter(
    (j) =>
      j.status === 'queued' ||
      j.status === 'preparing' ||
      j.status === 'downloading' ||
      j.status === 'finalizing'
  );
  for (const j of activeOrQueued) {
    const controller = activeAbortControllers.get(j.id);
    if (controller) {
      controller.abort();
      activeAbortControllers.delete(j.id);
    }
    transientJobBlobs.delete(j.id);
    recordJobHistory(j, 'cancelled');
  }
  setState({
    jobs: state.jobs.filter(
      (j) => j.status === 'ready' || j.status === 'error'
    ),
  });
}

export function clearFinishedDownloads(): void {
  const remaining: LectureDownloadJobState[] = [];
  for (const j of state.jobs) {
    if (
      j.status === 'queued' ||
      j.status === 'downloading' ||
      j.status === 'preparing' ||
      j.status === 'finalizing'
    ) {
      remaining.push(j);
    } else {
      transientJobBlobs.delete(j.id);
      if (j.galleryBlobUrl) {
        try {
          URL.revokeObjectURL(j.galleryBlobUrl);
        } catch {
          // ignore
        }
      }
    }
  }
  setState({ jobs: remaining });
}

export function setDownloadQueueOpen(open: boolean): void {
  setState({ queueOpen: open });
}

export function useLectureDownloads(): ManagerState {
  const [snapshot, setSnapshot] = useState<ManagerState>(state);
  useEffect(() => {
    const onChange = () => setSnapshot(state);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return snapshot;
}
