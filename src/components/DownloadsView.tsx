import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Film,
  FolderDown,
  HardDrive,
  Headphones,
  History,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Search,
  Share2,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  DownloadSaveTarget,
  formatBytes,
  openLectureDownloadModal,
  setDownloadSaveTarget,
  useLectureDownloads,
} from '../services/lectureDownloadManager';
import {
  canShareMediaFiles,
  clearAllOfflineLectures,
  deleteOfflineLecture,
  DownloadSourceBranch,
  exportMediaToDeviceGallery,
  getOfflineLectureRecord,
  getStorageEstimate,
  listOfflineLectureMeta,
  OfflineLectureMeta,
  subscribeOfflineVault,
} from '../services/offlineLectureDb';
import {
  clearDownloadHistory,
  deleteDownloadHistoryEntry,
  DownloadHistoryItem,
  listDownloadHistory,
  subscribeDownloadHistory,
} from '../services/downloadHistoryDb';
import { openPdfViewer } from '../services/batchService';
import { DirectLinkGrabberCard } from './downloads/DirectLinkGrabberCard';
import { DownloadQueueDeck } from './downloads/DownloadQueueDeck';
import { BatchBulkGrabberModal } from './downloads/BatchBulkGrabberModal';

interface DownloadsViewProps {
  onPlayOffline: (item: OfflineLectureMeta) => void;
  onBrowseBatches: () => void;
}

type DownloadsTab = 'saved' | 'history' | 'deleted';
type HistoryStatusFilter = 'all' | 'downloaded' | 'deleted' | 'failed';
type BranchSourceFilter = 'all' | DownloadSourceBranch;
type FormatFilter = 'all' | 'mp4' | 'm4a' | 'pdf';

function resolveEntryBranch(item: {
  branch?: string;
  instituteName?: string;
  batchName?: string;
  fileName?: string;
  retryTarget?: { batchId?: string; branch?: string };
}): DownloadSourceBranch {
  if (
    item.branch === 'pw' ||
    item.branch === 'next-toppers' ||
    item.branch === 'institute' ||
    item.branch === 'direct'
  ) {
    return item.branch;
  }
  if (item.retryTarget?.branch === 'next-toppers' || item.retryTarget?.batchId?.startsWith('nt_')) {
    return 'next-toppers';
  }
  if (item.retryTarget?.branch === 'institute' || item.retryTarget?.batchId?.startsWith('inst_')) {
    return 'institute';
  }
  if (item.retryTarget?.branch === 'direct' || item.retryTarget?.batchId === 'direct-url') {
    return 'direct';
  }
  const hay = `${item.batchName || ''} ${item.fileName || ''} ${item.instituteName || ''}`.toLowerCase();
  if (/next toppers|next_toppers|aarambh|abhay|nirbhay|prarambh/.test(hay)) return 'next-toppers';
  if (/direct link grabber/.test(hay)) return 'direct';
  if (/rojgar|ankit|selection|mission jeet|yes officer|science & fun|futurekul|master sahab|vibrant|sachin academy/.test(hay)) {
    return 'institute';
  }
  return 'pw';
}

function getBranchLabel(item: {
  branch?: string;
  instituteName?: string;
  batchName?: string;
  fileName?: string;
  retryTarget?: { batchId?: string; branch?: string };
}): string {
  if (item.instituteName) return item.instituteName;
  const b = resolveEntryBranch(item);
  if (b === 'next-toppers') return 'Next Toppers';
  if (b === 'institute') return 'Institute';
  if (b === 'direct') return 'Direct Link';
  return 'PW';
}

