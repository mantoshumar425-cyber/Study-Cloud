import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Bot,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Folder,
  GraduationCap,
  HelpCircle,
  Home,
  KeyRound,
  Layers,
  Loader2,
  Menu,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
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

interface RwaPortalProps {
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

interface RwaBatchItem {
  id: string;
  title: string;
  thumbnail: string;
  category: string;
  videoCount?: number;
  pdfCount?: number;
}

interface RwaContentItem {
  id: string;
  entityId: string;
  title: string;
  kind: 'folder' | 'video' | 'pdf' | 'test';
  thumbnail: string;
  durationSeconds?: number;
  directUrl?: string;
  counts?: {
    folders: number;
    videos: number;
    pdfs: number;
    tests: number;
  };
}

type RwaBottomTab = 'home' | 'new' | 'downloads' | 'help';
type RwaSectionMode =
  | 'grid'
  | 'paid-classes'
  | 'free-courses'
  | 'weekly-tests'
  | 'test-series'
  | 'pdf-notes'
  | 'books'
  | 'syllabus'
  | 'timetable'
  | 'pyq';

const RWA_TOKEN_KEY = 'sc_rwa_token_v1';

const RWA_CAROUSEL_SLIDES = [
  {
    eyebrow: 'WELCOME TO',
    title: 'ROJGAR WITH ANKIT APPLICATION',
    subtitle: 'SSC GD · UP Police Constable & SI · Delhi Police · Railway · Teaching',
    badges: ['FREE WEEKLY TEST', 'PDF CLASS NOTES', 'TEST SERIES'],
  },
  {
    eyebrow: 'SUNDAY SPECIAL',
    title: 'FREE WEEKLY MOCK TEST & ANALYSIS',
    subtitle: 'Attempt timed SSC GD, UP Police & RPF tests with full Hindi/Hinglish explanations',
    badges: ['ALL INDIA RANK', 'FULL SOLUTION', 'ZERO FEE'],
  },
  {
    eyebrow: 'RWA CLASSROOM',
    title: 'PAID & FREE RECORDED BATCHES',
    subtitle: 'Connect your RWA OTP anytime or use RWA AI Mentor for instant Maths & Hindi doubts',
    badges: ['ANKIT SIR SPECIAL', 'CLASS NOTES PDF', '24×7 RWA AI'],
  },
];

const RWA_WEEKLY_TEST_QUESTIONS = [
  {
    q: 'An object bought for ₹800 is sold for ₹920. What is the profit percentage?',
    opts: ['15%', '12%', '18%', '20%'],
    ans: 0,
    exp: 'Profit = 920 - 800 = ₹120. Profit % = (120 / 800) × 100 = 15%.',
  },
  {
    q: 'Which Article of the Indian Constitution provides Right to Constitutional Remedies?',
    opts: ['Article 32', 'Article 19', 'Article 21', 'Article 44'],
    ans: 0,
    exp: 'Article 32 empowers citizens to move the Supreme Court for enforcement of Fundamental Rights.',
  },
  {
    q: '"नीलकंठ" शब्द में कौन सा समास है? (Hindi Grammar)',
    opts: ['बहुव्रीहि समास', 'द्विगु समास', 'अव्ययीभाव समास', 'द्वंद्व समास'],
    ans: 0,
    exp: 'नीला है कंठ जिसका अर्थात् शिव जी — अन्य पद प्रधान होने से बहुव्रीहि समास।',
  },
  {
    q: 'Find the next number in series: 3, 7, 15, 31, 63, ?',
    opts: ['127', '125', '126', '131'],
    ans: 0,
    exp: 'Pattern is ×2 + 1: 63 × 2 + 1 = 127.',
  },
  {
    q: 'Which river is known as the "Sorrow of Bihar"?',
    opts: ['Kosi', 'Damodar', 'Gandak', 'Son'],
    ans: 0,
    exp: 'River Kosi is called the Sorrow of Bihar due to frequent course shifts and floods.',
  },
];

const RWA_STATIC_NOTES = [
  {
    title: 'Hindi Vyakaran: Sandhi, Samas, Ras & Alankar Capsule',
    tag: 'PDF Class Notes',
    summary:
      'Complete 10-minute revision of Swar/Vyanjan Sandhi, all 6 Samas types, and UP Police / SSC GD PYQ examples.',
  },
  {
    title: 'Maths Desi Short-Tricks: Profit-Loss, SI/CI & Mensuration',
    tag: 'PDF Class Notes',
    summary:
      'RWA classroom ratio & tree method formulas for Compound Interest, Time & Work, and 2D/3D Cylinder-Cone.',
  },
  {
    title: 'UP Special GK & Static GK Marathon Sheet',
    tag: 'Books & Notes',
    summary:
      'UP districts, rivers, GI tags, folk dances, census highlights, and Police administration basics.',
  },
  {
    title: 'Reasoning Verbal & Non-Verbal Pattern Bank',
    tag: 'PYQ Digest',
    summary:
      'Dice opposite-face trick, Calendar odd-days table, Clock angle formula |30H - 5.5M|, and Syllogism Venn rules.',
  },
];

const RWA_TIMETABLE = [
  { time: '07:00 AM', subject: 'Current Affairs & Static GK', exam: 'All Exams' },
  { time: '09:00 AM', subject: 'Maths Arithmetic Foundation', exam: 'SSC GD / Police' },
  { time: '11:00 AM', subject: 'Reasoning Speed Practice', exam: 'UPPBPB / RPF' },
  { time: '04:00 PM', subject: 'Hindi Vyakaran & Sahitya', exam: 'UP Police / GD' },
  { time: '07:00 PM', subject: 'GS & Constitution Practice Set', exam: 'SSC / Delhi Police' },
];

async function safeJson(res: Response): Promise<any> {
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    throw new Error('Upstream returned non-JSON data. Tap Sync to retry.');
  }
}

