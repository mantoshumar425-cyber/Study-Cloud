import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Download,
  FileText,
  Flame,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  MessageCircleQuestion,
  Play,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { openPdfViewer } from '../services/batchService';
import { instituteFetch } from '../services/instituteLockService';
import { openLectureDownloadModal } from '../services/lectureDownloadManager';
import { ActiveLectureInput } from './VideoPlayerView';
import { StudyAiPanel } from './StudyAiPanel';

interface UnacademyPortalProps {
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

interface UncTeacher {
  uid: string;
  username: string;
  name: string;
  avatar: string;
  topicsDisplay: string;
  followers?: number;
}

interface UncCourse {
  uid: string;
  name: string;
  thumbnail: string;
  language: string;
  startsAt?: string | null;
  authorName: string;
  authorAvatar?: string;
}

interface UncLecture {
  uid: string;
  title: string;
  author: string;
  avatar: string;
  startedAt?: string | null;
  videoUrl: string;
  pdfUrl?: string;
  pdfNoAnnotation?: string;
}

type UncBottomTab = 'prime' | 'plus' | 'qbank' | 'tests' | 'store';
type UncCourseFilter = 'popular' | 'plus' | 'special';
type QbankSubject = 'All' | 'Physics' | 'Mathematics' | 'Chemistry';

interface GoalOption {
  uid: string;
  label: string;
  shortLabel: string;
  examTag: string;
}

const GOAL_OPTIONS: GoalOption[] = [
  { uid: 'TMUVD', label: 'IIT JEE', shortLabel: 'IIT JEE', examTag: 'JEE Main & Adv' },
  { uid: 'YOTUH', label: 'NEET UG', shortLabel: 'NEET UG', examTag: 'Medical' },
  { uid: 'KSCGY', label: 'UPSC CSE - GS', shortLabel: 'UPSC CSE', examTag: 'Civil Services' },
  { uid: 'VLEMN', label: 'SSC Exams', shortLabel: 'SSC Exams', examTag: 'CGL / CHSL' },
  { uid: 'RTPSX', label: 'Bank Exams', shortLabel: 'Bank Exams', examTag: 'IBPS / SBI' },
  { uid: 'GSZGO', label: 'Class 12', shortLabel: 'Class 12', examTag: 'CBSE Boards' },
  { uid: 'PLWCX', label: 'GATE & ESE', shortLabel: 'GATE', examTag: 'CS & Mech' },
];

const FEATURED_PYQ_LIST = [
  {
    id: 'pyq-phy',
    title: 'JEE Main & Adv Physics PYQs',
    subtitle: '1,240+ questions · 1980 - 2026',
    subject: 'Physics' as const,
    questions: [
      {
        q: 'A particle moves in a circle of radius R with constant speed v. The magnitude of average acceleration over half a revolution is:',
        opts: ['2v²/(πR)', 'v²/R', 'v²/(πR)', 'Zero'],
        ans: 0,
        exp: '|Δv| = 2v in time Δt = πR/v, so |a_avg| = 2v / (πR/v) = 2v²/(πR).',
      },
      {
        q: 'Dimensional formula of self-inductance L is:',
        opts: ['[M L² T⁻² A⁻²]', '[M L T⁻² A⁻¹]', '[M L² T⁻³ A⁻²]', '[M L² T⁻¹ A⁻²]'],
        ans: 0,
        exp: 'U = ½ L I² ⇒ [L] = [M L² T⁻²] / [A²] = [M L² T⁻² A⁻²].',
      },
    ],
  },
  {
    id: 'pyq-math',
    title: 'JEE Calculus & Algebra PYQs',
    subtitle: '1,050+ questions · 1980 - 2026',
    subject: 'Mathematics' as const,
    questions: [
      {
        q: 'If f(x) + f(1 - x) = 2 for all real x, then ∫₀¹ f(x) dx equals:',
        opts: ['1', '2', '0', '1/2'],
        ans: 0,
        exp: 'Using King property I = ∫₀¹ f(1-x) dx ⇒ 2I = ∫₀¹ 2 dx = 2 ⇒ I = 1.',
      },
      {
        q: 'The minimum value of x² + 16/x² for real x ≠ 0 is:',
        opts: ['8', '4', '16', '2'],
        ans: 0,
        exp: 'By AM ≥ GM, (x² + 16/x²)/2 ≥ √16 = 4 ⇒ minimum value is 8.',
      },
    ],
  },
  {
    id: 'pyq-chem',
    title: 'Organic & Physical Chemistry PYQs',
    subtitle: '1,120+ questions · 1980 - 2026',
    subject: 'Chemistry' as const,
    questions: [
      {
        q: 'Which orbital has the highest penetrating power towards the nucleus for a given principal quantum number n?',
        opts: ['s-orbital', 'p-orbital', 'd-orbital', 'f-orbital'],
        ans: 0,
        exp: 'Penetration order within same shell n: ns > np > nd > nf.',
      },
      {
        q: 'Rate constant k of a first-order reaction has unit:',
        opts: ['s⁻¹', 'mol L⁻¹ s⁻¹', 'L mol⁻¹ s⁻¹', 'mol² L⁻² s⁻¹'],
        ans: 0,
        exp: 'For order n = 1, unit of k is (mol/L)^(1-n) s⁻¹ = s⁻¹.',
      },
    ],
  },
];

const TOPIC_QBANKS = [
  { id: 'qb-rot', title: 'Rotational Dynamics & MOI', subject: 'Physics' as const, count: 185, accuracy: '74%' },
  { id: 'qb-elec', title: 'Electrostatics & Gauss Law', subject: 'Physics' as const, count: 210, accuracy: '81%' },
  { id: 'qb-calc', title: 'Definite Integration & AUC', subject: 'Mathematics' as const, count: 164, accuracy: '68%' },
  { id: 'qb-vec', title: 'Vectors & 3D Geometry', subject: 'Mathematics' as const, count: 192, accuracy: '79%' },
  { id: 'qb-goc', title: 'GOC & Reaction Mechanisms', subject: 'Chemistry' as const, count: 240, accuracy: '83%' },
  { id: 'qb-thermo', title: 'Chemical Thermodynamics', subject: 'Chemistry' as const, count: 155, accuracy: '76%' },
];

const UNACADEMY_TESTS = [
  { id: 'uat-1', title: 'All India Mock Test — JEE Main Full Syllabus', duration: '180 min', questions: 90, tag: 'LIVE NOW', marks: 300 },
  { id: 'uat-2', title: 'Nexus SRG Weekly Test: Mechanics + Electrostatics', duration: '60 min', questions: 30, tag: 'PYQ MIX', marks: 120 },
  { id: 'uat-3', title: 'Chemistry Rank Booster Speed Drill', duration: '45 min', questions: 45, tag: 'TIMED', marks: 180 },
];

const UNACADEMY_STORE_ITEMS = [
  { id: 'store-1', title: 'IIT JEE Iconic Printed Study Modules (18 Books)', price: '₹4,999', mrp: '₹8,499', tag: 'Best Seller' },
  { id: 'store-2', title: '45 Years Chapter-wise PYQ Bank (PCM Set)', price: '₹999', mrp: '₹1,699', tag: 'Updated 2026' },
  { id: 'store-3', title: 'Formula Handbook & Mind-Map Pocket Edition', price: '₹399', mrp: '₹699', tag: 'Quick Revision' },
];

async function parseSafeJson(res: Response): Promise<any> {
  const txt = await res.text();
  try {
    return JSON.parse(txt);
  } catch {
    throw new Error('Server returned an unexpected response. Please tap Refresh.');
  }
}

function formatDateBadge(raw?: string | null): string {
  if (!raw) return 'Recorded VOD';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return 'Recorded VOD';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const UnacademyPortal: React.FC<UnacademyPortalProps> = ({ onPlayLecture }) => {
  const [bottomTab, setBottomTab] = useState<UncBottomTab>('prime');
  const [selectedGoal, setSelectedGoal] = useState<GoalOption>(GOAL_OPTIONS[0]);
  const [showGoalPicker, setShowGoalPicker] = useState(false);
  const [showAiCounsellor, setShowAiCounsellor] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Live Unacademy Educators & Courses
  const [teachers, setTeachers] = useState<UncTeacher[]>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [teachersError, setTeachersError] = useState<string | null>(null);
  const [selectedTeacher, setSelectedTeacher] = useState<UncTeacher | null>(null);
  const [followedTeachers, setFollowedTeachers] = useState<Record<string, boolean>>({});
  const [courseTypeFilter, setCourseTypeFilter] = useState<UncCourseFilter>('popular');
  const [courses, setCourses] = useState<UncCourse[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [featuredBatches, setFeaturedBatches] = useState<UncCourse[]>([]);

  // Active Course Lectures Explorer
  const [activeCourse, setActiveCourse] = useState<UncCourse | null>(null);
  const [lectures, setLectures] = useState<UncLecture[]>([]);
  const [loadingLectures, setLoadingLectures] = useState(false);
  const [lecturesError, setLecturesError] = useState<string | null>(null);
  const [lectureSearch, setLectureSearch] = useState('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Interactive QBank / PYQ runner
  const [qbankSubject, setQbankSubject] = useState<QbankSubject>('All');
  const [activePyqIdx, setActivePyqIdx] = useState<number | null>(null);
  const [pyqAnswers, setPyqAnswers] = useState<Record<string, number>>({});
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadEducators = async (goalUid: string) => {
    setLoadingTeachers(true);
    setTeachersError(null);
    try {
      const res = await instituteFetch(
        `/api/platform/institute/unacademy/teachers?goalUid=${encodeURIComponent(goalUid)}&offset=0`
      );
      const data = await parseSafeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Could not load Unacademy educators.');
      }
      const list: UncTeacher[] = Array.isArray(data.teachers) ? data.teachers : [];
      setTeachers(list);
      if (list.length > 0) {
        const first = list[0];
        setSelectedTeacher(first);
        // Preload popular courses for first two educators so Home "Popular batches" is populated with real courses
        const cRes = await instituteFetch(
          `/api/platform/institute/unacademy/courses?username=${encodeURIComponent(
            first.username
          )}&type=popular&offset=0`
        );
        const cData = await parseSafeJson(cRes);
        if (cRes.ok && cData?.success && Array.isArray(cData.courses)) {
          setCourses(cData.courses);
          setFeaturedBatches(cData.courses);
        }
      } else {
        setSelectedTeacher(null);
        setCourses([]);
      }
    } catch (err: any) {
      setTeachersError(err?.message || 'Failed to sync Unacademy educators.');
    } finally {
      setLoadingTeachers(false);
    }
  };

  useEffect(() => {
    void loadEducators(selectedGoal.uid);
  }, [selectedGoal.uid]);

  const loadTeacherCourses = async (teacher: UncTeacher, type: UncCourseFilter) => {
    setSelectedTeacher(teacher);
    setCourseTypeFilter(type);
    setLoadingCourses(true);
    try {
      const res = await instituteFetch(
        `/api/platform/institute/unacademy/courses?username=${encodeURIComponent(
          teacher.username
        )}&type=${encodeURIComponent(type)}&offset=0`
      );
      const data = await parseSafeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Could not load courses.');
      }
      setCourses(Array.isArray(data.courses) ? data.courses : []);
    } catch (err: any) {
      setActionMsg(err?.message || 'Could not load educator courses.');
    } finally {
      setLoadingCourses(false);
    }
  };

  const openCourseLectures = async (course: UncCourse) => {
    setActiveCourse(course);
    setLectureSearch('');
    setLectures([]);
    setLecturesError(null);
    setLoadingLectures(true);
    try {
      const res = await instituteFetch(
        `/api/platform/institute/unacademy/lectures?uid=${encodeURIComponent(course.uid)}`
      );
      const data = await parseSafeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Could not load course lectures.');
      }
      setLectures(Array.isArray(data.lectures) ? data.lectures : []);
    } catch (err: any) {
      setLecturesError(err?.message || 'Failed to load Unacademy lectures.');
    } finally {
      setLoadingLectures(false);
    }
  };

  const handleWatchLecture = (lec: UncLecture) => {
    if (!activeCourse) return;
    if (!lec.videoUrl) {
      setActionMsg('Video stream URL is not available for this session yet.');
      return;
    }
    onPlayLecture({
      batchId: `inst_unacademy_${activeCourse.uid}`,
      batchName: activeCourse.name,
      subjectId: selectedGoal.uid,
      subjectName: selectedGoal.label,
      topicId: activeCourse.uid,
      topicName: activeCourse.authorName || 'Unacademy',
      videoId: lec.uid,
      title: lec.title,
      videoImg: lec.avatar || activeCourse.thumbnail,
      videoType: 'institute',
      playType: 'Lecture',
      rawVideoUrl: lec.videoUrl,
    });
  };

  const handleDownloadUncLecture = (e: React.MouseEvent, lec: UncLecture) => {
    e.stopPropagation();
    if (!activeCourse) return;
    void openLectureDownloadModal({
      batchId: `inst_unacademy_${activeCourse.uid}`,
      batchName: activeCourse.name,
      subjectId: selectedGoal.uid,
      subjectName: selectedGoal.label,
      topicId: activeCourse.uid,
      videoId: lec.uid,
      title: lec.title,
      videoImg: lec.avatar || activeCourse.thumbnail,
      videoType: 'institute',
      playType: 'Lecture',
      rawVideoUrl: lec.videoUrl,
      branch: 'institute',
      instituteName: 'Unacademy',
      ref: 'unacademy',
    });
  };

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source = courses.length > 0 ? courses : featuredBatches;
    if (!q) return source;
    return source.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.authorName.toLowerCase().includes(q) ||
        c.language.toLowerCase().includes(q)
    );
  }, [courses, featuredBatches, searchQuery]);

  const filteredLectures = useMemo(() => {
    const q = lectureSearch.trim().toLowerCase();
    if (!q) return lectures;
    return lectures.filter(
      (l) => l.title.toLowerCase().includes(q) || l.author.toLowerCase().includes(q)
    );
  }, [lectures, lectureSearch]);

  const filteredQbankTopics = useMemo(() => {
    if (qbankSubject === 'All') return TOPIC_QBANKS;
    return TOPIC_QBANKS.filter((t) => t.subject === qbankSubject);
  }, [qbankSubject]);

  // Top Header Bar matching Screenshot (Current goal: IIT JEE + Talk to counsellor)
  const renderTopGoalBar = () => (
    <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 border border-emerald-500/25">
            <span className="font-['Sora'] text-base font-black text-[#08BD80]">U</span>
          </div>
          <div className="relative">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-[var(--text-secondary)]">
              Current goal
            </div>
            <button
              type="button"
              onClick={() => setShowGoalPicker((v) => !v)}
              className="flex items-center gap-1.5 font-['Sora'] text-sm sm:text-base font-extrabold text-slate-900 dark:text-white hover:text-[#08BD80] transition"
            >
              <span>{selectedGoal.label}</span>
              <ChevronRight
                className={`h-4 w-4 transition-transform ${showGoalPicker ? 'rotate-90' : ''}`}
              />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAiCounsellor((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition whitespace-nowrap ${
              showAiCounsellor
                ? 'border-[#08BD80] bg-[#08BD80] text-white'
                : 'border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] text-slate-800 dark:text-white hover:border-[#08BD80]'
            }`}
          >
            <Bot className="h-3.5 w-3.5 text-current" />
            <span>Talk to counsellor</span>
          </button>

          <button
            type="button"
            onClick={() => void loadEducators(selectedGoal.uid)}
            title="Refresh educators & batches"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] text-slate-600 dark:text-slate-300 hover:border-[#08BD80] transition"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showGoalPicker && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 dark:border-[var(--card-border)] pt-3">
          {GOAL_OPTIONS.map((g) => {
            const active = g.uid === selectedGoal.uid;
            return (
              <button
                key={g.uid}
                type="button"
                onClick={() => {
                  setSelectedGoal(g);
                  setShowGoalPicker(false);
                  setActiveCourse(null);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-[#08BD80] text-white shadow-sm'
                    : 'border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] text-slate-700 dark:text-slate-200 hover:border-[#08BD80]'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  // 5-Tab Bottom Bar matching Screenshot: Prime | Plus | QBank | Tests | Store
  const renderBottomBar = () => (
    <div className="sticky bottom-2 z-20 mx-auto max-w-2xl rounded-2xl border border-slate-200/90 dark:border-[var(--card-border)] bg-white/95 dark:bg-[var(--card-bg)]/95 backdrop-blur-md shadow-lg">
      <div className="grid grid-cols-5 items-center py-1.5">
        {(
          [
            { id: 'prime', label: 'Prime', icon: Sparkles },
            { id: 'plus', label: 'Plus', icon: Users },
            { id: 'qbank', label: 'QBank', icon: BookOpen },
            { id: 'tests', label: 'Tests', icon: Award },
            { id: 'store', label: 'Store', icon: ShoppingBag },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = !activeCourse && !showAiCounsellor && bottomTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setShowAiCounsellor(false);
                setActiveCourse(null);
                setBottomTab(tab.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-bold transition ${
                active
                  ? 'text-[#08BD80]'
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

  // AI Counsellor Page
  if (showAiCounsellor) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        {renderTopGoalBar()}
        <div className="flex items-center justify-between rounded-2xl bg-[#1A0D2E] px-5 py-3.5 text-white">
          <div className="space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#08BD80]">
              Unacademy AI Counsellor &amp; Mentor
            </div>
            <h2 className="font-['Sora'] text-base font-extrabold">
              {selectedGoal.label} Study Plan, Batch Guidance &amp; Doubt Solver
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAiCounsellor(false)}
            className="rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-1.5 text-xs font-bold text-white"
          >
            Back to Batches
          </button>
        </div>
        <StudyAiPanel
          variant="page"
          aiPersona="unacademy-online"
          scopeKey={`institute:unacademy:${selectedGoal.uid}`}
          context={{
            batchName: `Unacademy ${selectedGoal.label}`,
            branch: 'unacademy-online',
          }}
        />
        {renderBottomBar()}
      </div>
    );
  }

  // INSIDE AN UNACADEMY COURSE: LECTURES & SLIDES EXPLORER
  if (activeCourse) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        {renderTopGoalBar()}

        <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveCourse(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] px-3 py-2 text-xs font-bold text-slate-800 dark:text-white hover:border-[#08BD80]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Courses</span>
              </button>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#08BD80]">
                  Unacademy · {selectedGoal.label} · {activeCourse.authorName}
                </div>
                <h2 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                  {activeCourse.name}
                </h2>
              </div>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={lectureSearch}
                onChange={(e) => setLectureSearch(e.target.value)}
                placeholder="Search lecture or educator..."
                className="w-full rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50 dark:bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-slate-900 dark:text-white focus:border-[#08BD80] focus:outline-none"
              />
            </div>
          </div>

          {actionMsg && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
              {actionMsg}
            </div>
          )}

          {loadingLectures ? (
            <div className="flex flex-col items-center justify-center py-14 gap-2.5 text-xs sm:text-sm text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-[#08BD80]" />
              <span>Loading Unacademy live classes &amp; annotated slides...</span>
            </div>
          ) : lecturesError ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
              <p className="text-xs sm:text-sm font-semibold text-red-500">{lecturesError}</p>
              <button
                type="button"
                onClick={() => void openCourseLectures(activeCourse)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#08BD80] px-4 py-2 text-xs font-bold text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : filteredLectures.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-[var(--card-border)] p-10 text-center space-y-1.5">
              <GraduationCap className="h-8 w-8 mx-auto text-[#08BD80]" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">No lectures found</p>
              <p className="text-xs text-slate-500">Clear your filter or pick another course.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredLectures.map((lec, idx) => (
                <div
                  key={`${lec.uid}_${idx}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-3.5 hover:border-[#08BD80]/70 transition"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-emerald-500/15 flex items-center justify-center">
                      {lec.avatar && !brokenImages[`lec_${lec.uid}`] ? (
                        <img
                          src={lec.avatar}
                          alt={lec.author}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [`lec_${lec.uid}`]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Play className="h-5 w-5 text-[#08BD80]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                        {lec.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[var(--text-secondary)]">
                        <span>{lec.author}</span>
                        <span>·</span>
                        <span>{formatDateBadge(lec.startedAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {lec.pdfUrl && (
                      <button
                        type="button"
                        onClick={() => openPdfViewer(lec.pdfUrl!, `${lec.title} Notes`, 'unacademy')}
                        title="Open Annotated Slides PDF"
                        className="flex h-9 items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white transition"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleDownloadUncLecture(e, lec)}
                      title="Download Lecture"
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] text-slate-600 dark:text-slate-300 hover:border-[#08BD80] hover:text-[#08BD80] transition"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleWatchLecture(lec)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#08BD80] hover:bg-[#06a670] px-3.5 py-2 text-xs font-extrabold text-white transition"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Watch</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {renderBottomBar()}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-4">
      {renderTopGoalBar()}

      {actionMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: PRIME (Matches Unacademy Home Screenshot: Search, Plum Hero Card Early Nexus SRG Batch, Popular Batches) */}
      {bottomTab === 'prime' && (
        <div className="space-y-5">
          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for a batch"
              className="w-full rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] py-3 pl-10 pr-4 text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 shadow-sm focus:border-[#08BD80] focus:outline-none"
            />
          </div>

          {/* Plum Hero Banner: Early Nexus SRG Batch for IIT JEE 2027 */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2B123F] via-[#3A1952] to-[#1D0B2D] p-5 sm:p-7 text-white shadow-lg">
            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-7 space-y-3">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{selectedGoal.label} · {selectedGoal.examTag}</span>
                </div>

                <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold leading-tight">
                  Early Nexus SRG Batch for {selectedGoal.label} 2027
                </h2>

                <p className="text-xs sm:text-sm text-white/80 leading-relaxed max-w-xl">
                  Structured syllabus completion with India&apos;s Top Educators, live recorded WebM lectures, annotated class slides PDFs, and AI doubt resolution inside Study Cloud.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (featuredBatches[0]) {
                        void openCourseLectures(featuredBatches[0]);
                      } else {
                        setBottomTab('plus');
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#08BD80] hover:bg-[#06a670] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow transition"
                  >
                    <span>Enroll Now</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <div className="flex items-baseline gap-2 rounded-xl bg-white/10 px-3.5 py-2 tabular-nums">
                    <span className="font-['Sora'] text-sm font-extrabold text-white">Free in Study Cloud</span>
                    <span className="text-[11px] text-white/60 line-through">₹39,999/-</span>
                  </div>
                </div>
              </div>

              <div className="md:col-span-5 grid grid-cols-2 gap-2.5">
                {teachers.slice(0, 4).map((t) => (
                  <button
                    key={t.uid}
                    type="button"
                    onClick={() => {
                      setBottomTab('plus');
                      void loadTeacherCourses(t, 'popular');
                    }}
                    className="flex items-center gap-2.5 rounded-2xl bg-white/10 hover:bg-white/18 p-2.5 text-left transition backdrop-blur-sm"
                  >
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/25 bg-white/15 flex items-center justify-center">
                      {t.avatar && !brokenImages[`hero_${t.uid}`] ? (
                        <img
                          src={t.avatar}
                          alt={t.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [`hero_${t.uid}`]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold">{t.name.slice(0, 2)}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">{t.name}</div>
                      <div className="text-[10px] text-white/70 truncate">
                        {t.topicsDisplay || 'Top Educator'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Popular batches */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Popular batches
              </h3>
              <button
                type="button"
                onClick={() => setBottomTab('plus')}
                className="text-xs font-bold text-[#08BD80] hover:underline"
              >
                Explore Educators →
              </button>
            </div>

            {loadingTeachers ? (
              <div className="flex items-center justify-center rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] py-12 gap-2 text-xs text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-[#08BD80]" />
                <span>Syncing live Unacademy {selectedGoal.label} batches...</span>
              </div>
            ) : teachersError ? (
              <div className="rounded-2xl border border-amber-500/30 bg-white dark:bg-[var(--card-bg)] p-6 text-center space-y-2.5">
                <p className="text-xs sm:text-sm font-semibold text-amber-600">{teachersError}</p>
                <button
                  type="button"
                  onClick={() => void loadEducators(selectedGoal.uid)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#08BD80] px-4 py-2 text-xs font-bold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              </div>
            ) : filteredBatches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-8 text-center text-xs text-slate-500">
                No matching batches right now. Switch to the Plus tab to browse educators.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredBatches.slice(0, 9).map((course) => (
                  <div
                    key={course.uid}
                    onClick={() => void openCourseLectures(course)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void openCourseLectures(course);
                      }
                    }}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] shadow-sm hover:border-[#08BD80] transition cursor-pointer"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-slate-900">
                      {course.thumbnail && !brokenImages[`c_${course.uid}`] ? (
                        <img
                          src={course.thumbnail}
                          alt={course.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [`c_${course.uid}`]: true }))
                          }
                          className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#2B123F] to-[#1A0D2E] p-4 text-center text-white">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#08BD80]">
                            Unacademy {selectedGoal.shortLabel}
                          </span>
                          <span className="mt-1 text-sm font-extrabold line-clamp-2">{course.name}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#08BD80]">
                          <span>{course.language}</span>
                          <span>{course.authorName}</span>
                        </div>
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                          {course.name}
                        </h4>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <Clock className="h-3 w-3" />
                          <span>{formatDateBadge(course.startsAt)}</span>
                        </span>
                        <span className="rounded-lg bg-[#08BD80]/12 px-3 py-1.5 text-xs font-extrabold text-[#08BD80] group-hover:bg-[#08BD80] group-hover:text-white transition">
                          Open Batch
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PLUS (Educator Green Banner Profile, Follow, Batches | Courses | Special, Live Educators) */}
      {bottomTab === 'plus' && (
        <div className="space-y-4">
          {/* Educator Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {teachers.map((t) => {
              const active = selectedTeacher?.uid === t.uid;
              return (
                <button
                  key={t.uid}
                  type="button"
                  onClick={() => void loadTeacherCourses(t, courseTypeFilter)}
                  className={`flex shrink-0 items-center gap-2 rounded-2xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-[#08BD80] bg-[#08BD80]/12 text-[#067a52] dark:text-[#08BD80] shadow-sm'
                      : 'border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-emerald-500/20 flex items-center justify-center">
                    {t.avatar && !brokenImages[`tstrip_${t.uid}`] ? (
                      <img
                        src={t.avatar}
                        alt={t.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [`tstrip_${t.uid}`]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] font-bold">{t.name.slice(0, 2)}</span>
                    )}
                  </div>
                  <span className="text-xs font-bold whitespace-nowrap">{t.name}</span>
                </button>
              );
            })}
          </div>

          {/* Educator Green Banner Profile Card */}
          {selectedTeacher && (
            <div className="overflow-hidden rounded-3xl border border-emerald-500/25 bg-white dark:bg-[var(--card-bg)] shadow-sm">
              <div className="bg-gradient-to-r from-[#065F46] via-[#059669] to-[#08BD80] px-5 py-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-white/60 bg-white/15 flex items-center justify-center">
                      {selectedTeacher.avatar && !brokenImages[`tsel_${selectedTeacher.uid}`] ? (
                        <img
                          src={selectedTeacher.avatar}
                          alt={selectedTeacher.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [`tsel_${selectedTeacher.uid}`]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <GraduationCap className="h-7 w-7 text-white" />
                      )}
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-100">
                        <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                        <span>Live now · Top Unacademy Educator</span>
                      </div>
                      <h2 className="font-['Sora'] text-lg sm:text-xl font-extrabold">
                        {selectedTeacher.name}
                      </h2>
                      <p className="text-xs text-emerald-50/90">
                        {selectedTeacher.topicsDisplay || `${selectedGoal.label} Mentor`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setFollowedTeachers((prev) => ({
                        ...prev,
                        [selectedTeacher.uid]: !prev[selectedTeacher.uid],
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      followedTeachers[selectedTeacher.uid]
                        ? 'bg-white text-[#059669]'
                        : 'bg-white/15 hover:bg-white/25 text-white border border-white/30'
                    }`}
                  >
                    {followedTeachers[selectedTeacher.uid] ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Batches | Courses | Special Segmented Tabs */}
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-[var(--card-border)] px-5 py-3">
                {(
                  [
                    { id: 'popular', label: 'Batches' },
                    { id: 'plus', label: 'Courses' },
                    { id: 'special', label: 'Special Classes' },
                  ] as const
                ).map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => void loadTeacherCourses(selectedTeacher, ct.id)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                      courseTypeFilter === ct.id
                        ? 'bg-[#08BD80] text-white'
                        : 'bg-slate-100 dark:bg-[var(--bg-secondary)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>

              <div className="p-4 sm:p-5">
                {loadingCourses ? (
                  <div className="flex items-center justify-center py-10 gap-2 text-xs text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin text-[#08BD80]" />
                    <span>Loading {selectedTeacher.name}&apos;s playlists...</span>
                  </div>
                ) : courses.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No {courseTypeFilter} playlists returned for this educator. Switch tab above!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {courses.map((course) => (
                      <div
                        key={course.uid}
                        onClick={() => void openCourseLectures(course)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void openCourseLectures(course);
                          }
                        }}
                        className="group rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-3.5 hover:border-[#08BD80] transition cursor-pointer space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#08BD80]">
                          <span>{course.language}</span>
                          <span>{formatDateBadge(course.startsAt)}</span>
                        </div>
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2 group-hover:text-[#08BD80]">
                          {course.name}
                        </h4>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            {course.authorName}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#08BD80] px-2.5 py-1 text-[11px] font-extrabold text-white">
                            <Play className="h-3 w-3 fill-current" />
                            <span>Lectures</span>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: QBANK (Compete, Ask a Doubt, Previous Year Questions 1,000+ questions 1980 - 2026, Topic wise question banks) */}
      {bottomTab === 'qbank' && (
        <div className="space-y-5">
          {/* Compete + Ask a Doubt Dual Action Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setBottomTab('tests')}
              className="flex items-center justify-between rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/12 to-orange-500/10 p-4 text-left hover:border-amber-500 transition"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-white">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-['Sora'] text-sm font-extrabold text-slate-900 dark:text-white">
                    Compete
                  </div>
                  <div className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
                    1v1 Speed Battles &amp; Live Rank Drills
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-amber-500" />
            </button>

            <button
              type="button"
              onClick={() => setShowAiCounsellor(true)}
              className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/12 to-teal-500/10 p-4 text-left hover:border-[#08BD80] transition"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#08BD80] text-white">
                  <MessageCircleQuestion className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-['Sora'] text-sm font-extrabold text-slate-900 dark:text-white">
                    Ask a Doubt
                  </div>
                  <div className="text-xs text-slate-500 dark:text-[var(--text-secondary)]">
                    Instant AI Step-by-Step Solutions
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#08BD80]" />
            </button>
          </div>

          {/* Previous Year Questions 1,000+ questions 1980 - 2026 */}
          <div className="rounded-3xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Previous Year Questions
                </h3>
                <p className="text-xs font-semibold text-[#08BD80] tabular-nums">
                  1,000+ questions · 1980 - 2026
                </p>
              </div>
              <span className="rounded-lg bg-slate-100 dark:bg-[var(--bg-secondary)] px-3 py-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                {selectedGoal.label} Archive
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {FEATURED_PYQ_LIST.map((setItem, idx) => {
                const isOpen = activePyqIdx === idx;
                return (
                  <button
                    key={setItem.id}
                    type="button"
                    onClick={() => setActivePyqIdx(isOpen ? null : idx)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      isOpen
                        ? 'border-[#08BD80] bg-[#08BD80]/8'
                        : 'border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] hover:border-[#08BD80]/60'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-[#08BD80]">{setItem.subject}</div>
                    <div className="mt-1 font-['Sora'] text-sm font-extrabold text-slate-900 dark:text-white">
                      {setItem.title}
                    </div>
                    <div className="mt-1.5 text-xs text-slate-500">{setItem.subtitle}</div>
                  </button>
                );
              })}
            </div>

            {activePyqIdx !== null && FEATURED_PYQ_LIST[activePyqIdx] && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-['Sora'] text-sm font-extrabold text-slate-900 dark:text-white">
                    {FEATURED_PYQ_LIST[activePyqIdx].title} — Quick Drill
                  </h4>
                  <button
                    type="button"
                    onClick={() => setActivePyqIdx(null)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>
                {FEATURED_PYQ_LIST[activePyqIdx].questions.map((qItem, qIdx) => {
                  const key = `${activePyqIdx}_${qIdx}`;
                  const picked = pyqAnswers[key];
                  return (
                    <div key={key} className="rounded-xl bg-white dark:bg-[var(--card-bg)] p-3.5 border border-slate-200 dark:border-[var(--card-border)] space-y-2.5">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        Q{qIdx + 1}. {qItem.q}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {qItem.opts.map((opt, oIdx) => {
                          const isSelected = picked === oIdx;
                          const isCorrect = qItem.ans === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setPyqAnswers((prev) => ({ ...prev, [key]: oIdx }))}
                              className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                                picked === undefined
                                  ? 'border-slate-200 dark:border-[var(--card-border)] hover:border-[#08BD80]'
                                  : isCorrect
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : isSelected
                                  ? 'border-red-500 bg-red-500/15 text-red-600'
                                  : 'border-slate-200 dark:border-[var(--card-border)] opacity-70'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {picked !== undefined && (
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Solution: {qItem.exp}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Topic wise question banks */}
          <div className="rounded-3xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Topic wise question banks
              </h3>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['All', 'Physics', 'Mathematics', 'Chemistry'] as const).map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setQbankSubject(sub)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      qbankSubject === sub
                        ? 'bg-[#08BD80] text-white'
                        : 'bg-slate-100 dark:bg-[var(--bg-secondary)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredQbankTopics.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    setShowAiCounsellor(true);
                  }}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4 text-left hover:border-[#08BD80] transition"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-bold text-[#08BD80]">{topic.subject}</div>
                    <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {topic.title}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 tabular-nums">
                      {topic.count} Qs · Avg {topic.accuracy}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#08BD80]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: TESTS */}
      {bottomTab === 'tests' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  Unacademy All-India &amp; Topic Tests ({selectedGoal.label})
                </h3>
                <p className="text-xs text-slate-500">
                  Attempt quick PYQ mocks or launch Unacademy AI test generator.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBottomTab('qbank')}
                className="rounded-xl bg-[#08BD80] px-3.5 py-2 text-xs font-extrabold text-white"
              >
                Open QBank
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {UNACADEMY_TESTS.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4"
                >
                  <div className="space-y-1.5">
                    <span className="inline-block rounded-md bg-[#08BD80]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#08BD80]">
                      {t.tag}
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {t.title}
                    </h4>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {t.questions} Questions · {t.marks} Marks · {t.duration}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBottomTab('qbank')}
                    className="w-full rounded-xl bg-slate-900 dark:bg-[#08BD80] py-2 text-xs font-extrabold text-white"
                  >
                    Start Practice
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STORE */}
      {bottomTab === 'store' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-white dark:bg-[var(--card-bg)] p-5 shadow-sm space-y-4">
            <div>
              <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Unacademy Bookstore &amp; Study Kits
              </h3>
              <p className="text-xs text-slate-500">
                Browse curated notes, annotated PDFs &amp; chapter study guides inside Study Cloud.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {UNACADEMY_STORE_ITEMS.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 dark:border-[var(--card-border)] bg-slate-50/70 dark:bg-[var(--bg-secondary)] p-4"
                >
                  <div className="space-y-1.5">
                    <span className="inline-block rounded-md bg-purple-500/15 px-2 py-0.5 text-[10px] font-extrabold text-purple-600 dark:text-purple-300">
                      {item.tag}
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {item.title}
                    </h4>
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="text-sm font-extrabold text-[#08BD80]">Included Free</span>
                      <span className="text-xs text-slate-400 line-through">{item.mrp}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAiCounsellor(true)}
                    className="w-full rounded-xl bg-[#08BD80] py-2 text-xs font-extrabold text-white"
                  >
                    Generate PDF Notes in AI
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {renderBottomBar()}
    </div>
  );
};
