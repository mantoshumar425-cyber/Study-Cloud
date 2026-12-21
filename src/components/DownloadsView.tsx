import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock,
  FileText,
  Film,
  HardDrive,
  Headphones,
  History,
  Layers,
  Link2,
  Loader2,
  MoreVertical,
  Play,
  RotateCcw,
  Search,
  Share2,
  Smartphone,
  Trash2,
  X,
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
  xp?: number;
  onBack?: () => void;
  onPlayOffline: (item: OfflineLectureMeta) => void;
  onBrowseBatches: () => void;
}

type DownloadsTab = 'saved' | 'history' | 'deleted';
type MediaKindFilter = 'videos' | 'documents';
type HistoryStatusFilter = 'all' | 'downloaded' | 'deleted' | 'failed';
type BranchSourceFilter = 'all' | DownloadSourceBranch;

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
  const totalMins = Math.max(1, Math.round(secs / 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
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

const XpBadge: React.FC<{ xp: number }> = ({ xp }) => (
  <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] pl-1.5 pr-3 py-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0">
    <svg viewBox="0 0 28 28" className="h-6 w-6 shrink-0" aria-hidden="true">
      <polygon
        points="14,1.5 25,7.5 25,20.5 14,26.5 3,20.5 3,7.5"
        fill="#DBEAFE"
        stroke="#93C5FD"
        strokeWidth="1.4"
      />
      <polygon
        points="14,4.2 22.6,8.9 22.6,19.1 14,23.8 5.4,19.1 5.4,8.9"
        fill="#EFF6FF"
      />
      <text
        x="14"
        y="17.5"
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="800"
        fill="#334155"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        XP
      </text>
    </svg>
    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums leading-none">
      {xp}
    </span>
  </div>
);

const EmptyFolderIllustration: React.FC = () => (
  <svg viewBox="0 0 180 140" className="h-32 w-40 mx-auto" aria-hidden="true">
    <ellipse cx="90" cy="82" rx="68" ry="42" fill="#E0F2FE" opacity="0.7" />
    <path
      d="M36 42h34c4 0 7 2 9 6l3 6h56c5.5 0 10 4.5 10 10v40c0 5.5-4.5 10-10 10H36c-5.5 0-10-4.5-10-10V52c0-5.5 4.5-10 10-10Z"
      fill="#93C5FD"
    />
    <path
      d="M30 62h120c4 0 7 3.5 6.4 7.5l-5.2 35c-.5 3.7-3.7 6.5-7.4 6.5H36.2c-3.7 0-6.9-2.8-7.4-6.5l-5.2-35C23 65.5 26 62 30 62Z"
      fill="#BFDBFE"
    />
    <rect x="48" y="48" width="58" height="32" rx="5" fill="#FFFFFF" opacity="0.94" />
    <rect x="56" y="57" width="34" height="4" rx="2" fill="#60A5FA" opacity="0.8" />
    <rect x="56" y="66" width="42" height="3.5" rx="1.75" fill="#CBD5E1" />
    <circle cx="116" cy="78" r="22" fill="#FFFFFF" stroke="#6366F1" strokeWidth="6" />
    <circle cx="116" cy="78" r="14" fill="#EEF2FF" />
    <path
      d="M111 73a6.5 6.5 0 0 1 8-1"
      stroke="#A5B4FC"
      strokeWidth="2.5"
      strokeLinecap="round"
      fill="none"
    />
    <line
      x1="132"
      y1="94"
      x2="149"
      y2="111"
      stroke="#4F46E5"
      strokeWidth="8"
      strokeLinecap="round"
    />
    <circle cx="38" cy="30" r="4" fill="#FDE047" />
    <circle cx="144" cy="36" r="3" fill="#6EE7B7" />
    <circle cx="152" cy="52" r="2.5" fill="#C4B5FD" />
  </svg>
);

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  xp = 0,
  onBack,
  onPlayOffline,
  onBrowseBatches,
}) => {
  const { saveTarget } = useLectureDownloads();
  const [activeView, setActiveView] = useState<DownloadsTab>('saved');
  const [mediaKind, setMediaKind] = useState<MediaKindFilter>('videos');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [batchMenuOpen, setBatchMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [showLinkGrabber, setShowLinkGrabber] = useState(false);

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
  const [sourceFilter, setSourceFilter] = useState<BranchSourceFilter>('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<HistoryStatusFilter>('all');
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportFeedbackId, setExportFeedbackId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  const batchRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (batchRef.current && !batchRef.current.contains(e.target as Node)) {
        setBatchMenuOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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
    setMoreMenuOpen(false);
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

  const uniqueSavedBatches = useMemo(() => {
    const set = new Set<string>();
    savedItems.forEach((item) => {
      const name = item.batchName?.trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [savedItems]);

  const filteredSavedItems = useMemo(() => {
    return savedItems.filter((item) => {
      if (mediaKind === 'documents' && item.format !== 'pdf') return false;
      if (mediaKind === 'videos' && item.format === 'pdf') return false;
      if (batchFilter !== 'all' && (item.batchName?.trim() || '') !== batchFilter) return false;
      return true;
    });
  }, [savedItems, mediaKind, batchFilter]);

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
      setMoreMenuOpen(false);
    }
  };

  const canClearCurrentView =
    (activeView === 'saved' && savedItems.length > 0) ||
    (activeView === 'history' && historyItems.length > 0) ||
    (activeView === 'deleted' && deletedHistoryItems.length > 0);

  const shareSupported = canShareMediaFiles();
  const storagePercent =
    storageEstimate && storageEstimate.quotaBytes > 0
      ? Math.min(100, Math.round((totalBytes / storageEstimate.quotaBytes) * 100))
      : 0;

  const selectedBatchLabel =
    batchFilter === 'all'
      ? 'Batch'
      : batchFilter.length > 14
        ? `${batchFilter.slice(0, 14)}…`
        : batchFilter;

  const headerTitle =
    activeView === 'history'
      ? 'Download History'
      : activeView === 'deleted'
        ? 'Deleted History'
        : 'My Downloads';

  const handleBackPress = () => {
    if (activeView !== 'saved') {
      switchView('saved');
      return;
    }
    if (onBack) {
      onBack();
      return;
    }
    onBrowseBatches();
  };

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
    <div className="max-w-2xl mx-auto space-y-5 pb-8">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleBackPress}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition -ml-1.5"
            aria-label="Back"
          >
            <ChevronLeft className="h-6 w-6 stroke-[2.2]" />
          </button>
          <h1 className="font-['Sora'] text-xl sm:text-[22px] font-extrabold text-slate-900 dark:text-white truncate">
            {headerTitle}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <XpBadge xp={xp} />

          {/* Overflow Menu */}
          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen((prev) => !prev);
                setConfirmClearAll(false);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition"
              aria-label="More download options"
              title="More options"
            >
              <MoreVertical className="h-5 w-5" />
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-40 w-72 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1a1a22] p-2 shadow-2xl space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setBulkModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition"
                >
                  <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Batch Bulk Grabber</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowLinkGrabber((prev) => !prev);
                    setMoreMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Link2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Direct Link Grabber</span>
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      showLinkGrabber
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {showLinkGrabber ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => switchView(activeView === 'history' ? 'saved' : 'history')}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <History className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    <span>{activeView === 'history' ? 'Back to My Downloads' : 'Download History'}</span>
                  </span>
                  <span className="rounded-md bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-300">
                    {historyItems.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => switchView(activeView === 'deleted' ? 'saved' : 'deleted')}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition"
                >
                  <span className="flex items-center gap-2.5">
                    <Trash2 className="h-4 w-4 text-rose-500" />
                    <span>{activeView === 'deleted' ? 'Back to My Downloads' : 'Deleted History'}</span>
                  </span>
                  <span className="rounded-md bg-rose-500/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-rose-600 dark:text-rose-400">
                    {deletedHistoryItems.length}
                  </span>
                </button>

                <div className="my-1 border-t border-slate-100 dark:border-white/10" />

                {/* Save Destination */}
                <div className="px-3 py-1.5 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Default Save Location
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1">
                    {SAVE_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setDownloadSaveTarget(m.id)}
                        className={`rounded-lg px-1.5 py-1 text-[10px] font-bold transition whitespace-nowrap ${
                          saveTarget === m.id
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {m.id === 'both' ? 'Both' : m.id === 'gallery' ? 'Gallery' : 'App'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Storage Meter */}
                <div className="px-3 py-1.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <HardDrive className="h-3.5 w-3.5 text-indigo-500" />
                      <span>{savedItems.length} saved</span>
                    </span>
                    <span className="font-mono tabular-nums">{formatBytes(totalBytes)}</span>
                  </div>
                  {storageEstimate && storageEstimate.quotaBytes > 0 && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${Math.max(storagePercent, savedItems.length > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  )}
                </div>

                {canClearCurrentView && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                    {confirmClearAll ? (
                      <div className="flex items-center gap-1.5 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => void handleConfirmClear()}
                          className="flex-1 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-500 transition"
                        >
                          Confirm Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(true)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>
                          {activeView === 'saved'
                            ? 'Clear Vault'
                            : activeView === 'deleted'
                              ? 'Clear Deleted History'
                              : 'Clear Download History'}
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter Bar for Saved View: Batch ▼ | Videos | Documents */}
      {activeView === 'saved' ? (
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative" ref={batchRef}>
            <button
              type="button"
              onClick={() => setBatchMenuOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition whitespace-nowrap ${
                batchFilter !== 'all'
                  ? 'border-indigo-400/60 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
              }`}
            >
              <span>{selectedBatchLabel}</span>
              <ChevronDown className="h-4 w-4 opacity-75" />
            </button>

            {batchMenuOpen && (
              <div className="absolute left-0 top-full mt-2 z-30 w-60 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1a1a22] p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setBatchFilter('all');
                    setBatchMenuOpen(false);
                  }}
                  className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                    batchFilter === 'all'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  All Batches
                </button>
                {uniqueSavedBatches.length === 0 ? (
                  <div className="px-3 py-2 text-[11px] text-slate-400">
                    No batches downloaded yet
                  </div>
                ) : (
                  uniqueSavedBatches.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setBatchFilter(name);
                        setBatchMenuOpen(false);
                      }}
                      className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold truncate transition ${
                        batchFilter === name
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                      title={name}
                    >
                      {name}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <span className="h-5 w-px bg-slate-200 dark:bg-white/15 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setMediaKind('videos')}
            className={`rounded-full px-5 py-2 text-[13px] font-semibold transition whitespace-nowrap ${
              mediaKind === 'videos'
                ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
                : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            Videos
          </button>

          <button
            type="button"
            onClick={() => setMediaKind('documents')}
            className={`rounded-full px-5 py-2 text-[13px] font-semibold transition whitespace-nowrap ${
              mediaKind === 'documents'
                ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
                : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            Documents
          </button>
        </div>
      ) : (
        /* Sub-view controls for Download History / Deleted History */
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => switchView('saved')}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Back to Saved</span>
            </button>

            {activeView === 'history' && (
              <div className="flex flex-wrap items-center gap-1.5">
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
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      historyStatusFilter === tab.id
                        ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950'
                        : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {((activeView === 'history' && historyItems.length > 0) ||
            (activeView === 'deleted' && deletedHistoryItems.length > 0)) && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search history..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] py-2 pl-10 pr-4 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* Optional Universal Direct Link Grabber (toggled from ⋮ menu) */}
      {showLinkGrabber && (
        <div className="space-y-2">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setShowLinkGrabber(false)}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
            >
              <X className="h-3.5 w-3.5" />
              <span>Hide Link Grabber</span>
            </button>
          </div>
          <DirectLinkGrabberCard defaultOpen />
        </div>
      )}

      {/* Live Multi-Worker Queue Deck (returns null when idle) */}
      <DownloadQueueDeck />

      {/* VIEW 1: SAVED OFFLINE VAULT */}
      {activeView === 'saved' ? (
        loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-500" />
          </div>
        ) : filteredSavedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <EmptyFolderIllustration />
            <h3 className="mt-3 font-['Sora'] text-lg font-extrabold text-slate-900 dark:text-white">
              No content found
            </h3>
            <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">
              {mediaKind === 'documents'
                ? 'Documents you download will appear here'
                : 'Videos you download will appear here'}
            </p>
            {batchFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setBatchFilter('all')}
                className="mt-4 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition"
              >
                Show all batches
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredSavedItems.map((item) => {
              const isAudio = item.format === 'm4a';
              const isPdf = item.format === 'pdf';
              const isExporting = exportingId === item.id;
              const justExported = exportFeedbackId === item.id;
              const branchLabel = getBranchLabel(item);
              const durLabel = formatDuration(item.durationSecs);

              return (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] p-4 shadow-[0_1px_4px_rgba(15,23,42,0.04)] space-y-3.5"
                >
                  <div className="flex items-start gap-3.5">
                    {/* Square Thumbnail / Icon Tile */}
                    <button
                      type="button"
                      onClick={() => void handleOpenSavedItem(item)}
                      className={`relative h-[78px] w-[78px] shrink-0 rounded-2xl overflow-hidden flex items-center justify-center transition hover:brightness-95 ${
                        isPdf
                          ? 'bg-sky-100 dark:bg-sky-900/35 text-sky-600 dark:text-sky-300'
                          : isAudio
                            ? 'bg-emerald-100 dark:bg-emerald-900/35 text-emerald-600 dark:text-emerald-300'
                            : 'bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300'
                      }`}
                    >
                      {item.thumbnail && !isAudio && !isPdf ? (
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : isPdf ? (
                        <FileText className="h-8 w-8" />
                      ) : isAudio ? (
                        <Headphones className="h-8 w-8" />
                      ) : (
                        <Film className="h-8 w-8" />
                      )}

                      {!isPdf && (
                        <span className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-[#16161e] bg-rose-500 text-white shadow-sm">
                          <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                        </span>
                      )}
                    </button>

                    <div className="min-w-0 flex-1 pt-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate">
                          {[branchLabel, item.batchName || item.subjectName]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {shareSupported && (
                            <button
                              type="button"
                              disabled={isExporting}
                              onClick={() => void handleSaveToGallery(item, true)}
                              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white transition"
                              title="Share file"
                              aria-label="Share file"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void deleteOfflineLecture(item.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-red-500/10 hover:text-red-500 transition"
                            title="Delete offline item"
                            aria-label="Delete offline item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3
                        onClick={() => void handleOpenSavedItem(item)}
                        className="mt-1 cursor-pointer font-['Sora'] text-[15px] font-bold leading-snug text-slate-900 dark:text-white line-clamp-2 hover:text-indigo-600 dark:hover:text-indigo-400 transition"
                      >
                        {item.title}
                      </h3>

                      <div className="mt-1.5 text-[12px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        {[
                          item.qualityLabel,
                          formatBytes(item.sizeBytes),
                          durLabel,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                  </div>

                  {/* Bottom 2-button row */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => void handleSaveToGallery(item, false)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition ${
                        justExported
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/8 dark:hover:bg-white/14 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {isExporting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : justExported ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Smartphone className="h-3.5 w-3.5" />
                      )}
                      <span>{justExported ? 'Saved!' : isPdf ? 'Save to Device' : 'Save to Gallery'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOpenSavedItem(item)}
                      className="flex items-center justify-center gap-2 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/8 dark:hover:bg-white/14 px-3 py-2.5 text-[13px] font-semibold text-slate-900 dark:text-white transition"
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900">
                        {isPdf ? (
                          <FileText className="h-2.5 w-2.5" />
                        ) : (
                          <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                        )}
                      </span>
                      <span>{isPdf ? 'Open PDF' : 'Play'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredHistoryItems.length === 0 ? (
        /* VIEW 2 & 3 EMPTY STATE */
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 mb-3">
            {activeView === 'deleted' ? (
              <Trash2 className="h-6 w-6 text-rose-500" />
            ) : (
              <Clock className="h-6 w-6" />
            )}
          </div>
          <h3 className="font-['Sora'] text-base font-extrabold text-slate-900 dark:text-white">
            {activeView === 'deleted'
              ? 'No deleted history'
              : 'No download history'}
          </h3>
          <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">
            {activeView === 'deleted'
              ? 'Deleted offline downloads will be listed here'
              : 'Your downloaded, failed and cancelled records appear here'}
          </p>
          {(searchQuery.trim() || historyStatusFilter !== 'all' || sourceFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setHistoryStatusFilter('all');
                setSourceFilter('all');
              }}
              className="mt-4 rounded-full bg-[#2B2B30] dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-slate-900"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        /* VIEW 2 & 3 LIST */
        <div className="space-y-3">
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
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] p-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-white/10 flex items-center justify-center">
                    {item.thumbnail && !isAudio && !isPdf ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : isPdf ? (
                      <FileText className="h-6 w-6 text-sky-500" />
                    ) : isAudio ? (
                      <Headphones className="h-6 w-6 text-emerald-500" />
                    ) : (
                      <Film className="h-6 w-6 text-indigo-500" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderStatusBadge(item)}
                      <span className="rounded-md bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                        {branchLabel} · {item.qualityLabel}
                      </span>
                      {item.sizeBytes > 0 && (
                        <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytes(item.sizeBytes)}
                        </span>
                      )}
                    </div>

                    <h3 className="font-['Sora'] text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                      {item.title}
                    </h3>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {[item.batchName, primaryDate].filter(Boolean).join(' · ')}
                    </div>

                    {item.error && item.status === 'failed' && (
                      <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400 line-clamp-1">
                        {item.error}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:shrink-0 self-end sm:self-center">
                  {savedOfflineMeta && (
                    <button
                      type="button"
                      onClick={() => void handleOpenSavedItem(savedOfflineMeta)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white transition"
                    >
                      {isPdf ? (
                        <FileText className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                      <span>{isPdf ? 'Open' : 'Play'}</span>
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
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white transition"
                      title="Re-download"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => deleteDownloadHistoryEntry(item.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-red-500/10 hover:text-red-500 transition"
                    title="Delete from history"
                    aria-label="Delete from history"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