export const RwaPortal: React.FC<RwaPortalProps> = ({ onPlayLecture }) => {
  const [bottomTab, setBottomTab] = useState<RwaBottomTab>('home');
  const [sectionMode, setSectionMode] = useState<RwaSectionMode>('grid');
  const [slideIdx, setSlideIdx] = useState(0);
  const [showDrawer, setShowDrawer] = useState(false);

  // RWA Batches & Explorer
  const [batches, setBatches] = useState<RwaBatchItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [batchSearch, setBatchSearch] = useState('');

  const [activeCourse, setActiveCourse] = useState<RwaBatchItem | null>(null);
  const [contentTabId, setContentTabId] = useState('rwa');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; title: string }>>([]);
  const [items, setItems] = useState<RwaContentItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // RWA Mobile OTP Auth
  const [rwaToken, setRwaToken] = useState<string>(() => {
    try {
      return localStorage.getItem(RWA_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showOtpBox, setShowOtpBox] = useState(false);
  const [rwaPhone, setRwaPhone] = useState('');
  const [rwaOtp, setRwaOtp] = useState('');
  const [rwaOtpSent, setRwaOtpSent] = useState(false);
  const [rwaAuthBusy, setRwaAuthBusy] = useState(false);
  const [rwaAuthMsg, setRwaAuthMsg] = useState<string | null>(null);

  // Weekly Test Interactive State
  const [testAnswers, setTestAnswers] = useState<Record<number, number>>({});
  const [aiPrompt, setAiPrompt] = useState<string | null>(null);

  // Offline Vault Downloads for RWA
  const [offlineItems, setOfflineItems] = useState<OfflineLectureMeta[]>([]);
  const [downloadSearch, setDownloadSearch] = useState('');

  const loadOfflineItems = async () => {
    const all = await listOfflineLectureMeta();
    const rwaOnly = all.filter(
      (it) =>
        (it.instituteName || '').toLowerCase().includes('rojgar') ||
        (it.instituteName || '').toLowerCase().includes('rwa') ||
        (it.batchName || '').toLowerCase().includes('rwa')
    );
    setOfflineItems(rwaOnly.length > 0 ? rwaOnly : all.slice(0, 12));
  };

  const loadBatches = async (force = false) => {
    setLoadingBatches(true);
    setBatchesError(null);
    try {
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/rwa/batches${force ? '?refresh=1' : ''}`,
        {
          cacheKey: 'rwa:batches:v1',
          force,
          label: 'RWA',
          onBackgroundUpdate: (fresh) => {
            if (Array.isArray(fresh?.batches)) setBatches(fresh.batches);
          },
        }
      );
      setBatches(Array.isArray(data.batches) ? data.batches : []);
    } catch (err: any) {
      setBatchesError(err?.message || 'RWA batches sync failed.');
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

  useEffect(() => {
    const t = window.setInterval(() => {
      setSlideIdx((p) => (p + 1) % RWA_CAROUSEL_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(t);
  }, []);

  const loadFolderItems = async (courseId: string, tabId: string, folderId: string) => {
    setLoadingContent(true);
    setContentError(null);
    try {
      const headers: Record<string, string> = {};
      if (rwaToken) headers['x-rwa-token'] = rwaToken;
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/rwa/course/${encodeURIComponent(
          courseId
        )}/content?tabId=${encodeURIComponent(tabId)}&folderId=${encodeURIComponent(
          folderId
        )}&page=1`,
        {
          cacheKey: `rwa:cnt:${courseId}:${tabId}:${folderId}`,
          headers: Object.keys(headers).length > 0 ? headers : undefined,
          force: Boolean(rwaToken),
          persist: !rwaToken,
          label: 'RWA',
        }
      );
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (err: any) {
      if (err?.requiresAuth) setShowOtpBox(true);
      setContentError(err?.message || 'Failed to load batch content.');
    } finally {
      setLoadingContent(false);
    }
  };

  const openCourse = async (batch: RwaBatchItem) => {
    setActiveCourse(batch);
    setFolderStack([{ id: '0', title: batch.title }]);
    setLoadingContent(true);
    setContentError(null);
    try {
      const headers: Record<string, string> = {};
      if (rwaToken) headers['x-rwa-token'] = rwaToken;
      const ovData = await fastInstituteFetchJson<any>(
        `/api/platform/institute/rwa/course/${encodeURIComponent(batch.id)}/overview?includeRoot=1`,
        {
          cacheKey: `rwa:ov:${batch.id}`,
          headers: Object.keys(headers).length > 0 ? headers : undefined,
          force: Boolean(rwaToken),
          persist: !rwaToken,
          label: 'RWA',
        }
      );
      const tabId = String(ovData?.contentTabId || 'rwa');
      const rootId = String(ovData?.rootFolderId || '0');
      setContentTabId(tabId);
      setFolderStack([{ id: rootId, title: batch.title }]);
      if (ovData?.rootContent?.success && Array.isArray(ovData.rootContent.items)) {
        if (!rwaToken && ovData.rootContent.items.length > 0) {
          setFastCached(`rwa:cnt:${batch.id}:${tabId}:${rootId}`, ovData.rootContent, true);
        }
        setItems(ovData.rootContent.items);
        setLoadingContent(false);
        return;
      }
      await loadFolderItems(batch.id, tabId, rootId);
    } catch (err: any) {
      setContentError(err?.message || 'Could not open this RWA course.');
      setLoadingContent(false);
    }
  };

  const handleOpenMediaItem = async (item: RwaContentItem) => {
    if (!activeCourse) return;
    if (item.kind === 'folder') {
      setFolderStack((prev) => [...prev, { id: item.entityId, title: item.title }]);
      void loadFolderItems(activeCourse.id, contentTabId, item.entityId);
      return;
    }
    if (item.kind === 'pdf' && item.directUrl) {
      openPdfViewer(item.directUrl, item.title, 'rwa');
      return;
    }
    setResolvingId(item.entityId);
    setActionMsg(null);
    try {
      const res = await instituteFetch(
        `/api/platform/institute/rwa/resolve?courseId=${encodeURIComponent(
          activeCourse.id
        )}&contentId=${encodeURIComponent(item.entityId)}${item.kind === 'pdf' ? '&kind=pdf' : ''}`
      );
      const data = await safeJson(res);
      if (!res.ok || !data?.success || !data?.fileUrl) {
        throw new Error(data?.message || 'Media link unavailable for this RWA lecture.');
      }
      if (data.isPdf) {
        openPdfViewer(data.fileUrl, data.title || item.title, 'rwa');
        return;
      }
      const cur = folderStack[folderStack.length - 1];
      onPlayLecture({
        batchId: `inst_rwa_${activeCourse.id}`,
        batchName: activeCourse.title,
        subjectId: folderStack[1]?.id || 'rwa',
        subjectName: folderStack[1]?.title || 'Rojgar With Ankit',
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
      setActionMsg(err?.message || 'Unable to resolve this RWA lecture.');
    } finally {
      setResolvingId(null);
    }
  };

  const handleRwaAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRwaAuthBusy(true);
    setRwaAuthMsg(null);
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
      const data = await safeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'RWA OTP request failed.');
      }
      if (!rwaOtpSent) {
        setRwaOtpSent(true);
        setRwaAuthMsg('OTP sent to your mobile number!');
      } else if (data.token) {
        try {
          localStorage.setItem(RWA_TOKEN_KEY, data.token);
        } catch {
          // ignore
        }
        setRwaToken(data.token);
        setShowOtpBox(false);
        setRwaAuthMsg('Connected with RWA account!');
        void loadBatches(true);
      }
    } catch (err: any) {
      setRwaAuthMsg(err?.message || 'RWA verification failed.');
    } finally {
      setRwaAuthBusy(false);
    }
  };

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) => b.title.toLowerCase().includes(q) || b.category.toLowerCase().includes(q)
    );
  }, [batches, batchSearch]);

  const weeklyScore = useMemo(() => {
    return RWA_WEEKLY_TEST_QUESTIONS.reduce((acc, q, idx) => {
      return testAnswers[idx] === q.ans ? acc + 1 : acc;
    }, 0);
  }, [testAnswers]);

  const activeSlide = RWA_CAROUSEL_SLIDES[slideIdx] || RWA_CAROUSEL_SLIDES[0];

  // Top White RWA Header with centered Circular Red-Ring Emblem + Bell
  const renderRwaHeader = () => (
    <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          {sectionMode !== 'grid' || activeCourse ? (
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
                  setSectionMode('grid');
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
              aria-label="Toggle quick options"
              className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-[var(--bg-secondary)] text-slate-800 dark:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Centered RWA Circular Red-Ring Emblem */}
        <button
          type="button"
          onClick={() => {
            setActiveCourse(null);
            setSectionMode('grid');
            setBottomTab('home');
          }}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#DC2626] bg-white p-0.5 shadow-sm overflow-hidden">
            <img
              src="https://i.ibb.co/rPSSc1D/IMG-4132.png"
              alt="RWA"
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          <div className="text-left leading-tight">
            <div className="font-['Sora'] text-xs sm:text-sm font-black tracking-wide text-[#DC2626]">
              ROJGAR WITH ANKIT
            </div>
            <div className="text-[10px] font-bold text-slate-500">RWA Study Portal</div>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowOtpBox((v) => !v)}
            title="Connect RWA OTP"
            className={`hidden sm:inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold border transition ${
              rwaToken
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600'
                : 'border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] text-slate-700 dark:text-slate-200'
            }`}
          >
            <KeyRound className="h-3 w-3" />
            <span>{rwaToken ? 'Connected' : 'OTP Login'}</span>
          </button>

          <button
            type="button"
            onClick={() => setBottomTab('new')}
            aria-label="RWA Updates"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-[var(--bg-secondary)] text-slate-700 dark:text-white"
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
              setShowOtpBox(true);
              setShowDrawer(false);
            }}
            className="rounded-lg bg-[#DC2626] px-3 py-1.5 font-bold text-white"
          >
            RWA OTP Login
          </button>
          <button
            type="button"
            onClick={() => {
              void loadBatches(true);
              setShowDrawer(false);
            }}
            className="rounded-lg bg-slate-100 dark:bg-[var(--bg-secondary)] px-3 py-1.5 font-bold text-slate-800 dark:text-white"
          >
            Sync Latest Batches
          </button>
          <button
            type="button"
            onClick={() => {
              setBottomTab('help');
              setShowDrawer(false);
            }}
            className="rounded-lg bg-slate-100 dark:bg-[var(--bg-secondary)] px-3 py-1.5 font-bold text-slate-800 dark:text-white"
          >
            Open RWA AI
          </button>
        </div>
      )}
    </div>
  );

  // 4-Tab RWA Bottom Navigation: Home | New | Downloads | Help
  const renderRwaBottomNav = () => (
    <div className="sticky bottom-2 z-20 mx-auto max-w-2xl rounded-2xl border border-slate-200/90 dark:border-[var(--card-border)] bg-white/95 dark:bg-[var(--card-bg)]/95 backdrop-blur-md shadow-lg">
      <div className="grid grid-cols-4 items-center py-1.5">
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'new', label: 'New', icon: Sparkles },
            { id: 'downloads', label: 'Downloads', icon: Download },
            { id: 'help', label: 'Help', icon: HelpCircle },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = bottomTab === tab.id;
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
                  ? 'text-[#DC2626]'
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

  const renderRwaBatchesBody = (title: string) => (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-4 shadow-sm">
        <div>
          <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
            {title}
          </h2>
          <p className="text-xs text-slate-500">
            {batches.length > 0
              ? `${batches.length} RWA batches ready — watch lectures & PDFs.`
              : 'Connect your RWA OTP or browse free RWA AI modules below.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={batchSearch}
              onChange={(e) => setBatchSearch(e.target.value)}
              placeholder="Search RWA batch..."
              className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-white focus:border-[#DC2626] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadBatches(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] text-slate-700 dark:text-white"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loadingBatches ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] py-12 gap-2 text-xs text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#DC2626]" />
          <span>Syncing Rojgar With Ankit batches...</span>
        </div>
      ) : batchesError || filteredBatches.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-6 text-center space-y-3">
          <GraduationCap className="h-9 w-9 mx-auto text-[#DC2626]" />
          <div className="space-y-1">
            <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              {batchesError ? 'RWA Server Sync Notice' : 'Connect RWA Account or Try RWA AI'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {batchesError ||
                'RWA public server par abhi free batches empty hain. Apna RWA mobile OTP connect karein ya Weekly Test & RWA AI Mentor use karein.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setShowOtpBox(true)}
              className="rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-extrabold text-white"
            >
              Connect via RWA OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setBottomTab('help');
              }}
              className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] px-4 py-2 text-xs font-extrabold text-slate-800 dark:text-white"
            >
              Open RWA AI Mentor
            </button>
          </div>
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
              className="group overflow-hidden rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm hover:border-[#DC2626] transition cursor-pointer"
            >
              <div className="aspect-video w-full overflow-hidden bg-slate-900">
                {batch.thumbnail ? (
                  <img
                    src={batch.thumbnail}
                    alt={batch.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#DC2626]/10 text-xs font-extrabold text-[#DC2626] p-4 text-center">
                    {batch.title}
                  </div>
                )}
              </div>
              <div className="p-4 space-y-2">
                <div className="text-[11px] font-bold text-[#DC2626]">{batch.category}</div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                  {batch.title}
                </h3>
                <div className="pt-1">
                  <span className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[#DC2626] py-2 text-xs font-extrabold text-white">
                    <Play className="h-3 w-3 fill-current" />
                    <span>Open Batch</span>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-4">
      {renderRwaHeader()}

      {/* Optional RWA OTP Panel */}
      {showOtpBox && (
        <form
          onSubmit={handleRwaAuthSubmit}
          className="rounded-2xl border border-[#DC2626]/30 bg-white dark:bg-[var(--card-bg)] p-4 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#DC2626]">
              <KeyRound className="h-4 w-4" />
              <span>Connect Rojgar With Ankit (RWA) Mobile OTP</span>
            </div>
            <button
              type="button"
              onClick={() => setShowOtpBox(false)}
              className="text-xs font-bold text-slate-500"
            >
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="tel"
              value={rwaPhone}
              onChange={(e) => setRwaPhone(e.target.value)}
              placeholder="10-digit RWA registered mobile"
              className="flex-1 min-w-[180px] rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            {rwaOtpSent && (
              <input
                type="text"
                value={rwaOtp}
                onChange={(e) => setRwaOtp(e.target.value)}
                placeholder="Enter OTP"
                className="w-32 rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            )}
            <button
              type="submit"
              disabled={rwaAuthBusy}
              className="rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-60"
            >
              {rwaAuthBusy ? 'Wait...' : rwaOtpSent ? 'Verify OTP' : 'Send OTP'}
            </button>
          </div>
          {rwaAuthMsg && (
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{rwaAuthMsg}</p>
          )}
        </form>
      )}

      {/* COURSE EXPLORER */}
      {activeCourse ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold text-[#DC2626]">RWA · {activeCourse.category}</div>
              <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                {folderStack[folderStack.length - 1]?.title || activeCourse.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveCourse(null)}
              className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
            >
              All Batches
            </button>
          </div>

          {actionMsg && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-xs font-semibold text-amber-600">
              {actionMsg}
            </div>
          )}

          {loadingContent ? (
            <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-[#DC2626]" />
              <span>Loading RWA folders &amp; lectures...</span>
            </div>
          ) : contentError ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-center space-y-2.5">
              <p className="text-xs font-semibold text-red-500">{contentError}</p>
              <button
                type="button"
                onClick={() =>
                  void loadFolderItems(
                    activeCourse.id,
                    contentTabId,
                    folderStack[folderStack.length - 1]?.id || '0'
                  )
                }
                className="rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-bold text-white"
              >
                Retry
              </button>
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
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-3.5 hover:border-[#DC2626] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DC2626]/12 text-[#DC2626]">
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
                            batchId: `inst_rwa_${activeCourse.id}`,
                            batchName: activeCourse.title,
                            subjectId: 'rwa',
                            subjectName: 'Rojgar With Ankit',
                            topicId: '0',
                            videoId: item.entityId,
                            title: item.title,
                            videoImg: item.thumbnail,
                            videoType: 'institute',
                            playType: 'Lecture',
                            rawVideoUrl: item.directUrl,
                            branch: 'institute',
                            instituteName: 'Rojgar With Ankit',
                            ref: 'rwa',
                          });
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span className="rounded-lg bg-[#DC2626] px-2.5 py-1.5 text-[11px] font-extrabold text-white">
                      {resolvingId === item.entityId ? '...' : item.kind === 'folder' ? 'Open' : 'Play'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : bottomTab === 'help' ? (
        /* TAB: HELP -> RWA AI MENTOR */
        <div className="space-y-3">
          <StudyAiPanel
            variant="page"
            aiPersona="rwa"
            scopeKey="institute:rwa"
            initialPrompt={aiPrompt}
            onConsumeInitialPrompt={() => setAiPrompt(null)}
            context={{
              batchName: 'Rojgar With Ankit',
              branch: 'rwa',
            }}
          />
        </div>
      ) : bottomTab === 'downloads' ? (
        /* TAB: DOWNLOADS -> RWA OFFLINE VAULT */
        <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-['Sora'] text-lg font-extrabold text-slate-900 dark:text-white">
              RWA Offline Downloads
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={downloadSearch}
                onChange={(e) => setDownloadSearch(e.target.value)}
                placeholder="Search downloaded lectures..."
                className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs"
              />
            </div>
          </div>

          {offlineItems.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Download className="h-8 w-8 mx-auto text-[#DC2626]" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No offline RWA lectures saved yet
              </p>
              <p className="text-xs text-slate-500">
                Download any lecture from Study Cloud or RWA batches and watch offline here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {offlineItems
                .filter((i) => i.title.toLowerCase().includes(downloadSearch.trim().toLowerCase()))
                .map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.qualityLabel} · {item.format.toUpperCase()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteOfflineLecture(item.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      ) : bottomTab === 'new' ? (
        /* TAB: NEW -> LATEST BATCHES & WEEKLY UPDATES */
        <div className="space-y-4">
          {renderRwaBatchesBody('New Batches & Announcements')}
        </div>
      ) : (
        /* TAB: HOME */
        <div className="space-y-5">
          {sectionMode === 'grid' && (
            <>
              {/* Red-Framed RWA Hero Carousel Banner matching Screenshot */}
              <div className="rounded-3xl border-2 border-[#DC2626] bg-gradient-to-br from-[#FFF5F5] via-white to-[#FEE2E2] dark:from-[#2B1215] dark:via-[#1F1215] dark:to-[#180E10] p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-black uppercase tracking-widest text-[#DC2626]">
                      ROJGAR WITH ANKIT · {activeSlide.eyebrow}
                    </div>
                    <h1 className="font-['Sora'] text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight">
                      {activeSlide.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {activeSlide.subtitle}
                    </p>
                  </div>

                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#DC2626] bg-white p-1 shadow">
                    <img
                      src="https://i.ibb.co/rPSSc1D/IMG-4132.png"
                      alt="ROJGAR WITH ANKIT"
                      referrerPolicy="no-referrer"
                      className="h-full w-full rounded-full object-cover"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {activeSlide.badges.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          if (b.includes('WEEKLY')) setSectionMode('weekly-tests');
                          else if (b.includes('NOTES')) setSectionMode('pdf-notes');
                          else setSectionMode('test-series');
                        }}
                        className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm hover:bg-[#B91C1C] transition"
                      >
                        {b}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {RWA_CAROUSEL_SLIDES.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSlideIdx(idx)}
                        aria-label={`Slide ${idx + 1}`}
                        className={`h-2 rounded-full transition-all ${
                          idx === slideIdx ? 'w-5 bg-[#DC2626]' : 'w-2 bg-slate-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Exact 3x3 RWA Icon-Card Grid matching Screenshot */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                {(
                  [
                    { id: 'paid-classes', label: 'Paid Classes', icon: Video, color: 'text-[#DC2626] bg-red-500/10' },
                    { id: 'free-courses', label: 'Free Courses', icon: GraduationCap, color: 'text-emerald-600 bg-emerald-500/10' },
                    { id: 'weekly-tests', label: 'Free Weekly Tests', icon: ClipboardCheck, color: 'text-amber-600 bg-amber-500/10' },
                    { id: 'test-series', label: 'Test Series', icon: Trophy, color: 'text-indigo-600 bg-indigo-500/10' },
                    { id: 'pdf-notes', label: 'PDF Class Notes', icon: FileText, color: 'text-rose-600 bg-rose-500/10' },
                    { id: 'books', label: 'Books', icon: BookOpen, color: 'text-sky-600 bg-sky-500/10' },
                    { id: 'syllabus', label: 'Syllabus', icon: Layers, color: 'text-purple-600 bg-purple-500/10' },
                    { id: 'timetable', label: 'Timetable', icon: Calendar, color: 'text-teal-600 bg-teal-500/10' },
                    { id: 'pyq', label: 'Previous Year', icon: Clock, color: 'text-orange-600 bg-orange-500/10' },
                  ] as const
                ).map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => setSectionMode(tile.id)}
                      className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] px-2 py-4 sm:p-5 text-center shadow-sm hover:border-[#DC2626] transition active:scale-[0.98]"
                    >
                      <div className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl ${tile.color}`}>
                        <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                      </div>
                      <span className="text-[11px] sm:text-xs font-extrabold text-slate-900 dark:text-white leading-tight">
                        {tile.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {(sectionMode === 'paid-classes' || sectionMode === 'free-courses') &&
            renderRwaBatchesBody(
              sectionMode === 'paid-classes' ? 'RWA Paid Classes' : 'RWA Free Courses'
            )}

          {(sectionMode === 'weekly-tests' || sectionMode === 'test-series') && (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    {sectionMode === 'weekly-tests' ? 'Free Weekly Tests' : 'RWA Test Series'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    SSC GD · UP Police Constable · Delhi Police · Score: {weeklyScore} /{' '}
                    {RWA_WEEKLY_TEST_QUESTIONS.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSectionMode('grid')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
                >
                  Back to Home Grid
                </button>
              </div>

              <div className="space-y-3">
                {RWA_WEEKLY_TEST_QUESTIONS.map((qItem, idx) => {
                  const picked = testAnswers[idx];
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
                              onClick={() => setTestAnswers((prev) => ({ ...prev, [idx]: oIdx }))}
                              className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                                picked === undefined
                                  ? 'border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] hover:border-[#DC2626]'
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

          {(sectionMode === 'pdf-notes' ||
            sectionMode === 'books' ||
            sectionMode === 'pyq' ||
            sectionMode === 'syllabus') && (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {sectionMode === 'pdf-notes'
                    ? 'RWA PDF Class Notes'
                    : sectionMode === 'books'
                    ? 'RWA Books & Formula Guides'
                    : sectionMode === 'syllabus'
                    ? 'SSC GD / UP Police / RPF Syllabus'
                    : 'Previous Year Papers & Solutions'}
                </h2>
                <button
                  type="button"
                  onClick={() => setSectionMode('grid')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
                >
                  Back
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {RWA_STATIC_NOTES.map((note) => (
                  <div
                    key={note.title}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4"
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-extrabold uppercase text-[#DC2626]">
                        {note.tag}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {note.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{note.summary}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAiPrompt(
                          `${note.title} ke complete RWA style revision PDF notes, short tricks aur 5 exam PYQs do.`
                        );
                        setBottomTab('help');
                      }}
                      className="w-full rounded-xl bg-[#DC2626] py-2 text-xs font-extrabold text-white"
                    >
                      Open Notes &amp; PYQs in RWA AI
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sectionMode === 'timetable' && (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  RWA Daily Class Timetable
                </h2>
                <button
                  type="button"
                  onClick={() => setSectionMode('grid')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] px-3 py-1.5 text-xs font-bold"
                >
                  Back
                </button>
              </div>
              <div className="space-y-2.5">
                {RWA_TIMETABLE.map((slot) => (
                  <div
                    key={slot.time}
                    className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] px-4 py-3"
                  >
                    <div>
                      <div className="text-xs font-extrabold text-[#DC2626]">{slot.time}</div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {slot.subject}
                      </div>
                    </div>
                    <span className="rounded-lg bg-white dark:bg-[var(--card-bg)] px-2.5 py-1 text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[var(--card-border)]">
                      {slot.exam}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {renderRwaBottomNav()}
    </div>
  );
};
