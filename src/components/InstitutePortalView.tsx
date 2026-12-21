import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Film,
  Folder,
  GraduationCap,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import { INSTITUTE_PORTALS } from '../data/institutePortals';
import { openPdfViewer } from '../services/batchService';
import { fastInstituteFetchJson, setFastCached } from '../services/instituteFastCache';
import { instituteFetch } from '../services/instituteLockService';
import { openLectureDownloadModal } from '../services/lectureDownloadManager';
import { ActiveLectureInput } from './VideoPlayerView';
import { SelectionWayView } from './SelectionWayView';
import { MissionJeetPortal } from './MissionJeetPortal';
import { UnacademyPortal } from './UnacademyPortal';
import { SelectionWayPortal } from './SelectionWayPortal';
import { RwaPortal } from './RwaPortal';
import { SachinAcademyPortal } from './SachinAcademyPortal';

interface InstituteBatchItem {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
  videoCount?: number;
  pdfCount?: number;
}

interface InstituteContentItem {
  id: string;
  entityId: string;
  title: string;
  kind: 'folder' | 'video' | 'pdf' | 'test';
  thumbnail: string;
  durationSeconds?: number;
  createdAt?: number;
  directUrl?: string;
  counts?: {
    folders: number;
    videos: number;
    pdfs: number;
    tests: number;
  };
}

