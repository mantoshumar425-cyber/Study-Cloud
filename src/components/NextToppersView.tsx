import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Film,
  Folder,
  FolderDown,
  GraduationCap,
  Headphones,
  History,
  Loader2,
  Menu,
  Play,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { NextToppersBatchItem, NextToppersContentItem } from '../types';
import { openPdfViewer } from '../services/batchService';
import {
  fastInstituteFetchJson,
  prefetchInstituteUrl,
  setFastCached,
} from '../services/instituteFastCache';
import { instituteFetch } from '../services/instituteLockService';
import { ActiveLectureInput } from './VideoPlayerView';
import { StudyAiPanel } from './StudyAiPanel';
import {
  cancelLectureDownload,
  formatBytes,
  openLectureDownloadModal,
  useLectureDownloads,
} from '../services/lectureDownloadManager';
import {
  deleteOfflineLecture,
  exportMediaToDeviceGallery,
  getOfflineLectureRecord,
  listOfflineLectureMeta,
  OfflineLectureMeta,
  subscribeOfflineVault,
} from '../services/offlineLectureDb';

type NextToppersBranchTab = 'batches' | 'ai' | 'downloads' | 'history';
type NtDetailTab = 'content' | 'timetable' | 'overview';
type ContentKindFilter = 'all' | 'folder' | 'video' | 'pdf';

interface NtOverviewMeta {
  contentTabId: string;
  description?: string;
  validity?: string;
  price?: number;
  mrp?: number;
}

interface NtHistoryEntry {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
  accessedAt: number;
}

interface NextToppersViewProps {
  initialSubTab?: 'batches' | 'ai' | 'downloads';
  onSubTabChange?: (subTab: 'batches' | 'ai' | 'downloads') => void;
  onPlayLecture: (lecture: ActiveLectureInput) => void;
  onPlayOffline?: (item: OfflineLectureMeta) => void;
}

const NT_HISTORY_KEY = 'studycloud_nt_history_v1';

let ntClientBatchesCache: NextToppersBatchItem[] | null = null;
const ntClientOverviewCache = new Map<string, NtOverviewMeta>();
const ntClientFolderCache = new Map<string, { items: NextToppersContentItem[]; hasMore: boolean }>();
const ntClientPrefetchStarted = new Set<string>();

async function safeReadNtJson<T = any>(res: Response): Promise<T> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Empty server response (${res.status}).`);
  }
  if (trimmed.startsWith('<')) {
    throw new Error('Next Toppers server temporarily returned HTML. Please tap Retry.');
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error('Could not parse Next Toppers response.');
  }
}

function prefetchNtOverview(courseId: string) {
  if (!courseId || ntClientOverviewCache.has(courseId) || ntClientPrefetchStarted.has(courseId)) return;
  ntClientPrefetchStarted.add(courseId);
  const url = `/api/platform/next-toppers/course/${encodeURIComponent(courseId)}/overview?includeRoot=1`;
  prefetchInstituteUrl(url, { cacheKey: `nt:ov:${courseId}` });
}

function formatNtDuration(sec?: number): string {
  if (!sec || sec <= 0) return 'HD Video';
  const mins = Math.round(sec / 60);
  if (mins < 1) return `${sec}s`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${mins} min`;
}

