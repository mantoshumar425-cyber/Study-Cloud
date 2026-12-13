import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Bot,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileText,
  Folder,
  Globe,
  GraduationCap,
  Home,
  Layers,
  Loader2,
  Menu,
  Play,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { openPdfViewer } from '../services/batchService';
import { fastInstituteFetchJson, setFastCached } from '../services/instituteFastCache';
import { instituteFetch } from '../services/instituteLockService';
import { openLectureDownloadModal } from '../services/lectureDownloadManager';
import {
  deleteOfflineLecture,
  listOfflineLectureMeta,
  OfflineLectureMeta,
  subscribeOfflineVault,
} from '../services/offlineLectureDb';
import { ActiveLectureInput } from './VideoPlayerView';
import { StudyAiPanel } from './StudyAiPanel';

interface SachinAcademyPortalProps {
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

interface SachinBatchItem {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
}

interface SachinContentItem {
  id: string;
  entityId: string;
  title: string;
  kind: 'folder' | 'video' | 'pdf' | 'test';
  thumbnail: string;
  durationSeconds?: number;
  directUrl?: string;
}

type SaBottomTab = 'home' | 'purchases' | 'downloads' | 'ai';
type SaTileSection = 'grid' | 'mock-test' | 'class-pdfs' | 'syllabus' | 'batches-grid' | 'ctet-website';
type SaDownloadsFilter = 'Videos' | 'PDFs';

const SA_SAVED_DEMO_DOWNLOADS_KEY = 'sc_sa_demo_downloads_v1';

const DEFAULT_SA_DEMO_ROWS = [
  {
    id: 'sa-demo-cdp',
    title: 'CDP Class - 01 By SACHIN SIR',
    subject: 'Child Development & Pedagogy',
    badge: 'CDP LECTURE - 01',
    kind: 'Videos' as const,
    color: 'from-[#3B1D60] to-[#6B21A8]',
  },
  {
    id: 'sa-demo-sst',
    title: 'SST Class - 01 By Virendra Sir',
    subject: 'Social Science Paper-2',
    badge: 'SOCIAL SCIENCE · CLASS - 01',
    kind: 'Videos' as const,
    color: 'from-[#1E293B] to-[#334155]',
  },
  {
    id: 'sa-demo-eng',
    title: 'English Class - 01 By Nidhi Ma\'am',
    subject: 'English Language & Pedagogy',
    badge: 'ENGLISH · CLASS - 01',
    kind: 'Videos' as const,
    color: 'from-[#065F46] to-[#059669]',
  },
  {
    id: 'sa-demo-math',
    title: 'Maths Class - 01 By Vijay Sir',
    subject: 'Mathematics Paper-1 & 2',
    badge: 'MATHS · NUMBER SYSTEM',
    kind: 'Videos' as const,
    color: 'from-[#047857] to-[#10B981]',
  },
  {
    id: 'sa-demo-skt',
    title: 'Sanskrit Class - 01 By Kavita Ma\'am',
    subject: 'Sanskrit Vyakaran & Shikshan',
    badge: 'SANSKRIT · CLASS - 01',
    kind: 'Videos' as const,
    color: 'from-[#991B1B] to-[#DC2626]',
  },
];

const CTET_MOCK_QUESTIONS = [
  {
    q: 'According to Jean Piaget, during which stage does a child develop "Object Permanence"?',
    opts: ['Sensorimotor Stage (0–2 years)', 'Pre-operational Stage', 'Concrete Operational Stage', 'Formal Operational Stage'],
    ans: 0,
    exp: 'Object permanence (knowing an object exists even when hidden) develops during the Sensorimotor stage.',
  },
  {
    q: 'Lev Vygotsky’s "Zone of Proximal Development (ZPD)" refers to:',
    opts: [
      'Gap between what a learner can do alone vs with scaffolding',
      'Genetic IQ limit fixed at birth',
      'Rote memorization drill method',
      'Standardized year-end grading',
    ],
    ans: 0,
    exp: 'ZPD is the difference between independent problem solving and guided performance with a More Knowledgeable Other (MKO).',
  },
  {
    q: 'Under NEP 2020, the new 5+3+3+4 curricular structure begins at what age?',
    opts: ['Age 3 years', 'Age 5 years', 'Age 6 years', 'Age 8 years'],
    ans: 0,
    exp: 'Foundational Stage (5 years) covers 3 years of Anganwadi/Pre-school (ages 3–6) + Grades 1 & 2 (ages 6–8).',
  },
  {
    q: 'Which of the following is a POSITIVE CTET Pedagogy tag word for Inclusive Education?',
    opts: [
      'Child-centered & experiential learning',
      'Segregation & labeling slow learners',
      'Strict corporal punishment',
      'Only textbook rote drills',
    ],
    ans: 0,
    exp: 'CTET always rewards child-centered, inclusive, activity-based, and multilingual approaches.',
  },
];

const CTET_SYLLABUS = [
  { name: 'Child Development & Pedagogy (CDP)', marks: '30 Marks · 30 MCQs', topics: 'Piaget, Vygotsky, Kohlberg, Inclusive Education, Learning & Pedagogy' },
  { name: 'Mathematics (Paper 1 & 2)', marks: '30 Marks · 30 MCQs', topics: 'Number System, Geometry, Measurement, Data Handling + Maths Pedagogy' },
  { name: 'Environmental Studies (EVS)', marks: '30 Marks · 30 MCQs', topics: 'Family & Friends, Food, Shelter, Water, Travel + NCERT Class 3-5 Themes' },
  { name: 'Language I (Hindi) & Language II (English/Sanskrit)', marks: '60 Marks · 60 MCQs', topics: 'Unseen Passages, Poetry & Language Acquisition Pedagogy' },
];

const CTET_PDF_CAPSULES = [
  {
    title: 'CTET Positive & Negative Pedagogy Tag Words Sheet',
    subtitle: 'Solve 60+ Pedagogy questions accurately in seconds',
  },
  {
    title: 'Piaget, Vygotsky, Kohlberg & Gardner — Complete CDP Revision',
    subtitle: 'All 4 major theories + stage-wise CTET examples',
  },
  {
    title: 'NCF 2005, RTE 2009 & NEP 2020 Highlight Capsules',
    subtitle: 'High-frequency exam facts for Paper 1 & Paper 2',
  },
  {
    title: 'EVS NCERT Class 3, 4 & 5 Complete One-Liner Notes',
    subtitle: 'Birds, Houses, Tribes, States, Food & National Parks',
  },
];

async function safeJson(res: Response): Promise<any> {
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    throw new Error('Upstream server returned HTML instead of JSON. Use Study Cloud AI or retry shortly.');
  }
}