interface InstitutePortalViewProps {
  instituteId: string;
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

type ContentKindFilter = 'all' | 'folder' | 'video' | 'pdf';

const RWA_TOKEN_KEY = 'sc_rwa_token_v1';
const clientBatchesCache = new Map<
  string,
  { batches: InstituteBatchItem[]; upstreamMaintenance?: boolean; statusMessage?: string }
>();
const clientFolderCache = new Map<
  string,
  { items: InstituteContentItem[]; hasMore: boolean; resolvedFolderId?: string }
>();

function formatDurationLabel(sec?: number): string {
  if (!sec || sec <= 0) return 'HD Video';
  const mins = Math.round(sec / 60);
  if (mins < 1) return `${sec}s`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${mins} min`;
}

function formatDateLabel(ts?: number): string {
  if (!ts) return '';
  const ms = ts < 1e12 ? ts * 1000 : ts;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function loadStoredRwaToken(): string {
  try {
    return localStorage.getItem(RWA_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

async function safeReadInstituteJson(res: Response): Promise<any> {
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    throw new Error('Upstream server returned HTML instead of JSON. Please tap Retry.');
  }
}

const GenericInstitutePortalView: React.FC<InstitutePortalViewProps> = ({
  instituteId,
  onPlayLecture,
}) => {
  const portalMeta = useMemo(
    () =>
      INSTITUTE_PORTALS.find((p) => p.id === instituteId) || {
        id: instituteId,
        name: instituteId,
        shortName: instituteId,
        category: 'Study Portal',
        tagline: 'Explore batches, lectures and notes directly inside Study Cloud',
        url: '',
        logoUrl: '',
      },
    [instituteId]
  );

  // Selection Way embeds both Batches check & Selection Way AI
  const [selectionSubTab, setSelectionSubTab] = useState<'batches' | 'ai'>('batches');

  // Catalog state
  const [batches, setBatches] = useState<InstituteBatchItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [maintenanceMsg, setMaintenanceMsg] = useState<string | null>(null);
  const [batchSearch, setBatchSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Course / Folder Explorer state
  const [activeCourse, setActiveCourse] = useState<InstituteBatchItem | null>(null);
  const [contentTabId, setContentTabId] = useState('0');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; title: string }>>([]);
  const [items, setItems] = useState<InstituteContentItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [requiresRwaAuth, setRequiresRwaAuth] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [kindFilter, setKindFilter] = useState<ContentKindFilter>('all');
  const [contentSearch, setContentSearch] = useState('');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Optional RWA Mobile OTP login state
  const [rwaToken, setRwaToken] = useState<string>(() => loadStoredRwaToken());
  const [rwaPhone, setRwaPhone] = useState('');
  const [rwaOtp, setRwaOtp] = useState('');
  const [rwaOtpSent, setRwaOtpSent] = useState(false);
  const [rwaAuthBusy, setRwaAuthBusy] = useState(false);
  const [rwaAuthError, setRwaAuthError] = useState<string | null>(null);

  const loadBatches = async (force = false) => {
    const cached = !force ? clientBatchesCache.get(instituteId) : undefined;
    if (cached) {
      setBatches(cached.batches);
      setMaintenanceMsg(cached.upstreamMaintenance ? cached.statusMessage || null : null);
      setLoadingBatches(false);
      setBatchesError(null);
      return;
    }

    setLoadingBatches(true);
    setBatchesError(null);
    setMaintenanceMsg(null);
    try {
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/${encodeURIComponent(instituteId)}/batches${
          force ? '?refresh=1' : ''
        }`,
        {
          cacheKey: `inst:batches:${instituteId}`,
          force,
          label: portalMeta.name,
          onBackgroundUpdate: (fresh) => {
            if (Array.isArray(fresh?.batches)) {
              clientBatchesCache.set(instituteId, {
                batches: fresh.batches,
                upstreamMaintenance: Boolean(fresh.upstreamMaintenance),
                statusMessage: fresh.statusMessage || undefined,
              });
              setBatches(fresh.batches);
            }
          },
        }
      );
      const next: InstituteBatchItem[] = Array.isArray(data.batches) ? data.batches : [];
      const payload = {
        batches: next,
        upstreamMaintenance: Boolean(data.upstreamMaintenance),
        statusMessage: data.statusMessage || undefined,
      };
      clientBatchesCache.set(instituteId, payload);
      setBatches(next);
      setMaintenanceMsg(data.upstreamMaintenance ? data.statusMessage || null : null);
    } catch (err: any) {
      setBatchesError(err?.message || `Failed to load ${portalMeta.name} batches.`);
    } finally {
      setLoadingBatches(false);
    }
  };

  // Reset view cleanly when switching between institutes
  useEffect(() => {
    setActiveCourse(null);
    setFolderStack([]);
    setItems([]);
    setBatchSearch('');
    setSelectedCategory('All');
    setContentError(null);
    setActionMsg(null);
    setRequiresRwaAuth(false);
    setSelectionSubTab('batches');
    void loadBatches(false);
  }, [instituteId]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of batches) {
      const cat = b.category || 'All Batches';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 7);
    return ['All', ...sorted];
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return batches.filter((b) => {
      if (selectedCategory !== 'All' && b.category !== selectedCategory) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [batches, batchSearch, selectedCategory]);

  const loadFolderItems = async (
    courseId: string,
    tabId: string,
    folderId: string,
    targetPage = 1,
    append = false,
    force = false
  ) => {
    const cacheKey = `${instituteId}:${courseId}:${tabId}:${folderId}`;
    const cached =
      !append && !force && targetPage === 1 ? clientFolderCache.get(cacheKey) : undefined;
    if (cached) {
      setItems(cached.items);
      setPage(1);
      setHasMore(cached.hasMore);
      setLoadingContent(false);
      setContentError(null);
      return;
    }

    if (append) setLoadingMore(true);
    else setLoadingContent(true);
    setContentError(null);
    setRequiresRwaAuth(false);
    setActionMsg(null);

    try {
      const headers: Record<string, string> = {};
      if (instituteId === 'rwa' && rwaToken) {
        headers['x-rwa-token'] = rwaToken;
      }
      const url = `/api/platform/institute/${encodeURIComponent(instituteId)}/course/${encodeURIComponent(
        courseId
      )}/content?tabId=${encodeURIComponent(tabId)}&folderId=${encodeURIComponent(
        folderId
      )}&page=${targetPage}${force ? '&refresh=1' : ''}`;
      const data = await fastInstituteFetchJson<any>(url, {
        cacheKey: `inst:cnt:${cacheKey}:p${targetPage}`,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
        force: force || Boolean(rwaToken),
        persist: targetPage === 1 && !append && !rwaToken,
        label: portalMeta.shortName,
      });

      const nextItems: InstituteContentItem[] = Array.isArray(data.items) ? data.items : [];
      if (targetPage === 1 && !append && nextItems.length > 0) {
        clientFolderCache.set(cacheKey, {
          items: nextItems,
          hasMore: Boolean(data.hasMore),
          resolvedFolderId: data.folderId,
        });
      }
      setItems((prev) => (append ? [...prev, ...nextItems] : nextItems));
      setPage(targetPage);
      setHasMore(Boolean(data.hasMore));
    } catch (err: any) {
      if (err?.requiresAuth) setRequiresRwaAuth(true);
      setContentError(err?.message || 'Could not load folder items.');
    } finally {
      setLoadingContent(false);
      setLoadingMore(false);
    }
  };

  const openCourse = async (batch: InstituteBatchItem) => {
    setActiveCourse(batch);
    setFolderStack([{ id: '0', title: batch.title }]);
    setKindFilter('all');
    setContentSearch('');
    setContentError(null);
    setRequiresRwaAuth(false);
    setActionMsg(null);
    setItems([]);
    setLoadingContent(true);

    try {
      const ovHeaders: Record<string, string> = {};
      if (instituteId === 'rwa' && rwaToken) {
        ovHeaders['x-rwa-token'] = rwaToken;
      }
      const ovData = await fastInstituteFetchJson<any>(
        `/api/platform/institute/${encodeURIComponent(instituteId)}/course/${encodeURIComponent(
          batch.id
        )}/overview?includeRoot=1`,
        {
          cacheKey: `inst:ov:${instituteId}:${batch.id}`,
          headers: Object.keys(ovHeaders).length > 0 ? ovHeaders : undefined,
          force: Boolean(rwaToken),
          persist: !rwaToken,
          label: portalMeta.shortName,
        }
      );
      const tabId = String(ovData.contentTabId || instituteId);
      const rootFolderId = String(ovData.rootFolderId || '0');
      setContentTabId(tabId);
      setFolderStack([{ id: rootFolderId, title: batch.title }]);

      if (ovData.rootContent?.success && Array.isArray(ovData.rootContent.items)) {
        const rootItems: InstituteContentItem[] = ovData.rootContent.items;
        const rootCacheKey = `${instituteId}:${batch.id}:${tabId}:${rootFolderId}`;
        if (rootItems.length > 0) {
          clientFolderCache.set(rootCacheKey, {
            items: rootItems,
            hasMore: Boolean(ovData.rootContent.hasMore),
            resolvedFolderId: ovData.rootContent.folderId,
          });
          setFastCached(`inst:cnt:${rootCacheKey}:p1`, ovData.rootContent, true);
        }
        setItems(rootItems);
        setPage(1);
        setHasMore(Boolean(ovData.rootContent.hasMore));
        setLoadingContent(false);
        return;
      }

      await loadFolderItems(batch.id, tabId, rootFolderId, 1, false);
    } catch (err: any) {
      setContentError(err?.message || 'Could not open this batch.');
      setLoadingContent(false);
    }
  };

  const openSubFolder = (folder: InstituteContentItem) => {
    if (!activeCourse) return;
    setKindFilter('all');
    setContentSearch('');
    setFolderStack((prev) => [...prev, { id: folder.entityId, title: folder.title }]);
    void loadFolderItems(activeCourse.id, contentTabId, folder.entityId, 1, false);
  };

  const navigateBreadcrumb = (index: number) => {
    if (!activeCourse) return;
    const nextStack = folderStack.slice(0, index + 1);
    const target = nextStack[nextStack.length - 1];
    if (!target) return;
    setKindFilter('all');
    setContentSearch('');
    setFolderStack(nextStack);
    void loadFolderItems(activeCourse.id, contentTabId, target.id, 1, false);
  };

  const handleOpenMediaItem = async (item: InstituteContentItem) => {
    if (!activeCourse) return;
    if (item.kind === 'folder') {
      openSubFolder(item);
      return;
    }
    if (item.kind === 'test') {
      setActionMsg(
        `${portalMeta.shortName} quiz tests are view-only right now. Use Study Cloud Daily DPP or AI Mentor for interactive quizzes.`
      );
      return;
    }

    // If PDF already has direct clean URL
    if (item.kind === 'pdf' && item.directUrl) {
      openPdfViewer(item.directUrl, item.title, instituteId);
      return;
    }

    setResolvingId(item.entityId);
    setActionMsg(null);
    try {
      const res = await instituteFetch(
        `/api/platform/institute/${encodeURIComponent(instituteId)}/resolve?courseId=${encodeURIComponent(
          activeCourse.id
        )}&contentId=${encodeURIComponent(item.entityId)}${
          item.kind === 'pdf' ? '&kind=pdf' : ''
        }`
      );
      const data = await safeReadInstituteJson(res);
      if (!res.ok || !data?.success || !data?.fileUrl) {
        throw new Error(data?.message || `Media link unavailable for this ${portalMeta.shortName} item.`);
      }

      if (data.isPdf) {
        openPdfViewer(data.fileUrl, data.title || item.title, instituteId);
        return;
      }

      const currentFolder = folderStack[folderStack.length - 1];
      onPlayLecture({
        batchId: `inst_${instituteId}_${activeCourse.id}`,
        batchName: activeCourse.title,
        subjectId: folderStack[1]?.id || instituteId,
        subjectName: folderStack[1]?.title || portalMeta.shortName,
        topicId: currentFolder?.id || '0',
        topicName: currentFolder?.title || activeCourse.title,
        videoId: item.entityId,
        title: data.title || item.title,
        videoImg: data.thumbnail || item.thumbnail || activeCourse.thumbnail,
        videoType: 'institute',
        playType: 'Lecture',
        rawVideoUrl: data.fileUrl,
      });
    } catch (err: any) {
      setActionMsg(err?.message || `Unable to open this ${portalMeta.shortName} lecture or PDF.`);
    } finally {
      setResolvingId(null);
    }
  };

  const handleDownloadLecture = (e: React.MouseEvent, item: InstituteContentItem) => {
    e.stopPropagation();
    if (!activeCourse) return;
    const currentFolder = folderStack[folderStack.length - 1];
    void openLectureDownloadModal({
      batchId: `inst_${instituteId}_${activeCourse.id}`,
      batchName: activeCourse.title,
      subjectId: folderStack[1]?.id || instituteId,
      subjectName: folderStack[1]?.title || portalMeta.shortName,
      topicId: currentFolder?.id || '0',
      videoId: item.entityId,
      title: item.title,
      videoImg: item.thumbnail || activeCourse.thumbnail,
      videoType: 'institute',
      playType: 'Lecture',
      rawVideoUrl: item.directUrl,
      isPdf: item.kind === 'pdf',
      branch: 'institute',
      instituteName: portalMeta.shortName,
      ref: instituteId,
    });
  };

  const handleRwaAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRwaAuthBusy(true);
    setRwaAuthError(null);
    try {
      const res = await instituteFetch('/api/platform/institute/rwa/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: rwaOtpSent ? 'verify_otp' : 'send_otp',
          phone: rwaPhone,
          otp: rwaOtp,
        }),
      });
      const data = await safeReadInstituteJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'RWA verification failed.');
      }
      if (!rwaOtpSent) {
        setRwaOtpSent(true);
      } else if (data.token) {
        try {
          localStorage.setItem(RWA_TOKEN_KEY, data.token);
        } catch {
          // ignore
        }
        setRwaToken(data.token);
        setRequiresRwaAuth(false);
        if (activeCourse) {
          const cur = folderStack[folderStack.length - 1];
          void loadFolderItems(activeCourse.id, contentTabId, cur?.id || '0', 1, false, true);
        }
      }
    } catch (err: any) {
      setRwaAuthError(err?.message || 'RWA request failed.');
    } finally {
      setRwaAuthBusy(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (q && !item.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, kindFilter, contentSearch]);

  const portalHeaderBand = (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-100 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] px-4 py-3.5 shadow-[0_1px_5px_rgba(15,23,42,0.04)]">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-[#D1F5E3] dark:bg-emerald-950/60 p-1.5 flex items-center justify-center">
          {portalMeta.logoUrl ? (
            <img
              src={portalMeta.logoUrl}
              alt={portalMeta.name}
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-xl bg-white/85 object-contain p-0.5"
            />
          ) : (
            <GraduationCap className="h-5 w-5 text-emerald-700 dark:text-emerald-300" />
          )}
        </div>
        <div className="min-w-0">
          <div className="inline-flex items-center rounded-md bg-[#E0F2FE] dark:bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0284C7] dark:text-sky-300 truncate max-w-full">
            {portalMeta.category}
          </div>
          <h1 className="mt-0.5 font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
            {portalMeta.name}
          </h1>
        </div>
      </div>

      {instituteId === 'selection-way' ? (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setSelectionSubTab('batches')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              selectionSubTab === 'batches'
                ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
                : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            <span>Batches &amp; Lectures</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectionSubTab('ai')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              selectionSubTab === 'ai'
                ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
                : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Selection Way AI</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            if (activeCourse) {
              const cur = folderStack[folderStack.length - 1];
              void loadFolderItems(activeCourse.id, contentTabId, cur?.id || '0', 1, false, true);
            } else {
              void loadBatches(true);
            }
          }}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] hover:bg-slate-50 dark:hover:bg-white/10 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 transition whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
          <span>Sync Latest</span>
        </button>
      )}
    </div>
  );

  // Selection Way AI embedded tab
  if (instituteId === 'selection-way' && selectionSubTab === 'ai') {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        {portalHeaderBand}
        <SelectionWayView />
      </div>
    );
  }

  // INSIDE A BATCH: FOLDER & LECTURE EXPLORER
  if (activeCourse) {
    const currentFolder = folderStack[folderStack.length - 1];

    return (
      <div className="mx-auto max-w-7xl space-y-4">
        {portalHeaderBand}

        {/* Top Course & Breadcrumb Header */}
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (folderStack.length > 1) {
                    navigateBreadcrumb(folderStack.length - 2);
                  } else {
                    setActiveCourse(null);
                    setFolderStack([]);
                    setItems([]);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] transition whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{folderStack.length > 1 ? 'Back' : 'All Batches'}</span>
              </button>

              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--primary-color)] truncate">
                  {portalMeta.name} · {activeCourse.category}
                </div>
                <h2 className="text-base sm:text-xl font-extrabold text-[var(--text-primary)] truncate">
                  {currentFolder?.title || activeCourse.title}
                </h2>
              </div>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-tertiary)]" />
              <input
                type="text"
                value={contentSearch}
                onChange={(e) => setContentSearch(e.target.value)}
                placeholder="Search chapter, lecture or PDF..."
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>
          </div>

          {/* Breadcrumb Trail */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setActiveCourse(null);
                setFolderStack([]);
                setItems([]);
              }}
              className="shrink-0 font-bold text-[var(--text-secondary)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
            >
              {portalMeta.shortName} Batches
            </button>
            {folderStack.map((crumb, idx) => {
              const isLast = idx === folderStack.length - 1;
              return (
                <React.Fragment key={`${crumb.id}_${idx}`}>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => navigateBreadcrumb(idx)}
                    className={`shrink-0 max-w-[200px] truncate transition whitespace-nowrap ${
                      isLast
                        ? 'font-extrabold text-[var(--primary-color)]'
                        : 'font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {crumb.title}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          {/* Kind Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All Items' },
                { id: 'folder', label: 'Folders' },
                { id: 'video', label: 'Lectures' },
                { id: 'pdf', label: 'PDF Notes' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold transition whitespace-nowrap ${
                  kindFilter === f.id
                    ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
                    : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                }`}
              >
                {f.label}
              </button>
            ))}
            <span className="ml-auto shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredItems.length} items
            </span>
          </div>
        </div>

        {actionMsg && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-500">
            <span>{actionMsg}</span>
            <button
              type="button"
              onClick={() => setActionMsg(null)}
              className="shrink-0 font-extrabold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Content Body */}
        {loadingContent ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-16 gap-3 text-xs sm:text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
            <span>Loading {portalMeta.shortName} lectures &amp; notes...</span>
          </div>
        ) : contentError ? (
          <div className="rounded-2xl border border-amber-500/30 bg-[var(--card-bg)] p-6 text-center space-y-4">
            <AlertCircle className="h-8 w-8 mx-auto text-amber-500" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[var(--text-primary)]">{contentError}</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Retry below or check another batch in {portalMeta.name}.
              </p>
            </div>

            {instituteId === 'rwa' && requiresRwaAuth && (
              <form
                onSubmit={handleRwaAuthSubmit}
                className="mx-auto max-w-sm rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-4 text-left space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--primary-color)]">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Optional: Connect RWA Account via OTP</span>
                </div>
                <input
                  type="tel"
                  value={rwaPhone}
                  onChange={(e) => setRwaPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                />
                {rwaOtpSent && (
                  <input
                    type="text"
                    value={rwaOtp}
                    onChange={(e) => setRwaOtp(e.target.value)}
                    placeholder="Enter OTP"
                    className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                  />
                )}
                {rwaAuthError && <p className="text-[11px] font-semibold text-red-500">{rwaAuthError}</p>}
                <button
                  type="submit"
                  disabled={rwaAuthBusy}
                  className="w-full rounded-lg bg-[var(--primary-color)] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-60"
                >
                  {rwaAuthBusy ? 'Please wait...' : rwaOtpSent ? 'Verify & Load RWA' : 'Send RWA OTP'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() =>
                void loadFolderItems(
                  activeCourse.id,
                  contentTabId,
                  currentFolder?.id || '0',
                  1,
                  false,
                  true
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-2">
            <Folder className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
            <p className="text-sm font-bold text-[var(--text-primary)]">No items in this folder</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Clear your filter or open another folder in this batch.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const isResolving = resolvingId === item.entityId;
                const isFolder = item.kind === 'folder';
                const isVideo = item.kind === 'video';
                const isPdf = item.kind === 'pdf';
                const isTest = item.kind === 'test';

                const metaParts: string[] = [];
                if (isFolder && item.counts) {
                  if (item.counts.folders > 0) metaParts.push(`${item.counts.folders} folders`);
                  if (item.counts.videos > 0) metaParts.push(`${item.counts.videos} lectures`);
                  if (item.counts.pdfs > 0) metaParts.push(`${item.counts.pdfs} PDFs`);
                }
                if (isVideo) {
                  metaParts.push(formatDurationLabel(item.durationSeconds));
                } else if (isPdf) {
                  metaParts.push('PDF Notes');
                } else if (isTest) {
                  metaParts.push('Practice Quiz');
                }
                const dateStr = formatDateLabel(item.createdAt);
                if (dateStr) metaParts.push(dateStr);

                const badgeLabel = isFolder
                  ? 'FOLDER'
                  : isVideo
                    ? 'VIDEO'
                    : isPdf
                      ? 'PDF'
                      : 'QUIZ';
                const badgeClass = isFolder
                  ? 'bg-[#FEF3C7] text-[#B45309] dark:bg-amber-500/20 dark:text-amber-300'
                  : isVideo
                    ? 'bg-[#E0F2FE] text-[#0284C7] dark:bg-sky-500/20 dark:text-sky-300'
                    : isPdf
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-[#EDE9FE] text-[#6D28D9] dark:bg-violet-500/20 dark:text-violet-300';

                return (
                  <div
                    key={item.id}
                    onClick={() => void handleOpenMediaItem(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void handleOpenMediaItem(item);
                      }
                    }}
                    className="group flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] p-4 text-left shadow-[0_1px_5px_rgba(15,23,42,0.04)] hover:border-slate-300 dark:hover:border-white/25 transition cursor-pointer"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="relative h-[74px] w-[74px] shrink-0">
                        <div
                          className={`flex h-full w-full items-center justify-center rounded-2xl overflow-hidden ${
                            isFolder
                              ? 'bg-[#FDE6BC] dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                              : isVideo
                              ? 'bg-[#D1F5E3] dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : isPdf
                              ? 'bg-[#E0F2FE] dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                              : 'bg-[#EDE9FE] dark:bg-violet-950/55 text-violet-700 dark:text-violet-300'
                          }`}
                        >
                          {item.thumbnail && isVideo ? (
                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover object-top"
                            />
                          ) : isFolder ? (
                            <Folder className="h-7 w-7" />
                          ) : isVideo ? (
                            <Film className="h-7 w-7" />
                          ) : isPdf ? (
                            <FileText className="h-7 w-7" />
                          ) : (
                            <ClipboardCheck className="h-7 w-7" />
                          )}
                        </div>
                        {isVideo && (
                          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-[#16161e] bg-rose-500 text-white shadow-sm">
                            <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            {isFolder ? 'Chapter' : isVideo ? 'Lecture' : isPdf ? 'Notes' : 'Practice'} · {portalMeta.shortName}
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeClass}`}
                          >
                            {badgeLabel}
                          </span>
                        </div>
                        <h3 className="font-['Sora'] text-[14px] sm:text-[15px] font-bold leading-snug text-slate-900 dark:text-white line-clamp-2">
                          {item.title}
                        </h3>
                        {metaParts.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                            {isVideo && <Clock className="h-3 w-3 shrink-0" />}
                            <span>{metaParts.join(' · ')}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className={`grid gap-2 ${isVideo ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {isVideo && (
                        <button
                          type="button"
                          onClick={(e) => handleDownloadLecture(e, item)}
                          title="Download Lecture (MP4/Audio)"
                          aria-label={`Download ${item.title}`}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/8 dark:hover:bg-white/14 px-3 py-2 text-[12px] font-semibold text-slate-800 dark:text-slate-100 transition"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </button>
                      )}

                      <div className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100/90 group-hover:bg-[#2B2B30] group-hover:text-white dark:bg-white/8 dark:group-hover:bg-white dark:group-hover:text-slate-950 px-3 py-2 text-[12px] font-semibold text-slate-900 dark:text-white transition whitespace-nowrap">
                        {isResolving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : isFolder ? (
                          <span className="inline-flex items-center gap-1">
                            <span>Open Folder</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        ) : isVideo ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Play className="h-3 w-3 fill-current" />
                            <span>Watch</span>
                          </span>
                        ) : isPdf ? (
                          <span>Open PDF</span>
                        ) : (
                          <span>Info</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    void loadFolderItems(
                      activeCourse.id,
                      contentTabId,
                      currentFolder?.id || '0',
                      page + 1,
                      true
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition disabled:opacity-60 whitespace-nowrap"
                >
                  {loadingMore ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                  )}
                  <span>{loadingMore ? 'Loading...' : 'Load More Items'}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // BATCHES CATALOG VIEW
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {portalHeaderBand}

      {/* Search & Count Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[var(--card-shadow)]">
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          <span className="font-mono font-bold text-[var(--primary-color)] tabular-nums">
            {batches.length}
          </span>{' '}
          batches synced — watch lectures &amp; open notes directly inside Study Cloud.
        </p>

        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
          <input
            type="text"
            value={batchSearch}
            onChange={(e) => setBatchSearch(e.target.value)}
            placeholder={`Search ${portalMeta.shortName} batches...`}
            className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Strip */}
      {categories.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
                    : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                }`}
              >
                {cat}
              </button>
            );
          })}
          <span className="ml-auto shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredBatches.length} batches
          </span>
        </div>
      )}

      {/* Batch Grid */}
      {loadingBatches ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-16 gap-3 text-xs sm:text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
          <span>Loading {portalMeta.name} batches...</span>
        </div>
      ) : batchesError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
          <p className="text-xs sm:text-sm font-semibold text-red-500">{batchesError}</p>
          <button
            type="button"
            onClick={() => void loadBatches(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : maintenanceMsg && filteredBatches.length === 0 ? (
        <div className="rounded-2xl border border-amber-500/30 bg-[var(--card-bg)] p-8 text-center space-y-4">
          <AlertCircle className="h-9 w-9 mx-auto text-amber-500" />
          <div className="space-y-1.5">
            <h3 className="text-base font-extrabold text-[var(--text-primary)]">
              {portalMeta.name} — Upstream Sync Status
            </h3>
            <p className="mx-auto max-w-lg text-xs sm:text-sm text-[var(--text-secondary)]">
              {maintenanceMsg}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadBatches(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[var(--primary-color)]" />
              <span>Check Again</span>
            </button>
            {instituteId === 'selection-way' && (
              <button
                type="button"
                onClick={() => setSelectionSubTab('ai')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-extrabold text-white shadow-sm whitespace-nowrap"
              >
                <Bot className="h-3.5 w-3.5" />
                <span>Open Selection Way AI</span>
              </button>
            )}
          </div>
        </div>
      ) : filteredBatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-2">
          <GraduationCap className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
          <p className="text-sm font-bold text-[var(--text-primary)]">No matching batches found</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Try another keyword or switch category filter above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredBatches.map((batch) => {
            const imgBroken = !batch.thumbnail || brokenImages[batch.id];
            const metaParts = [batch.category];
            if (batch.videoCount && batch.videoCount > 0) {
              metaParts.push(`${batch.videoCount} lectures`);
            }
            if (batch.pdfCount && batch.pdfCount > 0) {
              metaParts.push(`${batch.pdfCount} PDFs`);
            }

            return (
              <div
                key={batch.id}
                onClick={() => void openCourse(batch)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void openCourse(batch);
                  }
                }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-100 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] shadow-[0_1px_5px_rgba(15,23,42,0.04)] hover:border-slate-300 dark:hover:border-white/25 transition cursor-pointer"
              >
                <div className="aspect-video w-full overflow-hidden bg-[#D1F5E3] dark:bg-emerald-950/50">
                  {!imgBroken ? (
                    <img
                      src={batch.thumbnail}
                      alt={batch.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [batch.id]: true }))
                      }
                      className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-[#D1F5E3] dark:bg-emerald-950/50 px-4 text-center">
                      <GraduationCap className="h-8 w-8 text-emerald-700 dark:text-emerald-300 mb-1.5" />
                      <span className="text-xs font-bold text-slate-800 dark:text-white line-clamp-2">
                        {batch.title}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex shrink-0 items-center rounded-md bg-[#E0F2FE] dark:bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0284C7] dark:text-sky-300 truncate max-w-[160px]">
                        {batch.category || portalMeta.shortName}
                      </span>
                      {(batch.videoCount || batch.pdfCount) ? (
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {metaParts.slice(1).join(' · ')}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="font-['Sora'] text-[14px] sm:text-[15px] font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      {batch.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void openCourse(batch);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100/90 group-hover:bg-[#2B2B30] group-hover:text-white dark:bg-white/8 dark:group-hover:bg-white dark:group-hover:text-slate-950 px-4 py-2.5 text-[13px] font-semibold text-slate-900 dark:text-white transition whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Open Batch</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const InstitutePortalView: React.FC<InstitutePortalViewProps> = ({
  instituteId,
  onPlayLecture,
}) => {
  if (
    instituteId === 'unacademy' ||
    instituteId === 'unacademy-offline' ||
    instituteId === 'unacademy-online'
  ) {
    return <UnacademyPortal key="unacademy" onPlayLecture={onPlayLecture} />;
  }
  if (instituteId === 'selection-way') {
    return <SelectionWayPortal key="selection-way" onPlayLecture={onPlayLecture} />;
  }
  if (instituteId === 'rwa') {
    return <RwaPortal key="rwa" onPlayLecture={onPlayLecture} />;
  }
  if (instituteId === 'sachin-academy') {
    return <SachinAcademyPortal key="sachin-academy" onPlayLecture={onPlayLecture} />;
  }
  if (instituteId === 'mission-jeet') {
    return <MissionJeetPortal key="mission-jeet" onPlayLecture={onPlayLecture} />;
  }
  return (
    <GenericInstitutePortalView
      key={instituteId}
      instituteId={instituteId}
      onPlayLecture={onPlayLecture}
    />
  );
};
