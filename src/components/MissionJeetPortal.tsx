import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Folder,
  FolderDown,
  Home,
  Loader2,
  Menu,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { openPdfViewer } from '../services/batchService';
import { fastInstituteFetchJson, setFastCached } from '../services/instituteFastCache';
import { instituteFetch } from '../services/instituteLockService';
import { openLectureDownloadModal } from '../services/lectureDownloadManager';
import { ActiveLectureInput } from './VideoPlayerView';
import { StudyAiPanel } from './StudyAiPanel';

export interface MissionJeetBatchItem {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
  validity?: string;
  price?: number;
  mrp?: number;
  discountPercent?: number;
}

interface MissionJeetContentItem {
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

interface MissionJeetOverviewMeta {
  contentTabId: string;
  freeContentTabId?: string;
  description?: string;
  validity?: string;
  price?: number;
  mrp?: number;
}

interface MjHistoryEntry {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
  accessedAt: number;
}

interface MissionJeetPortalProps {
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

type MjBottomTab = 'home' | 'my-courses' | 'ai' | 'free-preview';
type MjCourseTab = 'overview' | 'content' | 'free-content';

const MJ_HISTORY_KEY = 'studycloud_mj_history_v1';

let mjBatchesCache: MissionJeetBatchItem[] | null = null;
const mjOverviewCache = new Map<string, MissionJeetOverviewMeta>();
const mjFolderCache = new Map<string, { items: MissionJeetContentItem[]; hasMore: boolean }>();

function formatMjTimestamp(ts?: number, durationSec?: number): string {
  if (ts) {
    const ms = ts < 1e12 ? ts * 1000 : ts;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) {
      const datePart = d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      const timePart = d
        .toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
        .toLowerCase();
      return `${datePart}, ${timePart}`;
    }
  }
  if (durationSec && durationSec > 0) {
    const mins = Math.round(durationSec / 60);
    return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min`;
  }
  return 'Available Now';
}

function loadMjHistory(): MjHistoryEntry[] {
  try {
    const raw = localStorage.getItem(MJ_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recordMjHistory(batch: MissionJeetBatchItem): MjHistoryEntry[] {
  const existing = loadMjHistory().filter((item) => item.id !== batch.id);
  const updated: MjHistoryEntry[] = [
    {
      id: batch.id,
      title: batch.title,
      thumbnail: batch.thumbnail,
      category: batch.category,
      accessedAt: Date.now(),
    },
    ...existing,
  ].slice(0, 24);
  try {
    localStorage.setItem(MJ_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export const MissionJeetPortal: React.FC<MissionJeetPortalProps> = ({ onPlayLecture }) => {
  const [bottomTab, setBottomTab] = useState<MjBottomTab>('home');
  const [batches, setBatches] = useState<MissionJeetBatchItem[]>(() => mjBatchesCache || []);
  const [loadingBatches, setLoadingBatches] = useState(!mjBatchesCache);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [batchSearch, setBatchSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [showAllCourses, setShowAllCourses] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [showQuickDrawer, setShowQuickDrawer] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [historyEntries, setHistoryEntries] = useState<MjHistoryEntry[]>(() => loadMjHistory());

  // Inside Course State
  const [activeCourse, setActiveCourse] = useState<MissionJeetBatchItem | null>(null);
  const [courseTab, setCourseTab] = useState<MjCourseTab>('overview');
  const [overviewMeta, setOverviewMeta] = useState<MissionJeetOverviewMeta | null>(null);
  const [contentTabId, setContentTabId] = useState('0');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; title: string }>>([]);
  const [items, setItems] = useState<MissionJeetContentItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [contentSearch, setContentSearch] = useState('');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadBatches = async (force = false) => {
    if (!force && mjBatchesCache) {
      setBatches(mjBatchesCache);
      setLoadingBatches(false);
      return;
    }
    setLoadingBatches(true);
    setBatchesError(null);
    try {
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/mission-jeet/batches${force ? '?refresh=1' : ''}`,
        {
          cacheKey: 'mj:batches:v1',
          force,
          label: 'Mission JEET',
          onBackgroundUpdate: (fresh) => {
            if (Array.isArray(fresh?.batches)) {
              mjBatchesCache = fresh.batches;
              setBatches(fresh.batches);
            }
          },
        }
      );
      const next: MissionJeetBatchItem[] = Array.isArray(data.batches) ? data.batches : [];
      mjBatchesCache = next;
      setBatches(next);
    } catch (err: any) {
      setBatchesError(err?.message || 'Failed to sync Mission JEET courses.');
    } finally {
      setLoadingBatches(false);
    }
  };

  useEffect(() => {
    void loadBatches(false);
  }, []);

  const heroBatches = useMemo(() => batches.slice(0, 4), [batches]);

  useEffect(() => {
    if (heroBatches.length <= 1) return;
    const id = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroBatches.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [heroBatches.length]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of batches) {
      const cat = b.category || 'JEE / NEET';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return ['All', ...Array.from(counts.keys()).slice(0, 6)];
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
    const cacheKey = `${courseId}:${tabId}:${folderId}`;
    const cached = !append && !force && targetPage === 1 ? mjFolderCache.get(cacheKey) : undefined;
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
    setActionMsg(null);

    try {
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/mission-jeet/course/${encodeURIComponent(
          courseId
        )}/content?tabId=${encodeURIComponent(tabId)}&folderId=${encodeURIComponent(
          folderId
        )}&page=${targetPage}${force ? '&refresh=1' : ''}`,
        {
          cacheKey: `mj:cnt:${cacheKey}:p${targetPage}`,
          force,
          persist: targetPage === 1 && !append,
          label: 'Mission JEET',
        }
      );
      const nextItems: MissionJeetContentItem[] = Array.isArray(data.items) ? data.items : [];
      if (targetPage === 1 && !append && nextItems.length > 0) {
        mjFolderCache.set(cacheKey, { items: nextItems, hasMore: Boolean(data.hasMore) });
      }
      setItems((prev) => (append ? [...prev, ...nextItems] : nextItems));
      setPage(targetPage);
      setHasMore(Boolean(data.hasMore));
    } catch (err: any) {
      setContentError(err?.message || 'Could not load folder items.');
    } finally {
      setLoadingContent(false);
      setLoadingMore(false);
    }
  };

  const openCourse = async (batch: MissionJeetBatchItem, initialTab: MjCourseTab = 'overview') => {
    setActiveCourse(batch);
    setCourseTab(initialTab);
    setFolderStack([{ id: '0', title: batch.title }]);
    setContentSearch('');
    setContentError(null);
    setActionMsg(null);
    setHistoryEntries(recordMjHistory(batch));

    const cachedOv = mjOverviewCache.get(batch.id);
    if (cachedOv) {
      setOverviewMeta(cachedOv);
      const activeTabId =
        initialTab === 'free-content' && cachedOv.freeContentTabId
          ? cachedOv.freeContentTabId
          : cachedOv.contentTabId;
      setContentTabId(activeTabId);
      await loadFolderItems(batch.id, activeTabId, '0', 1, false);
      return;
    }

    setOverviewMeta(null);
    setItems([]);
    setLoadingContent(true);
    try {
      const ovData = await fastInstituteFetchJson<any>(
        `/api/platform/institute/mission-jeet/course/${encodeURIComponent(batch.id)}/overview?includeRoot=1`,
        {
          cacheKey: `mj:ov:${batch.id}`,
          label: 'Mission JEET',
        }
      );
      const meta: MissionJeetOverviewMeta = {
        contentTabId: String(ovData.contentTabId || '0'),
        freeContentTabId: ovData.freeContentTabId ? String(ovData.freeContentTabId) : undefined,
        description: ovData.description ? String(ovData.description) : undefined,
        validity: ovData.validity ? String(ovData.validity) : undefined,
        price: typeof ovData.price === 'number' ? ovData.price : undefined,
        mrp: typeof ovData.mrp === 'number' ? ovData.mrp : undefined,
      };
      mjOverviewCache.set(batch.id, meta);
      setOverviewMeta(meta);
      const activeTabId =
        initialTab === 'free-content' && meta.freeContentTabId
          ? meta.freeContentTabId
          : meta.contentTabId;
      setContentTabId(activeTabId);

      if (
        initialTab !== 'free-content' &&
        ovData.rootContent?.success &&
        Array.isArray(ovData.rootContent.items)
      ) {
        const rootItems: MissionJeetContentItem[] = ovData.rootContent.items;
        const rootKey = `${batch.id}:${activeTabId}:0`;
        if (rootItems.length > 0) {
          mjFolderCache.set(rootKey, {
            items: rootItems,
            hasMore: Boolean(ovData.rootContent.hasMore),
          });
          setFastCached(`mj:cnt:${rootKey}:p1`, ovData.rootContent, true);
        }
        setItems(rootItems);
        setPage(1);
        setHasMore(Boolean(ovData.rootContent.hasMore));
        setLoadingContent(false);
        return;
      }

      await loadFolderItems(batch.id, activeTabId, '0', 1, false);
    } catch (err: any) {
      setContentError(err?.message || 'Could not open this course.');
      setLoadingContent(false);
    }
  };

  const handleSwitchCourseTab = (nextTab: MjCourseTab) => {
    setCourseTab(nextTab);
    if (!activeCourse || nextTab === 'overview') return;
    const targetTabId =
      nextTab === 'free-content' && overviewMeta?.freeContentTabId
        ? overviewMeta.freeContentTabId
        : overviewMeta?.contentTabId || contentTabId;
    if (targetTabId && targetTabId !== contentTabId) {
      setContentTabId(targetTabId);
      setFolderStack([{ id: '0', title: activeCourse.title }]);
      void loadFolderItems(activeCourse.id, targetTabId, '0', 1, false);
    }
  };

  const openSubFolder = (folder: MissionJeetContentItem) => {
    if (!activeCourse) return;
    setContentSearch('');
    setFolderStack((prev) => [...prev, { id: folder.entityId, title: folder.title }]);
    void loadFolderItems(activeCourse.id, contentTabId, folder.entityId, 1, false);
  };

  const navigateBreadcrumb = (index: number) => {
    if (!activeCourse) return;
    const nextStack = folderStack.slice(0, index + 1);
    const target = nextStack[nextStack.length - 1];
    if (!target) return;
    setContentSearch('');
    setFolderStack(nextStack);
    void loadFolderItems(activeCourse.id, contentTabId, target.id, 1, false);
  };

  const handleOpenMediaItem = async (item: MissionJeetContentItem) => {
    if (!activeCourse) return;
    if (item.kind === 'folder') {
      openSubFolder(item);
      return;
    }
    if (item.kind === 'test') {
      setActionMsg(
        'Mission JEET quiz tests are view-only here. Use Mission JEET AI below for interactive JEE/NEET quizzes!'
      );
      return;
    }
    if (item.kind === 'pdf' && item.directUrl) {
      openPdfViewer(item.directUrl, item.title, 'mission-jeet');
      return;
    }

    setResolvingId(item.entityId);
    setActionMsg(null);
    try {
      const res = await instituteFetch(
        `/api/platform/institute/mission-jeet/resolve?courseId=${encodeURIComponent(
          activeCourse.id
        )}&contentId=${encodeURIComponent(item.entityId)}${item.kind === 'pdf' ? '&kind=pdf' : ''}`
      );
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.fileUrl) {
        throw new Error(data?.message || 'Media link unavailable for this Mission JEET item.');
      }
      if (data.isPdf) {
        openPdfViewer(data.fileUrl, data.title || item.title, 'mission-jeet');
        return;
      }

      const currentFolder = folderStack[folderStack.length - 1];
      onPlayLecture({
        batchId: `inst_mission-jeet_${activeCourse.id}`,
        batchName: activeCourse.title,
        subjectId: folderStack[1]?.id || 'mission-jeet',
        subjectName: folderStack[1]?.title || 'Mission JEET',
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
      setActionMsg(err?.message || 'Unable to open this Mission JEET lecture or PDF.');
    } finally {
      setResolvingId(null);
    }
  };

  const handleDownloadLecture = (e: React.MouseEvent, item: MissionJeetContentItem) => {
    e.stopPropagation();
    if (!activeCourse) return;
    const currentFolder = folderStack[folderStack.length - 1];
    void openLectureDownloadModal({
      batchId: `inst_mission-jeet_${activeCourse.id}`,
      batchName: activeCourse.title,
      subjectId: folderStack[1]?.id || 'mission-jeet',
      subjectName: folderStack[1]?.title || 'Mission JEET',
      topicId: currentFolder?.id || '0',
      videoId: item.entityId,
      title: item.title,
      videoImg: item.thumbnail || activeCourse.thumbnail,
      videoType: 'institute',
      playType: 'Lecture',
      rawVideoUrl: item.directUrl,
      isPdf: item.kind === 'pdf',
      branch: 'institute',
      instituteName: 'Mission JEET',
      ref: 'mission-jeet',
    });
  };

  const visibleCourseItems = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    let list = items;
    if (courseTab === 'free-content' && !overviewMeta?.freeContentTabId) {
      // Show folders and demo/free items cleanly if upstream has a single tab
      const freeOnly = items.filter(
        (it) => it.kind === 'folder' || /demo|welcome|free|intro|orientation/i.test(it.title)
      );
      list = freeOnly.length > 0 ? freeOnly : items;
    }
    if (!q) return list;
    return list.filter((it) => it.title.toLowerCase().includes(q));
  }, [items, contentSearch, courseTab, overviewMeta]);

  // Signature Black Mission JEET Header Bar (#0F0F10 + red JEET block)
  const renderBlackHeader = (opts?: { title?: string; onBack?: () => void }) => (
    <div className="overflow-hidden rounded-2xl bg-[#0F0F10] text-white shadow-md">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          {opts?.onBack ? (
            <button
              type="button"
              onClick={opts.onBack}
              aria-label="Back"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowQuickDrawer((p) => !p)}
              aria-label="Toggle quick menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-white/10 text-white transition"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          {opts?.title ? (
            <h1 className="font-['Sora'] text-sm sm:text-base font-bold text-white truncate">
              {opts.title}
            </h1>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveCourse(null);
                setBottomTab('home');
              }}
              className="flex items-center gap-1.5"
            >
              <span className="font-['Sora'] text-base sm:text-lg font-extrabold tracking-tight text-white">
                Mission
              </span>
              <span className="rounded-[5px] bg-[#DC2626] px-2 py-0.5 font-['Sora'] text-sm sm:text-base font-black tracking-wide text-white shadow-sm">
                JEET
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveCourse(null);
              setBottomTab('ai');
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
              bottomTab === 'ai' && !activeCourse
                ? 'bg-[#DC2626] text-white'
                : 'bg-white/10 text-white/90 hover:bg-white/20'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden xs:inline">JEET AI</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveCourse(null);
              setBottomTab('my-courses');
            }}
            aria-label="Course notifications and recent batches"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
          >
            <Bell className="h-4 w-4" />
            {batches.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#DC2626]" />
            )}
          </button>
        </div>
      </div>

      {showQuickDrawer && !opts?.onBack && (
        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 bg-[#18181B] px-4 py-2.5 text-xs">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setShowAllCourses(true);
                setShowQuickDrawer(false);
                setBottomTab('home');
              }}
              className={`rounded-lg px-3 py-1.5 font-bold transition ${
                selectedCategory === cat
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-white/10 text-white/90 hover:bg-white/20'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  // Signature 4-Tab Bottom Navigation matching Screenshot 3 (Home | My Courses | Live / Free | JEET AI)
  const renderBottomNav = () => (
    <div className="sticky bottom-2 z-20 mx-auto max-w-2xl rounded-2xl border border-slate-200/90 dark:border-[var(--card-border)] bg-white/95 dark:bg-[var(--card-bg)]/95 backdrop-blur-md shadow-lg">
      <div className="grid grid-cols-4 items-center py-1.5">
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'my-courses', label: 'My Courses', icon: BookOpen },
            { id: 'free-preview', label: 'All Batches', icon: FolderDown },
            { id: 'ai', label: 'JEET AI', icon: Bot },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = !activeCourse && bottomTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveCourse(null);
                if (tab.id === 'free-preview') {
                  setShowAllCourses(true);
                  setBottomTab('home');
                } else {
                  setBottomTab(tab.id);
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-bold transition ${
                active
                  ? 'text-[#0F0F10] dark:text-white'
                  : 'text-slate-400 dark:text-[var(--text-tertiary)] hover:text-slate-700'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-[#DC2626]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  // COURSE DETAIL VIEW (Screenshots 1 & 2: < [Course Title] + [Overview | Content | Free Content] Pill Switcher)
  if (activeCourse) {
    const currentFolder = folderStack[folderStack.length - 1];
    const effectiveValidity =
      overviewMeta?.validity || activeCourse.validity || 'Full Academic Session';
    const effectiveDiscount =
      activeCourse.discountPercent && activeCourse.discountPercent > 0
        ? `${activeCourse.discountPercent}% Off`
        : '100% Free';

    return (
      <div className="mx-auto max-w-5xl space-y-4 pb-6">
        {renderBlackHeader({
          title:
            folderStack.length > 1 ? currentFolder?.title || activeCourse.title : activeCourse.title,
          onBack: () => {
            if (folderStack.length > 1) {
              navigateBreadcrumb(folderStack.length - 2);
            } else {
              setActiveCourse(null);
              setFolderStack([]);
              setItems([]);
            }
          },
        })}

        {/* Segmented Rounded Pill Tabs matching Screenshots 1 & 2 */}
        <div className="mx-auto max-w-xl rounded-full bg-[#E5E7EB] dark:bg-[var(--bg-secondary)] p-1 grid grid-cols-3 gap-1">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'content', label: 'Content' },
              { id: 'free-content', label: 'Free Content' },
            ] as const
          ).map((t) => {
            const active = courseTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSwitchCourseTab(t.id)}
                className={`rounded-full py-2 px-3 text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#0F0F10] text-white shadow-sm'
                    : 'text-slate-700 dark:text-[var(--text-secondary)] hover:text-slate-950'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            {actionMsg}
          </div>
        )}

        {/* TAB 1: OVERVIEW (Matching Screenshot 2) */}
        {courseTab === 'overview' ? (
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] overflow-hidden shadow-sm">
            <div className="p-4 sm:p-6 space-y-5">
              {/* Banner + Floating Validity Chip */}
              <div className="max-w-2xl mx-auto">
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-slate-950 shadow">
                  {activeCourse.thumbnail && !brokenImages[`ov-${activeCourse.id}`] ? (
                    <img
                      src={activeCourse.thumbnail}
                      alt={activeCourse.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [`ov-${activeCourse.id}`]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0F0F10] to-[#27272A] text-white p-6">
                      <span className="rounded bg-[#DC2626] px-2.5 py-1 text-xs font-black">
                        MISSION JEET
                      </span>
                      <div className="mt-2 font-['Sora'] text-xl font-extrabold text-center">
                        {activeCourse.title}
                      </div>
                    </div>
                  )}
                </div>

                {/* Floating White Validity Pill overlapping bottom of banner */}
                <div className="relative z-10 -mt-4 mx-auto w-fit rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-slate-900 shadow-md tabular-nums">
                  Validity: {effectiveValidity}
                </div>
              </div>

              <div className="max-w-2xl mx-auto space-y-3">
                <h2 className="font-['Sora'] text-lg sm:text-xl font-extrabold text-slate-900 dark:text-[var(--text-primary)]">
                  {activeCourse.title}
                </h2>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-[var(--text-primary)]">
                  Description
                </h3>
                <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-[var(--text-secondary)]">
                  {activeCourse.category} Batch Details (Mission JEET)
                </p>

                {overviewMeta?.description ? (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                    {overviewMeta.description}
                  </p>
                ) : (
                  <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm text-slate-600 dark:text-[var(--text-secondary)] leading-relaxed">
                    <li>
                      Covers Physics, Chemistry, and Mathematics / Biology concepts aligned for JEE, NEET &amp; Board excellence.
                    </li>
                    <li>
                      All lectures include full HD playback, recorded chapter folders, and downloadable PDF notes &amp; DPPs.
                    </li>
                    <li>
                      Use the Content tab to browse chapter folders, watch lectures offline, or ask Mission JEET AI any question.
                    </li>
                  </ol>
                )}
              </div>
            </div>

            {/* Sticky Bottom Bar matching Screenshot 2 */}
            <div className="flex items-center justify-between gap-4 border-t border-slate-200 dark:border-[var(--card-border)] bg-slate-50/90 dark:bg-[var(--bg-secondary)] px-4 sm:px-6 py-3.5">
              <div className="space-y-0.5 tabular-nums">
                <div className="flex items-center gap-2">
                  <span className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    Free Access
                  </span>
                  {activeCourse.mrp && activeCourse.mrp > 0 && (
                    <span className="text-xs text-slate-400 line-through">
                      ₹{activeCourse.mrp}
                    </span>
                  )}
                </div>
                <div className="text-xs font-extrabold text-[#059669]">
                  {effectiveDiscount} · Instant Study Cloud Access
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSwitchCourseTab('content')}
                className="rounded-full bg-[#0F0F10] hover:bg-black px-6 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow transition whitespace-nowrap"
              >
                Start Learning
              </button>
            </div>
          </div>
        ) : (
          /* TAB 2 & 3: CONTENT / FREE CONTENT (Matching Screenshot 1) */
          <div className="space-y-3">
            {/* Breadcrumb & Quick Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-3.5 shadow-sm">
              <div className="flex items-center gap-1.5 overflow-x-auto text-xs no-scrollbar">
                {folderStack.map((crumb, idx) => {
                  const isLast = idx === folderStack.length - 1;
                  return (
                    <React.Fragment key={`${crumb.id}_${idx}`}>
                      {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => navigateBreadcrumb(idx)}
                        className={`shrink-0 max-w-[200px] truncate whitespace-nowrap ${
                          isLast
                            ? 'font-extrabold text-[#0F0F10] dark:text-white'
                            : 'font-semibold text-slate-500 hover:text-[#DC2626]'
                        }`}
                      >
                        {crumb.title}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={contentSearch}
                  onChange={(e) => setContentSearch(e.target.value)}
                  placeholder="Filter lectures, folders, PDFs..."
                  className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-[var(--text-primary)] placeholder-slate-400 focus:border-[#0F0F10] focus:outline-none"
                />
              </div>
            </div>

            {loadingContent ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] py-14 gap-2.5 text-xs sm:text-sm text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin text-[#DC2626]" />
                <span>Loading Mission JEET lectures &amp; notes...</span>
              </div>
            ) : contentError ? (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
                <p className="text-xs sm:text-sm font-semibold text-red-500">{contentError}</p>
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
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0F0F10] px-5 py-2 text-xs font-bold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : visibleCourseItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-10 text-center space-y-1.5">
                <Folder className="h-9 w-9 mx-auto text-[#FBBF24]" />
                <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
                  No items in this folder
                </p>
                <p className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
                  Try clearing your search or checking the main Content tab.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleCourseItems.map((item) => {
                  const isBusy = resolvingId === item.entityId;
                  const isFolder = item.kind === 'folder';
                  const isVideo = item.kind === 'video';
                  const isPdf = item.kind === 'pdf';
                  const isTest = item.kind === 'test';
                  const thumbOk = item.thumbnail && !brokenImages[item.id];
                  const timestampBadge = formatMjTimestamp(item.createdAt, item.durationSeconds);

                  return (
                    <div
                      key={item.id}
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-3 shadow-sm hover:border-[#0F0F10]/40 transition"
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleOpenMediaItem(item)}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left disabled:opacity-70"
                      >
                        {isFolder ? (
                          /* Signature Soft-Gray Square + Yellow Folder Icon (Screenshot 1) */
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F3F4F6] dark:bg-[var(--bg-secondary)]">
                            <Folder className="h-6 w-6 text-[#F59E0B] fill-[#FBBF24]" />
                          </div>
                        ) : thumbOk && isVideo ? (
                          /* Left 16:9 Lecture Thumbnail (Screenshot 1) */
                          <div className="relative aspect-video w-28 sm:w-32 shrink-0 overflow-hidden rounded-xl bg-slate-950 border border-slate-200 dark:border-slate-700">
                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#0F0F10] shadow">
                                <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                              isVideo
                                ? 'bg-[#0F0F10] text-white'
                                : isPdf
                                ? 'bg-rose-500/12 text-rose-600'
                                : 'bg-emerald-500/12 text-emerald-600'
                            }`}
                          >
                            {isVideo ? (
                              <Play className="h-5 w-5 fill-current" />
                            ) : isPdf ? (
                              <FileText className="h-5 w-5" />
                            ) : (
                              <ClipboardCheck className="h-5 w-5" />
                            )}
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-[var(--text-primary)] line-clamp-2 leading-snug">
                            {item.title}
                          </h3>

                          {isFolder && item.counts ? (
                            <div className="text-xs font-medium text-slate-500 dark:text-[var(--text-secondary)] tabular-nums">
                              {item.counts.videos} Lectures · {item.counts.pdfs} PDFs
                            </div>
                          ) : (
                            /* Soft-Mint Timestamp Badge matching Screenshot 1 ("07 Mar 2026, 5:04 pm") */
                            <div className="inline-flex items-center gap-1 rounded-full bg-[#D1FAE5]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46] tabular-nums">
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>
                                {isPdf
                                  ? `PDF Notes · ${timestampBadge}`
                                  : isTest
                                  ? 'Practice Quiz'
                                  : timestampBadge}
                              </span>
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="shrink-0 flex items-center gap-2">
                        {isVideo && (
                          <button
                            type="button"
                            onClick={(e) => handleDownloadLecture(e, item)}
                            title="Download Lecture (MP4 / Audio)"
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] text-slate-700 dark:text-[var(--text-secondary)] hover:bg-[#0F0F10] hover:text-white transition"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        )}

                        {isFolder ? (
                          /* Signature Circular Button with Teal Chevron (Screenshot 1) */
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleOpenMediaItem(item)}
                            aria-label={`Open ${item.title}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F3F4F6] dark:bg-[var(--bg-secondary)] text-[#0D9488] hover:bg-[#D1FAE5] transition"
                          >
                            {isBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <ChevronRight className="h-5 w-5" />
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleOpenMediaItem(item)}
                            className="rounded-full bg-[#0F0F10] hover:bg-black px-3.5 py-2 text-xs font-bold text-white transition whitespace-nowrap"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isVideo ? (
                              'Watch'
                            ) : isPdf ? (
                              'PDF'
                            ) : (
                              'Open'
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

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
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] px-5 py-2.5 text-xs font-bold text-slate-900 dark:text-[var(--text-primary)] hover:border-[#0F0F10] transition disabled:opacity-60"
                    >
                      {loadingMore ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5 text-[#DC2626]" />
                      )}
                      <span>{loadingMore ? 'Loading...' : 'Load More Items'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // TAB: MISSION JEET AI MENTOR
  if (bottomTab === 'ai') {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        {renderBlackHeader({
          title: 'Mission JEET AI · JEE / NEET Doubt Mentor',
          onBack: () => setBottomTab('home'),
        })}
        <StudyAiPanel
          variant="page"
          aiPersona="mission-jeet"
          scopeKey="institute:mission-jeet"
          context={{
            batchName: 'Mission JEET',
            branch: 'mission-jeet',
          }}
        />
        {renderBottomNav()}
      </div>
    );
  }

  // TAB: MY COURSES (Recent / Accessed Mission JEET Courses)
  if (bottomTab === 'my-courses') {
    const myList =
      historyEntries.length > 0
        ? historyEntries
        : batches.slice(0, 4).map((b, i) => ({
            id: b.id,
            title: b.title,
            thumbnail: b.thumbnail,
            category: b.category,
            accessedAt: Date.now() - i * 86400000,
          }));

    return (
      <div className="mx-auto max-w-5xl space-y-4">
        {renderBlackHeader({
          title: 'My Mission JEET Courses',
          onBack: () => setBottomTab('home'),
        })}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {myList.map((entry) => {
            const matched =
              batches.find((b) => b.id === entry.id) || {
                id: entry.id,
                title: entry.title,
                thumbnail: entry.thumbnail,
                category: entry.category,
              };
            return (
              <div
                key={entry.id}
                onClick={() => void openCourse(matched, 'content')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void openCourse(matched, 'content');
                  }
                }}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-3 shadow-sm hover:border-[#0F0F10] transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="aspect-video w-24 shrink-0 overflow-hidden rounded-xl bg-slate-950">
                    {entry.thumbnail ? (
                      <img
                        src={entry.thumbnail}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#0F0F10] text-[10px] font-black text-white">
                        JEET
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)] line-clamp-1">
                      {entry.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
                      {entry.category}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-[#0F0F10] px-3.5 py-1.5 text-xs font-bold text-white">
                  Open
                </span>
              </div>
            );
          })}
        </div>

        {renderBottomNav()}
      </div>
    );
  }

  // HOME SCREEN (Matching Screenshot 3: Black Header + Search Bar + Hero Carousel Dots + Trending Courses with New Tag, Overlapping Validity Pill, Explore & Buy/Open Dual Pills + Bottom Nav)
  const activeHero = heroBatches[heroSlideIdx % Math.max(1, heroBatches.length)];
  const displayedBatches = showAllCourses ? filteredBatches : filteredBatches.slice(0, 8);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {renderBlackHeader()}

      {/* Search Bar directly below black header */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={batchSearch}
          onChange={(e) => setBatchSearch(e.target.value)}
          placeholder="Search..."
          className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] py-3 pl-11 pr-4 text-xs sm:text-sm font-medium text-slate-900 dark:text-[var(--text-primary)] placeholder-slate-400 shadow-sm focus:border-[#0F0F10] focus:outline-none"
        />
      </div>

      {/* Hero Banner Carousel + Dots */}
      {!loadingBatches && activeHero && (
        <div className="space-y-2.5">
          <div className="relative overflow-hidden rounded-2xl bg-[#0F0F10] shadow-md">
            <div
              onClick={() => void openCourse(activeHero, 'overview')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  void openCourse(activeHero, 'overview');
                }
              }}
              className="relative aspect-[16/9] md:aspect-[21/9] w-full cursor-pointer overflow-hidden"
            >
              {activeHero.thumbnail && !brokenImages[`mj-hero-${activeHero.id}`] ? (
                <img
                  src={activeHero.thumbnail}
                  alt={activeHero.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, [`mj-hero-${activeHero.id}`]: true }))
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0F0F10] via-[#1F2937] to-[#7F1D1D] p-6 text-white">
                  <span className="rounded bg-[#DC2626] px-2.5 py-1 text-xs font-black">
                    MISSION JEET
                  </span>
                  <div className="mt-2 font-['Sora'] text-xl sm:text-3xl font-extrabold text-center">
                    {activeHero.title}
                  </div>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />

              <div className="absolute bottom-3 left-3 right-3 sm:bottom-5 sm:left-5 sm:right-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-block rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white mb-1">
                    {activeHero.category}
                  </span>
                  <h2 className="font-['Sora'] text-sm sm:text-xl font-extrabold text-white line-clamp-1">
                    {activeHero.title}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-[#FACC15] px-3.5 py-1.5 text-[11px] sm:text-xs font-extrabold text-slate-950 shadow">
                  Explore Course
                </span>
              </div>
            </div>

            {heroBatches.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHeroSlideIdx((prev) => (prev - 1 + heroBatches.length) % heroBatches.length);
                  }}
                  className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75 transition"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHeroSlideIdx((prev) => (prev + 1) % heroBatches.length);
                  }}
                  className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75 transition"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>

          {heroBatches.length > 1 && (
            <div className="flex items-center justify-center gap-1.5">
              {heroBatches.map((b, idx) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Banner ${idx + 1}`}
                  onClick={() => setHeroSlideIdx(idx)}
                  className={`h-2 rounded-full transition-all ${
                    heroSlideIdx === idx ? 'w-4 bg-[#0F0F10] dark:bg-white' : 'w-2 bg-slate-300 dark:bg-slate-600'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Trending Courses Header + See All */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="font-['Sora'] text-lg sm:text-xl font-extrabold text-slate-900 dark:text-[var(--text-primary)]">
            {showAllCourses ? 'All Courses' : 'Trending Courses'}
          </h2>
          {selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="text-xs font-bold text-[#DC2626] hover:underline"
            >
              ({selectedCategory} · Reset)
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAllCourses((p) => !p)}
          className="text-xs sm:text-sm font-bold text-slate-800 dark:text-[var(--text-primary)] hover:text-[#DC2626] transition"
        >
          {showAllCourses ? 'Show Trending' : 'See All'}
        </button>
      </div>

      {/* Courses Grid matching Screenshot 3 Course Cards */}
      {loadingBatches ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] overflow-hidden animate-pulse"
            >
              <div className="aspect-video w-full bg-slate-200 dark:bg-[var(--bg-tertiary)]" />
              <div className="p-4 space-y-3">
                <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-[var(--bg-tertiary)]" />
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-9 rounded-full bg-slate-200 dark:bg-[var(--bg-tertiary)]" />
                  <div className="h-9 rounded-full bg-slate-200 dark:bg-[var(--bg-tertiary)]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : batchesError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
          <p className="text-xs sm:text-sm font-semibold text-red-500">{batchesError}</p>
          <button
            type="button"
            onClick={() => void loadBatches(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0F0F10] px-5 py-2 text-xs font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : displayedBatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-10 text-center space-y-2">
          <Sparkles className="h-8 w-8 mx-auto text-[#DC2626]" />
          <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
            No matching Mission JEET courses found
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedBatches.map((batch) => {
            const imgBroken = !batch.thumbnail || brokenImages[`mj-card-${batch.id}`];
            const validityLabel = batch.validity || 'Full Academic Session';
            const discountTag =
              batch.discountPercent && batch.discountPercent > 0
                ? `${batch.discountPercent}%`
                : '100% Free';

            return (
              <div
                key={batch.id}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-3 shadow-sm hover:border-[#0F0F10]/40 transition"
              >
                <div>
                  {/* Thumbnail + Top-Left Yellow "New" Tag */}
                  <div
                    onClick={() => void openCourse(batch, 'overview')}
                    className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden rounded-xl bg-slate-950"
                  >
                    {!imgBroken ? (
                      <img
                        src={batch.thumbnail}
                        alt={batch.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [`mj-card-${batch.id}`]: true,
                          }))
                        }
                        className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0F0F10] to-[#27272A] px-4 text-center text-white">
                        <span className="rounded bg-[#DC2626] px-2 py-0.5 text-[10px] font-black">
                          JEET
                        </span>
                        <span className="mt-1.5 text-xs font-extrabold line-clamp-2">
                          {batch.title}
                        </span>
                      </div>
                    )}

                    <span className="absolute top-0 left-0 rounded-br-xl bg-[#FACC15] px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950 shadow">
                      New
                    </span>
                  </div>

                  {/* Overlapping White Validity Chip (Screenshot 3) */}
                  <div className="relative z-10 -mt-3.5 mx-auto w-fit max-w-[92%] truncate rounded-full border border-slate-100 bg-white px-3.5 py-1 text-[11px] font-semibold text-slate-800 shadow-md tabular-nums">
                    Validity: {validityLabel}
                  </div>

                  {/* Title + Access / Savings Row */}
                  <div className="pt-3 pb-3 space-y-2">
                    <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-[var(--text-primary)] line-clamp-2 leading-snug">
                      {batch.title}
                    </h3>

                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Free
                        </span>
                        {batch.mrp && batch.mrp > 0 && (
                          <span className="text-xs text-slate-400 line-through">
                            ₹{batch.mrp}
                          </span>
                        )}
                      </div>
                      <span className="rounded-full bg-[#D1FAE5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#047857]">
                        {discountTag}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dual Bottom Buttons matching Screenshot 3: [Explore] [Study Now] */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void openCourse(batch, 'overview')}
                    className="rounded-full bg-[#EFEFEF] hover:bg-slate-200 dark:bg-[var(--bg-secondary)] py-2.5 text-xs font-extrabold text-slate-900 dark:text-[var(--text-primary)] transition whitespace-nowrap"
                  >
                    Explore
                  </button>
                  <button
                    type="button"
                    onClick={() => void openCourse(batch, 'content')}
                    className="rounded-full bg-[#0F0F10] hover:bg-black py-2.5 text-xs font-extrabold text-white shadow-sm transition whitespace-nowrap"
                  >
                    Open Batch
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {renderBottomNav()}
    </div>
  );
};