function formatDuration(secs: number): string {
  if (!secs || secs <= 0) return '';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)} min`;
}

function formatSavedDate(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

const SAVE_MODES: Array<{ id: DownloadSaveTarget; label: string }> = [
  { id: 'app', label: 'Sirf App' },
  { id: 'both', label: 'App + Gallery' },
  { id: 'gallery', label: 'Direct Gallery' },
];

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  onPlayOffline,
  onBrowseBatches,
}) => {
  const { saveTarget } = useLectureDownloads();
  const [activeView, setActiveView] = useState<DownloadsTab>('saved');
  const [savedItems, setSavedItems] = useState<OfflineLectureMeta[]>([]);
  const [historyItems, setHistoryItems] = useState<DownloadHistoryItem[]>(() =>
    listDownloadHistory()
  );
  const [storageEstimate, setStorageEstimate] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<BranchSourceFilter>('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<HistoryStatusFilter>('all');
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportFeedbackId, setExportFeedbackId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  const loadSaved = async () => {
    try {
      const [list, est] = await Promise.all([
        listOfflineLectureMeta(),
        getStorageEstimate(),
      ]);
      setSavedItems(list);
      setStorageEstimate(est);
    } catch {
      setSavedItems([]);
    }
    try {
      setHistoryItems(listDownloadHistory());
    } catch {
      setHistoryItems([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadSaved();
    const unsubVault = subscribeOfflineVault(() => {
      void loadSaved();
    });
    const unsubHistory = subscribeDownloadHistory(() => {
      setHistoryItems(listDownloadHistory());
    });
    return () => {
      unsubVault();
      unsubHistory();
    };
  }, []);

  const switchView = (tab: DownloadsTab) => {
    setActiveView(tab);
    setConfirmClearAll(false);
  };

  const totalBytes = useMemo(
    () => savedItems.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [savedItems]
  );

  const savedMetaMap = useMemo(
    () => new Map(savedItems.map((item) => [item.id, item])),
    [savedItems]
  );

  const deletedHistoryItems = useMemo(
    () => historyItems.filter((item) => item.status === 'deleted'),
    [historyItems]
  );

  const filteredSavedItems = useMemo(() => {
    return savedItems.filter((item) => {
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      if (sourceFilter !== 'all' && resolveEntryBranch(item) !== sourceFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${item.title} ${item.batchName || ''} ${item.subjectName || ''} ${item.qualityLabel || ''} ${item.instituteName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [savedItems, formatFilter, sourceFilter, searchQuery]);

  const filteredHistoryItems = useMemo(() => {
    const source = activeView === 'deleted' ? deletedHistoryItems : historyItems;
    return source.filter((item) => {
      if (sourceFilter !== 'all' && resolveEntryBranch(item) !== sourceFilter) return false;
      if (activeView === 'history' && historyStatusFilter !== 'all') {
        if (historyStatusFilter === 'failed') {
          if (item.status !== 'failed' && item.status !== 'cancelled') return false;
        } else if (item.status !== historyStatusFilter) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${item.title} ${item.batchName || ''} ${item.subjectName || ''} ${item.qualityLabel || ''} ${item.fileName || ''} ${item.instituteName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeView, historyItems, deletedHistoryItems, historyStatusFilter, sourceFilter, searchQuery]);

  const handleOpenSavedItem = async (item: OfflineLectureMeta) => {
    if (item.format === 'pdf') {
      const rec = await getOfflineLectureRecord(item.id);
      if (rec?.blob) {
        const blobUrl = URL.createObjectURL(rec.blob);
        openPdfViewer(blobUrl, item.fileName || `${item.title}.pdf`);
      }
      return;
    }
    onPlayOffline(item);
  };

  const handleSaveToGallery = async (item: OfflineLectureMeta, forceShareSheet = false) => {
    setExportingId(item.id);
    try {
      const rec = await getOfflineLectureRecord(item.id);
      if (rec?.blob) {
        await exportMediaToDeviceGallery({
          blob: rec.blob,
          fileName: rec.fileName,
          mimeType: rec.mimeType,
          title: rec.title,
          forceShareSheet,
        });
        setExportFeedbackId(item.id);
        window.setTimeout(() => {
          setExportFeedbackId((curr) => (curr === item.id ? null : curr));
        }, 2500);
      }
    } catch {
      // ignore cancelled share or blocked download
    } finally {
      setExportingId(null);
    }
  };

  const handleConfirmClear = async () => {
    try {
      if (activeView === 'saved') {
        await clearAllOfflineLectures();
      } else if (activeView === 'deleted') {
        clearDownloadHistory('deleted');
      } else {
        clearDownloadHistory('all');
      }
    } catch {
      // ignore IndexedDB errors
    } finally {
      setConfirmClearAll(false);
    }
  };

  const canClearCurrentView =
    (activeView === 'saved' && savedItems.length > 0) ||
    (activeView === 'history' && historyItems.length > 0) ||
    (activeView === 'deleted' && deletedHistoryItems.length > 0);

  const clearButtonLabel =
    activeView === 'saved'
      ? 'Clear Vault'
      : activeView === 'deleted'
        ? 'Clear Deleted'
        : 'Clear History';

  const confirmClearLabel =
    activeView === 'saved'
      ? 'Confirm Delete All'
      : activeView === 'deleted'
        ? 'Confirm Clear Deleted'
        : 'Confirm Clear History';

  const shareSupported = canShareMediaFiles();
  const storagePercent =
    storageEstimate && storageEstimate.quotaBytes > 0
      ? Math.min(100, Math.round((totalBytes / storageEstimate.quotaBytes) * 100))
      : 0;

  const renderStatusBadge = (item: DownloadHistoryItem) => {
    switch (item.status) {
      case 'downloaded':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            <span>Downloaded</span>
          </span>
        );
      case 'deleted':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/15 px-2 py-0.5 text-[10px] font-extrabold text-red-700 dark:text-red-400">
            <Trash2 className="h-3 w-3" />
            <span>Deleted</span>
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-400">
            <XCircle className="h-3 w-3" />
            <span>Cancelled</span>
          </span>
        );
      case 'failed':
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-400">
            <AlertCircle className="h-3 w-3" />
            <span>Failed</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Command Center */}
      <div className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <FolderDown className="h-4 w-4" />
              <span>Download Junction · Queue, Link Grabber &amp; Offline Vault</span>
            </div>
            <h1 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
              Study Cloud Download Junction
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              PW Batches, Next Toppers, sabhi Coaching Institutes, PDF Notes aur direct URL links ko ek hi jagah queue, manage aur offline watch karein.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setBulkModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[var(--primary-color)] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm hover:opacity-95 transition whitespace-nowrap"
            >
              <Layers className="h-4 w-4" />
              <span>Batch Bulk Grabber</span>
            </button>

            <div className="flex items-center gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2">
              <HardDrive className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <div className="text-left">
                <div className="text-[11px] text-[var(--text-secondary)] font-semibold">
                  Downloaded Videos
                </div>
                <div className="font-mono text-xs sm:text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                  {savedItems.length} saved · {formatBytes(totalBytes)} used
                  {storageEstimate && storageEstimate.quotaBytes > 0
                    ? ` (Free: ${formatBytes(Math.max(0, storageEstimate.quotaBytes - storageEstimate.usageBytes))})`
                    : ''}
                </div>
              </div>
            </div>

            {canClearCurrentView &&
              (confirmClearAll ? (
                <div className="flex items-center gap-1.5 rounded-2xl border border-red-500/40 bg-red-500/10 p-1.5">
                  <button
                    type="button"
                    onClick={() => void handleConfirmClear()}
                    className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 transition whitespace-nowrap"
                  >
                    {confirmClearLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-xl px-2.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="flex items-center gap-1.5 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-xs font-bold text-red-600 dark:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{clearButtonLabel}</span>
                </button>
              ))}
          </div>
        </div>

        {/* Storage Quota Meter + Global Save Destination */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[var(--card-border)] pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">
              Default Save Location:
            </span>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
              {SAVE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDownloadSaveTarget(m.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition whitespace-nowrap ${
                    saveTarget === m.id
                      ? 'bg-[var(--primary-color)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {storageEstimate && storageEstimate.quotaBytes > 0 && (
            <div className="flex items-center gap-2.5 min-w-[200px] sm:max-w-xs flex-1">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-secondary)] border border-[var(--card-border)]">
                <div
                  className="h-full rounded-full bg-[var(--primary-color)] transition-all"
                  style={{ width: `${Math.max(storagePercent, savedItems.length > 0 ? 3 : 0)}%` }}
                />
              </div>
              <span className="font-mono text-[11px] font-bold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                {storagePercent}% used
              </span>
            </div>
          )}
        </div>

        {/* View Switcher Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--card-border)] pt-3.5">
          <button
            type="button"
            onClick={() => switchView('saved')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition whitespace-nowrap ${
              activeView === 'saved'
                ? 'bg-[var(--primary-color)] text-white shadow-sm'
                : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FolderDown className="h-3.5 w-3.5" />
            <span>Offline Vault</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                activeView === 'saved' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-white/10 text-[var(--text-primary)]'
              }`}
            >
              {savedItems.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchView('history')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition whitespace-nowrap ${
              activeView === 'history'
                ? 'bg-[var(--primary-color)] text-white shadow-sm'
                : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Download History</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                activeView === 'history' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-white/10 text-[var(--text-primary)]'
              }`}
            >
              {historyItems.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchView('deleted')}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition whitespace-nowrap ${
              activeView === 'deleted'
                ? 'bg-red-600 text-white shadow-sm'
                : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Deleted History</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                activeView === 'deleted' ? 'bg-white/20 text-white' : 'bg-red-500/15 text-red-700 dark:text-red-400'
              }`}
            >
              {deletedHistoryItems.length}
            </span>
          </button>
        </div>

        {/* Search + Sub-Filters */}
        {((activeView === 'saved' && savedItems.length > 0) ||
          (activeView === 'history' && historyItems.length > 0) ||
          (activeView === 'deleted' && deletedHistoryItems.length > 0)) && (
          <div className="flex flex-col xl:flex-row gap-3 pt-1">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lectures, PDF notes, batches, institutes..."
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                {(
                  [
                    { id: 'all', label: 'All Sources' },
                    { id: 'pw', label: 'PW' },
                    { id: 'next-toppers', label: 'Next Toppers' },
                    { id: 'institute', label: 'Institutes' },
                    { id: 'direct', label: 'Direct Links' },
                  ] as const
                ).map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setSourceFilter(src.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                      sourceFilter === src.id
                        ? 'bg-[var(--primary-color)] text-white shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>

              {activeView === 'saved' ? (
                <div className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'mp4', label: 'Video MP4' },
                      { id: 'm4a', label: 'Audio M4A' },
                      { id: 'pdf', label: 'PDF Notes' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFormatFilter(tab.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                        formatFilter === tab.id
                          ? 'bg-[var(--primary-color)] text-white shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : activeView === 'history' ? (
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'downloaded', label: 'Downloaded' },
                      { id: 'deleted', label: 'Deleted' },
                      { id: 'failed', label: 'Failed' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setHistoryStatusFilter(tab.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                        historyStatusFilter === tab.id
                          ? 'bg-[var(--primary-color)] text-white shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Universal Direct Link Grabber */}
      <DirectLinkGrabberCard defaultOpen={savedItems.length === 0} />

      {/* Live Multi-Worker Queue Deck */}
      <DownloadQueueDeck />

      {/* VIEW 1: SAVED OFFLINE VAULT */}
      {activeView === 'saved' ? (
        loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--primary-color)]" />
          </div>
        ) : filteredSavedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--card-border)] bg-[var(--bg-secondary)]/50 p-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-color)]/15 text-[var(--primary-color)] mb-3">
              <Download className="h-7 w-7" />
            </div>
            <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
              {savedItems.length === 0
                ? 'Abhi Koi Offline Lecture Ya PDF Saved Nahi Hai'
                : 'No matching downloaded items'}
            </h3>
            <p className="mt-1.5 max-w-md text-xs sm:text-sm text-[var(--text-secondary)]">
              {savedItems.length === 0
                ? 'Upar Universal Link Grabber mein link paste karein, Batch Bulk Grabber se pura chapter queue karein, ya kisi bhi lecture par Download button dabayein!'
                : 'Search ya source filter reset karke saare saved items dekhein.'}
            </p>
            {savedItems.length === 0 ? (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(true)}
                  className="rounded-xl bg-[var(--primary-color)] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 transition"
                >
                  Open Batch Bulk Grabber
                </button>
                <button
                  type="button"
                  onClick={onBrowseBatches}
                  className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
                >
                  Browse Batches
                </button>
                {historyItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => switchView('history')}
                    className="flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
                  >
                    <History className="h-4 w-4 text-[var(--primary-color)]" />
                    <span>View History ({historyItems.length})</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFormatFilter('all');
                  setSourceFilter('all');
                }}
                className="mt-4 rounded-xl bg-[var(--primary-color)] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 transition"
              >
                Show All Downloads
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredSavedItems.map((item) => {
              const isAudio = item.format === 'm4a';
              const isPdf = item.format === 'pdf';
              const isExporting = exportingId === item.id;
              const justExported = exportFeedbackId === item.id;
              const branchLabel = getBranchLabel(item);

              return (
                <div
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-sm transition hover:border-[var(--primary-color)]/60"
                >
                  {/* Thumbnail / Cover */}
                  <div
                    onClick={() => void handleOpenSavedItem(item)}
                    className="relative aspect-video w-full cursor-pointer overflow-hidden bg-slate-900"
                  >
                    {item.thumbnail && !isAudio && !isPdf ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
                        {isPdf ? (
                          <FileText className="h-12 w-12 text-sky-400" />
                        ) : isAudio ? (
                          <Headphones className="h-12 w-12 text-emerald-400" />
                        ) : (
                          <Film className="h-12 w-12 text-indigo-400" />
                        )}
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                    {/* Play / Open overlay */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="sc-play-orb h-13 w-13">
                        {isPdf ? (
                          <FileText className="h-5 w-5" />
                        ) : (
                          <Play className="h-5 w-5 fill-current ml-0.5" />
                        )}
                      </div>
                    </div>

                    {/* Top Badges */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-black/70 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300 backdrop-blur-sm">
                        {item.qualityLabel} · {item.format.toUpperCase()}
                      </span>
                      <span className="rounded-lg bg-black/70 px-2 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-sm tabular-nums">
                        {formatBytes(item.sizeBytes)}
                      </span>
                    </div>

                    {/* Bottom Duration */}
                    {item.durationSecs > 0 && (
                      <div className="absolute bottom-2.5 right-2.5 rounded-lg bg-black/75 px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                        {formatDuration(item.durationSecs)}
                      </div>
                    )}
                  </div>

                  {/* Info & Actions */}
                  <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold text-[var(--primary-color)] truncate">
                        {[branchLabel, item.batchName, item.subjectName].filter(Boolean).join(' · ')}
                      </div>
                      <h3
                        onClick={() => void handleOpenSavedItem(item)}
                        className="cursor-pointer font-['Sora'] text-sm font-extrabold text-[var(--text-primary)] line-clamp-2 hover:text-[var(--primary-color)] transition"
                      >
                        {item.title}
                      </h3>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Saved offline · {formatSavedDate(item.savedAt)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleOpenSavedItem(item)}
                        className="sc-play-btn flex-1 justify-center px-3 py-2 text-xs whitespace-nowrap"
                      >
                        <span className="sc-play-btn-badge h-5 w-5">
                          {isPdf ? (
                            <FileText className="h-3 w-3" />
                          ) : (
                            <Play className="h-3 w-3 fill-current ml-0.5" />
                          )}
                        </span>
                        <span>{isPdf ? 'Open PDF' : 'Play Offline'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => void handleSaveToGallery(item, false)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition whitespace-nowrap ${
                          justExported
                            ? 'border-emerald-500/40 bg-emerald-600 text-white'
                            : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white'
                        }`}
                        title="Save directly to Phone Gallery / Downloads"
                      >
                        {isExporting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : justExported ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Smartphone className="h-3.5 w-3.5" />
                        )}
                        <span>{justExported ? 'Saved!' : isPdf ? 'Device' : 'Gallery'}</span>
                      </button>

                      {shareSupported && (
                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() => void handleSaveToGallery(item, true)}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--text-primary)] transition"
                          title="Share / Save file"
                        >
                          <Share2 className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void deleteOfflineLecture(item.id)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-400 transition"
                        title="Delete offline item (moves to Deleted History)"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredHistoryItems.length === 0 ? (
        /* VIEW 2 & 3 EMPTY STATE */
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--card-border)] bg-[var(--bg-secondary)]/50 p-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-color)]/15 text-[var(--primary-color)] mb-3">
            {activeView === 'deleted' ? (
              <Trash2 className="h-7 w-7 text-red-600 dark:text-red-400" />
            ) : (
              <Clock className="h-7 w-7" />
            )}
          </div>
          <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
            {activeView === 'deleted'
              ? deletedHistoryItems.length === 0
                ? 'Koi Deleted Lecture History Nahi Hai'
                : 'No matching deleted items'
              : historyItems.length === 0
                ? 'Abhi Koi Download History Nahi Hai'
                : 'No matching history records'}
          </h3>
          <p className="mt-1.5 max-w-md text-xs sm:text-sm text-[var(--text-secondary)]">
            {activeView === 'deleted'
              ? 'Jab aap koi offline downloaded lecture ya PDF delete karte hain, uska record yahan Deleted History mein dikhega.'
              : 'Har downloaded, deleted, failed ya cancelled item ka complete record yahan save rahega.'}
          </p>
          {(searchQuery.trim() || historyStatusFilter !== 'all' || sourceFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setHistoryStatusFilter('all');
                setSourceFilter('all');
              }}
              className="mt-4 rounded-xl bg-[var(--primary-color)] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 transition"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        /* VIEW 2 & 3 LIST */
        <div className="space-y-2.5">
          {filteredHistoryItems.map((item) => {
            const isAudio = item.format === 'm4a';
            const isPdf = item.format === 'pdf';
            const savedOfflineMeta = savedMetaMap.get(item.id);
            const branchLabel = getBranchLabel(item);
            const primaryDate = item.deletedAt
              ? `Deleted ${formatSavedDate(item.deletedAt)}`
              : item.completedAt
                ? `Downloaded ${formatSavedDate(item.completedAt)}`
                : `Started ${formatSavedDate(item.startedAt)}`;

            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 sm:p-4 shadow-sm transition hover:border-[var(--primary-color)]/45"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-900 border border-[var(--card-border)]">
                    {item.thumbnail && !isAudio && !isPdf ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-emerald-950/60 to-slate-900">
                        {isPdf ? (
                          <FileText className="h-6 w-6 text-sky-400" />
                        ) : isAudio ? (
                          <Headphones className="h-6 w-6 text-emerald-400" />
                        ) : (
                          <Film className="h-6 w-6 text-emerald-400" />
                        )}
                      </div>
                    )}
                    {item.durationSecs > 0 && (
                      <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                        {formatDuration(item.durationSecs)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderStatusBadge(item)}
                      <span className="rounded-md bg-[var(--bg-secondary)] border border-[var(--card-border)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
                        {branchLabel} · {item.qualityLabel}
                      </span>
                      {item.sizeBytes > 0 && (
                        <span className="font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                          {formatBytes(item.sizeBytes)}
                        </span>
                      )}
                    </div>

                    <h3 className="font-['Sora'] text-xs sm:text-sm font-extrabold text-[var(--text-primary)] line-clamp-1">
                      {item.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                      {(item.batchName || item.subjectName) && (
                        <span className="font-semibold text-[var(--primary-color)] truncate max-w-[240px]">
                          {[item.batchName, item.subjectName].filter(Boolean).join(' · ')}
                        </span>
                      )}
                      <span>{primaryDate}</span>
                      {item.deletedAt && item.completedAt && (
                        <span className="opacity-75">
                          · Downloaded {formatSavedDate(item.completedAt)}
                        </span>
                      )}
                    </div>

                    {item.error && item.status === 'failed' && (
                      <div className="text-[11px] font-medium text-rose-700 dark:text-rose-400 line-clamp-1">
                        {item.error}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:shrink-0 self-end sm:self-center">
                  {savedOfflineMeta && (
                    <button
                      type="button"
                      onClick={() => void handleOpenSavedItem(savedOfflineMeta)}
                      className="sc-play-btn px-3 py-2 text-xs whitespace-nowrap"
                    >
                      <span className="sc-play-btn-badge h-4 w-4">
                        {isPdf ? (
                          <FileText className="h-2.5 w-2.5" />
                        ) : (
                          <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                        )}
                      </span>
                      <span>{isPdf ? 'Open PDF' : 'Play'}</span>
                    </button>
                  )}

                  {item.retryTarget && (
                    <button
                      type="button"
                      onClick={() =>
                        void openLectureDownloadModal({
                          ...item.retryTarget!,
                          resolvedStream: null,
                        })
                      }
                      className="flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition whitespace-nowrap"
                      title="Re-download"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Re-download</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => deleteDownloadHistoryEntry(item.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-400 transition"
                    title="Delete from history"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Batch & Chapter Bulk Grabber Modal */}
      <BatchBulkGrabberModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
      />
    </div>
  );
};
