import React from 'react';
import {
  ArrowUp,
  CheckCircle2,
  FileText,
  Film,
  Headphones,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Smartphone,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  cancelAllActiveDownloads,
  cancelLectureDownload,
  clearFinishedDownloads,
  formatBytes,
  formatEta,
  formatSpeed,
  LectureDownloadJobState,
  pauseDownloadQueue,
  playOfflineById,
  promoteQueuedDownload,
  resumeDownloadQueue,
  retryAllFailedDownloads,
  retryLectureDownload,
  saveJobToGallery,
  setMaxConcurrentDownloads,
  useLectureDownloads,
} from '../../services/lectureDownloadManager';
import { canShareMediaFiles, isMobileIosBrowser } from '../../services/offlineLectureDb';

function getSourceTag(job: LectureDownloadJobState): string {
  if (job.instituteName) return job.instituteName;
  if (job.branch === 'next-toppers') return 'Next Toppers';
  if (job.branch === 'direct') return 'Direct Link';
  if (job.branch === 'institute') return 'Institute';
  return 'PW';
}

export const DownloadQueueDeck: React.FC = () => {
  const { jobs, maxConcurrent, queuePaused } = useLectureDownloads();

  if (jobs.length === 0) return null;

  const runningJobs = jobs.filter(
    (j) => j.status === 'preparing' || j.status === 'downloading' || j.status === 'finalizing'
  );
  const queuedJobs = jobs.filter((j) => j.status === 'queued');
  const failedJobs = jobs.filter((j) => j.status === 'error');
  const readyJobs = jobs.filter((j) => j.status === 'ready');

  const totalSpeedBps = runningJobs.reduce((acc, j) => acc + (j.speedBytesPerSec || 0), 0);
  const totalSpeedLabel = formatSpeed(totalSpeedBps);
  const shareSupported = canShareMediaFiles();

  return (
    <div className="rounded-3xl border border-[var(--primary-color)]/35 bg-[var(--card-bg)] p-4 sm:p-5 shadow-sm space-y-4">
      {/* Queue Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--card-border)] pb-3.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
            {runningJobs.length > 0 && !queuePaused ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            )}
            <span>Download Junction Queue</span>
            {totalSpeedLabel && (
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {totalSpeedLabel}
              </span>
            )}
          </div>
          <div className="text-xs text-[var(--text-secondary)] tabular-nums">
            {runningJobs.length} active · {queuedJobs.length} queued · {readyJobs.length} completed
            {failedJobs.length > 0 ? ` · ${failedJobs.length} failed` : ''}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Parallel Workers Toggle */}
          <div
            className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1"
            title="Parallel download workers"
          >
            <span className="px-2 text-[11px] font-bold text-[var(--text-secondary)] whitespace-nowrap">
              Parallel:
            </span>
            {([1, 2, 3] as const).map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setMaxConcurrentDownloads(count)}
                className={`rounded-lg px-2 py-1 text-xs font-extrabold transition tabular-nums whitespace-nowrap ${
                  maxConcurrent === count
                    ? 'bg-[var(--primary-color)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {count}x
              </button>
            ))}
          </div>

          {(runningJobs.length > 0 || queuedJobs.length > 0) && (
            <button
              type="button"
              onClick={() => (queuePaused ? resumeDownloadQueue() : pauseDownloadQueue())}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                queuePaused
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {queuePaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{queuePaused ? 'Resume Queue' : 'Pause Queue'}</span>
            </button>
          )}

          {failedJobs.length > 0 && (
            <button
              type="button"
              onClick={() => void retryAllFailedDownloads()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 transition whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry Failed ({failedJobs.length})</span>
            </button>
          )}

          {(readyJobs.length > 0 || failedJobs.length > 0) && (
            <button
              type="button"
              onClick={clearFinishedDownloads}
              className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition whitespace-nowrap"
            >
              Clear Done
            </button>
          )}

          {(runningJobs.length > 0 || queuedJobs.length > 0) && (
            <button
              type="button"
              onClick={() => void cancelAllActiveDownloads()}
              className="inline-flex items-center gap-1 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/20 transition whitespace-nowrap"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>Stop All</span>
            </button>
          )}
        </div>
      </div>

      {/* Job Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {jobs.map((job) => {
          const isRunning =
            job.status === 'preparing' || job.status === 'downloading' || job.status === 'finalizing';
          const isQueued = job.status === 'queued';
          const speedStr = formatSpeed(job.speedBytesPerSec);
          const etaStr = formatEta(job.etaSecs);
          const sourceLabel = getSourceTag(job);

          return (
            <div
              key={job.id}
              className="rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      job.format === 'pdf'
                        ? 'bg-sky-500/15 text-sky-500'
                        : job.format === 'm4a'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-indigo-500/15 text-indigo-500'
                    }`}
                  >
                    {job.format === 'pdf' ? (
                      <FileText className="h-4 w-4" />
                    ) : job.format === 'm4a' ? (
                      <Headphones className="h-4 w-4" />
                    ) : (
                      <Film className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="font-extrabold uppercase tracking-wide text-[var(--primary-color)]">
                        {sourceLabel}
                      </span>
                      <span className="text-[var(--text-secondary)]">·</span>
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-extrabold text-indigo-700 dark:text-indigo-300">
                        {job.qualityLabel}
                      </span>
                      {job.downloadedBytes > 0 && (
                        <span className="font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
                          {formatBytes(job.downloadedBytes)}
                        </span>
                      )}
                    </div>

                    <h4 className="mt-1 text-xs sm:text-sm font-bold text-[var(--text-primary)] line-clamp-1">
                      {job.title}
                    </h4>

                    {(job.batchName || job.subjectName) && (
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {[job.batchName, job.subjectName].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isQueued && (
                    <button
                      type="button"
                      onClick={() => promoteQueuedDownload(job.id)}
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--primary-color)]/15 hover:text-[var(--primary-color)] transition"
                      title="Move to top of queue"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void cancelLectureDownload(job.id)}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500 transition"
                    title={isRunning || isQueued ? 'Cancel download' : 'Remove'}
                  >
                    {isRunning || isQueued ? (
                      <X className="h-4 w-4" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {isQueued ? (
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] pt-0.5">
                  <span className="font-semibold">
                    {queuePaused ? 'Paused in queue' : 'Waiting in queue...'}
                  </span>
                  <button
                    type="button"
                    onClick={() => promoteQueuedDownload(job.id)}
                    className="font-bold text-[var(--primary-color)] hover:underline whitespace-nowrap"
                  >
                    Run Next
                  </button>
                </div>
              ) : isRunning ? (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                    {job.status === 'preparing'
                      ? 'Preparing stream...'
                      : job.status === 'finalizing'
                      ? `Saving to vault... ${formatBytes(job.downloadedBytes)} (${job.percent}%)`
                      : `Downloading... ${formatBytes(job.downloadedBytes)} (${job.percent}%)`}
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="sc-progress-striped h-full rounded-full transition-all duration-200"
                      style={{ width: `${Math.max(5, job.percent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span className="truncate">
                      {[
                        speedStr,
                        job.targetWorkers
                          ? `${job.activeWorkers ?? job.targetWorkers}/${job.engineMode === 'proxy' ? 24 : 100} streams`
                          : '',
                        etaStr,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Downloading segments...'}
                    </span>
                    <span className="font-mono font-bold text-[var(--text-primary)] shrink-0">
                      {job.percent}%
                    </span>
                  </div>
                </div>
              ) : job.status === 'ready' ? (
                <div className="space-y-1.5">
                  {job.inAppWarning && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {job.inAppWarning}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{job.savedInApp ? 'Saved in Offline Vault' : 'Ready to Save'}</span>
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
                          <span>{job.format === 'pdf' ? 'Open PDF' : 'Play'}</span>
                        </button>
                      )}

                      {job.galleryBlobUrl && !isMobileIosBrowser() ? (
                        <a
                          href={job.galleryBlobUrl}
                          download={job.fileName}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 transition whitespace-nowrap"
                        >
                          <Smartphone className="h-3 w-3" />
                          <span>Save File</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void saveJobToGallery(job.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 transition whitespace-nowrap"
                        >
                          <Smartphone className="h-3 w-3" />
                          <span>Save File</span>
                        </button>
                      )}

                      {shareSupported && (
                        <button
                          type="button"
                          onClick={() => void saveJobToGallery(job.id, true)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                          title="Share file"
                        >
                          <Share2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-rose-700 dark:text-rose-400 line-clamp-2">
                    {job.error || 'Download failed'}
                  </span>
                  {(job.retryTarget || job.retryOption) && (
                    <button
                      type="button"
                      onClick={() => void retryLectureDownload(job.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--primary-color)] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90 transition whitespace-nowrap"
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
    </div>
  );
};