export const SachinAcademyPortal: React.FC<SachinAcademyPortalProps> = ({ onPlayLecture }) => {
  const [bottomTab, setBottomTab] = useState<SaBottomTab>('home');
  const [tileSection, setTileSection] = useState<SaTileSection>('grid');
  const [showDrawer, setShowDrawer] = useState(false);

  // Live 20 Batches from /api/platform/institute/sachin-academy/batches
  const [batches, setBatches] = useState<SachinBatchItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [batchSearch, setBatchSearch] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Folder & Lecture Explorer
  const [activeCourse, setActiveCourse] = useState<SachinBatchItem | null>(null);
  const [contentTabId, setContentTabId] = useState('sachin-academy');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; title: string }>>([]);
  const [items, setItems] = useState<SachinContentItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Mock Test + AI
  const [mockAnswers, setMockAnswers] = useState<Record<number, number>>({});
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);

  // Downloads Tab State
  const [dlFilter, setDlFilter] = useState<SaDownloadsFilter>('Videos');
  const [dlSearch, setDlSearch] = useState('');
  const [offlineItems, setOfflineItems] = useState<OfflineLectureMeta[]>([]);
  const [removedDemoIds, setRemovedDemoIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SA_SAVED_DEMO_DOWNLOADS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const loadOfflineItems = async () => {
    const all = await listOfflineLectureMeta();
    const saOnly = all.filter(
      (it) =>
        (it.instituteName || '').toLowerCase().includes('sachin') ||
        (it.batchName || '').toLowerCase().includes('ctet') ||
        (it.batchName || '').toLowerCase().includes('sachin')
    );
    setOfflineItems(saOnly);
  };

  const loadBatches = async (force = false) => {
    setLoadingBatches(true);
    setBatchesError(null);
    try {
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/sachin-academy/batches${force ? '?refresh=1' : ''}`,
        {
          cacheKey: 'sa:batches:v1',
          force,
          label: 'Sachin Academy',
          onBackgroundUpdate: (fresh) => {
            if (Array.isArray(fresh?.batches)) setBatches(fresh.batches);
          },
        }
      );
      setBatches(Array.isArray(data.batches) ? data.batches : []);
    } catch (err: any) {
      setBatchesError(err?.message || 'Could not sync Sachin Academy batches.');
    } finally {
      setLoadingBatches(false);
    }
  };

  useEffect(() => {
    void loadBatches(false);
    void loadOfflineItems();
    return subscribeOfflineVault(() => {
      void loadOfflineItems();
    });
  }, []);

  const loadFolderItems = async (courseId: string, tabId: string, folderId: string) => {
    setLoadingContent(true);
    setContentError(null);
    try {
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/sachin-academy/course/${encodeURIComponent(
          courseId
        )}/content?tabId=${encodeURIComponent(tabId)}&folderId=${encodeURIComponent(
          folderId
        )}&page=1`,
        {
          cacheKey: `sa:cnt:${courseId}:${tabId}:${folderId}`,
          label: 'Sachin Academy',
        }
      );
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (err: any) {
      setContentError(
        err?.message ||
          'Upstream folder data abhi unavailable hai — Sachin Academy AI se turant padhein!'
      );
    } finally {
      setLoadingContent(false);
    }
  };

  const openCourse = async (batch: SachinBatchItem) => {
    setActiveCourse(batch);
    setFolderStack([{ id: '0', title: batch.title }]);
    setLoadingContent(true);
    setContentError(null);
    try {
      const ovData = await fastInstituteFetchJson<any>(
        `/api/platform/institute/sachin-academy/course/${encodeURIComponent(batch.id)}/overview?includeRoot=1`,
        {
          cacheKey: `sa:ov:${batch.id}`,
          label: 'Sachin Academy',
        }
      );
      const tabId = String(ovData.contentTabId || 'sachin-academy');
      const rootId = String(ovData.rootFolderId || '0');
      setContentTabId(tabId);
      setFolderStack([{ id: rootId, title: batch.title }]);
      if (ovData.rootContent?.success && Array.isArray(ovData.rootContent.items)) {
        if (ovData.rootContent.items.length > 0) {
          setFastCached(`sa:cnt:${batch.id}:${tabId}:${rootId}`, ovData.rootContent, true);
        }
        setItems(ovData.rootContent.items);
        setLoadingContent(false);
        return;
      }
      await loadFolderItems(batch.id, tabId, rootId);
    } catch (err: any) {
      setContentError(err?.message || 'Could not open this Sachin Academy batch.');
      setLoadingContent(false);
    }
  };

  const handleOpenMediaItem = async (item: SachinContentItem) => {
    if (!activeCourse) return;
    if (item.kind === 'folder') {
      setFolderStack((prev) => [...prev, { id: item.entityId, title: item.title }]);
      void loadFolderItems(activeCourse.id, contentTabId, item.entityId);
      return;
    }
    if (item.kind === 'pdf' && item.directUrl) {
      openPdfViewer(item.directUrl, item.title, 'sachin-academy');
      return;
    }
    setResolvingId(item.entityId);
    setActionMsg(null);
    try {
      const res = await instituteFetch(
        `/api/platform/institute/sachin-academy/resolve?courseId=${encodeURIComponent(
          activeCourse.id
        )}&contentId=${encodeURIComponent(item.entityId)}${item.kind === 'pdf' ? '&kind=pdf' : ''}`
      );
      const data = await safeJson(res);
      if (!res.ok || !data?.success || !data?.fileUrl) {
        throw new Error(data?.message || 'Media link unavailable for this lecture.');
      }
      if (data.isPdf) {
        openPdfViewer(data.fileUrl, data.title || item.title, 'sachin-academy');
        return;
      }
      const cur = folderStack[folderStack.length - 1];
      onPlayLecture({
        batchId: `inst_sachin-academy_${activeCourse.id}`,
        batchName: activeCourse.title,
        subjectId: folderStack[1]?.id || 'sachin-academy',
        subjectName: folderStack[1]?.title || 'Sachin Academy',
        topicId: cur?.id || '0',
        topicName: cur?.title || activeCourse.title,
        videoId: item.entityId,
        title: data.title || item.title,
        videoImg: data.thumbnail || item.thumbnail || activeCourse.thumbnail,
        videoType: 'institute',
        playType: 'Lecture',
        rawVideoUrl: data.fileUrl,
      });
    } catch (err: any) {
      setActionMsg(err?.message || 'Unable to resolve this lecture.');
    } finally {
      setResolvingId(null);
    }
  };

  const removeDemoRow = (id: string) => {
    setRemovedDemoIds((prev) => {
      const next = [...prev, id];
      try {
        localStorage.setItem(SA_SAVED_DEMO_DOWNLOADS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) => b.title.toLowerCase().includes(q) || b.category.toLowerCase().includes(q)
    );
  }, [batches, batchSearch]);

  const mockScore = useMemo(() => {
    return CTET_MOCK_QUESTIONS.reduce((acc, q, idx) => {
      return mockAnswers[idx] === q.ans ? acc + 1 : acc;
    }, 0);
  }, [mockAnswers]);

  const visibleDemoDownloads = useMemo(() => {
    const q = dlSearch.trim().toLowerCase();
    return DEFAULT_SA_DEMO_ROWS.filter((r) => {
      if (removedDemoIds.includes(r.id)) return false;
      if (dlFilter !== r.kind) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.subject.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [dlFilter, dlSearch, removedDemoIds]);

  const visibleRealDownloads = useMemo(() => {
    const q = dlSearch.trim().toLowerCase();
    return offlineItems.filter((it) => {
      const isPdf = it.format === 'pdf';
      if (dlFilter === 'Videos' && isPdf) return false;
      if (dlFilter === 'PDFs' && !isPdf) return false;
      if (q && !it.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [offlineItems, dlFilter, dlSearch]);

  // White Header Bar with Sky-Blue SACHIN ACADEMY Square Emblem + Bell
  const renderHeader = () => (
    <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          {tileSection !== 'grid' || activeCourse ? (
            <button
              type="button"
              onClick={() => {
                if (activeCourse) {
                  if (folderStack.length > 1) {
                    const next = folderStack.slice(0, -1);
                    setFolderStack(next);
                    void loadFolderItems(
                      activeCourse.id,
                      contentTabId,
                      next[next.length - 1]?.id || '0'
                    );
                  } else {
                    setActiveCourse(null);
                  }
                } else {
                  setTileSection('grid');
                }
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-[var(--bg-secondary)] text-slate-800 dark:text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowDrawer((v) => !v)}
              aria-label="Toggle menu"
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-[var(--bg-secondary)] text-slate-800 dark:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Centered Sky-Blue Square SACHIN ACADEMY Badge matching Screenshot */}
        <button
          type="button"
          onClick={() => {
            setActiveCourse(null);
            setTileSection('grid');
            setBottomTab('home');
          }}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-10 w-11 flex-col items-center justify-center rounded-xl bg-[#93D5FA] px-1 text-center shadow-sm">
            <span className="font-['Sora'] text-[10px] font-black leading-none text-[#DC2626]">
              SACHIN
            </span>
            <span className="mt-0.5 text-[7px] font-extrabold leading-none tracking-tight text-slate-900">
              ACADEMY
            </span>
          </div>
          <div className="hidden sm:block text-left leading-tight">
            <div className="font-['Sora'] text-sm font-black text-slate-900 dark:text-white">
              SACHIN ACADEMY
            </div>
            <div className="text-[10px] font-bold text-[#0284C7]">
              India&apos;s No. 1 Teaching Academy
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBottomTab('ai')}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition ${
              bottomTab === 'ai'
                ? 'bg-[#0284C7] text-white'
                : 'bg-[#E0F2FE] text-[#0369A1] hover:bg-[#0284C7] hover:text-white'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Sachin AI</span>
          </button>

          <button
            type="button"
            onClick={() => setBottomTab('purchases')}
            aria-label="Notifications & Batches"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-[var(--bg-secondary)] text-slate-800 dark:text-white"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#DC2626]" />
          </button>
        </div>
      </div>

      {showDrawer && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-[var(--card-border)] px-4 py-2.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setBottomTab('purchases');
              setShowDrawer(false);
            }}
            className="rounded-lg bg-[#0284C7] px-3 py-1.5 font-bold text-white"
          >
            All {batches.length || 20} Batches
          </button>
          <button
            type="button"
            onClick={() => {
              setBottomTab('home');
              setTileSection('mock-test');
              setShowDrawer(false);
            }}
            className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-slate-950"
          >
            CTET Mock Test
          </button>
          <button
            type="button"
            onClick={() => {
              setBottomTab('ai');
              setShowDrawer(false);
            }}
            className="rounded-lg bg-slate-100 dark:bg-[var(--bg-secondary)] px-3 py-1.5 font-bold text-slate-800 dark:text-white"
          >
            Sachin Academy AI
          </button>
        </div>
      )}
    </div>
  );

  // 3-Tab Bottom Navigation matching Screenshot: Home | Purchases | Downloads
  const renderBottomNav = () => (
    <div className="sticky bottom-2 z-20 mx-auto max-w-xl rounded-2xl border border-slate-200/90 dark:border-[var(--card-border)] bg-white/95 dark:bg-[var(--card-bg)]/95 backdrop-blur-md shadow-lg">
      <div className="grid grid-cols-3 items-center py-1.5">
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'purchases', label: 'Purchases', icon: ShoppingBag },
            { id: 'downloads', label: 'Downloads', icon: Download },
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
                setBottomTab(tab.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-bold transition ${
                active
                  ? 'text-[#0284C7]'
                  : 'text-slate-400 dark:text-[var(--text-tertiary)] hover:text-slate-700'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderBatchesGrid = () => (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-4 shadow-sm">
        <div>
          <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
            Paid Courses &amp; Teaching Batches ({batches.length})
          </h2>
          <p className="text-xs text-slate-500">
            CTET Paper 1 &amp; 2, BPSC TRE 4.0, KVS, SuperTET, UP TGT/PGT
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={batchSearch}
              onChange={(e) => setBatchSearch(e.target.value)}
              placeholder="Search CTET / KVS / BPSC..."
              className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-white focus:border-[#0284C7] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadBatches(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loadingBatches ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] py-12 gap-2 text-xs text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#0284C7]" />
          <span>Syncing Sachin Academy batches...</span>
        </div>
      ) : batchesError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-2.5">
          <p className="text-xs font-semibold text-red-500">{batchesError}</p>
          <button
            type="button"
            onClick={() => void loadBatches(true)}
            className="rounded-xl bg-[#0284C7] px-4 py-2 text-xs font-bold text-white"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBatches.map((batch) => (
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
              className="group overflow-hidden rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm hover:border-[#0284C7] transition cursor-pointer flex flex-col"
            >
              <div className="aspect-video w-full overflow-hidden bg-slate-900">
                {batch.thumbnail && !brokenImages[batch.id] ? (
                  <img
                    src={batch.thumbnail}
                    alt={batch.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setBrokenImages((prev) => ({ ...prev, [batch.id]: true }))}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#93D5FA]/20 p-4 text-center text-xs font-extrabold text-[#0369A1]">
                    {batch.title}
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[#0284C7]">{batch.category}</div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                    {batch.title}
                  </h3>
                </div>
                <span className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] py-2 text-xs font-black text-slate-950 transition">
                  <Play className="h-3 w-3 fill-current" />
                  <span>Open Batch</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-4">
      {renderHeader()}

      {/* COURSE EXPLORER */}
      {activeCourse ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold text-[#0284C7]">
                Sachin Academy · {activeCourse.category}
              </div>
              <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                {folderStack[folderStack.length - 1]?.title || activeCourse.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveCourse(null)}
              className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
            >
              All Courses
            </button>
          </div>

          {actionMsg && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs font-semibold text-amber-600">
              {actionMsg}
            </div>
          )}

          {loadingContent ? (
            <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-[#0284C7]" />
              <span>Loading Sachin Academy subjects &amp; lectures...</span>
            </div>
          ) : contentError ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 text-center space-y-4">
              <GraduationCap className="h-9 w-9 mx-auto text-[#0284C7]" />
              <div className="space-y-1">
                <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  Upstream Lecture Server Syncing
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
                  {contentError}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void loadFolderItems(
                      activeCourse.id,
                      contentTabId,
                      folderStack[folderStack.length - 1]?.id || '0'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] px-4 py-2 text-xs font-bold"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAiInitialPrompt(
                      `${activeCourse.title} ke CDP, Pedagogy Tag Words, aur important topics ke revision notes + 5 CTET PYQs do.`
                    );
                    setActiveCourse(null);
                    setBottomTab('ai');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0284C7] px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>Study This Batch in Sachin AI</span>
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">No items in this folder.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {items.map((item) => (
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
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-3.5 hover:border-[#0284C7] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0284C7]/12 text-[#0284C7]">
                      {item.kind === 'folder' ? (
                        <Folder className="h-5 w-5" />
                      ) : item.kind === 'pdf' ? (
                        <FileText className="h-5 w-5" />
                      ) : (
                        <Play className="h-5 w-5" />
                      )}
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                      {item.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.kind === 'video' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openLectureDownloadModal({
                            batchId: `inst_sachin-academy_${activeCourse.id}`,
                            batchName: activeCourse.title,
                            subjectId: 'sachin-academy',
                            subjectName: 'Sachin Academy',
                            topicId: '0',
                            videoId: item.entityId,
                            title: item.title,
                            videoImg: item.thumbnail,
                            videoType: 'institute',
                            playType: 'Lecture',
                            rawVideoUrl: item.directUrl,
                            branch: 'institute',
                            instituteName: 'Sachin Academy',
                            ref: 'sachin-academy',
                          });
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span className="rounded-lg bg-[#FACC15] px-3 py-1.5 text-[11px] font-black text-slate-950">
                      {resolvingId === item.entityId ? '...' : item.kind === 'folder' ? 'Open' : 'Watch'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : bottomTab === 'ai' ? (
        /* TAB: SACHIN ACADEMY AI */
        <StudyAiPanel
          variant="page"
          aiPersona="sachin-academy"
          scopeKey="institute:sachin-academy"
          initialPrompt={aiInitialPrompt}
          onConsumeInitialPrompt={() => setAiInitialPrompt(null)}
          context={{
            batchName: 'Sachin Academy',
            branch: 'sachin-academy',
          }}
        />
      ) : bottomTab === 'purchases' ? (
        /* TAB: PURCHASES -> ALL 20 SACHIN ACADEMY BATCHES */
        renderBatchesGrid()
      ) : bottomTab === 'downloads' ? (
        /* TAB: DOWNLOADS (Matches Screenshot_20261211_112616 pixel-for-pixel!) */
        <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="font-['Sora'] text-xl font-black text-slate-900 dark:text-white">
              Downloads
            </h1>
            <span className="text-xs font-bold text-[#DC2626]">
              India&apos;s No. 1 Teaching Academy
            </span>
          </div>

          {/* Videos | PDFs Underline Tabs */}
          <div className="flex items-center gap-6 border-b border-slate-200 dark:border-[var(--card-border)] pb-2">
            {(['Videos', 'PDFs'] as const).map((tab) => {
              const active = dlFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDlFilter(tab)}
                  className={`relative pb-1 text-sm font-extrabold transition ${
                    active ? 'text-slate-900 dark:text-white' : 'text-slate-400'
                  }`}
                >
                  <span>{tab}</span>
                  {active && (
                    <span className="absolute -bottom-2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-slate-900 dark:bg-white" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative">
            <input
              type="text"
              value={dlSearch}
              onChange={(e) => setDlSearch(e.target.value)}
              placeholder="Search"
              className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-100/80 dark:bg-[var(--bg-secondary)] py-2.5 pl-4 pr-10 text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:border-[#0284C7] focus:outline-none"
            />
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          </div>

          {/* Real Offline Vault Downloads first */}
          {visibleRealDownloads.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-3.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/50 dark:bg-[var(--bg-secondary)] p-3"
            >
              <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0284C7] to-[#0369A1] text-[10px] font-black text-white p-1 text-center">
                {item.format.toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {item.title}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setBottomTab('ai')}
                    className="rounded-lg bg-[#FACC15] hover:bg-[#EAB308] px-5 py-1.5 text-xs font-black text-slate-950 shadow-sm"
                  >
                    Watch
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteOfflineLecture(item.id)}
                    className="text-xs font-bold text-[#DC2626] hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* Sachin Sir Class Thumbnails matching Screenshot */}
          <div className="space-y-3">
            {visibleDemoDownloads.map((row) => (
              <div
                key={row.id}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--bg-secondary)] p-3 shadow-sm"
              >
                <div
                  className={`flex h-16 w-28 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br ${row.color} p-2 text-center text-white shadow-sm`}
                >
                  <span className="text-[9px] font-black uppercase tracking-wider leading-tight">
                    {row.badge}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {row.title}
                  </div>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setAiInitialPrompt(
                          `"${row.title}" (${row.subject}) ka complete CTET revision lecture summary, positive/negative tag words aur 5 practice MCQs do.`
                        );
                        setBottomTab('ai');
                      }}
                      className="rounded-lg bg-[#FACC15] hover:bg-[#EAB308] px-6 py-1.5 text-xs font-black text-slate-950 shadow-sm transition"
                    >
                      Watch
                    </button>
                    <button
                      type="button"
                      onClick={() => removeDemoRow(row.id)}
                      className="text-xs font-bold text-[#DC2626] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* TAB: HOME (Matches Screenshot_20261211_112610) */
        <div className="space-y-5">
          {tileSection === 'grid' && (
            <>
              {/* Amber-Yellow Diagonal CTET JAN 2024 Hero Banner */}
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FEF08A] via-[#FACC15] to-[#EAB308] p-5 sm:p-6 text-slate-950 shadow-md">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-8 space-y-2.5">
                    <div className="inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-white">
                      CTET JAN 2024 · UPDATED
                    </div>
                    <h1 className="font-['Sora'] text-xl sm:text-2xl font-black tracking-tight text-slate-950">
                      PAPER 1 &amp; PAPER 2 BATCH
                    </h1>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Live Classes',
                        'CTET Notes',
                        'CTET Mock Test',
                        'Recorded Videos',
                        'Doubt Classes',
                      ].map((feat) => (
                        <span
                          key={feat}
                          className="rounded-lg bg-white/85 px-2.5 py-1 text-[11px] font-extrabold text-slate-900"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-4 flex flex-col items-start md:items-end justify-between gap-3">
                    <div className="rounded-2xl bg-slate-950 px-4 py-2.5 text-white shadow">
                      <div className="text-[10px] font-bold uppercase text-amber-300">
                        SPECIAL DISCOUNT
                      </div>
                      <div className="flex items-baseline gap-2 tabular-nums">
                        <span className="text-xs text-slate-400 line-through">₹1490</span>
                        <span className="font-['Sora'] text-lg font-black text-[#FACC15]">
                          ₹1190/- Free Here
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBottomTab('purchases')}
                      className="rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] px-5 py-2.5 text-xs font-black text-white shadow transition"
                    >
                      Open {batches.length || 20} Batches →
                    </button>
                  </div>
                </div>
              </div>

              {/* 2x3 White Card Grid matching Screenshot */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setBottomTab('purchases')}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 text-center shadow-sm hover:border-[#0284C7] transition"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/12 text-[#0284C7]">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Paid Courses
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTileSection('mock-test')}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 text-center shadow-sm hover:border-[#0284C7] transition"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
                    <ClipboardCheck className="h-6 w-6" />
                  </div>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    MOCK TEST
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTileSection('class-pdfs')}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 text-center shadow-sm hover:border-[#0284C7] transition"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600">
                    <FileText className="h-6 w-6" />
                  </div>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Class PDFs
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTileSection('syllabus')}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 text-center shadow-sm hover:border-[#0284C7] transition"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600">
                    <Layers className="h-6 w-6" />
                  </div>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Syllabus
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTileSection('batches-grid')}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 text-center shadow-sm hover:border-[#0284C7] transition"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/12 text-purple-600">
                    <Video className="h-6 w-6" />
                  </div>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Batch Lectures
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTileSection('ctet-website')}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 text-center shadow-sm hover:border-[#0284C7] transition"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600">
                    <Globe className="h-6 w-6" />
                  </div>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    CTET Website
                  </span>
                </button>
              </div>

              <div className="text-center font-['Sora'] text-sm sm:text-base font-black italic text-[#DC2626]">
                India&apos;s No. 1 Teaching Academy
              </div>
            </>
          )}

          {tileSection === 'mock-test' && (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    CTET Paper 1 &amp; 2 Mock Test (CDP &amp; Pedagogy)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Score: {mockScore} / {CTET_MOCK_QUESTIONS.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTileSection('grid')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
                >
                  Back
                </button>
              </div>
              <div className="space-y-3">
                {CTET_MOCK_QUESTIONS.map((qItem, idx) => {
                  const picked = mockAnswers[idx];
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4 space-y-2.5"
                    >
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        Q{idx + 1}. {qItem.q}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {qItem.opts.map((opt, oIdx) => {
                          const isCorrect = qItem.ans === oIdx;
                          const isSelected = picked === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setMockAnswers((prev) => ({ ...prev, [idx]: oIdx }))}
                              className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                                picked === undefined
                                  ? 'border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] hover:border-[#0284C7]'
                                  : isCorrect
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : isSelected
                                  ? 'border-rose-500 bg-rose-500/15 text-rose-600'
                                  : 'border-slate-200 dark:border-[var(--card-border)] opacity-70'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {picked !== undefined && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          {qItem.exp}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tileSection === 'class-pdfs' && (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Sachin Academy Class PDFs &amp; Tag Words
                </h2>
                <button
                  type="button"
                  onClick={() => setTileSection('grid')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
                >
                  Back
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CTET_PDF_CAPSULES.map((c) => (
                  <div
                    key={c.title}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4"
                  >
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {c.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">{c.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAiInitialPrompt(`${c.title} ka complete PDF style revision notes do.`);
                        setBottomTab('ai');
                      }}
                      className="rounded-xl bg-[#0284C7] py-2 text-xs font-extrabold text-white"
                    >
                      Open Notes in Sachin AI
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tileSection === 'syllabus' && (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  CTET Paper 1 &amp; 2 Complete Syllabus (150 Marks)
                </h2>
                <button
                  type="button"
                  onClick={() => setTileSection('grid')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
                >
                  Back
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CTET_SYLLABUS.map((s) => (
                  <div
                    key={s.name}
                    className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4 space-y-1.5"
                  >
                    <div className="text-[11px] font-extrabold text-[#0284C7]">{s.marks}</div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{s.name}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{s.topics}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tileSection === 'batches-grid' && renderBatchesGrid()}

          {tileSection === 'ctet-website' && (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  CTET Exam Info &amp; Qualifying Marks
                </h2>
                <button
                  type="button"
                  onClick={() => setTileSection('grid')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
                >
                  Back
                </button>
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                <li>• Total Questions: 150 MCQs (1 mark each, No Negative Marking)</li>
                <li>• Qualifying Score: 90/150 (60%) for General; 82/150 (55%) for Reserved Categories</li>
                <li>• Certificate Validity: Lifetime across CBSE, KVS, NVS, DSSSB &amp; State schools</li>
              </ul>
            </div>
          )}
        </div>
      )}

      {renderBottomNav()}
    </div>
  );
};
