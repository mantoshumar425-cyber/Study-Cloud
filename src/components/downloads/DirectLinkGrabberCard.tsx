import React, { useState } from 'react';
import {
  AlertCircle,
  ClipboardPaste,
  Download,
  ExternalLink,
  FileText,
  Film,
  Headphones,
  Link2,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  enqueueDirectDownloadOption,
  LectureDownloadOption,
} from '../../services/lectureDownloadManager';
import { inspectUrlInBrowserFallback } from '../../services/clientLectureDownloader';
import { instituteFetch } from '../../services/instituteLockService';

interface DirectLinkGrabberCardProps {
  defaultOpen?: boolean;
}

const SOURCE_HINTS = [
  { id: '', label: 'Auto Detect' },
  { id: 'nt', label: 'Next Toppers' },
  { id: 'rwa', label: 'Rojgar With Ankit' },
  { id: 'selection-way', label: 'Selection Bee' },
  { id: 'mission-jeet', label: 'Mission Jeet' },
  { id: 'yes-officer', label: 'Yes Officer' },
  { id: 'study-fun', label: 'Science & Fun' },
  { id: 'futurekul', label: 'Futurekul' },
  { id: 'master-sahab', label: 'Master Sahab' },
  { id: 'vibrant', label: 'Vibrant Academy' },
  { id: 'sachin-academy', label: 'Sachin Academy' },
];

