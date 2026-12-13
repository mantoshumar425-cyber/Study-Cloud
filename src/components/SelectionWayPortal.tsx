import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Briefcase,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Crown,
  Divide,
  Download,
  FileText,
  Flame,
  Folder,
  GraduationCap,
  Layers,
  Loader2,
  Minus,
  Newspaper,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { openPdfViewer } from '../services/batchService';
import { instituteFetch } from '../services/instituteLockService';
import { openLectureDownloadModal } from '../services/lectureDownloadManager';
import { ActiveLectureInput } from './VideoPlayerView';
import { StudyAiPanel } from './StudyAiPanel';

interface SelectionWayPortalProps {
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

interface SwBatchItem {
  id: string;
  title: string;
  subtitle: string;
  exam: 'SSC' | 'Railways' | 'UPPBPP' | 'MP Police';
  mode: 'recorded' | 'live';
  teacher: string;
  priceLabel: string;
  thumbnail?: string;
  isLiveApi?: boolean;
  topics: string[];
}

interface SwContentItem {
  id: string;
  entityId: string;
  title: string;
  kind: 'folder' | 'video' | 'pdf' | 'test';
  thumbnail: string;
  durationSeconds?: number;
  directUrl?: string;
}

type SwPrimaryMode = 'selection-way' | 'test-ranking' | 'ai';
type SwBatchTab = 'my-batches' | 'all-batches' | 'live' | 'recorded';
type SwExamFilter = 'All' | 'SSC' | 'Railways' | 'UPPBPP' | 'MP Police';
type TrSubMode = 'practice' | 'revision' | 'learn';

const SW_MATH_STATS_KEY = 'sc_sw_math_battle_stats_v1';
const SW_SAVED_BATCHES_KEY = 'sc_sw_saved_batches_v1';

const CURATED_VOD_BATCHES: SwBatchItem[] = [
  {
    id: 'sw-vod-selection-7',
    title: 'SELECTION BATCH VOD 7.0 (RECORDED)',
    subtitle: 'Complete SSC CGL, CHSL, CPO & Railway Foundation — Maths, English, Reasoning & GS',
    exam: 'SSC',
    mode: 'recorded',
    teacher: 'Gagan Sir & Career Team',
    priceLabel: 'Free in Study Cloud',
    topics: ['Percentage & Profit-Loss', 'Trigonometry & Geometry', 'Grammar Foundation', 'Syllogism & Series'],
  },
  {
    id: 'sw-vod-maths-9',
    title: 'MATHS VOD 9.0',
    subtitle: 'Arithmetic + Advance Maths Full Recorded VOD with 30-Second Exam Short Tricks',
    exam: 'SSC',
    mode: 'recorded',
    teacher: 'Maths King Faculty',
    priceLabel: 'Free in Study Cloud',
    topics: ['Ratio & Mixture', 'Time Speed Distance', 'Mensuration 2D/3D', 'Algebra Identities'],
  },
  {
    id: 'sw-vod-english-7',
    title: 'ENGLISH VOD 7.0',
    subtitle: 'Vocab Root Words, Cloze Test, PQRS & Complete Grammar Rules for SSC & Banking',
    exam: 'SSC',
    mode: 'recorded',
    teacher: 'English Special Faculty',
    priceLabel: 'Free in Study Cloud',
    topics: ['120 Grammar Rules', 'Blackbook High-Freq Vocab', 'Active-Passive & Narration', 'Editorial Reading'],
  },
  {
    id: 'sw-vod-reasoning-4',
    title: 'REASONING VOD 4.0',
    subtitle: 'Verbal, Non-Verbal, Missing Number, Coding-Decoding & Puzzle Booster for SSC/RRB/Police',
    exam: 'Railways',
    mode: 'recorded',
    teacher: 'Reasoning Expert',
    priceLabel: 'Free in Study Cloud',
    topics: ['Number Series & Analogy', 'Syllogism Venn Method', 'Dice, Cube & Clock', 'Statement & Assumption'],
  },
  {
    id: 'sw-upp-constable',
    title: 'UPPBPB KHAKI & SI TARGET BATCH',
    subtitle: 'UP Police Constable & Daroga Special — UP GK, Hindi, Moolvidhi & Reasoning',
    exam: 'UPPBPP',
    mode: 'live',
    teacher: 'UP Police Team',
    priceLabel: 'Free in Study Cloud',
    topics: ['Hindi Vyakaran Marathon', 'UP Special Current Affairs', 'IPC & BNS Moolvidhi', 'Mental Aptitude'],
  },
  {
    id: 'sw-mp-police',
    title: 'MP POLICE & VYAPAM SPECIAL VOD',
    subtitle: 'MP Constable, MP SI, Patwari Science, MP GK & Quantitative Aptitude',
    exam: 'MP Police',
    mode: 'recorded',
    teacher: 'MP Vyapam Faculty',
    priceLabel: 'Free in Study Cloud',
    topics: ['MP Geography & Rivers', 'General Science NCERT', 'Arithmetic Speed Drill', 'MP Current Capsule'],
  },
];

const DAILY_UPDATES = {
  'Daily CA': [
    {
      title: 'Important Appointments & Constitutional Bodies Update',
      date: 'Today · 5 min read',
      summary:
        'Key national appointments, RBI Monetary Policy Repo Rate stance, and India’s bilateral defence exercises relevant for SSC & Railway CBT.',
    },
    {
      title: 'ISRO Upcoming Missions & Science-Tech One-Liners',
      date: 'Yesterday · 4 min read',
      summary:
        'Gaganyaan test milestones, PSLV payload highlights, and Nobel Prize laureate quick revision points.',
    },
  ],
  Magazine: [
    {
      title: 'Monthly Current Affairs Compilation (Bilingual PDF Capsule)',
      date: '2026 Edition',
      summary:
        'Top 250 exam-oriented MCQs covering Economy, Awards, Sports, Summits, and Government Schemes.',
    },
    {
      title: 'Static GK Pocket Revision — Dances, Temples & National Parks',
      date: 'High-Yield Guide',
      summary:
        'State-wise classical/folk dances, UNESCO Heritage sites, and river-tributary match tables.',
    },
  ],
  'Sarkari Jobs': [
    {
      title: 'SSC CGL & CHSL Calendar Window — Exam Dates & Syllabus Alert',
      date: 'Active Notice',
      summary:
        'Tier-I & Tier-II pattern check: Quant, Reasoning, English, GA + Computer Knowledge qualifying checklist.',
    },
    {
      title: 'RRB NTPC, Group-D & ALP CBT Stage-1 Preparation Roadmap',
      date: 'Railway Alert',
      summary:
        'NCERT Class 9-10 Science weightage breakdown + 30-day speed arithmetic revision plan.',
    },
  ],
};

const SW_EBOOKS = [
  {
    id: 'eb-math',
    title: 'Arithmetic & Advance Maths Formula Brahmastra',
    exam: 'SSC',
    lang: 'Bilingual',
    pages: 142,
    content:
      '1. Percentage Equivalence: 1/2=50%, 1/3=33.33%, 1/4=25%, 1/5=20%, 1/6=16.67%, 1/7=14.28%, 1/8=12.5%, 1/9=11.11%, 1/11=9.09%.\n2. Successive Change: x + y + (xy)/100.\n3. Algebra Quick Identity: If x + 1/x = k, then x² + 1/x² = k² - 2, x³ + 1/x³ = k³ - 3k.\n4. Trigonometry: sin²θ + cos²θ = 1; sec²θ - tan²θ = 1; If secθ + tanθ = p ⇒ secθ - tanθ = 1/p.',
  },
  {
    id: 'eb-eng',
    title: '120 Golden Grammar Rules & Vocab Root Words',
    exam: 'SSC',
    lang: 'English / Hindi',
    pages: 118,
    content:
      'Rule 1: Neither..nor / Either..or takes verb according to nearest subject.\nRule 2: "One of the + Plural Noun + Singular Verb" (e.g., One of the boys IS).\nRule 3: Hardly/Scarcely is followed by "when", while No sooner is followed by "than".\nRoot Word "BENE" (Good): Benevolent, Benefactor, Benign, Benefit.\nRoot Word "MAL" (Bad): Malice, Malign, Malevolent, Malady.',
  },
  {
    id: 'eb-gk',
    title: 'Lucent + NCERT Static GK & Polity Articles E-Book',
    exam: 'Railways',
    lang: 'Hindi / English',
    pages: 164,
    content:
      'Important Articles: Art 14 (Equality), Art 17 (Abolition of Untouchability), Art 21 (Life & Liberty), Art 32 (Constitutional Remedies — Heart & Soul), Art 40 (Panchayats), Art 44 (Uniform Civil Code), Art 51A (Fundamental Duties), Art 110 (Money Bill), Art 280 (Finance Commission), Art 324 (Election Commission), Art 352/356/360 (Emergencies).',
  },
  {
    id: 'eb-up',
    title: 'UP Police & State Exams Complete Hindi + UP GK E-Book',
    exam: 'UPPBPP',
    lang: 'Hindi',
    pages: 96,
    content:
      'Samas Quick Revision: Avyayibhav (Pratham pad pradhan), Tatpurush (Dwitiya pad pradhan), Karmadharaya (Visheshan-Visheshya), Dwigu (Sankhyavachi), Dwandwa (Dono pad pradhan), Bahuvrihi (Teesra arth).\nUP Fact Highlights: Uttar Pradesh shares border with 8 states + 1 UT (Delhi) + Nepal; State Tree: Ashoka; State Bird: Sarus Crane.',
  },
];

const DAILY_VOCAB_QUIZ = [
  {
    q: 'Synonym of "EPHEMERAL" (Vocab)',
    opts: ['Short-lived', 'Permanent', 'Mysterious', 'Abundant'],
    ans: 0,
    exp: 'Ephemeral means lasting for a very short time (transitory / short-lived).',
  },
  {
    q: 'Choose the correct preposition: "He is proficient ___ Mathematics." (Grammar)',
    opts: ['in', 'at', 'with', 'over'],
    ans: 0,
    exp: '"Proficient in" a subject or skill is the standard idiomatic usage.',
  },
  {
    q: 'Idiom: "To burn the midnight oil" means:',
    opts: ['Work or study late into the night', 'Waste fuel carelessly', 'Start a sudden quarrel', 'Spend money lavishly'],
    ans: 0,
    exp: '"Burn the midnight oil" refers to studying or working late at night.',
  },
  {
    q: 'Antonym of "MAGNANIMOUS":',
    opts: ['Petty / Stingy', 'Generous', 'Courteous', 'Courageous'],
    ans: 0,
    exp: 'Magnanimous means big-hearted or generous; its opposite is petty or stingy.',
  },
  {
    q: 'Spot error: "Scarcely had he reached the station ___ the train left."',
    opts: ['when', 'than', 'then', 'that'],
    ans: 0,
    exp: '"Scarcely / Hardly" always pairs with "when", whereas "No sooner" pairs with "than".',
  },
  {
    q: 'One-word substitution: "One who knows many languages"',
    opts: ['Polyglot', 'Linguist', 'Bilingual', 'Calligrapher'],
    ans: 0,
    exp: 'A Polyglot is someone who speaks/knows several languages.',
  },
  {
    q: 'Reading Comprehension Check: Which tone best fits an objective news editorial?',
    opts: ['Analytical & Balanced', 'Melodramatic', 'Sarcastic', 'Nostalgic'],
    ans: 0,
    exp: 'News editorials typically present evidence in an analytical and balanced tone.',
  },
  {
    q: 'Correctly spelt word:',
    opts: ['ACCOMMODATION', 'ACOMMODATION', 'ACCOMODATION', 'ACCOMMODATTION'],
    ans: 0,
    exp: 'ACCOMMODATION has double "C" and double "M".',
  },
];

const LEADERBOARD_SEED = [
  { name: 'Aarav Sharma', city: 'Patna · SSC CGL', rating: 1840, streak: 19 },
  { name: 'Priya Verma', city: 'Prayagraj · UPPBPB', rating: 1790, streak: 14 },
  { name: 'Rohit Meena', city: 'Jaipur · RRB NTPC', rating: 1725, streak: 11 },
];

async function safeJson(res: Response): Promise<any> {
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    throw new Error('Upstream returned non-JSON response.');
  }
}

