import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Film,
  FolderDown,
  HardDrive,
  Headphones,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  cancelLectureDownload,
  clearFinishedDownloads,
  closeLectureDownloadModal,
  DownloadSaveTarget,
  formatBytes,
  formatEta,
  formatSpeed,
  openDownloadsTab,
  openLectureDownloadModal,
  pauseDownloadQueue,
  playOfflineById,
  resumeDownloadQueue,
  retryLectureDownload,
  saveJobToGallery,
  setDownloadQueueOpen,
  setDownloadSaveTarget,
  startLectureDownload,
  useLectureDownloads,
} from '../services/lectureDownloadManager';
import {
  canShareMediaFiles,
  deleteOfflineLecture,
  getOfflineLectureRecord,
  getStorageEstimate,
  isMobileIosBrowser,
  listOfflineLectureMeta,
  OfflineLectureMeta,
  subscribeOfflineVault,
} from '../services/offlineLectureDb';
import { openPdfViewer } from '../services/batchService';

const MAX_VAULT_SLOTS = 50;

function formatDurationLabel(secs: number): string {
  if (!secs || secs <= 0) return '';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)} min`;
}

const SAVE_MODES: Array<{
  id: DownloadSaveTarget;
  label: string;
  desc: string;
}> = [
  { id: 'app', label: 'Sirf App Mein', desc: 'Fastest Offline' },
  { id: 'both', label: 'App + Gallery', desc: 'Dono jagah save' },
  { id: 'gallery', label: 'Direct Gallery', desc: 'Phone / Downloads' },
];

export const LectureDownloadCenter: React.FC = () => {
  const {
    target,
    inspecting,
    inspectError,
    isYoutubeNotice,
    youtubeUrl,
    durationSecs,
    options,
    jobs,
    queueOpen,
    saveTarget,
    queuePaused,
  } = useLectureDownloads();

  const [savedItems, setSavedItems] = useState<OfflineLectureMeta[]>([]);
  const [storageEstimate, setStorageEstimate] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const refreshVault = async () => {
      try {
        const [items, est] = await Promise.all([
          listOfflineLectureMeta(),
          getStorageEstimate(),
        ]);
        if (!active) return;
        setSavedItems(items);
        setStorageEstimate(est);
      } catch {
        // ignore storage estimate issues
      }
    };
    void refreshVault();
    const unsub = subscribeOfflineVault(() => {
      void refreshVault();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [queueOpen, jobs.length]);

  const totalSavedBytes = useMemo(
    () => savedItems.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [savedItems]
  );

  const freeBytesLabel = useMemo(() => {
    if (!storageEstimate || storageEstimate.quotaBytes <= 0) return '';
    const free = Math.max(0, storageEstimate.quotaBytes - storageEstimate.usageBytes);
    return formatBytes(free);
  }, [storageEstimate]);

  const activeJobs = jobs.filter(
    (j) => j.status === 'downloading' || j.status === 'preparing' || j.status === 'finalizing'
  );
  const queuedJobs = jobs.filter((j) => j.status === 'queued');
  const activeCount = activeJobs.length;
  const queuedCount = queuedJobs.length;
  const topActive = activeJobs[0];
  const secondaryJobs = topActive ? jobs.filter((j) => j.id !== topActive.id) : jobs;
  const topSpeedStr = formatSpeed(topActive?.speedBytesPerSec);
  const shareSupported = canShareMediaFiles();

  const handleOpenSavedItem = async (item: OfflineLectureMeta) => {
    if (item.format === 'pdf') {
      const rec = await getOfflineLectureRecord(item.id);
      if (rec?.blob) {
        const blobUrl = URL.createObjectURL(rec.blob);
        openPdfViewer(blobUrl, item.fileName || `${item.title}.pdf`);
      }
      return;
    }
    playOfflineById(item);
  };

  return (
    <>
      {/* 1. Quality Picker Modal */}
      {target && (
        <div
          onClick={closeLectureDownloadModal}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-2xl"
          >
            {/* Dark Top Bar matching In-Browser Downloader */}
            <div className="flex items-center justify-between gap-3 bg-[#0F172A] px-4 py-3.5 text-white">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={closeLectureDownloadModal}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white transition"
                  aria-label="Close downloader"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <div className="font-['Sora'] text-sm sm:text-base font-bold leading-tight">
                    {target.isPdf ? 'In-App PDF Downloader' : 'In-Browser Downloader'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                    {target.title}
                    {durationSecs > 0 ? ` · ${formatDurationLabel(durationSecs)}` : ''}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-[11px] font-bold text-blue-400 whitespace-nowrap">
                100x Fast Engine
              </span>
            </div>

            {/* Body */}
            <div className="p-4 space-y-3.5">
              {/* Save Destination Selector Card */}
              {!isYoutubeNotice && !inspectError && (
                <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      Kahan Save Karna Hai?
                    </span>
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {saveTarget === 'app'
                        ? 'App Vault Only (Fastest)'
                        : saveTarget === 'both'
                        ? 'App + Phone Gallery'
                        : 'Direct Phone Gallery'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                    {SAVE_MODES.map((m) => {
                      const active = saveTarget === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setDownloadSaveTarget(m.id)}
                          className={`rounded-lg px-2 py-2 text-center transition ${
                            active
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="text-[11px] font-extrabold leading-tight whitespace-nowrap">
                            {m.label}
                          </div>
                          <div
                            className={`text-[10px] mt-0.5 ${
                              active ? 'text-blue-100' : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {m.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-sm">
                {inspecting ? (
                  <div className="flex flex-col items-center justify-center py-7 gap-3 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                    <div>
                      <p className="text-sm font-bold">Fetching video qualities...</p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Checking 360p / 480p / 720p / 1080p &amp; Audio formats
                      </p>
                    </div>
                  </div>
                ) : isYoutubeNotice ? (
                  <div className="space-y-4 py-2 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
                      <ExternalLink className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-['Sora'] text-sm font-bold">YouTube Stream Lecture</h4>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        Yeh lecture YouTube par hosted hai. Isse seedha app ke Video Player me dekhein ya YouTube par kholein.
                      </p>
                    </div>
                    {youtubeUrl && (
                      <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-500 transition"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>Open on YouTube</span>
                      </a>
                    )}
                  </div>
                ) : inspectError ? (
                  <div className="space-y-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-center">
                    <AlertCircle className="h-7 w-7 mx-auto text-red-500" />
                    <p className="text-xs sm:text-sm text-red-600 dark:text-red-300">{inspectError}</p>
                    <button
                      type="button"
                      onClick={() => openLectureDownloadModal(target)}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 transition"
                    >
                      Retry
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold text-[var(--text-secondary)]">
                      Select quality to start fast download:
                    </p>
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {options.map((opt) => {
                        const isAudio = opt.format === 'm4a';
                        const isPdf = opt.format === 'pdf';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => startLectureDownload(opt)}
                            className="group flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-3 text-left transition hover:border-blue-600 hover:bg-[var(--bg-tertiary)]"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                  isPdf
                                    ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                    : isAudio
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                }`}
                              >
                                {isPdf ? (
                                  <FileText className="h-5 w-5" />
                                ) : isAudio ? (
                                  <Headphones className="h-5 w-5" />
                                ) : (
                                  <Film className="h-5 w-5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-[var(--text-primary)] group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                                  {opt.label}
                                </div>
                                <div className="text-xs text-[var(--text-secondary)] truncate">
                                  {opt.subLabel}
                                </div>
                              </div>
                            </div>
                            <span className="flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap">
                              <Download className="h-3.5 w-3.5" />
                              <span>Start</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. In-Browser Downloader Drawer & Minimized Floating Bar */}
      {jobs.length > 0 && (
        <>
          {queueOpen && (
            <div
              onClick={() => setDownloadQueueOpen(false)}
              className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-2xl"
              >
                {/* Dark Header matching screenshot */}
                <div className="flex items-center justify-between gap-2 bg-[#0F172A] px-4 py-3.5 text-white shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setDownloadQueueOpen(false)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white transition"
                      title="Minimize"
                      aria-label="Minimize downloader"
                    >
                      <X className="h-5 w-5" />
                    </button>
                    <div className="min-w-0">
                      <div className="font-['Sora'] text-sm sm:text-base font-bold leading-tight">
                        In-Browser Downloader
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                        Study Cloud · {saveTarget === 'app' ? 'Sirf App Mein (Fastest)' : saveTarget === 'both' ? 'App + Gallery' : 'Direct Gallery'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(activeCount > 0 || queuedCount > 0) && (
                      <button
                        type="button"
                        onClick={() => (queuePaused ? resumeDownloadQueue() : pauseDownloadQueue())}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 transition"
                        title={queuePaused ? 'Resume Queue' : 'Pause Queue'}
                      >
                        {queuePaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openDownloadsTab}
                      className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-500 transition whitespace-nowrap"
                    >
                      <FolderDown className="h-3.5 w-3.5" />
                      <span>Junction</span>
                    </button>
                  </div>
                </div>

                {/* Stacked Cards Body */}
                <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5">
                  {/* Card 1: Quick Mode Switcher */}
                  <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Download Mode
                      </span>
                      <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                        {topActive?.targetWorkers
                          ? `${topSpeedStr ? `${topSpeedStr} · ` : ''}${topActive.activeWorkers ?? topActive.targetWorkers}/${topActive.engineMode === 'proxy' ? 24 : 100} Streams`
                          : topSpeedStr
                            ? `${topSpeedStr} · 100x Pool`
                            : '100x Adaptive Turbo Pool'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                      {SAVE_MODES.map((m) => {
                        const active = saveTarget === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setDownloadSaveTarget(m.id)}
                            className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-bold transition whitespace-nowrap ${
                              active
                                ? 'bg-blue-600 text-white shadow-sm'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Card 2: Downloading Video... (Matches Screenshot Hero Card) */}
                  <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-['Sora'] text-base sm:text-lg font-bold text-[var(--text-primary)]">
                        {topActive ? 'Downloading Video...' : 'Download Queue'}
                      </h4>
                      {jobs.some((j) => j.status === 'ready' || j.status === 'error') && (
                        <button
                          type="button"
                          onClick={clearFinishedDownloads}
                          className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                        >
                          Clear done
                        </button>
                      )}
                    </div>

                    {topActive && (
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-secondary)] line-clamp-1">
                              {topActive.title} ({topActive.qualityLabel})
                            </p>
                            <div className="mt-1 text-sm sm:text-base font-semibold text-[var(--text-primary)] tabular-nums">
                              {topActive.status === 'preparing'
                                ? 'Preparing stream...'
                                : topActive.status === 'finalizing'
                                ? `Saving... ${formatBytes(topActive.downloadedBytes)} (${topActive.percent}%)`
                                : `Downloading... ${formatBytes(topActive.downloadedBytes)} (${topActive.percent}%)`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void cancelLectureDownload(topActive.id)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500 transition"
                            title="Cancel download"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Signature Blue Striped Rounded Progress Bar */}
                        <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                          <div
                            className="sc-progress-striped h-full rounded-full transition-all duration-200"
                            style={{ width: `${Math.max(6, topActive.percent)}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                          <span>
                            {formatSpeed(topActive.speedBytesPerSec) || 'Connecting fast CDN...'}
                          </span>
                          <span>{formatEta(topActive.etaSecs) || `${topActive.percent}%`}</span>
                        </div>
                      </div>
                    )}

                    {/* Secondary / Queued / Completed / Failed Jobs */}
                    {secondaryJobs.length > 0 && (
                      <div className="space-y-2 border-t border-[var(--card-border)] pt-3">
                        {secondaryJobs.map((job) => {
                          const isRunning =
                            job.status === 'preparing' ||
                            job.status === 'downloading' ||
                            job.status === 'finalizing';
                          const isQueued = job.status === 'queued';
                          return (
                            <div
                              key={job.id}
                              className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-2.5 space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold text-[var(--text-primary)] line-clamp-1">
                                    {job.title}
                                  </div>
                                  <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                                    {job.qualityLabel}
                                    {job.downloadedBytes > 0 ? ` · ${formatBytes(job.downloadedBytes)}` : ''}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void cancelLectureDownload(job.id)}
                                  className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500 transition"
                                  title={isRunning || isQueued ? 'Cancel' : 'Remove'}
                                >
                                  {isRunning || isQueued ? <X className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                                </button>
                              </div>

                              {isQueued ? (
                                <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                                  <Clock className="h-3 w-3" />
                                  <span>{queuePaused ? 'Paused in queue' : 'Waiting in queue...'}</span>
                                </div>
                              ) : isRunning ? (
                                <div className="space-y-1">
                                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                                    <div
                                      className="sc-progress-striped h-full rounded-full transition-all duration-200"
                                      style={{ width: `${Math.max(5, job.percent)}%` }}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                                    <span>
                                      Downloading... {formatBytes(job.downloadedBytes)} ({job.percent}%)
                                    </span>
                                    <span>{formatSpeed(job.speedBytesPerSec)}</span>
                                  </div>
                                </div>
                              ) : job.status === 'ready' ? (
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>{job.savedInApp ? 'Saved in App' : 'Ready to Save'}</span>
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {job.offlineId && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          playOfflineById({
                                            id: job.offlineId!,
                                            title: job.title,
                                            batchName: job.batchName,
                                            subjectName: job.subjectName,
                                            branch: job.branch,
                                            instituteName: job.instituteName,
                                            qualityLabel: job.qualityLabel,
                                            format: job.format,
                                            fileName: job.fileName,
                                            sizeBytes: job.downloadedBytes,
                                            durationSecs: job.totalDurationSecs,
                                            thumbnail: job.thumbnail,
                                            savedAt: Date.now(),
                                            mimeType:
                                              job.format === 'pdf'
                                                ? 'application/pdf'
                                                : job.format === 'm4a'
                                                ? 'audio/mp4'
                                                : 'video/mp4',
                                          })
                                        }
                                        className="sc-play-btn !rounded-lg !px-2.5 !py-1 text-[11px]"
                                      >
                                        {job.format === 'pdf' ? (
                                          <FileText className="h-3 w-3" />
                                        ) : (
                                          <Play className="h-3 w-3 fill-current" />
                                        )}
                                        <span>{job.format === 'pdf' ? 'Open' : 'Play'}</span>
                                      </button>
                                    )}
                                    {job.galleryBlobUrl && !isMobileIosBrowser() ? (
                                      <a
                                        href={job.galleryBlobUrl}
                                        download={job.fileName}
                                        className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 transition whitespace-nowrap"
                                      >
                                        <Smartphone className="h-3 w-3" />
                                        <span>{job.format === 'pdf' ? 'Save' : 'Gallery'}</span>
                                      </a>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={Boolean(job.savingToGallery)}
                                        onClick={() => void saveJobToGallery(job.id)}
                                        className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-60 transition whitespace-nowrap"
                                      >
                                        {job.savingToGallery ? (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                          <Smartphone className="h-3 w-3" />
                                        )}
                                        <span>{job.savingToGallery ? 'Saving...' : job.format === 'pdf' ? 'Save' : 'Gallery'}</span>
                                      </button>
                                    )}
                                    {shareSupported && (
                                      <button
                                        type="button"
                                        onClick={() => void saveJobToGallery(job.id, true)}
                                        className="flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                                        title="Share / Save file"
                                      >
                                        <Share2 className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <span className="text-[11px] font-medium text-red-600 dark:text-red-400 line-clamp-2">
                                    {job.error || 'Download failed'}
                                  </span>
                                  {(job.retryTarget || job.retryOption) && (
                                    <button
                                      type="button"
                                      onClick={() => void retryLectureDownload(job.id)}
                                      className="flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-500 transition whitespace-nowrap"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                      <span>Retry</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Card 3: Downloaded Videos Vault Summary (Matches Screenshot Bottom Card) */}
                  <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-['Sora'] text-base sm:text-lg font-bold text-[var(--text-primary)]">
                          Downloaded Videos
                        </h4>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold tabular-nums">
                          <span className="text-blue-600 dark:text-blue-400">
                            {savedItems.length}/{MAX_VAULT_SLOTS} saved
                          </span>
                          <span className="text-[var(--text-secondary)]">·</span>
                          <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                            <HardDrive className="h-3.5 w-3.5" />
                            <span>
                              {formatBytes(totalSavedBytes)} used
                              {freeBytesLabel ? ` (Free: ${freeBytesLabel})` : ''}
                            </span>
                          </span>
                        </div>
                      </div>

                      {savedItems.length > 0 && (
                        <button
                          type="button"
                          onClick={openDownloadsTab}
                          className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                        >
                          View All
                        </button>
                      )}
                    </div>

                    {savedItems.length === 0 ? (
                      <div className="py-5 text-center text-xs sm:text-sm text-[var(--text-secondary)] opacity-75">
                        No videos downloaded yet.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {savedItems.slice(0, 6).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-[var(--text-primary)] line-clamp-1">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                                {item.qualityLabel} · {formatBytes(item.sizeBytes)}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleOpenSavedItem(item)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-500 transition whitespace-nowrap"
                              >
                                <Play className="h-3 w-3 fill-current" />
                                <span>{item.format === 'pdf' ? 'Open' : 'Play'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteOfflineLecture(item.id)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500 transition"
                                title="Delete offline video"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Compact Minimized Pill Trigger */}
          {!queueOpen && (
            <div className="fixed bottom-20 sm:bottom-5 right-3 sm:right-5 z-[85] max-w-[calc(100vw-24px)]">
              <button
                type="button"
                onClick={() => setDownloadQueueOpen(true)}
                className="flex items-center gap-2.5 rounded-2xl border border-[var(--card-border)] bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-white shadow-2xl hover:border-blue-500 transition whitespace-nowrap tabular-nums"
              >
                {activeCount > 0 && topActive ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                    <span>
                      Downloading... {formatBytes(topActive.downloadedBytes)} ({topActive.percent}%)
                      {topSpeedStr ? ` · ${topSpeedStr}` : ''}
                    </span>
                  </>
                ) : queuedCount > 0 ? (
                  <>
                    <Clock className="h-4 w-4 text-amber-400" />
                    <span>
                      In-Browser Downloader · {queuedCount} queued
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Downloaded ({jobs.length})</span>
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
};