function formatDurationBadge(secs: number): string {
  if (!secs || secs <= 0) return '';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)} min`;
}

export const DirectLinkGrabberCard: React.FC<DirectLinkGrabberCardProps> = ({
  defaultOpen = true,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [refHint, setRefHint] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [isYoutube, setIsYoutube] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState<string | undefined>(undefined);
  const [durationSecs, setDurationSecs] = useState(0);
  const [suggestedTitle, setSuggestedTitle] = useState('');
  const [options, setOptions] = useState<LectureDownloadOption[]>([]);
  const [queuedFeedback, setQueuedFeedback] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(defaultOpen);

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        setUrlInput(clip.trim());
        setInspectError(null);
      }
    } catch {
      // Clipboard permission denied — user can paste manually
    }
  };

  const handleReset = () => {
    setUrlInput('');
    setTitleInput('');
    setInspectError(null);
    setIsYoutube(false);
    setYoutubeUrl(undefined);
    setDurationSecs(0);
    setSuggestedTitle('');
    setOptions([]);
    setQueuedFeedback(null);
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = urlInput.trim();
    if (!cleanUrl) {
      setInspectError('Kripya valid .m3u8, .mp4, .m4a ya .pdf link paste karein.');
      return;
    }

    setInspecting(true);
    setInspectError(null);
    setIsYoutube(false);
    setYoutubeUrl(undefined);
    setOptions([]);
    setQueuedFeedback(null);

    try {
      let json: any = null;
      let serverStatus = 0;
      try {
        const res = await instituteFetch('/api/lecture-download/inspect-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: cleanUrl,
            ref: refHint,
          }),
        });
        serverStatus = res.status;
        const rawText = await res.text().catch(() => '');
        json =
          rawText && !rawText.trim().startsWith('<') ? JSON.parse(rawText) : null;
        if (!res.ok || !json?.success) {
          if (json?.isYoutube) {
            setIsYoutube(true);
            setYoutubeUrl(json.youtubeUrl || cleanUrl);
            return;
          }
          if (res.status === 401 || json?.code === 'INSTITUTE_LOCKED') {
            throw new Error(json?.message || `Link inspect failed (${res.status})`);
          }
          json = null;
        }
      } catch (serverErr: any) {
        if (serverStatus === 401 || /INSTITUTE_LOCKED|password/i.test(String(serverErr?.message || ''))) {
          throw serverErr;
        }
        json = null;
      }

      if (!json) {
        json = await inspectUrlInBrowserFallback({
          url: cleanUrl,
          ref: refHint || undefined,
        });
        if (json?.isYoutube) {
          setIsYoutube(true);
          setYoutubeUrl(json.youtubeUrl || cleanUrl);
          return;
        }
      }

      setDurationSecs(Number(json.durationSecs || 0));
      setSuggestedTitle(String(json.suggestedTitle || 'Direct Lecture Download'));
      setOptions(Array.isArray(json.options) ? json.options : []);
    } catch (err: any) {
      setInspectError(err?.message || 'Could not inspect this URL.');
    } finally {
      setInspecting(false);
    }
  };

  const handleQueueOption = async (opt: LectureDownloadOption) => {
    const finalTitle = titleInput.trim() || suggestedTitle || 'Direct Lecture Download';
    await enqueueDirectDownloadOption({
      title: finalTitle,
      option: opt,
      durationSecs,
      batchName: 'Direct Link Grabber',
      subjectName: opt.qualityTag,
      ref: refHint || undefined,
    });
    setQueuedFeedback(`${opt.label} added to Download Queue`);
    window.setTimeout(() => {
      setQueuedFeedback((cur) => (cur?.includes(opt.label) ? null : cur));
    }, 3000);
  };

  return (
    <div className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-color)]/15 text-[var(--primary-color)]">
            <Link2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] truncate">
              Universal Link Grabber
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              Kisi bhi lecture ka .m3u8, .mp4, .m4a ya Notes .pdf link paste karke seedhe offline download karein
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition whitespace-nowrap"
        >
          {expanded ? 'Hide Grabber' : 'Paste Link'}
        </button>
      </div>

      {expanded && (
        <div className="space-y-3.5 pt-1">
          <form onSubmit={handleInspect} className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://... (.m3u8, .mp4, .m4a or .pdf)"
                  className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-3.5 pr-20 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {urlInput && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      title="Clear link"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handlePasteClipboard()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-tertiary)] px-2 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
                    title="Paste from clipboard"
                  >
                    <ClipboardPaste className="h-3 w-3" />
                    <span>Paste</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={inspecting || !urlInput.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-55 transition whitespace-nowrap shrink-0"
              >
                {inspecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{inspecting ? 'Inspecting...' : 'Fetch Qualities'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={80}
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Custom file title (optional)"
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
              <select
                aria-label="Source platform hint"
                value={refHint}
                onChange={(e) => setRefHint(e.target.value)}
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              >
                {SOURCE_HINTS.map((hint) => (
                  <option key={hint.id} value={hint.id}>
                    Source Referer: {hint.label}
                  </option>
                ))}
              </select>
            </div>
          </form>

          {inspectError && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{inspectError}</span>
            </div>
          )}

          {isYoutube && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5">
              <div className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                YouTube URLs seedha offline MP4 vault me download nahi ho sakte — YouTube player par open karein.
              </div>
              {youtubeUrl && (
                <a
                  href={youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500 transition whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open YouTube</span>
                </a>
              )}
            </div>
          )}

          {queuedFeedback && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {queuedFeedback}
            </div>
          )}

          {options.length > 0 && (
            <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                    {titleInput.trim() || suggestedTitle || 'Available Formats'}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {durationSecs > 0
                      ? `Duration: ${formatDurationBadge(durationSecs)} · Choose format to queue`
                      : 'Click any option below to add it to Download Queue'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {options.map((opt) => {
                  const isPdf = opt.format === 'pdf';
                  const isAudio = opt.format === 'm4a';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void handleQueueOption(opt)}
                      className="group flex items-center justify-between gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 text-left hover:border-[var(--primary-color)] transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            isPdf
                              ? 'bg-sky-500/15 text-sky-500'
                              : isAudio
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-indigo-500/15 text-indigo-500'
                          }`}
                        >
                          {isPdf ? (
                            <FileText className="h-4 w-4" />
                          ) : isAudio ? (
                            <Headphones className="h-4 w-4" />
                          ) : (
                            <Film className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--primary-color)] truncate">
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                            {opt.subLabel}
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-color)]/15 text-[var(--primary-color)] group-hover:bg-[var(--primary-color)] group-hover:text-white transition">
                        <Download className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