function buildMathProblem(kind: string): { prompt: string; answer: number } {
  const r = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
  if (kind === 'Addition') {
    const a = r(120, 890);
    const b = r(110, 790);
    return { prompt: `${a} + ${b} = ?`, answer: a + b };
  }
  if (kind === 'Subtraction') {
    const a = r(450, 999);
    const b = r(120, 440);
    return { prompt: `${a} - ${b} = ?`, answer: a - b };
  }
  if (kind === 'Multiplication') {
    const a = r(12, 39);
    const b = r(11, 29);
    return { prompt: `${a} × ${b} = ?`, answer: a * b };
  }
  if (kind === 'Division') {
    const b = r(6, 19);
    const ans = r(12, 48);
    return { prompt: `${b * ans} ÷ ${b} = ?`, answer: ans };
  }
  if (kind === 'Complexity') {
    const a = r(4, 15);
    const b = r(3, 12);
    const c = r(5, 25);
    return { prompt: `(${a} × ${b}) + ${c} = ?`, answer: a * b + c };
  }
  const sq = r(11, 29);
  return { prompt: `${sq}² = ?`, answer: sq * sq };
}

export const SelectionWayPortal: React.FC<SelectionWayPortalProps> = ({ onPlayLecture }) => {
  const [primaryMode, setPrimaryMode] = useState<SwPrimaryMode>('selection-way');
  const [batchTab, setBatchTab] = useState<SwBatchTab>('all-batches');
  const [examFilter, setExamFilter] = useState<SwExamFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Live API batches + folder explorer (when online)
  const [liveBatches, setLiveBatches] = useState<SwBatchItem[]>([]);
  const [upstreamNote, setUpstreamNote] = useState<string | null>(null);
  const [syncingLive, setSyncingLive] = useState(false);

  const [savedBatchIds, setSavedBatchIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SW_SAVED_BATCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : ['sw-vod-selection-7'];
    } catch {
      return ['sw-vod-selection-7'];
    }
  });

  // Active Batch Modal / Explorer
  const [selectedBatch, setSelectedBatch] = useState<SwBatchItem | null>(null);
  const [liveItems, setLiveItems] = useState<SwContentItem[]>([]);
  const [loadingCourse, setLoadingCourse] = useState(false);
  const [activeAiTopic, setActiveAiTopic] = useState<string | null>(null);

  // Current Affairs & Books
  const [caTab, setCaTab] = useState<'Daily CA' | 'Magazine' | 'Sarkari Jobs'>('Daily CA');
  const [ebookExam, setEbookExam] = useState('All');
  const [readingEbook, setReadingEbook] = useState<(typeof SW_EBOOKS)[number] | null>(null);

  // TestRanking Premier League states
  const [trSubMode, setTrSubMode] = useState<TrSubMode>('practice');
  const [activeDrill, setActiveDrill] = useState<string | null>(null);
  const [mathProb, setMathProb] = useState<{ prompt: string; answer: number } | null>(null);
  const [mathInput, setMathInput] = useState('');
  const [mathFeedback, setMathFeedback] = useState<string | null>(null);
  const [mathStreak, setMathStreak] = useState(0);

  // Daily Quiz
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  // Math Battle Stats persisted
  const [battleStats, setBattleStats] = useState<{
    rating: number;
    wins: number;
    played: number;
    streak: number;
  }>(() => {
    try {
      const raw = localStorage.getItem(SW_MATH_STATS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p?.rating === 'number') return p;
      }
    } catch {
      // ignore
    }
    return { rating: 1280, wins: 7, played: 9, streak: 3 };
  });

  const syncLiveBatches = async (force = false) => {
    setSyncingLive(true);
    try {
      const { fastInstituteFetchJson } = await import('../services/instituteFastCache');
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/institute/selection-way/batches${force ? '?refresh=1' : ''}`,
        {
          cacheKey: 'sw:batches:v1',
          force,
          label: 'Selection Way',
        }
      );
      const mapped: SwBatchItem[] = (Array.isArray(data.batches) ? data.batches : []).map(
        (b: any) => ({
          id: String(b.id),
          title: String(b.title),
          subtitle: String(b.category || 'Selection Way Live Batch'),
          exam: /railway|rrb/i.test(String(b.title))
            ? 'Railways'
            : /up/i.test(String(b.title))
            ? 'UPPBPP'
            : /mp/i.test(String(b.title))
            ? 'MP Police'
            : 'SSC',
          mode: 'live',
          teacher: 'Selection Way Team',
          priceLabel: 'Free Access',
          thumbnail: b.thumbnail || undefined,
          isLiveApi: true,
          topics: ['Live Classes', 'Recorded Archive', 'Class PDFs'],
        })
      );
      setLiveBatches(mapped);
      setUpstreamNote(data.upstreamMaintenance ? data.statusMessage || null : null);
    } catch {
      // Fall back quietly to built-in VOD catalog + interactive TestRanking
    } finally {
      setSyncingLive(false);
    }
  };

  useEffect(() => {
    void syncLiveBatches(false);
  }, []);

  const toggleSaveBatch = (batchId: string) => {
    setSavedBatchIds((prev) => {
      const next = prev.includes(batchId)
        ? prev.filter((id) => id !== batchId)
        : [batchId, ...prev];
      try {
        localStorage.setItem(SW_SAVED_BATCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const openBatchDetail = async (batch: SwBatchItem) => {
    setSelectedBatch(batch);
    setLiveItems([]);
    if (!batch.isLiveApi) return;
    setLoadingCourse(true);
    try {
      const { fastInstituteFetchJson } = await import('../services/instituteFastCache');
      const ovData = await fastInstituteFetchJson<any>(
        `/api/platform/institute/selection-way/course/${encodeURIComponent(batch.id)}/overview?includeRoot=1`,
        {
          cacheKey: `sw:ov:${batch.id}`,
          label: 'Selection Way',
        }
      );
      if (ovData?.rootContent?.success && Array.isArray(ovData.rootContent.items)) {
        setLiveItems(ovData.rootContent.items);
        setLoadingCourse(false);
        return;
      }
      const tabId = String(ovData?.contentTabId || 'selection-way');
      const rootFolder = String(ovData?.rootFolderId || '0');
      const cData = await fastInstituteFetchJson<any>(
        `/api/platform/institute/selection-way/course/${encodeURIComponent(
          batch.id
        )}/content?tabId=${encodeURIComponent(tabId)}&folderId=${encodeURIComponent(rootFolder)}&page=1`,
        {
          cacheKey: `sw:cnt:${batch.id}:${tabId}:${rootFolder}`,
          label: 'Selection Way',
        }
      );
      if (Array.isArray(cData?.items)) {
        setLiveItems(cData.items);
      }
    } catch {
      // show curated topic breakdown & AI solver
    } finally {
      setLoadingCourse(false);
    }
  };

  const handleOpenLiveItem = async (item: SwContentItem) => {
    if (!selectedBatch) return;
    if (item.kind === 'pdf' && item.directUrl) {
      openPdfViewer(item.directUrl, item.title, 'selection-way');
      return;
    }
    const res = await instituteFetch(
      `/api/platform/institute/selection-way/resolve?courseId=${encodeURIComponent(
        selectedBatch.id
      )}&contentId=${encodeURIComponent(item.entityId)}`
    );
    const data = await safeJson(res);
    if (res.ok && data?.success && data?.fileUrl) {
      if (data.isPdf) {
        openPdfViewer(data.fileUrl, data.title || item.title, 'selection-way');
      } else {
        onPlayLecture({
          batchId: `inst_selection-way_${selectedBatch.id}`,
          batchName: selectedBatch.title,
          subjectId: 'selection-way',
          subjectName: selectedBatch.exam,
          topicId: '0',
          topicName: selectedBatch.title,
          videoId: item.entityId,
          title: data.title || item.title,
          videoImg: data.thumbnail || item.thumbnail,
          videoType: 'institute',
          playType: 'Lecture',
          rawVideoUrl: data.fileUrl,
        });
      }
    }
  };

  const allBatchesCombined = useMemo(
    () => [...liveBatches, ...CURATED_VOD_BATCHES],
    [liveBatches]
  );

  const visibleBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allBatchesCombined.filter((b) => {
      if (batchTab === 'my-batches' && !savedBatchIds.includes(b.id)) return false;
      if (batchTab === 'live' && b.mode !== 'live') return false;
      if (batchTab === 'recorded' && b.mode !== 'recorded') return false;
      if (examFilter !== 'All' && b.exam !== examFilter) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.subtitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allBatchesCombined, batchTab, examFilter, searchQuery, savedBatchIds]);

  const startBasicDrill = (kind: string) => {
    setActiveDrill(kind);
    setMathProb(buildMathProblem(kind));
    setMathInput('');
    setMathFeedback(null);
  };

  const submitMathAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mathProb || !activeDrill) return;
    const val = Number(mathInput.trim());
    if (Number.isNaN(val)) return;
    const correct = val === mathProb.answer;
    if (correct) {
      const nextStreak = mathStreak + 1;
      setMathStreak(nextStreak);
      setMathFeedback(`Correct! (${mathProb.prompt.replace('?', String(mathProb.answer))}) +15 Rating`);
      setBattleStats((prev) => {
        const updated = {
          rating: prev.rating + 15,
          wins: prev.wins + 1,
          played: prev.played + 1,
          streak: Math.max(prev.streak, nextStreak),
        };
        try {
          localStorage.setItem(SW_MATH_STATS_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      setMathProb(buildMathProblem(activeDrill));
      setMathInput('');
    } else {
      setMathStreak(0);
      setMathFeedback(`Answer was ${mathProb.answer}. Try next one!`);
      setBattleStats((prev) => {
        const updated = { ...prev, played: prev.played + 1 };
        try {
          localStorage.setItem(SW_MATH_STATS_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      setMathProb(buildMathProblem(activeDrill));
      setMathInput('');
    }
  };

  const filteredEbooks = useMemo(() => {
    if (ebookExam === 'All') return SW_EBOOKS;
    return SW_EBOOKS.filter((e) => e.exam === ebookExam);
  }, [ebookExam]);

  const quizScore = useMemo(() => {
    return DAILY_VOCAB_QUIZ.reduce((acc, q, idx) => {
      return quizAnswers[idx] === q.ans ? acc + 1 : acc;
    }, 0);
  }, [quizAnswers]);

  const winRate =
    battleStats.played > 0 ? Math.round((battleStats.wins / battleStats.played) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-6">
      {/* Deep-Teal Selection Way Greeting & Primary Mode Toggle */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F3D3E] via-[#0B5351] to-[#083031] p-4 sm:p-5 text-white shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="https://i.ibb.co/F4yHhxyF/IMG-4135.png"
              alt="Selection Way"
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-xl bg-white p-1 object-contain shadow"
            />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-200">
                Selection Way · SSC · Railway · Police
              </div>
              <h1 className="font-['Sora'] text-lg sm:text-xl font-extrabold">
                Hello, Student 👋
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void syncLiveBatches(true)}
              disabled={syncingLive}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 px-3 py-2 text-xs font-bold text-white transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            <button
              type="button"
              onClick={() => setPrimaryMode('ai')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                primaryMode === 'ai'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Selection Way AI</span>
            </button>
          </div>
        </div>

        {/* Primary Segmented Pill: [ SelectionWay ] vs [ Test Ranking ] */}
        <div className="mx-auto max-w-md rounded-2xl bg-black/25 p-1 grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => setPrimaryMode('selection-way')}
            className={`rounded-xl py-2.5 text-xs sm:text-sm font-extrabold transition ${
              primaryMode === 'selection-way'
                ? 'bg-white text-[#0B5351] shadow-sm'
                : 'text-teal-100 hover:text-white'
            }`}
          >
            SelectionWay
          </button>
          <button
            type="button"
            onClick={() => setPrimaryMode('test-ranking')}
            className={`rounded-xl py-2.5 text-xs sm:text-sm font-extrabold transition ${
              primaryMode === 'test-ranking'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-teal-100 hover:text-white'
            }`}
          >
            Test Ranking
          </button>
        </div>
      </div>

      {/* MODE 3: EMBEDDED SELECTION WAY AI */}
      {primaryMode === 'ai' && (
        <div className="space-y-3">
          <StudyAiPanel
            variant="page"
            aiPersona="selection-way"
            scopeKey="institute:selection-way"
            initialPrompt={activeAiTopic}
            onConsumeInitialPrompt={() => setActiveAiTopic(null)}
            context={{
              batchName: 'Selection Way',
              branch: 'selection-way',
            }}
          />
        </div>
      )}

      {/* MODE 1: SELECTIONWAY PORTAL */}
      {primaryMode === 'selection-way' && (
        <div className="space-y-6">
          {/* Sub-Tabs + Search + Exam Filters */}
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-4 shadow-sm space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'my-batches', label: 'My Batches' },
                    { id: 'all-batches', label: 'All Batches' },
                    { id: 'live', label: 'Live' },
                    { id: 'recorded', label: 'Recorded' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBatchTab(t.id)}
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      batchTab === t.id
                        ? 'bg-[#0B5351] text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-[var(--bg-secondary)] text-slate-600 dark:text-slate-300'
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
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search VOD or exam batch..."
                  className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-white focus:border-[#0B5351] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(['All', 'SSC', 'Railways', 'UPPBPP', 'MP Police'] as const).map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setExamFilter(ex)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    examFilter === ex
                      ? 'bg-teal-600/15 text-[#0B5351] dark:text-teal-300 border border-[#0B5351]/40'
                      : 'border border-slate-200 dark:border-[var(--card-border)] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {ex}
                </button>
              ))}
              {upstreamNote && (
                <span className="ml-auto text-[11px] font-semibold text-amber-600 dark:text-amber-400 truncate max-w-xs">
                  VOD &amp; Practice Mode Ready
                </span>
              )}
            </div>
          </div>

          {/* Teal VOD Batch Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleBatches.map((batch) => {
              const isSaved = savedBatchIds.includes(batch.id);
              return (
                <div
                  key={batch.id}
                  onClick={() => void openBatchDetail(batch)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void openBatchDetail(batch);
                    }
                  }}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm hover:border-[#0B5351] transition cursor-pointer"
                >
                  {/* Signature Dark-Teal VOD Banner */}
                  <div className="relative flex aspect-[16/9] flex-col justify-between bg-gradient-to-br from-[#0F3D3E] via-[#0B5351] to-[#062E2F] p-4 text-white">
                    {batch.thumbnail ? (
                      <img
                        src={batch.thumbnail}
                        alt={batch.title}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover opacity-35"
                      />
                    ) : null}
                    <div className="relative z-10 flex items-center justify-between">
                      <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950">
                        {batch.mode === 'recorded' ? 'RECORDED VOD' : 'TARGET LIVE'}
                      </span>
                      <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                        {batch.exam}
                      </span>
                    </div>
                    <div className="relative z-10 space-y-1">
                      <div className="font-['Sora'] text-base sm:text-lg font-extrabold leading-tight">
                        {batch.title}
                      </div>
                      <div className="text-[11px] font-semibold text-teal-200">
                        {batch.teacher}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <p className="text-xs text-slate-600 dark:text-[var(--text-secondary)] line-clamp-2">
                      {batch.subtitle}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSaveBatch(batch.id);
                        }}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                          isSaved
                            ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-[var(--card-border)] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {isSaved ? 'Saved ✓' : '+ My Batch'}
                      </button>

                      <span className="inline-flex items-center gap-1 rounded-xl bg-[#0B5351] px-3.5 py-1.5 text-xs font-extrabold text-white">
                        <span>Explore Batch</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* King Features (Maths, English) */}
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-amber-500" />
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  King Features
                </h2>
              </div>
              <span className="text-xs font-bold text-[#0B5351]">Instant Speed Boosters</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setPrimaryMode('test-ranking');
                  setTrSubMode('practice');
                }}
                className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#0F3D3E] to-[#116466] p-4 text-left text-white shadow hover:opacity-95 transition"
              >
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Quant Booster
                  </div>
                  <div className="font-['Sora'] text-base font-extrabold">Maths</div>
                  <div className="text-xs text-teal-100">
                    1v1 Speed Math Battle &amp; 30-Second Calculation Drills
                  </div>
                </div>
                <Calculator className="h-8 w-8 text-amber-300 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryMode('test-ranking');
                  setShowQuizModal(true);
                }}
                className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#1E3A5F] to-[#26547C] p-4 text-left text-white shadow hover:opacity-95 transition"
              >
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                    Grammar &amp; Vocab
                  </div>
                  <div className="font-['Sora'] text-base font-extrabold">English</div>
                  <div className="text-xs text-sky-100">
                    Daily Root Words, 120 Golden Rules &amp; Cloze Practice
                  </div>
                </div>
                <BookOpen className="h-8 w-8 text-sky-300 shrink-0" />
              </button>
            </div>
          </div>

          {/* Current Affairs & Job Updates */}
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Newspaper className="h-5 w-5 text-[#0B5351]" />
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Current Affairs &amp; Job Updates
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                {(['Daily CA', 'Magazine', 'Sarkari Jobs'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCaTab(tab)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      caTab === tab
                        ? 'bg-[#0B5351] text-white'
                        : 'bg-slate-100 dark:bg-[var(--bg-secondary)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {DAILY_UPDATES[caTab].map((post, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/80 dark:bg-[var(--bg-secondary)] p-4 space-y-1.5"
                >
                  <div className="text-[11px] font-bold text-[#0B5351]">{post.date}</div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {post.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[var(--text-secondary)] leading-relaxed">
                    {post.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Ebooks and Books: Free E-books for Every Exam */}
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Ebooks and Books · Free E-books for Every Exam
                </h2>
                <p className="text-xs text-slate-500">
                  Formula capsules, root-word sheets &amp; static GK Study Materials
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {['All', 'SSC', 'Railways', 'UPPBPP'].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setEbookExam(ex)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      ebookExam === ex
                        ? 'bg-[#0B5351] text-white'
                        : 'bg-slate-100 dark:bg-[var(--bg-secondary)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {filteredEbooks.map((book) => (
                <div
                  key={book.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-extrabold text-[#0B5351]">
                      <span>{book.exam}</span>
                      <span>{book.lang}</span>
                    </div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                      {book.title}
                    </h3>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {book.pages} Pages · Free PDF Notes
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReadingEbook(book)}
                    className="w-full rounded-xl bg-[#0B5351] hover:bg-[#083e3d] py-2 text-xs font-extrabold text-white transition"
                  >
                    Read Now
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: TESTRANKING PREMIER LEAGUE */}
      {primaryMode === 'test-ranking' && (
        <div className="space-y-5">
          {/* Dark Chalkboard TestRanking Premier League Banner */}
          <div className="rounded-3xl border border-emerald-900/40 bg-gradient-to-br from-[#142621] via-[#1B332C] to-[#0E1B18] p-5 sm:p-6 text-white shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
                  TestRanking Premier League
                </div>
                <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold">
                  Welcome back, Champ! 👋
                </h2>
                <p className="text-xs text-emerald-100/80">
                  Student · Active Speed Ranker
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => startBasicDrill('Addition')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white"
                >
                  <span>Daily Progress →</span>
                </button>
                <button
                  type="button"
                  onClick={() => startBasicDrill('Multiplication')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow"
                >
                  <Swords className="h-3.5 w-3.5" />
                  <span>1v1 Live Arena →</span>
                </button>
              </div>
            </div>

            {/* Practice | Revision | Learn Switcher */}
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-black/30 p-1 max-w-md">
              {(['practice', 'revision', 'learn'] as const).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setTrSubMode(sub)}
                  className={`rounded-xl py-2 text-xs font-extrabold capitalize transition ${
                    trSubMode === sub
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-emerald-100/80 hover:text-white'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>

          {trSubMode === 'learn' ? (
            <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-3">
              <h3 className="font-['Sora'] text-base font-extrabold text-slate-900 dark:text-white">
                Learn Formulas &amp; Speed Calculation Hacks
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-700 dark:text-slate-300">
                <div className="rounded-xl bg-slate-50 dark:bg-[var(--bg-secondary)] p-3.5 space-y-1">
                  <div className="font-extrabold text-[#0B5351]">Squaring numbers ending in 5</div>
                  <p>For N5²: compute N×(N+1) followed by 25. Example: 75² = (7×8)25 = 5625.</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[var(--bg-secondary)] p-3.5 space-y-1">
                  <div className="font-extrabold text-[#0B5351]">Multiply any 2-digit by 11</div>
                  <p>Split digits and put their sum in middle: 34 × 11 = 3(3+4)4 = 374.</p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Basic Practice 2x3 Interactive Grid */}
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Basic Practice
                </h3>
                <p className="text-xs text-slate-500">
                  Tap any drill to launch instant mental speed training
                </p>
              </div>
              <span className="rounded-lg bg-emerald-500/12 px-2.5 py-1 text-xs font-extrabold text-emerald-600 tabular-nums">
                Streak: {mathStreak}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { name: 'Addition', icon: Plus, color: 'bg-emerald-500/12 text-emerald-600' },
                { name: 'Subtraction', icon: Minus, color: 'bg-sky-500/12 text-sky-600' },
                { name: 'Multiplication', icon: X, color: 'bg-amber-500/12 text-amber-600' },
                { name: 'Division', icon: Divide, color: 'bg-purple-500/12 text-purple-600' },
                { name: 'Complexity', icon: Zap, color: 'bg-rose-500/12 text-rose-600' },
                { name: 'Basics Workout', icon: Flame, color: 'bg-teal-500/12 text-teal-600' },
              ].map((drill) => {
                const Icon = drill.icon;
                const active = activeDrill === drill.name;
                return (
                  <button
                    key={drill.name}
                    type="button"
                    onClick={() => startBasicDrill(drill.name)}
                    className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? 'border-[#0B5351] bg-[#0B5351]/8 shadow-sm'
                        : 'border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] hover:border-[#0B5351]/60'
                    }`}
                  >
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${drill.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                      {drill.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeDrill && mathProb && (
              <form
                onSubmit={submitMathAnswer}
                className="rounded-2xl border border-[#0B5351]/30 bg-[#0F3D3E] p-4 text-white space-y-3"
              >
                <div className="flex items-center justify-between text-xs text-teal-200">
                  <span className="font-bold">{activeDrill} Speed Trainer</span>
                  <button
                    type="button"
                    onClick={() => setActiveDrill(null)}
                    className="font-bold hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="font-['Sora'] text-xl sm:text-2xl font-black tracking-wide tabular-nums">
                    {mathProb.prompt}
                  </div>
                  <input
                    type="number"
                    value={mathInput}
                    onChange={(e) => setMathInput(e.target.value)}
                    placeholder="Type answer..."
                    autoFocus
                    className="w-36 rounded-xl bg-white px-3 py-2 text-sm font-extrabold text-slate-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950"
                  >
                    Check
                  </button>
                </div>
                {mathFeedback && (
                  <p className="text-xs font-bold text-amber-300">{mathFeedback}</p>
                )}
              </form>
            )}
          </div>

          {/* Vocab, Grammar & Daily Quiz */}
          <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-[#2D2A5E] to-[#3B3778] p-5 text-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  Vocab · Grammar · Reading
                </div>
                <h3 className="font-['Sora'] text-lg font-extrabold">
                  Vocab, Grammar &amp; Daily Quiz
                </h3>
                <p className="text-xs text-indigo-100">
                  Aaj ka quiz taiyar hai — 8 exam questions with instant explanations!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuizModal((v) => !v)}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow transition"
              >
                {showQuizModal ? 'Hide Daily Quiz' : 'Start 8-Q Quiz →'}
              </button>
            </div>

            {showQuizModal && (
              <div className="mt-4 space-y-3 border-t border-white/15 pt-4">
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>8-Question English &amp; Reading Quiz</span>
                  <span>
                    Score: {quizScore} / {DAILY_VOCAB_QUIZ.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {DAILY_VOCAB_QUIZ.map((qItem, idx) => {
                    const picked = quizAnswers[idx];
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl bg-white/10 p-3.5 space-y-2 backdrop-blur-sm"
                      >
                        <p className="text-xs font-bold text-white">
                          Q{idx + 1}. {qItem.q}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {qItem.opts.map((opt, oIdx) => {
                            const isCorrect = qItem.ans === oIdx;
                            const isSelected = picked === oIdx;
                            return (
                              <button
                                key={oIdx}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [idx]: oIdx }))
                                }
                                className={`rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                                  picked === undefined
                                    ? 'bg-white/15 hover:bg-white/25 text-white'
                                    : isCorrect
                                    ? 'bg-emerald-400 text-slate-950'
                                    : isSelected
                                    ? 'bg-rose-400 text-slate-950'
                                    : 'bg-white/10 text-white/60'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked !== undefined && (
                          <p className="text-[11px] text-emerald-200">{qItem.exp}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Math Battle 1 VS 1 + YOUR STATS + LEADERBOARD */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="inline-block rounded-md bg-rose-500/12 px-2 py-0.5 text-[10px] font-black uppercase text-rose-600">
                    1 VS 1 ARENA
                  </span>
                  <h3 className="mt-1 font-['Sora'] text-lg font-extrabold text-slate-900 dark:text-white">
                    Math Battle
                  </h3>
                </div>
                <Swords className="h-7 w-7 text-rose-500" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => startBasicDrill('Multiplication')}
                  className="rounded-xl bg-[#0B5351] hover:bg-[#083e3d] py-3 px-3 text-xs font-extrabold text-white transition"
                >
                  QUICK PLAY
                </button>
                <button
                  type="button"
                  onClick={() => startBasicDrill('Complexity')}
                  className="rounded-xl bg-amber-400 hover:bg-amber-300 py-3 px-3 text-xs font-extrabold text-slate-950 transition"
                >
                  PLAY WITH A FRIEND
                </button>
                <button
                  type="button"
                  onClick={() => startBasicDrill('Basics Workout')}
                  className="rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] py-3 px-3 text-xs font-extrabold text-slate-800 dark:text-white"
                >
                  DAILY CHALLENGE
                </button>
              </div>

              {/* YOUR STATS */}
              <div className="rounded-2xl bg-slate-50 dark:bg-[var(--bg-secondary)] p-4">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                  YOUR STATS
                </div>
                <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                  <div>
                    <div className="font-['Sora'] text-base sm:text-lg font-black text-[#0B5351]">
                      {battleStats.rating}
                    </div>
                    <div className="text-[11px] text-slate-500">Rating</div>
                  </div>
                  <div>
                    <div className="font-['Sora'] text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      #42
                    </div>
                    <div className="text-[11px] text-slate-500">Rank</div>
                  </div>
                  <div>
                    <div className="font-['Sora'] text-base sm:text-lg font-black text-emerald-600">
                      {winRate}%
                    </div>
                    <div className="text-[11px] text-slate-500">Win Rate</div>
                  </div>
                  <div>
                    <div className="font-['Sora'] text-base sm:text-lg font-black text-amber-500">
                      {battleStats.streak}d
                    </div>
                    <div className="text-[11px] text-slate-500">Best Streak</div>
                  </div>
                </div>
              </div>
            </div>

            {/* LEADERBOARD */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-['Sora'] text-sm font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                  LEADERBOARD
                </h3>
                <Trophy className="h-4 w-4 text-amber-500" />
              </div>
              <div className="space-y-2">
                {LEADERBOARD_SEED.map((row, idx) => (
                  <div
                    key={row.name}
                    className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-[var(--bg-secondary)] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[11px] font-black text-slate-950">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {row.name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{row.city}</div>
                      </div>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <div className="text-xs font-black text-[#0B5351]">{row.rating}</div>
                      <div className="text-[10px] text-amber-600">{row.streak} streak</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BATCH DETAIL MODAL / EXPLORER */}
      {selectedBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="rounded-md bg-[#0B5351]/12 px-2 py-0.5 text-[10px] font-extrabold text-[#0B5351]">
                  {selectedBatch.exam} · {selectedBatch.mode.toUpperCase()}
                </span>
                <h3 className="mt-1 font-['Sora'] text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedBatch.title}
                </h3>
                <p className="text-xs text-slate-500">{selectedBatch.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBatch(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 dark:bg-[var(--bg-secondary)] text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingCourse ? (
              <div className="flex items-center justify-center py-8 gap-2 text-xs text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-[#0B5351]" />
                <span>Syncing batch lectures...</span>
              </div>
            ) : liveItems.length > 0 ? (
              <div className="space-y-2">
                {liveItems.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => void handleOpenLiveItem(it)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-[var(--card-border)] p-3 text-left hover:border-[#0B5351]"
                  >
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {it.title}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#0B5351]" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Syllabus Modules &amp; Quick AI Study
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedBatch.topics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        setActiveAiTopic(
                          `${selectedBatch.title} ke "${topic}" module ka 30-second exam shortcut trick, formulas aur 5 SSC/Railway PYQs do.`
                        );
                        setSelectedBatch(null);
                        setPrimaryMode('ai');
                      }}
                      className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] p-3 text-left hover:border-[#0B5351] transition"
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {topic}
                      </span>
                      <span className="rounded-lg bg-[#0B5351] px-2 py-1 text-[10px] font-extrabold text-white">
                        AI Study
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EBOOK READER MODAL */}
      {readingEbook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#0B5351]">
                  {readingEbook.exam} · {readingEbook.lang} · {readingEbook.pages} Pages
                </div>
                <h3 className="font-['Sora'] text-lg font-extrabold text-slate-900 dark:text-white">
                  {readingEbook.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingEbook(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 dark:bg-[var(--bg-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-[var(--bg-secondary)] p-4 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line font-medium">
              {readingEbook.content}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveAiTopic(`${readingEbook.title} par detailed revision notes aur 5 MCQs banao.`);
                  setReadingEbook(null);
                  setPrimaryMode('ai');
                }}
                className="rounded-xl bg-[#0B5351] px-4 py-2 text-xs font-extrabold text-white"
              >
                Expand Full Notes in AI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