function formatNtDate(ts?: number): string {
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

function isNtOfflineMeta(item: OfflineLectureMeta): boolean {
  if (item.branch === 'next-toppers') return true;
  const hay = `${item.batchName || ''} ${item.fileName || ''}`.toLowerCase();
  return /next toppers|next_toppers|aarambh|abhay|nirbhay|prarambh/.test(hay);
}

function loadNtHistory(): NtHistoryEntry[] {
  try {
    const raw = localStorage.getItem(NT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recordNtHistory(batch: NextToppersBatchItem): NtHistoryEntry[] {
  const existing = loadNtHistory().filter((item) => item.id !== batch.id);
  const updated: NtHistoryEntry[] = [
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
    localStorage.setItem(NT_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
  return updated;
}

const BLUE_TILE_SUBJECT_REGEX =
  /\b(math|maths|mathematics|science|physics|chemistry|biology|social science|sst|history|geography|civics|polity|economics|accountancy|business studies)\b/i;

function isCoreBlueSubjectTile(title: string): boolean {
  return BLUE_TILE_SUBJECT_REGEX.test(title);
}

const NT_CLASS_FILTERS = [
  { id: 'All', label: 'All Courses' },
  { id: 'Class 9', label: 'Class 9th' },
  { id: 'Class 10', label: 'Class 10th' },
  { id: 'Class 11', label: 'Class 11th' },
  { id: 'Class 12', label: 'Class 12th' },
  { id: 'Free', label: 'Free Courses' },
] as const;

const NT_EDUCATORS = [
  {
    index: '01',
    name: 'Prashant Kirad',
    subject: 'Science & Exam Strategy',
    batchFocus: 'Aarambh, Abhay & One-Shot Marathons',
    summary: 'NCERT concept breakdowns, live numerical drills, and high-yield board revision sheets.',
  },
  {
    index: '02',
    name: 'Shobhit Nirwan',
    subject: 'Mathematics & Foundation',
    batchFocus: 'Class 9–10 Full Syllabus & PYQs',
    summary: 'Step-by-step board presentation methods, smartboard derivations, and practice DPPs.',
  },
  {
    index: '03',
    name: 'Digraj Singh Rajput',
    subject: 'Social Science & Humanities',
    batchFocus: 'History, Civics, Geography & Economics',
    summary: 'Story-driven timeline mapping, map work masterclasses, and full-marks answer structuring.',
  },
  {
    index: '04',
    name: 'Senior Faculty Panel',
    subject: 'Class 11–12 & Competitions',
    batchFocus: 'Prarambh, Nirbhay & Olympiad Tracks',
    summary: 'Deep Physics, Chemistry, Biology, Commerce, and IOQM foundational modules with tests.',
  },
] as const;

const NT_STUDENT_REVIEWS = [
  {
    name: 'Aarav Sharma',
    score: '98.4% in CBSE Class 10',
    quote:
      'Abhay Batch lectures and smartboard PDF notes kept every Science and Maths chapter organized right before board exams.',
  },
  {
    name: 'Ananya Verma',
    score: '97.2% in CBSE Class 10',
    quote:
      'Saving lectures offline for revision and asking Next Toppers AI for quick NCERT definitions saved hours every week.',
  },
  {
    name: 'Rohan Kulkarni',
    score: '95.8% in Class 12 Boards',
    quote:
      'All subject folders, time tables, and PYQ marathons stay structured inside each batch without hunting across channels.',
  },
] as const;

export const NextToppersView: React.FC<NextToppersViewProps> = ({
  initialSubTab = 'batches',
  onSubTabChange,
  onPlayLecture,
  onPlayOffline,
}) => {
  const [branchTab, setBranchTab] = useState<NextToppersBranchTab>(initialSubTab);

  useEffect(() => {
    setBranchTab(initialSubTab);
  }, [initialSubTab]);

  const switchBranchTab = (next: NextToppersBranchTab) => {
    setBranchTab(next);
    if (next !== 'history') {
      onSubTabChange?.(next);
    }
  };

  const coursesSectionRef = useRef<HTMLElement | null>(null);

  // Catalog state
  const [batches, setBatches] = useState<NextToppersBatchItem[]>(() => ntClientBatchesCache || []);
  const [loadingBatches, setLoadingBatches] = useState(!ntClientBatchesCache);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [batchSearch, setBatchSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [showAllGrid, setShowAllGrid] = useState(true);
  const [showMobileNav, setShowMobileNav] = useState(false);

  // Batch History state
  const [historyEntries, setHistoryEntries] = useState<NtHistoryEntry[]>(() => loadNtHistory());

  // Course / Folder Explorer state
  const [activeCourse, setActiveCourse] = useState<NextToppersBatchItem | null>(null);
  const [activeOverview, setActiveOverview] = useState<NtOverviewMeta | null>(null);
  const [detailTab, setDetailTab] = useState<NtDetailTab>('content');
  const [contentTabId, setContentTabId] = useState<string>('');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; title: string }>>([]);
  const [items, setItems] = useState<NextToppersContentItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [kindFilter, setKindFilter] = useState<ContentKindFilter>('all');
  const [contentSearch, setContentSearch] = useState('');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // NT Offline Vault state (isolated from PW Vault)
  const { jobs } = useLectureDownloads();
  const [ntOfflineItems, setNtOfflineItems] = useState<OfflineLectureMeta[]>([]);
  const [loadingOffline, setLoadingOffline] = useState(true);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportedId, setExportedId] = useState<string | null>(null);

  const loadNtOffline = async () => {
    try {
      const all = await listOfflineLectureMeta();
      setNtOfflineItems(all.filter(isNtOfflineMeta));
    } catch {
      setNtOfflineItems([]);
    } finally {
      setLoadingOffline(false);
    }
  };

  useEffect(() => {
    void loadNtOffline();
    const unsub = subscribeOfflineVault(() => {
      void loadNtOffline();
    });
    return () => unsub();
  }, []);

  const activeNtJobs = useMemo(
    () =>
      jobs.filter(
        (j) =>
          (j.status === 'preparing' || j.status === 'downloading' || j.status === 'finalizing') &&
          (j.branch === 'next-toppers' || j.retryTarget?.batchId?.startsWith('nt_'))
      ),
    [jobs]
  );

  const loadBatches = async () => {
    if (!ntClientBatchesCache) setLoadingBatches(true);
    setBatchesError(null);
    const dedupeList = (rawNext: NextToppersBatchItem[]) => {
      const seenBatchIds = new Set<string>();
      return rawNext.filter((b) => {
        if (!b?.id || seenBatchIds.has(b.id)) return false;
        seenBatchIds.add(b.id);
        return true;
      });
    };
    try {
      const data = await fastInstituteFetchJson<any>('/api/platform/next-toppers/batches', {
        cacheKey: 'nt:batches:v1',
        label: 'Next Toppers',
        onBackgroundUpdate: (fresh) => {
          if (Array.isArray(fresh?.batches)) {
            const clean = dedupeList(fresh.batches);
            ntClientBatchesCache = clean;
            setBatches(clean);
          }
        },
      });
      const next = dedupeList(Array.isArray(data.batches) ? data.batches : []);
      ntClientBatchesCache = next;
      setBatches(next);
    } catch (err: any) {
      if (!ntClientBatchesCache) {
        setBatchesError(err?.message || 'Failed to sync Next Toppers batches.');
      }
    } finally {
      setLoadingBatches(false);
    }
  };

  useEffect(() => {
    void loadBatches();
  }, []);

  const heroBatches = useMemo(() => batches.slice(0, 5), [batches]);

  useEffect(() => {
    if (heroBatches.length <= 1) return;
    const id = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroBatches.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [heroBatches.length]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return batches.filter((b) => {
      if (selectedCategory === 'Free') {
        const hay = `${b.title} ${b.category}`.toLowerCase();
        const looksFree =
          b.price === 0 || /free|foundation|abhay|marathon|one shot|starter/.test(hay);
        if (!looksFree && batches.some((x) => /free|abhay|foundation/i.test(x.title))) {
          return false;
        }
      } else if (selectedCategory !== 'All' && b.category !== selectedCategory) {
        return false;
      }
      if (q && !b.title.toLowerCase().includes(q) && !b.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [batches, batchSearch, selectedCategory]);

  const scrollToCourses = (category?: string) => {
    if (category) setSelectedCategory(category);
    setActiveCourse(null);
    switchBranchTab('batches');
    setShowMobileNav(false);
    window.setTimeout(() => {
      coursesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const loadFolderItems = async (
    courseId: string,
    tabId: string,
    folderId: string,
    targetPage = 1,
    append = false
  ) => {
    const cacheKey = `${courseId}:${tabId}:${folderId}`;
    const cachedFolder = !append && targetPage === 1 ? ntClientFolderCache.get(cacheKey) : undefined;
    if (cachedFolder) {
      setItems(cachedFolder.items);
      setPage(1);
      setHasMore(cachedFolder.hasMore);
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
        `/api/platform/next-toppers/course/${encodeURIComponent(
          courseId
        )}/content?tabId=${encodeURIComponent(tabId)}&folderId=${encodeURIComponent(
          folderId
        )}&page=${targetPage}`,
        {
          cacheKey: `nt:cnt:${cacheKey}:p${targetPage}`,
          persist: targetPage === 1 && !append,
          label: 'Next Toppers',
        }
      );
      const nextItems: NextToppersContentItem[] = Array.isArray(data.items) ? data.items : [];
      const dedupeItems = (list: NextToppersContentItem[]) => {
        const seen = new Set<string>();
        return list.filter((it) => {
          const k = String(it?.id || '');
          if (!k || seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      };
      if (targetPage === 1 && !append) {
        const cleanPage1 = dedupeItems(nextItems);
        ntClientFolderCache.set(cacheKey, { items: cleanPage1, hasMore: Boolean(data.hasMore) });
        setItems(cleanPage1);
      } else {
        setItems((prev) => dedupeItems(append ? [...prev, ...nextItems] : nextItems));
      }
      setPage(targetPage);
      setHasMore(Boolean(data.hasMore));
    } catch (err: any) {
      setContentError(err?.message || 'Could not load folder items.');
    } finally {
      setLoadingContent(false);
      setLoadingMore(false);
    }
  };

  const openCourse = async (batch: NextToppersBatchItem, initialTab: NtDetailTab = 'content') => {
    setBranchTab('batches');
    onSubTabChange?.('batches');
    setActiveCourse(batch);
    setDetailTab(initialTab);
    setFolderStack([{ id: '0', title: batch.title }]);
    setKindFilter('all');
    setContentSearch('');
    setContentError(null);
    setActionMsg(null);
    setHistoryEntries(recordNtHistory(batch));

    const cachedOverview = ntClientOverviewCache.get(batch.id);
    if (cachedOverview) {
      setActiveOverview(cachedOverview);
      setContentTabId(cachedOverview.contentTabId);
      await loadFolderItems(batch.id, cachedOverview.contentTabId, '0', 1, false);
      return;
    }

    setActiveOverview(null);
    setContentTabId('');
    setItems([]);
    setLoadingContent(true);

    try {
      const ovData = await fastInstituteFetchJson<any>(
        `/api/platform/next-toppers/course/${encodeURIComponent(batch.id)}/overview?includeRoot=1`,
        {
          cacheKey: `nt:ov:${batch.id}`,
          label: 'Next Toppers',
        }
      );
      if (!ovData?.contentTabId) {
        throw new Error(ovData?.message || 'Course content is not available yet.');
      }
      const meta: NtOverviewMeta = {
        contentTabId: String(ovData.contentTabId),
        description: ovData.description ? String(ovData.description) : undefined,
        validity: ovData.validity ? String(ovData.validity) : undefined,
        price: typeof ovData.price === 'number' ? ovData.price : undefined,
        mrp: typeof ovData.mrp === 'number' ? ovData.mrp : undefined,
      };
      ntClientOverviewCache.set(batch.id, meta);
      setActiveOverview(meta);
      setContentTabId(meta.contentTabId);

      if (ovData.rootContent?.success && Array.isArray(ovData.rootContent.items)) {
        const seen = new Set<string>();
        const cleanPage1 = (ovData.rootContent.items as NextToppersContentItem[]).filter((it) => {
          const k = String(it?.id || '');
          if (!k || seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        const rootCacheKey = `${batch.id}:${meta.contentTabId}:0`;
        ntClientFolderCache.set(rootCacheKey, {
          items: cleanPage1,
          hasMore: Boolean(ovData.rootContent.hasMore),
        });
        setFastCached(`nt:cnt:${rootCacheKey}:p1`, ovData.rootContent, true);
        setItems(cleanPage1);
        setPage(1);
        setHasMore(Boolean(ovData.rootContent.hasMore));
        setLoadingContent(false);
        return;
      }

      await loadFolderItems(batch.id, meta.contentTabId, '0', 1, false);
    } catch (err: any) {
      setContentError(err?.message || 'Could not open this batch.');
      setLoadingContent(false);
    }
  };

  const openSubFolder = (folder: NextToppersContentItem) => {
    if (!activeCourse || !contentTabId) return;
    setKindFilter('all');
    setContentSearch('');
    setFolderStack((prev) => [...prev, { id: folder.entityId, title: folder.title }]);
    void loadFolderItems(activeCourse.id, contentTabId, folder.entityId, 1, false);
  };

  const navigateBreadcrumb = (index: number) => {
    if (!activeCourse || !contentTabId) return;
    const nextStack = folderStack.slice(0, index + 1);
    const target = nextStack[nextStack.length - 1];
    if (!target) return;
    setKindFilter('all');
    setContentSearch('');
    setFolderStack(nextStack);
    void loadFolderItems(activeCourse.id, contentTabId, target.id, 1, false);
  };

  const handleOpenMediaItem = async (item: NextToppersContentItem) => {
    if (!activeCourse) return;
    if (item.kind === 'folder') {
      openSubFolder(item);
      return;
    }
    if (item.kind === 'test') {
      setActionMsg(
        'Next Toppers quiz tests are practice-only right now. Switch to Next Toppers AI to practice NCERT & Board quizzes!'
      );
      return;
    }

    setResolvingId(item.entityId);
    setActionMsg(null);
    try {
      const res = await instituteFetch(
        `/api/platform/next-toppers/resolve?courseId=${encodeURIComponent(
          activeCourse.id
        )}&contentId=${encodeURIComponent(item.entityId)}`
      );
      const data = await safeReadNtJson(res);
      if (!res.ok || !data?.success || !data?.fileUrl) {
        throw new Error(data?.message || 'Media link unavailable for this item.');
      }

      if (data.isPdf) {
        openPdfViewer(data.fileUrl, data.title || item.title, 'nt');
        return;
      }

      const currentFolder = folderStack[folderStack.length - 1];
      onPlayLecture({
        batchId: `nt_${activeCourse.id}`,
        batchName: activeCourse.title,
        subjectId: folderStack[1]?.id || 'nt-subject',
        subjectName: folderStack[1]?.title || 'Next Toppers',
        topicId: currentFolder?.id || '0',
        topicName: currentFolder?.title || activeCourse.title,
        videoId: item.entityId,
        title: data.title || item.title,
        videoImg: data.thumbnail || item.thumbnail || activeCourse.thumbnail,
        videoType: 'nexttoppers',
        playType: 'Lecture',
        rawVideoUrl: data.fileUrl,
      });
    } catch (err: any) {
      setActionMsg(err?.message || 'Unable to open this lecture or PDF right now.');
    } finally {
      setResolvingId(null);
    }
  };

  const handleDownloadNtLecture = (e: React.MouseEvent, item: NextToppersContentItem) => {
    e.stopPropagation();
    if (!activeCourse) return;
    const currentFolder = folderStack[folderStack.length - 1];
    void openLectureDownloadModal({
      batchId: `nt_${activeCourse.id}`,
      batchName: activeCourse.title,
      subjectId: folderStack[1]?.id || 'nt-subject',
      subjectName: folderStack[1]?.title || 'Next Toppers',
      topicId: currentFolder?.id || '0',
      videoId: item.entityId,
      title: item.title,
      videoImg: item.thumbnail || activeCourse.thumbnail,
      videoType: 'nexttoppers',
      playType: 'Lecture',
      branch: 'next-toppers',
      ref: 'nt',
    });
  };

  const handleSaveNtToGallery = async (item: OfflineLectureMeta) => {
    setExportingId(item.id);
    try {
      const rec = await getOfflineLectureRecord(item.id);
      if (rec?.blob) {
        await exportMediaToDeviceGallery({
          blob: rec.blob,
          fileName: rec.fileName,
          mimeType: rec.mimeType,
          title: rec.title,
        });
        setExportedId(item.id);
        window.setTimeout(() => {
          setExportedId((curr) => (curr === item.id ? null : curr));
        }, 2500);
      }
    } catch {
      // ignore blocked/cancelled export
    } finally {
      setExportingId(null);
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

  // Official NextToppers.com-inspired Website Navbar
  const renderWebsiteNavbar = (opts?: {
    backLabel?: string;
    onBack?: () => void;
    title?: string;
  }) => (
    <header className="sticky top-0 z-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D1518]/95 backdrop-blur-md shadow-sm">
      <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Left: Brand Logo or Back Action */}
        <div className="flex items-center gap-3 min-w-0">
          {opts?.onBack ? (
            <button
              type="button"
              onClick={opts.onBack}
              aria-label={opts.backLabel || 'Go back'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:border-[#0B5D46] hover:text-[#0B5D46] transition"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : null}

          {opts?.title ? (
            <div className="min-w-0">
              <h1 className="font-['Sora'] text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                {opts.title}
              </h1>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveCourse(null);
                setSelectedCategory('All');
                switchBranchTab('batches');
              }}
              className="flex items-center gap-2 shrink-0 text-left group"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B5D46] text-white font-black text-sm shadow-sm">
                NT
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-['Sora'] text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                  Next Toppers
                </span>
                <span className="font-black text-lg tracking-tighter text-[#10B981] select-none">
                  &gt;&gt;
                </span>
              </div>
            </button>
          )}
        </div>

        {/* Center: Clean Website Navigation Links (Single Line) */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Next Toppers navigation">
          <button
            type="button"
            onClick={() => {
              setActiveCourse(null);
              setSelectedCategory('All');
              switchBranchTab('batches');
            }}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
              branchTab === 'batches' && !activeCourse && selectedCategory === 'All'
                ? 'text-[#0B5D46] dark:text-[#34D399] bg-emerald-50 dark:bg-emerald-950/50'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            Home
          </button>

          <button
            type="button"
            onClick={() => scrollToCourses('All')}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
              branchTab === 'batches' && (Boolean(activeCourse) || selectedCategory !== 'Free')
                ? 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            Courses
          </button>

          <button
            type="button"
            onClick={() => scrollToCourses('Free')}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
              branchTab === 'batches' && selectedCategory === 'Free'
                ? 'text-[#0B5D46] dark:text-[#34D399] bg-emerald-50 dark:bg-emerald-950/50'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            Free Courses
          </button>

          <button
            type="button"
            onClick={() => switchBranchTab('ai')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
              branchTab === 'ai'
                ? 'text-[#0B5D46] dark:text-[#34D399] bg-emerald-50 dark:bg-emerald-950/50'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <Bot className="h-4 w-4" />
            <span>Next Toppers AI</span>
          </button>

          <button
            type="button"
            onClick={() => switchBranchTab('downloads')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
              branchTab === 'downloads'
                ? 'text-[#0B5D46] dark:text-[#34D399] bg-emerald-50 dark:bg-emerald-950/50'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <FolderDown className="h-4 w-4" />
            <span>Downloads</span>
            {ntOfflineItems.length > 0 && (
              <span className="font-mono text-xs text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                ({ntOfflineItems.length})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveCourse(null);
              switchBranchTab('history');
            }}
            className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
              branchTab === 'history'
                ? 'text-[#0B5D46] dark:text-[#34D399] bg-emerald-50 dark:bg-emerald-950/50'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            History
          </button>
        </nav>

        {/* Right: Primary Website CTA + Mobile Menu Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => switchBranchTab('ai')}
            className="hidden sm:inline-flex lg:hidden items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <Bot className="h-3.5 w-3.5 text-[#0B5D46] dark:text-[#34D399]" />
            <span>NT AI</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToCourses('All')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B5D46] hover:bg-[#064E3B] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition whitespace-nowrap shrink-0"
          >
            <span>Explore Courses</span>
            <ArrowRight className="h-3.5 w-3.5 hidden sm:inline" />
          </button>

          <button
            type="button"
            onClick={() => setShowMobileNav((prev) => !prev)}
            aria-label="Toggle Next Toppers navigation menu"
            className="flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
          >
            {showMobileNav ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Links */}
      {showMobileNav && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-wrap gap-2 bg-slate-50/90 dark:bg-[#0A1013]">
          <button
            type="button"
            onClick={() => scrollToCourses('All')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#0B5D46] dark:text-[#34D399]" />
            <span>All Courses ({batches.length})</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToCourses('Free')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0B5D46] dark:text-[#34D399]" />
            <span>Free Courses</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMobileNav(false);
              switchBranchTab('ai');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            <Bot className="h-3.5 w-3.5 text-[#0B5D46] dark:text-[#34D399]" />
            <span>Next Toppers AI</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMobileNav(false);
              switchBranchTab('downloads');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            <FolderDown className="h-3.5 w-3.5 text-[#0B5D46] dark:text-[#34D399]" />
            <span>Downloads ({ntOfflineItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowMobileNav(false);
              setActiveCourse(null);
              switchBranchTab('history');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100"
          >
            <History className="h-3.5 w-3.5 text-[#0B5D46] dark:text-[#34D399]" />
            <span>History ({historyEntries.length})</span>
          </button>
        </div>
      )}
    </header>
  );

  // BRANCH TAB 2: DEDICATED NEXT TOPPERS AI
  if (branchTab === 'ai') {
    const currentFolder = folderStack[folderStack.length - 1];
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        {renderWebsiteNavbar({
          backLabel: 'Back to Next Toppers',
          onBack: () => switchBranchTab('batches'),
          title: 'Next Toppers AI · CBSE & Board Mentor',
        })}
        <StudyAiPanel
          variant="page"
          aiPersona="next-toppers"
          scopeKey={activeCourse ? `next-toppers:${activeCourse.id}` : 'next-toppers:main'}
          context={{
            batchName: activeCourse?.title || 'Next Toppers',
            subjectName: folderStack[1]?.title,
            topicName: currentFolder?.title,
            branch: 'next-toppers',
          }}
        />
      </div>
    );
  }

  // BRANCH TAB 3: NEXT TOPPERS OFFLINE DOWNLOADS VAULT
  if (branchTab === 'downloads') {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        {renderWebsiteNavbar({
          backLabel: 'Back to Next Toppers',
          onBack: () => switchBranchTab('batches'),
          title: 'Next Toppers Offline Vault',
        })}

        {activeNtJobs.length > 0 && (
          <div className="rounded-2xl border border-[#10B981]/35 bg-white dark:bg-[var(--card-bg)] p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#059669] dark:text-[#34D399]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Downloading Next Toppers Lectures ({activeNtJobs.length})</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeNtJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#059669] dark:text-[#34D399] tabular-nums">
                        {job.qualityLabel} · {formatBytes(job.downloadedBytes)}
                      </div>
                      <h4 className="mt-0.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-[var(--text-primary)] line-clamp-1">
                        {job.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => void cancelLectureDownload(job.id)}
                      className="rounded-lg p-1 text-slate-500 dark:text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500 transition"
                      title="Cancel download"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[var(--bg-tertiary)]">
                    <div
                      className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                      style={{ width: `${Math.max(4, job.percent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-[var(--text-secondary)] tabular-nums">
                    <span>
                      {job.status === 'finalizing' ? 'Saving to NT Vault...' : 'Downloading...'}
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-[var(--text-primary)]">
                      {job.percent}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {loadingOffline ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 className="h-7 w-7 animate-spin text-[#0B5D46]" />
          </div>
        ) : ntOfflineItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-10 text-center space-y-3">
            <FolderDown className="h-9 w-9 mx-auto text-[#0B5D46] dark:text-[#34D399]" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-[var(--text-primary)]">
              No Next Toppers Offline Lectures Yet
            </h3>
            <p className="mx-auto max-w-md text-xs sm:text-sm text-slate-600 dark:text-[var(--text-secondary)]">
              Kisi bhi Next Toppers batch ke lecture row par Download button dabayein — lecture yahan NT Offline Vault aur phone Gallery dono me save ho jayega.
            </p>
            <button
              type="button"
              onClick={() => switchBranchTab('batches')}
              className="rounded-xl bg-[#0B5D46] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#064E3B] transition whitespace-nowrap"
            >
              Browse Next Toppers Courses
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {ntOfflineItems.map((item, idx) => {
              const isAudio = item.format === 'm4a';
              const isExporting = exportingId === item.id;
              const isExported = exportedId === item.id;

              return (
                <div
                  key={`${item.id}-${idx}`}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm"
                >
                  <div
                    onClick={() => onPlayOffline?.(item)}
                    className="relative aspect-video w-full cursor-pointer overflow-hidden bg-slate-900"
                  >
                    {item.thumbnail && !isAudio ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-slate-900">
                        {isAudio ? (
                          <Headphones className="h-10 w-10 text-emerald-400" />
                        ) : (
                          <Film className="h-10 w-10 text-[#10B981]" />
                        )}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-white tabular-nums">
                      <span className="text-emerald-300">
                        {item.qualityLabel} · {item.format.toUpperCase()}
                      </span>
                      <span className="font-mono">{formatBytes(item.sizeBytes)}</span>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                    <div className="space-y-1">
                      {item.batchName && (
                        <div className="text-xs font-semibold text-[#0B5D46] dark:text-[#34D399] truncate">
                          {item.batchName}
                        </div>
                      )}
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-[var(--text-primary)] line-clamp-2">
                        {item.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayOffline?.(item)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B5D46] hover:bg-[#064E3B] px-3 py-2 text-xs font-bold text-white transition whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Play Offline</span>
                      </button>

                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => void handleSaveNtToGallery(item)}
                        className="flex items-center justify-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white transition whitespace-nowrap"
                      >
                        {isExporting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isExported ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Smartphone className="h-3.5 w-3.5" />
                        )}
                        <span>{isExported ? 'Saved' : 'Gallery'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void deleteOfflineLecture(item.id)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] text-slate-500 dark:text-[var(--text-secondary)] hover:border-red-500/40 hover:text-red-500 transition"
                        title="Delete offline lecture"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // BRANCH TAB 4: BATCH HISTORY SCREEN
  if (branchTab === 'history') {
    const displayHistory: NtHistoryEntry[] =
      historyEntries.length > 0
        ? historyEntries
        : batches.slice(0, 6).map((b, idx) => ({
            id: b.id,
            title: b.title,
            thumbnail: b.thumbnail,
            category: b.category,
            accessedAt: Date.now() - idx * 86400000,
          }));

    return (
      <div className="mx-auto max-w-5xl space-y-5">
        {renderWebsiteNavbar({
          backLabel: 'Back to Next Toppers Home',
          onBack: () => switchBranchTab('batches'),
          title: historyEntries.length > 0 ? 'Recently Viewed Courses' : 'Popular Courses',
        })}

        <div className="space-y-2.5">
          {displayHistory.map((entry, idx) => {
            const matchedBatch =
              batches.find((b) => b.id === entry.id) || {
                id: entry.id,
                title: entry.title,
                thumbnail: entry.thumbnail,
                category: entry.category,
              };
            const thumbOk = entry.thumbnail && !brokenImages[`hist-${entry.id}`];

            return (
              <button
                key={`${entry.id}-${idx}`}
                type="button"
                onClick={() => void openCourse(matchedBatch)}
                className="group flex w-full items-center justify-between gap-3.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-3.5 text-left shadow-sm hover:border-[#0B5D46]/60 transition"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="relative aspect-video w-28 sm:w-32 shrink-0 overflow-hidden rounded-xl bg-slate-900 border border-slate-200 dark:border-slate-700">
                    {thumbOk ? (
                      <img
                        src={entry.thumbnail}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [`hist-${entry.id}`]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#0F2420] text-white font-bold text-xs">
                        Next Toppers <span className="ml-1 text-[#10B981]">&gt;&gt;</span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs font-semibold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                      {entry.category} · {historyEntries.length > 0 ? 'Opened ' : 'Updated '}
                      {formatNtDate(entry.accessedAt)}
                    </div>
                    <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-[var(--text-primary)] truncate group-hover:text-[#0B5D46] transition">
                      {entry.title}
                    </h3>
                  </div>
                </div>

                <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 group-hover:text-[#0B5D46] transition" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // VIEW B: INSIDE-COURSE DETAIL EXPLORER
  if (activeCourse) {
    const currentFolder = folderStack[folderStack.length - 1];
    const rootSubjects = items.filter((it) => it.kind === 'folder');

    return (
      <div className="mx-auto max-w-7xl space-y-5">
        {renderWebsiteNavbar({
          backLabel: folderStack.length > 1 ? 'Back' : 'All Next Toppers Courses',
          onBack: () => {
            if (folderStack.length > 1) {
              navigateBreadcrumb(folderStack.length - 2);
            } else {
              setActiveCourse(null);
              setFolderStack([]);
              setItems([]);
            }
          },
          title: folderStack.length > 1 ? currentFolder?.title : activeCourse.title,
        })}

        {/* Course Banner Summary Header */}
        <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-[var(--card-border)] bg-gradient-to-r from-[#0B5D46]/10 via-transparent to-transparent px-5 py-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0B5D46] dark:text-[#34D399]">
                <span>{activeCourse.category}</span>
                <span aria-hidden="true">·</span>
                <span>{activeOverview?.validity ? `Valid till ${activeOverview.validity}` : 'Full Course Access'}</span>
                <span aria-hidden="true">·</span>
                <span>Free Access</span>
              </div>
              <h2 className="font-['Sora'] text-lg sm:text-xl font-extrabold text-slate-900 dark:text-[var(--text-primary)] truncate">
                {activeCourse.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => switchBranchTab('ai')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#0B5D46]/30 bg-[#0B5D46]/10 hover:bg-[#0B5D46] px-4 py-2 text-xs font-bold text-[#0B5D46] dark:text-[#34D399] hover:text-white transition whitespace-nowrap shrink-0"
            >
              <Bot className="h-4 w-4" />
              <span>Ask Next Toppers AI</span>
            </button>
          </div>

          <div className="grid grid-cols-3 border-b border-slate-200 dark:border-[var(--card-border)]">
            {(
              [
                { id: 'content', label: 'Content' },
                { id: 'timetable', label: 'Time Table' },
                { id: 'overview', label: 'Course Overview' },
              ] as const
            ).map((t) => {
              const active = detailTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id)}
                  className={`relative py-3.5 px-2 text-xs sm:text-sm font-bold text-center transition whitespace-nowrap truncate ${
                    active
                      ? 'text-[#0B5D46] dark:text-[#34D399]'
                      : 'text-slate-500 dark:text-[var(--text-secondary)] hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  <span>{t.label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-4 right-4 h-[2.5px] rounded-full bg-[#0B5D46] dark:bg-[#10B981]" />
                  )}
                </button>
              );
            })}
          </div>

          {detailTab === 'content' && (
            <div className="p-3.5 sm:p-4 space-y-3 bg-slate-50/70 dark:bg-[var(--bg-secondary)]/50">
              {folderStack.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto text-xs text-slate-600 dark:text-[var(--text-secondary)] no-scrollbar">
                  {folderStack.map((crumb, idx) => {
                    const isLast = idx === folderStack.length - 1;
                    return (
                      <React.Fragment key={`${crumb.id}-${idx}`}>
                        {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />}
                        <button
                          type="button"
                          disabled={isLast}
                          onClick={() => navigateBreadcrumb(idx)}
                          className={`shrink-0 truncate max-w-[220px] ${
                            isLast
                              ? 'font-bold text-slate-900 dark:text-white cursor-default'
                              : 'hover:text-[#0B5D46] hover:underline'
                          }`}
                        >
                          {crumb.title}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'all', label: 'All Items' },
                      { id: 'folder', label: 'Folders' },
                      { id: 'video', label: 'Lectures' },
                      { id: 'pdf', label: 'PDF Notes' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setKindFilter(t.id)}
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                        kindFilter === t.id
                          ? 'bg-[#0B5D46] text-white shadow-sm'
                          : 'bg-white dark:bg-[var(--card-bg)] border border-slate-200 dark:border-[var(--card-border)] text-slate-700 dark:text-[var(--text-secondary)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={contentSearch}
                    onChange={(e) => setContentSearch(e.target.value)}
                    placeholder="Filter subjects or lectures..."
                    className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-[var(--text-primary)] placeholder-slate-400 focus:border-[#0B5D46] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            {actionMsg}
          </div>
        )}

        {/* TAB 2: TIME TABLE */}
        {detailTab === 'timetable' ? (
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B5D46]/10 text-[#0B5D46] dark:text-[#34D399]">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-[var(--text-primary)]">
                    Batch Schedule &amp; Subjects
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
                    {activeCourse.title} · {activeCourse.category}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailTab('content')}
                className="rounded-xl bg-[#0B5D46] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#064E3B] transition whitespace-nowrap"
              >
                Open Content
              </button>
            </div>

            {rootSubjects.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {rootSubjects.map((sub, i) => (
                  <button
                    key={`${sub.id}-${i}`}
                    type="button"
                    onClick={() => {
                      setDetailTab('content');
                      openSubFolder(sub);
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] p-3.5 text-left hover:border-[#0B5D46] transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                        Module {String(i + 1).padStart(2, '0')}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)] truncate">
                        {sub.title}
                      </div>
                      {sub.counts && (
                        <div className="text-xs text-slate-500 dark:text-[var(--text-secondary)] tabular-nums">
                          {sub.counts.videos} Lectures · {sub.counts.pdfs} Notes
                        </div>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[var(--text-secondary)]">
                Recorded &amp; scheduled classes update automatically inside the Content tab. Check folders for weekly PDF planners and class notes.
              </p>
            )}
          </div>
        ) : detailTab === 'overview' ? (
          /* TAB 3: COURSE OVERVIEW */
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] overflow-hidden shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-5 relative aspect-video md:aspect-auto bg-slate-900">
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
                  <div className="flex h-full min-h-[200px] items-center justify-center bg-[#0F2420] text-white font-extrabold">
                    Next Toppers <span className="ml-1 text-[#10B981]">&gt;&gt;</span>
                  </div>
                )}
              </div>

              <div className="md:col-span-7 p-6 space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                    {activeCourse.category}
                    {activeOverview?.validity ? ` · Valid till ${activeOverview.validity}` : ' · Full Session'}
                  </div>
                  <h2 className="font-['Sora'] text-xl font-extrabold text-slate-900 dark:text-[var(--text-primary)]">
                    {activeCourse.title}
                  </h2>
                </div>

                <div className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-[var(--text-secondary)] leading-relaxed">
                  {activeOverview?.description ? (
                    <p>{activeOverview.description}</p>
                  ) : (
                    <ul className="space-y-2">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#0B5D46] dark:text-[#34D399]" />
                        <span>Complete NCERT &amp; Board Exam chapter-wise video lectures and PDF notes.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#0B5D46] dark:text-[#34D399]" />
                        <span>Structured subject folders for Maths, Science, Social Science, English &amp; Hindi.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#0B5D46] dark:text-[#34D399]" />
                        <span>Direct MP4/Audio offline download support &amp; dedicated Next Toppers AI doubt tutor.</span>
                      </li>
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setDetailTab('content')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B5D46] hover:bg-[#064E3B] px-5 py-2.5 text-xs font-extrabold text-white transition whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Start Watching</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchBranchTab('ai')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-[var(--text-primary)] hover:border-[#0B5D46] transition whitespace-nowrap"
                  >
                    <Bot className="h-3.5 w-3.5 text-[#0B5D46] dark:text-[#34D399]" />
                    <span>Ask Next Toppers AI</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : loadingContent ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] py-14 gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-[var(--text-secondary)]">
            <Loader2 className="h-7 w-7 animate-spin text-[#0B5D46]" />
            <span>Loading Next Toppers lectures &amp; notes...</span>
          </div>
        ) : contentError ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
            <p className="text-xs sm:text-sm font-semibold text-red-500">{contentError}</p>
            <button
              type="button"
              onClick={() => {
                if (contentTabId && currentFolder) {
                  void loadFolderItems(activeCourse.id, contentTabId, currentFolder.id, 1, false);
                } else {
                  void openCourse(activeCourse);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B5D46] px-4 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-10 text-center space-y-1.5">
            <Folder className="h-9 w-9 mx-auto text-slate-400" />
            <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
              No items in this folder
            </p>
            <p className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
              Try clearing your filter or go back to browse another chapter.
            </p>
          </div>
        ) : (
          /* TAB 1: CONTENT SUBJECT & LECTURE CARDS */
          <div className="space-y-2.5">
            {filteredItems.map((item, idx) => {
              const isBusy = resolvingId === item.entityId;
              const dateText = formatNtDate(item.createdAt);
              const thumbOk = item.thumbnail && !brokenImages[item.id];
              const isBlueSubject = item.kind === 'folder' && isCoreBlueSubjectTile(item.title);

              return (
                <div
                  key={`${item.id}-${idx}`}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-3 shadow-sm hover:border-[#0B5D46]/60 transition"
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleOpenMediaItem(item)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-left disabled:opacity-70"
                  >
                    {item.kind === 'folder' ? (
                      thumbOk ? (
                        <div className="relative h-14 w-24 sm:w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-[#0A3D6E]">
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
                        </div>
                      ) : isBlueSubject ? (
                        <div className="relative flex h-14 w-24 sm:w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#0A3D6E] via-[#0F4C81] to-[#072644] px-2 text-center shadow-inner">
                          <span className="font-serif text-xs sm:text-sm font-extrabold leading-tight text-[#FBBF24] drop-shadow line-clamp-2">
                            {item.title}
                          </span>
                        </div>
                      ) : (
                        <div className="relative flex h-14 w-24 sm:w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0F2420] px-2 shadow-inner">
                          <div className="flex items-center gap-1">
                            <div className="leading-none text-right text-[10px] font-extrabold text-white">
                              <div>Next</div>
                              <div>Toppers</div>
                            </div>
                            <span className="font-black text-base tracking-tighter text-[#10B981]">
                              &gt;&gt;
                            </span>
                          </div>
                        </div>
                      )
                    ) : thumbOk ? (
                      <div className="relative h-14 w-24 sm:w-28 shrink-0 overflow-hidden rounded-xl bg-slate-900 border border-slate-200 dark:border-slate-700">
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
                        {item.kind === 'video' && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#0B5D46] shadow">
                              <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${
                          item.kind === 'video'
                            ? 'bg-[#0B5D46]/10 text-[#0B5D46] dark:text-[#34D399]'
                            : item.kind === 'test'
                            ? 'bg-emerald-500/10 text-emerald-600'
                            : 'bg-sky-500/10 text-sky-600'
                        }`}
                      >
                        {item.kind === 'video' ? (
                          <Play className="h-5 w-5 fill-current" />
                        ) : item.kind === 'test' ? (
                          <ClipboardCheck className="h-5 w-5" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-[var(--text-primary)] line-clamp-2 group-hover:text-[#0B5D46] transition">
                        {item.title}
                      </h3>

                      {item.kind === 'folder' && item.counts ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[var(--text-secondary)] tabular-nums">
                          {item.counts.folders > 0 && <span>{item.counts.folders} Folders</span>}
                          {item.counts.folders > 0 && <span aria-hidden="true">·</span>}
                          <span>{item.counts.videos} Lectures</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.counts.pdfs} PDFs</span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[var(--text-secondary)] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0B5D46] dark:text-[#34D399]">
                            {item.kind === 'video' && <Clock className="h-3 w-3" />}
                            <span>
                              {item.kind === 'video'
                                ? formatNtDuration(item.durationSeconds)
                                : item.kind === 'test'
                                ? 'Online Quiz'
                                : 'PDF Notes'}
                            </span>
                          </span>
                          {dateText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{dateText}</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="shrink-0 flex items-center gap-2">
                    {item.kind === 'video' && (
                      <button
                        type="button"
                        onClick={(e) => handleDownloadNtLecture(e, item)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white transition whitespace-nowrap shrink-0"
                        title="Download Lecture (MP4 / Audio)"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Download</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleOpenMediaItem(item)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-[var(--bg-secondary)] hover:text-[#0B5D46] transition"
                      aria-label={`Open ${item.title}`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#0B5D46]" />
                      ) : (
                        <ChevronRight className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}

            {hasMore && contentTabId && currentFolder && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    void loadFolderItems(
                      activeCourse.id,
                      contentTabId,
                      currentFolder.id,
                      page + 1,
                      true
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-[var(--text-primary)] hover:border-[#0B5D46] transition whitespace-nowrap disabled:opacity-60"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B5D46]" />
                      <span>Loading more...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 text-[#0B5D46]" />
                      <span>Load More Items</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // VIEW A: OFFICIAL NEXTTOPPERS.COM WEBSITE EXPERIENCE
  const activeHero = heroBatches[heroSlideIdx % Math.max(1, heroBatches.length)];

  return (
    <div className="mx-auto max-w-7xl space-y-10 pb-6">
      {renderWebsiteNavbar()}

      {/* 1. HERO SECTION: 2-Column Split Website Banner + Flagship Batch Carousel */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#F4FAF7] via-white to-[#EEF7F3] dark:from-[#0C1714] dark:via-[#0B1215] dark:to-[#0A1318] p-6 sm:p-8 lg:p-10 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Copy Column */}
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs sm:text-sm font-bold tracking-wide text-[#0B5D46] dark:text-[#34D399] uppercase">
              CBSE Class 9th – 12th · Aarambh, Abhay &amp; Foundation
            </p>

            <h1
              className="font-['Sora'] font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.12] [text-wrap:balance]"
              style={{ fontSize: 'clamp(1.9rem, 3.6vw, 3.1rem)' }}
            >
              Ab Banega Desh Ka Sunhera Bhavishya
            </h1>

            <p className="max-w-xl text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Structured year-long and crash batches with live &amp; recorded lectures, handwritten smartboard PDF notes, DPPs, and dedicated Next Toppers AI mentorship.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToCourses('All')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B5D46] hover:bg-[#064E3B] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition whitespace-nowrap shrink-0"
              >
                <span>Explore Batches</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => switchBranchTab('ai')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80 hover:border-[#0B5D46] px-5 py-3 text-sm font-bold text-slate-800 dark:text-slate-100 transition whitespace-nowrap shrink-0"
              >
                <Bot className="h-4 w-4 text-[#0B5D46] dark:text-[#34D399]" />
                <span>Next Toppers AI</span>
              </button>
            </div>

            {/* Clean Inline Milestones Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200/80 dark:border-slate-800">
              <div>
                <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                  1M+
                </div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Student Community
                </div>
              </div>
              <div>
                <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                  {batches.length > 0 ? batches.length : '15+'}
                </div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Active Batches
                </div>
              </div>
              <div>
                <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                  9th–12th
                </div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Boards &amp; Foundation
                </div>
              </div>
              <div>
                <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                  Free
                </div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Lectures &amp; Notes
                </div>
              </div>
            </div>
          </div>

          {/* Right Featured Flagship Batch Spotlight Carousel */}
          <div className="lg:col-span-6 space-y-3">
            {loadingBatches ? (
              <div className="aspect-[16/9] w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-800/60 flex items-center justify-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#0B5D46]" />
              </div>
            ) : activeHero ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#101A1D] overflow-hidden shadow-md">
                <div
                  onClick={() => void openCourse(activeHero)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void openCourse(activeHero);
                    }
                  }}
                  className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden bg-slate-900"
                >
                  {activeHero.thumbnail && !brokenImages[`hero-${activeHero.id}`] ? (
                    <img
                      src={activeHero.thumbnail}
                      alt={activeHero.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [`hero-${activeHero.id}`]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B5D46] via-[#064E3B] to-[#0B1215] p-6 text-center text-white">
                      <GraduationCap className="h-10 w-10 mb-2 text-[#FACC15]" />
                      <div className="font-['Sora'] text-xl font-extrabold">{activeHero.title}</div>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

                  {heroBatches.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous featured course"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHeroSlideIdx((prev) => (prev - 1 + heroBatches.length) % heroBatches.length);
                        }}
                        className="flex absolute left-3 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 transition"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next featured course"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHeroSlideIdx((prev) => (prev + 1) % heroBatches.length);
                        }}
                        className="flex absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80 transition"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs font-bold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                      Featured Batch · {activeHero.category}
                    </div>
                    <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                      {activeHero.title}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => void openCourse(activeHero)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B5D46] hover:bg-[#064E3B] px-4 py-2.5 text-xs font-extrabold text-white transition whitespace-nowrap shrink-0"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Open Batch</span>
                  </button>
                </div>
              </div>
            ) : null}

            {heroBatches.length > 1 && (
              <div className="flex items-center justify-center gap-1.5">
                {heroBatches.map((b, idx) => (
                  <button
                    key={`hero-dot-${b.id}-${idx}`}
                    type="button"
                    aria-label={`Featured slide ${idx + 1}`}
                    onClick={() => setHeroSlideIdx(idx)}
                    className={`h-2 rounded-full transition-all ${
                      heroSlideIdx === idx
                        ? 'w-6 bg-[#0B5D46] dark:bg-[#10B981]'
                        : 'w-2 bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. COURSES STOREFRONT CATALOG */}
      <section ref={coursesSectionRef} className="space-y-5 scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
              Explore Our Courses
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Select your class or track to watch full video lectures, download PDF notes, and unlock offline study.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-72">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                placeholder="Search Aarambh, Abhay, Prarambh..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--card-bg)] py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium text-slate-900 dark:text-[var(--text-primary)] placeholder-slate-400 focus:border-[#0B5D46] focus:outline-none"
              />
            </div>

            {filteredBatches.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllGrid((p) => !p)}
                className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--card-bg)] px-3.5 py-2.5 text-xs font-bold text-slate-800 dark:text-[var(--text-primary)] hover:border-[#0B5D46] whitespace-nowrap"
              >
                {showAllGrid ? 'Top Picks' : 'See All'}
              </button>
            )}
          </div>
        </div>

        {/* Interactive Class Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {NT_CLASS_FILTERS.map((tab) => {
            const active = selectedCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`shrink-0 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#0B5D46] text-white shadow-sm'
                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-300 hover:border-[#0B5D46] hover:text-[#0B5D46] dark:hover:text-[#34D399]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}

          <span className="ml-auto hidden sm:inline text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            Showing {filteredBatches.length} {filteredBatches.length === 1 ? 'course' : 'courses'}
          </span>
        </div>

        {/* Course Grid */}
        {loadingBatches ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--card-bg)] overflow-hidden"
              >
                <div className="aspect-[16/9] w-full bg-slate-200 dark:bg-slate-800" />
                <div className="p-4 space-y-3">
                  <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-5/6 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-9 w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
            ))}
          </div>
        ) : batchesError ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
            <p className="text-xs sm:text-sm font-semibold text-red-500">{batchesError}</p>
            <button
              type="button"
              onClick={() => void loadBatches()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B5D46] px-4 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[var(--card-bg)] p-10 text-center space-y-2">
            <Sparkles className="h-9 w-9 mx-auto text-[#0B5D46] dark:text-[#34D399]" />
            <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
              No matching batches found
            </p>
            <p className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
              Try switching the class filter above or clearing your search.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {(showAllGrid ? filteredBatches : filteredBatches.slice(0, 8)).map((batch, idx) => {
              const thumbFailed = !batch.thumbnail || brokenImages[`batch-${batch.id}`];
              return (
                <div
                  key={`${batch.id}-${idx}`}
                  onMouseEnter={() => prefetchNtOverview(batch.id)}
                  onTouchStart={() => prefetchNtOverview(batch.id)}
                  onClick={() => void openCourse(batch)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void openCourse(batch);
                    }
                  }}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--card-bg)] shadow-sm hover:border-[#0B5D46]/70 hover:shadow-md transition cursor-pointer"
                >
                  <div>
                    <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                      {!thumbFailed ? (
                        <img
                          src={batch.thumbnail}
                          alt={batch.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [`batch-${batch.id}`]: true }))
                          }
                          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B5D46] to-[#064332] p-4 text-center text-white">
                          <Award className="h-7 w-7 mb-1.5 text-[#FACC15]" />
                          <span className="text-xs font-extrabold line-clamp-2">{batch.title}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="text-xs font-semibold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                        {batch.category} · {batch.validity ? `Valid till ${batch.validity}` : 'Full Session'}
                      </div>

                      <h3
                        title={batch.title}
                        className="font-['Sora'] text-sm sm:text-[15px] font-bold text-slate-900 dark:text-[var(--text-primary)] line-clamp-2 leading-snug group-hover:text-[#0B5D46] dark:group-hover:text-[#34D399] transition"
                      >
                        {batch.title}
                      </h3>

                      <div className="flex items-baseline gap-2 pt-0.5 tabular-nums">
                        <span className="text-sm font-extrabold text-[#0B5D46] dark:text-[#34D399]">
                          Free in Study Cloud
                        </span>
                        {typeof batch.mrp === 'number' && batch.mrp > 0 && (
                          <span className="text-xs text-slate-400 line-through">
                            ₹{batch.mrp.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openCourse(batch, 'content');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B5D46] hover:bg-[#064E3B] px-3.5 py-2.5 text-xs font-extrabold text-white transition whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Explore</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openCourse(batch, 'overview');
                      }}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-[#0B5D46] px-3 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition whitespace-nowrap"
                    >
                      Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. FACULTIES & MENTORSHIP PANEL */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--card-bg)] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
              Meet Your Next Toppers Educators
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              India&apos;s trusted board &amp; foundation faculty guiding NCERT mastery, answer presentation, and PYQ marathons.
            </p>
          </div>
          <button
            type="button"
            onClick={() => switchBranchTab('ai')}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#0B5D46] dark:text-[#34D399] hover:underline whitespace-nowrap shrink-0"
          >
            <Bot className="h-4 w-4" />
            <span>Ask a Doubt to Next Toppers AI</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {NT_EDUCATORS.map((edu) => (
            <div
              key={edu.index}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0D161A] p-5 space-y-2.5"
            >
              <div className="font-mono text-xs font-extrabold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                {edu.index} · {edu.subject}
              </div>
              <h3 className="font-['Sora'] text-base font-extrabold text-slate-950 dark:text-white">
                {edu.name}
              </h3>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {edu.batchFocus}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {edu.summary}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. TOPPER RESULTS & TESTIMONIALS */}
      <section className="space-y-5">
        <div className="space-y-1">
          <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white">
            Student Stories &amp; Board Toppers
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Consistent structured revision across Aarambh, Abhay, and Prarambh tracks.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {NT_STUDENT_REVIEWS.map((review) => (
            <div
              key={review.name}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--card-bg)] p-5 space-y-3 shadow-sm"
            >
              <div className="text-xs font-extrabold text-[#0B5D46] dark:text-[#34D399] tabular-nums">
                {review.score}
              </div>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                &ldquo;{review.quote}&rdquo;
              </p>
              <div className="pt-1 font-['Sora'] text-xs font-bold text-slate-950 dark:text-white">
                — {review.name}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. WEBSITE FOOTER */}
      <footer className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-300 p-6 sm:p-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B5D46] text-white font-black text-xs">
                NT
              </div>
              <span className="font-['Sora'] text-base font-extrabold text-white">
                Next Toppers <span className="text-[#10B981]">&gt;&gt;</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Dedicated Classes 9th to 12th CBSE &amp; Foundation learning workspace inside Study Cloud with HD playback, PDF notes, and offline downloads.
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Classes &amp; Tracks
            </h3>
            <ul className="space-y-1.5 text-xs">
              {(['Class 9', 'Class 10', 'Class 11', 'Class 12', 'Free'] as const).map((cat) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => scrollToCourses(cat)}
                    className="hover:text-[#34D399] transition"
                  >
                    {cat === 'Free' ? 'Free Courses & Marathons' : `${cat} Batches`}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Popular Batches
            </h3>
            <ul className="space-y-1.5 text-xs">
              {batches.slice(0, 5).map((b, idx) => (
                <li key={`footer-batch-${b.id}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => void openCourse(b)}
                    className="text-left hover:text-[#34D399] transition line-clamp-1"
                  >
                    {b.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
              Study Workspace
            </h3>
            <ul className="space-y-1.5 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => switchBranchTab('ai')}
                  className="hover:text-[#34D399] transition"
                >
                  Next Toppers AI Tutor
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => switchBranchTab('downloads')}
                  className="hover:text-[#34D399] transition"
                >
                  Offline Downloads Vault ({ntOfflineItems.length})
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCourse(null);
                    switchBranchTab('history');
                  }}
                  className="hover:text-[#34D399] transition"
                >
                  Course Access History
                </button>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
};
