import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  LogOut,
  Play,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  Video,
  X,
  Zap,
} from 'lucide-react';
import {
  BatchNoteItem,
  PiCategory,
  PiEpisodeItem,
  PiHomeResponse,
  PiQuizCard,
  PiSeriesDetailResponse,
  PiSeriesItem,
  PiTeacherItem,
  PiTeacherProfileResponse,
} from '../types';
import {
  askPwPi,
  clearPiHomeCache,
  downloadPdfFile,
  fetchPiOttCategories,
  fetchPiOttHome,
  fetchPiOttSeriesDetail,
  fetchPiOttTeacherProfile,
  getPwAccessToken,
  getPwUser,
  logoutPwUser,
  openPdfViewer,
  prefetchPiHome,
  prefetchPwQuiz,
  prefetchVideoStream,
  PwUserInfo,
  resolveAttachmentUrl,
  startPwQuiz,
} from '../services/batchService';
import { recordStudyActivity } from '../services/adventureService';
import { openLectureDownloadModal } from '../services/lectureDownloadManager';
import type { PlayLecturePayload } from './BatchDetailsModal';
import { upgradeTeacherPhotoHd } from './batch/batchHelpers';
import { PwLoginModal } from './PwLoginModal';
import piCinemaVaultImg from '../assets/images/pi_cinema_vault_1797277923345.jpg';

interface PiViewProps {
  onActivityUpdate?: () => void;
  onPlayLecture?: (lecture: PlayLecturePayload) => void;
  xp?: number;
}

const GOAL_STORAGE_KEY = 'studycloud_pi_goal_v1';
const FOLLOW_TEACHERS_KEY = 'studycloud_pi_followed_teachers_v1';
const PI_RECENT_KEY = 'studycloud_pi_recent_v1';
const PI_WATCHLIST_KEY = 'studycloud_pi_watchlist_v1';

interface RecentPiEpisode extends PiEpisodeItem {
  seriesTitle?: string;
  watchedAt: number;
}

const ASK_PI_SAMPLES = [
  { subject: 'Physics' as const, text: "Explain Gauss's Law & key symmetry cases for JEE/NEET" },
  { subject: 'Chemistry' as const, text: 'Compare Hyperconjugation, Resonance & Inductive Effect in GOC' },
  { subject: 'Mathematics' as const, text: 'Integration by Parts & ILATE shortcut tricks' },
  { subject: 'Biology' as const, text: 'Mitosis vs Meiosis high-yield NCERT differences' },
];

function getInitials(name: string): string {
  return (name || 'SC')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();
}

export const PiView: React.FC<PiViewProps> = ({
  onActivityUpdate,
  onPlayLecture,
  xp = 0,
}) => {
  // Categories & Selected Goal
  const [categories, setCategories] = useState<PiCategory[]>([]);
  const [selectedGoalId, setSelectedGoalId] = useState<string>(() => {
    try {
      return localStorage.getItem(GOAL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showGoalPicker, setShowGoalPicker] = useState<boolean>(false);

  // OTT Feed state
  const [activeSubId, setActiveSubId] = useState<string>('all');
  const [conceptQuery, setConceptQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [homeData, setHomeData] = useState<PiHomeResponse | null>(null);
  const [loadingHome, setLoadingHome] = useState<boolean>(true);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [heroIdx, setHeroIdx] = useState<number>(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Horizontal Rail Refs
  const continueRailRef = useRef<HTMLDivElement | null>(null);
  const shotsRailRef = useRef<HTMLDivElement | null>(null);
  const top10RailRef = useRef<HTMLDivElement | null>(null);

  // Followed Teachers
  const [followedTeacherIds, setFollowedTeacherIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FOLLOW_TEACHERS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [followingOnly, setFollowingOnly] = useState<boolean>(false);

  // Continue Watching in Pi
  const [recentEpisodes, setRecentEpisodes] = useState<RecentPiEpisode[]>(() => {
    try {
      const raw = localStorage.getItem(PI_RECENT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Ask Pi AI Concept Solver State
  const [showAskPi, setShowAskPi] = useState<boolean>(false);
  const [askSubject, setAskSubject] = useState<'Physics' | 'Chemistry' | 'Mathematics' | 'Biology' | 'General'>('Physics');
  const [askMode, setAskMode] = useState<'quick' | 'deep'>('quick');
  const [askQuery, setAskQuery] = useState<string>('');
  const [askLoading, setAskLoading] = useState<boolean>(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askAnswer, setAskAnswer] = useState<string | null>(null);

  // Teacher Profile Overlay
  const [selectedTeacher, setSelectedTeacher] = useState<PiTeacherItem | null>(null);
  const [teacherProfile, setTeacherProfile] = useState<PiTeacherProfileResponse | null>(null);
  const [loadingTeacher, setLoadingTeacher] = useState<boolean>(false);

  // PW Mobile OTP Auth (DeltaStudy /auth?redirect=/study/pi parity)
  const [pwConnected, setPwConnected] = useState<boolean>(() => Boolean(getPwAccessToken()));
  const [pwUser, setPwUser] = useState<PwUserInfo | null>(() => getPwUser());
  const [showPwLoginModal, setShowPwLoginModal] = useState<boolean>(false);
  const [homeRefreshTick, setHomeRefreshTick] = useState<number>(0);

  // Saved Pi Watchlist
  const [watchlist, setWatchlist] = useState<PiSeriesItem[]>(() => {
    try {
      const raw = localStorage.getItem(PI_WATCHLIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Series / Playlist Episodes Modal
  const [selectedSeries, setSelectedSeries] = useState<PiSeriesItem | null>(null);
  const [seriesDetail, setSeriesDetail] = useState<PiSeriesDetailResponse | null>(null);
  const [seriesTab, setSeriesTab] = useState<'lectures' | 'dpp' | 'notes'>('lectures');
  const [loadingSeries, setLoadingSeries] = useState<boolean>(false);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  // Practice Quiz Modal inside Pi
  const [activeQuiz, setActiveQuiz] = useState<{
    title: string;
    subject: string;
    questions: Array<{
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
      topic?: string;
    }>;
    durationMinutes: number;
  } | null>(null);
  const [loadingQuizId, setLoadingQuizId] = useState<string | null>(null);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const scrollRail = (ref: React.RefObject<HTMLDivElement | null>, dir: 'left' | 'right') => {
    const el = ref.current;
    if (!el) return;
    const offset = Math.max(280, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir === 'left' ? -offset : offset, behavior: 'smooth' });
  };

  // Debounce concept search
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(conceptQuery), 320);
    return () => window.clearTimeout(t);
  }, [conceptQuery]);

  // Load Categories initially (no auto arrival popup)
  useEffect(() => {
    let cancelled = false;
    fetchPiOttCategories()
      .then((cats) => {
        if (cancelled || cats.length === 0) return;
        setCategories(cats);
        if (!selectedGoalId || !cats.some((c) => c.id === selectedGoalId)) {
          const defaultCat = cats.find((c) => /iit jee/i.test(c.name)) || cats[0];
          setSelectedGoalId(defaultCat.id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Load Pi OTT Home Feed when Goal, Subcategory, or Concept Query changes
  useEffect(() => {
    if (!selectedGoalId) return;
    let cancelled = false;
    let warmTimer: number | null = null;
    setLoadingHome(true);
    setHomeError(null);
    fetchPiOttHome(selectedGoalId, activeSubId, debouncedQuery)
      .then((data) => {
        if (cancelled) return;
        setHomeData(data);
        setHeroIdx(0);
        warmTimer = window.setTimeout(() => {
          if (cancelled) return;
          if (data.top10Series?.[0]) {
            const s = data.top10Series[0];
            void fetchPiOttSeriesDetail({
              seriesId: s.id,
              type: s.type,
              programId: s.programId,
              subjectId: s.subjectId,
            }).catch(() => {});
          }
          if (data.teachers?.[0]) {
            const t = data.teachers[0];
            void fetchPiOttTeacherProfile(t.id, t.programId).catch(() => {});
          }
          for (const c of categories.slice(0, 3)) {
            if (c.id !== selectedGoalId) prefetchPiHome(c.id);
          }
        }, 700);
      })
      .catch((err: any) => {
        if (!cancelled) setHomeError(err?.message || 'Unable to load Pi Pro OTT shows right now.');
      })
      .finally(() => {
        if (!cancelled) setLoadingHome(false);
      });
    return () => {
      cancelled = true;
      if (warmTimer) window.clearTimeout(warmTimer);
    };
  }, [selectedGoalId, activeSubId, debouncedQuery, homeRefreshTick]);

  const handleToggleWatchlist = (series: PiSeriesItem) => {
    setWatchlist((prev) => {
      const exists = prev.some((s) => s.id === series.id);
      const next = exists
        ? prev.filter((s) => s.id !== series.id)
        : [series, ...prev].slice(0, 20);
      try {
        localStorage.setItem(PI_WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const handlePwAuthChanged = () => {
    setPwConnected(Boolean(getPwAccessToken()));
    setPwUser(getPwUser());
    clearPiHomeCache();
    setHomeRefreshTick((n) => n + 1);
  };

  const handlePwDisconnect = async () => {
    await logoutPwUser();
    handlePwAuthChanged();
  };

  // Auto-rotate Hero Banner every 7s
  useEffect(() => {
    const slidesLen = homeData?.heroSlides?.length || 0;
    if (slidesLen <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % slidesLen);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [homeData?.heroSlides?.length]);

  const handleChooseGoal = (goalId: string) => {
    setSelectedGoalId(goalId);
    setActiveSubId('all');
    setShowGoalPicker(false);
    try {
      localStorage.setItem(GOAL_STORAGE_KEY, goalId);
    } catch {
      // ignore
    }
  };

  const handleToggleFollow = (teacherId: string) => {
    setFollowedTeacherIds((prev) => {
      const next = prev.includes(teacherId)
        ? prev.filter((id) => id !== teacherId)
        : [teacherId, ...prev];
      try {
        localStorage.setItem(FOLLOW_TEACHERS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleOpenTeacher = async (teacher: PiTeacherItem) => {
    setSelectedTeacher(teacher);
    setTeacherProfile(null);
    setLoadingTeacher(true);
    try {
      const res = await fetchPiOttTeacherProfile(teacher.id, teacher.programId);
      setTeacherProfile(res);
    } catch {
      // leave fallback in overlay
    } finally {
      setLoadingTeacher(false);
    }
  };

  const handleOpenSeries = async (series: PiSeriesItem, subjectOverride?: string, topicOverride?: string) => {
    setSelectedSeries(series);
    if (!subjectOverride && !topicOverride) {
      setSeriesTab('lectures');
    }
    setLoadingSeries(true);
    setSeriesError(null);
    try {
      const res = await fetchPiOttSeriesDetail({
        seriesId: series.id,
        type: series.type,
        programId: series.programId,
        subjectId: subjectOverride || series.subjectId,
        topicId: topicOverride,
      });
      setSeriesDetail(res);
    } catch (err: any) {
      setSeriesError(err?.message || 'Could not load episodes for this series.');
    } finally {
      setLoadingSeries(false);
    }
  };

  const warmEpisode = (ep: PiEpisodeItem) => {
    if (!ep || ep.videoType === 'youtube') return;
    prefetchVideoStream({
      batchId: ep.batchId || ep.programId || 'pi-ott',
      programId: ep.programId,
      subjectId: ep.subjectId,
      topicId: ep.topicId,
      videoId: ep.id,
      findKey: ep.findKey,
      videoDetailsId: ep.videoDetailsId,
      videoName: ep.title,
      videoImg: ep.thumb || '',
      videoType: ep.videoType || 'new',
      playType: 'Lecture',
      videoUrl: ep.rawVideoUrl || '',
    });
  };

  const handlePlayEpisode = (ep: PiEpisodeItem, seriesTitle?: string) => {
    if (!onPlayLecture) return;
    setRecentEpisodes((prev) => {
      const entry: RecentPiEpisode = {
        ...ep,
        seriesTitle: seriesTitle || ep.topicName || 'PW Pi Pro (OTT)',
        watchedAt: Date.now(),
      };
      const next = [entry, ...prev.filter((item) => item.id !== ep.id)].slice(0, 12);
      try {
        localStorage.setItem(PI_RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
    recordStudyActivity();
    onActivityUpdate?.();
    onPlayLecture({
      batchId: ep.batchId || ep.programId || 'pi-ott',
      batchName: seriesTitle || 'PW Pi Pro (OTT)',
      programId: ep.programId,
      subjectId: ep.subjectId,
      subjectName: homeData?.category?.name || 'Concept OTT',
      topicId: ep.topicId,
      topicName: ep.topicName || seriesTitle || 'Episode',
      videoId: ep.id,
      findKey: ep.findKey,
      videoDetailsId: ep.videoDetailsId,
      title: ep.title,
      videoImg: ep.thumb || '',
      videoType: ep.videoType || 'new',
      playType: 'Lecture',
      rawVideoUrl: ep.rawVideoUrl || '',
      durationText: ep.duration,
    });
  };

  const handleClearRecentPi = () => {
    setRecentEpisodes([]);
    try {
      localStorage.removeItem(PI_RECENT_KEY);
    } catch {
      // ignore
    }
  };

  const handleAskPiSubmit = async (overrideQuery?: string, overrideSubject?: typeof askSubject) => {
    const q = (overrideQuery !== undefined ? overrideQuery : askQuery).trim();
    if (!q || askLoading) return;
    const subj = overrideSubject || askSubject;
    if (overrideQuery !== undefined) setAskQuery(q);
    if (overrideSubject) setAskSubject(overrideSubject);

    setAskLoading(true);
    setAskError(null);
    setAskAnswer(null);
    try {
      const res = await askPwPi({
        query: q,
        subject: subj,
        mode: askMode,
      });
      setAskAnswer(res.answer || 'No explanation generated. Try rephrasing your concept question.');
      recordStudyActivity();
      onActivityUpdate?.();
    } catch (err: any) {
      setAskError(err?.message || 'Pi Concept Solver is busy right now. Please try again.');
    } finally {
      setAskLoading(false);
    }
  };

  const handleLaunchPiQuiz = async (card: PiQuizCard) => {
    if (loadingQuizId) return;
    setLoadingQuizId(card.id);
    setQuizError(null);
    try {
      const res = await startPwQuiz({
        batchName: homeData?.category?.name || 'PW Pi Pro',
        subjectName: card.subject,
        topicName: card.title,
        title: card.title,
        count: card.questionsCount || 8,
      });
      setActiveQuiz({
        title: card.title,
        subject: card.subject,
        questions: res.questions,
        durationMinutes: card.durationMinutes || 10,
      });
      setQuizIdx(0);
      setQuizAnswers({});
      setQuizSubmitted(false);
    } catch (err: any) {
      setQuizError(err?.message || 'Quiz abhi load nahi ho paya. Dubara try karein.');
    } finally {
      setLoadingQuizId(null);
    }
  };

  const markImgFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  const activeCategory = useMemo(
    () =>
      categories.find((c) => c.id === selectedGoalId) ||
      homeData?.category || {
        id: selectedGoalId || 'iit-jee',
        name: 'IIT JEE',
        tagline: 'Concept OTT Vault',
        icon: '',
        subcategories: [],
      },
    [categories, selectedGoalId, homeData?.category]
  );

  const heroSlides = homeData?.heroSlides || [];
  const currentHero = heroSlides[heroIdx] || heroSlides[0] || null;
  const subcategories = homeData?.subcategories || activeCategory.subcategories || [];

  return (
    <div className="rounded-3xl border border-white/10 bg-[#090B10] text-slate-100 p-4 sm:p-6 lg:p-7 space-y-8 shadow-2xl">
      {/* StudyParcham Pi Pro OTT Header Bar */}
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
          {/* Zone 1: Signature pı OTT Wordmark + Stream Selector */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex items-baseline gap-1.5 shrink-0">
                <span className="font-['Sora'] text-2xl sm:text-3xl font-black tracking-tight text-white leading-none">
                  p<span className="text-[#F5B400]">ı</span>
                </span>
                <span className="font-['Sora'] text-xs font-bold tracking-wide text-[#F5B400] whitespace-nowrap">
                  Pro OTT
                </span>
              </div>

              <span className="h-5 w-px bg-white/15 shrink-0" />

              <button
                type="button"
                onClick={() => setShowGoalPicker(true)}
                className="group flex items-center gap-2 rounded-lg border border-white/15 bg-[#121622] px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:border-[#F5B400]/60 transition whitespace-nowrap shrink-0"
                title="Switch Study Stream"
              >
                {activeCategory.icon && !failedImages[`cat-hdr-${activeCategory.id}`] ? (
                  <img
                    src={activeCategory.icon}
                    alt={activeCategory.name}
                    referrerPolicy="no-referrer"
                    onError={() => markImgFailed(`cat-hdr-${activeCategory.id}`)}
                    className="h-4 w-4 rounded-sm object-contain shrink-0"
                  />
                ) : (
                  <GraduationCap className="h-4 w-4 text-[#F5B400] shrink-0" />
                )}
                <span className="max-w-[150px] truncate">{activeCategory.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#F5B400] transition shrink-0" />
              </button>
            </div>

            {/* Mobile Ask Pi + PW OTP + XP */}
            <div className="flex items-center gap-2 lg:hidden shrink-0">
              {pwConnected ? (
                <button
                  type="button"
                  onClick={() => void handlePwDisconnect()}
                  className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-2 text-[11px] font-bold text-emerald-300 transition whitespace-nowrap shrink-0"
                  title="PW Mobile Account Connected (Tap to disconnect)"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>PW Live</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPwLoginModal(true)}
                  className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#121622] px-2.5 py-2 text-[11px] font-bold text-slate-200 hover:border-[#F5B400]/60 transition whitespace-nowrap shrink-0"
                  title="Connect PW Mobile OTP for direct Pi & batch playback"
                >
                  <Smartphone className="h-3.5 w-3.5 text-[#F5B400]" />
                  <span>OTP</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAskPi(true)}
                className="flex items-center gap-1.5 rounded-lg bg-[#F5B400] px-3 py-2 text-xs font-extrabold text-[#090B10] hover:bg-[#ffc629] transition whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Ask Pi</span>
              </button>
              <div className="flex items-center gap-1 font-mono tabular-nums text-xs font-bold text-[#F5B400] px-2">
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                <span>{xp}</span>
              </div>
            </div>
          </div>

          {/* Zone 2 & 3: Inline Concept Search + PW OTP Connect + Primary AI Solver + XP */}
          <div className="flex flex-1 lg:max-w-3xl items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={conceptQuery}
                onChange={(e) => setConceptQuery(e.target.value)}
                placeholder="Search Concept Series, One-Shots, or Mentors..."
                className="w-full rounded-lg border border-white/12 bg-[#121622] py-2.5 pl-10 pr-14 text-xs sm:text-sm text-white placeholder-slate-400 focus:border-[#F5B400] focus:outline-none transition"
              />
              {conceptQuery && (
                <button
                  type="button"
                  onClick={() => setConceptQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 hover:text-white transition"
                >
                  Clear
                </button>
              )}
            </div>

            {pwConnected ? (
              <button
                type="button"
                onClick={() => void handlePwDisconnect()}
                className="hidden lg:flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 transition whitespace-nowrap"
                title={pwUser?.phone ? `Connected +91 ${pwUser.phone.slice(-10)} (Click to disconnect)` : 'PW OTP Connected'}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{pwUser?.phone ? `PW · ${pwUser.phone.slice(-4)}` : 'PW Connected'}</span>
                <LogOut className="h-3 w-3 opacity-70" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowPwLoginModal(true)}
                className="hidden lg:flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#121622] px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-[#F5B400]/60 hover:text-[#F5B400] transition whitespace-nowrap"
                title="Sign in with Physics Wallah Mobile OTP (DeltaStudy Pi Sync)"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#F5B400]" />
                <span>Connect PW OTP</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAskPi(true)}
              className="hidden lg:flex shrink-0 items-center gap-1.5 rounded-lg bg-[#F5B400] px-4 py-2.5 text-xs font-extrabold text-[#090B10] hover:bg-[#ffc629] transition whitespace-nowrap"
              title="Ask Pi Concept Solver"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ask Pi AI</span>
            </button>

            <div className="hidden lg:flex shrink-0 items-center gap-1.5 font-mono tabular-nums text-xs font-bold text-slate-200 px-2 whitespace-nowrap">
              <Trophy className="h-3.5 w-3.5 text-[#F5B400]" />
              <span>{xp} XP</span>
            </div>
          </div>
        </div>

        {/* Subcategory Segmented Control */}
        {subcategories.length > 0 && (
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {subcategories.map((sub) => {
                const isActive = activeSubId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveSubId(sub.id)}
                    className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-[#F5B400] text-[#090B10] font-bold shadow-sm'
                        : 'bg-[#121622] text-slate-300 border border-white/10 hover:text-white hover:border-white/25'
                    }`}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
              {activeCategory.tagline}
            </span>
          </div>
        )}
      </div>

      {/* Loading / Error State */}
      {loadingHome ? (
        <div className="space-y-8">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#11141D] min-h-[280px] sm:min-h-[330px] p-6 sm:p-10 flex flex-col justify-end gap-4">
            <img
              src={piCinemaVaultImg}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#090B10] via-[#090B10]/85 to-[#090B10]/30" />
            <div className="relative z-10 max-w-xl space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F5B400]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Syncing {activeCategory.name} Pi Pro OTT Vault...</span>
              </div>
              <div className="h-8 w-3/4 rounded-lg bg-white/10 animate-pulse" />
              <div className="h-4 w-1/2 rounded bg-white/10 animate-pulse" />
              <div className="flex gap-3 pt-1">
                <div className="h-10 w-40 rounded-lg bg-[#F5B400]/30 animate-pulse" />
                <div className="h-10 w-28 rounded-lg bg-white/10 animate-pulse" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-xl border border-white/10 bg-[#11141D]"
              >
                <div className="aspect-video w-full bg-white/8 animate-pulse" />
                <div className="p-3 space-y-2">
                  <div className="h-3 w-1/2 rounded bg-white/10 animate-pulse" />
                  <div className="h-4 w-5/6 rounded bg-white/10 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : homeError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-950/30 p-8 text-center space-y-3">
          <p className="text-xs sm:text-sm text-red-200">{homeError}</p>
          <button
            type="button"
            onClick={() => handleChooseGoal(selectedGoalId || categories[0]?.id || '')}
            className="rounded-lg bg-[#F5B400] px-5 py-2 text-xs font-extrabold text-[#090B10] hover:bg-[#ffc629] transition whitespace-nowrap"
          >
            Retry OTT Stream
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {/* 1. Cinema Billboard Hero Spotlight */}
          {currentHero && (
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#11141D] shadow-xl">
              <div className="relative min-h-[260px] sm:min-h-[320px] lg:min-h-[360px] flex items-end">
                <img
                  src={
                    currentHero.backdrop && !failedImages[`hero-${currentHero.id}`]
                      ? currentHero.backdrop
                      : piCinemaVaultImg
                  }
                  alt={currentHero.title}
                  referrerPolicy="no-referrer"
                  onError={() => markImgFailed(`hero-${currentHero.id}`)}
                  className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#090B10] via-[#090B10]/82 to-[#090B10]/20" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-transparent to-[#090B10]/40" />

                <div className="relative z-10 flex w-full flex-col sm:flex-row sm:items-end justify-between gap-6 p-6 sm:p-8 lg:p-10">
                  <div className="max-w-2xl space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-300">
                      <span className="font-['Sora'] font-extrabold text-[#F5B400]">pı Original</span>
                      <span aria-hidden="true">·</span>
                      <span>{currentHero.subjectName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{currentHero.year || '2026'}</span>
                    </div>

                    <h2 className="font-['Sora'] text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-tight [text-wrap:balance] line-clamp-2">
                      {currentHero.title}
                    </h2>

                    <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 max-w-xl">
                      {currentHero.teacherName} · {currentHero.subtitle}
                    </p>

                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onMouseEnter={() => {
                          void fetchPiOttSeriesDetail({
                            seriesId: currentHero.id,
                            type: currentHero.type,
                            programId: currentHero.programId,
                            subjectId: currentHero.subjectId,
                          }).catch(() => {});
                        }}
                        onTouchStart={() => {
                          void fetchPiOttSeriesDetail({
                            seriesId: currentHero.id,
                            type: currentHero.type,
                            programId: currentHero.programId,
                            subjectId: currentHero.subjectId,
                          }).catch(() => {});
                        }}
                        onClick={() => handleOpenSeries(currentHero)}
                        className="flex items-center gap-2 rounded-lg bg-[#F5B400] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-[#090B10] hover:bg-[#ffc629] transition whitespace-nowrap shrink-0 shadow-md"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>Watch Concept Series</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleWatchlist(currentHero)}
                        className={`flex items-center gap-1.5 rounded-lg border px-4 py-2.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                          watchlist.some((w) => w.id === currentHero.id)
                            ? 'border-[#F5B400] bg-[#F5B400]/20 text-[#F5B400]'
                            : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                        }`}
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 ${
                            watchlist.some((w) => w.id === currentHero.id) ? 'fill-current' : ''
                          }`}
                        />
                        <span>
                          {watchlist.some((w) => w.id === currentHero.id) ? 'In Watchlist' : 'Save Series'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowGoalPicker(true)}
                        className="rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/15 transition whitespace-nowrap shrink-0"
                      >
                        Switch Stream
                      </button>
                    </div>
                  </div>

                  {/* Minimal Cinema Slide Controls */}
                  {heroSlides.length > 1 && (
                    <div className="flex items-center gap-2 self-end shrink-0">
                      <button
                        type="button"
                        onClick={() => setHeroIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/55 text-white hover:border-[#F5B400]/60 transition"
                        aria-label="Previous spotlight slide"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <div className="flex items-center gap-1.5 px-1">
                        {heroSlides.map((s, idx) => (
                          <button
                            key={`${s.id}-${idx}`}
                            type="button"
                            onClick={() => setHeroIdx(idx)}
                            className={`h-1.5 rounded-sm transition-all ${
                              idx === heroIdx ? 'w-6 bg-[#F5B400]' : 'w-2 bg-white/30 hover:bg-white/50'
                            }`}
                            aria-label={`Spotlight ${idx + 1}`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setHeroIdx((prev) => (prev + 1) % heroSlides.length)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/55 text-white hover:border-[#F5B400]/60 transition"
                        aria-label="Next spotlight slide"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 1B. Saved Watchlist Shelf */}
          {watchlist.length > 0 && !debouncedQuery && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Bookmark className="h-4 w-4 text-[#F5B400] fill-current shrink-0" />
                  <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                    My Pi Watchlist ({watchlist.length})
                  </h3>
                </div>
                <span className="text-xs text-slate-400">Saved Concept Series</span>
              </div>

              <div className="flex gap-3.5 overflow-x-auto pb-2 no-scrollbar scroll-smooth">
                {watchlist.map((series, idx) => (
                  <div
                    key={`wl-${series.id}-${idx}`}
                    className="group relative shrink-0 w-[224px] sm:w-[248px] overflow-hidden rounded-xl border border-white/10 bg-[#11141D] hover:border-[#F5B400]/60 transition"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenSeries(series)}
                      className="w-full text-left"
                    >
                      <div className="relative aspect-video w-full bg-[#090B10] overflow-hidden">
                        {series.poster && !failedImages[`wl-${series.id}`] ? (
                          <img
                            src={series.poster}
                            alt={series.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => markImgFailed(`wl-${series.id}`)}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#191f30] to-[#0b0d14]">
                            <BookOpen className="h-7 w-7 text-[#F5B400]/80" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                      </div>
                      <div className="p-3 pr-9 space-y-0.5">
                        <div className="text-[11px] font-semibold text-[#F5B400] truncate">
                          {series.subjectName}
                        </div>
                        <h4 className="font-['Sora'] text-xs sm:text-sm font-bold text-white line-clamp-1">
                          {series.title}
                        </h4>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleWatchlist(series)}
                      className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-[#181D2D] text-[#F5B400] hover:bg-red-500/20 hover:text-red-300 transition"
                      title="Remove from Watchlist"
                      aria-label="Remove from Watchlist"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 2. Continue Watching Rail */}
          {recentEpisodes.length > 0 && !debouncedQuery && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-[#F5B400] shrink-0" />
                  <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                    Continue Watching
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleClearRecentPi}
                    className="text-xs font-semibold text-slate-400 hover:text-white transition whitespace-nowrap"
                  >
                    Clear History
                  </button>
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollRail(continueRailRef, 'left')}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#121622] text-slate-300 hover:text-white"
                      aria-label="Scroll Continue Watching left"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollRail(continueRailRef, 'right')}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#121622] text-slate-300 hover:text-white"
                      aria-label="Scroll Continue Watching right"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div
                ref={continueRailRef}
                className="flex gap-4 overflow-x-auto pb-2 no-scrollbar scroll-smooth"
              >
                {recentEpisodes.map((ep, idx) => (
                  <button
                    key={`rec-${ep.id}-${idx}`}
                    type="button"
                    onMouseEnter={() => warmEpisode(ep)}
                    onTouchStart={() => warmEpisode(ep)}
                    onClick={() => handlePlayEpisode(ep, ep.seriesTitle)}
                    className="group shrink-0 w-[228px] sm:w-[258px] overflow-hidden rounded-xl border border-white/10 bg-[#11141D] text-left hover:border-[#F5B400]/60 transition"
                  >
                    <div className="relative aspect-video w-full bg-[#090B10] overflow-hidden">
                      {ep.thumb && !failedImages[`rec-${ep.id}`] ? (
                        <img
                          src={ep.thumb}
                          alt={ep.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => markImgFailed(`rec-${ep.id}`)}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#191f30] to-[#0b0d14]">
                          <Video className="h-7 w-7 text-[#F5B400]/80" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                      {ep.duration && (
                        <span className="absolute bottom-2.5 left-2.5 font-mono tabular-nums text-[11px] font-semibold text-white/95">
                          {ep.duration}
                        </span>
                      )}
                      <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#F5B400] text-[#090B10] shadow-md group-hover:scale-110 transition-transform">
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      </span>
                      <div className="absolute bottom-0 inset-x-0 h-0.5 bg-white/15">
                        <div className="h-full w-2/3 bg-[#F5B400]" />
                      </div>
                    </div>
                    <div className="p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-[#F5B400] truncate">
                        {ep.seriesTitle || ep.topicName || 'Concept Session'}
                      </div>
                      <h4 className="font-['Sora'] text-xs sm:text-sm font-bold text-white line-clamp-1">
                        {ep.title}
                      </h4>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 3. Quick Concept Shots (1-Tap Instant Play) */}
          {(homeData?.quickShots || []).length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Zap className="h-4 w-4 text-[#F5B400] shrink-0" />
                  <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                    Quick Concept Shots
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400">1-Tap Instant Play</span>
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollRail(shotsRailRef, 'left')}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#121622] text-slate-300 hover:text-white"
                      aria-label="Scroll Quick Concept Shots left"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollRail(shotsRailRef, 'right')}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#121622] text-slate-300 hover:text-white"
                      aria-label="Scroll Quick Concept Shots right"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div
                ref={shotsRailRef}
                className="flex gap-4 overflow-x-auto pb-2 no-scrollbar scroll-smooth"
              >
                {homeData!.quickShots!.map((ep, idx) => (
                  <div
                    key={`qs-${ep.id}-${idx}`}
                    className="group shrink-0 w-[236px] sm:w-[266px] overflow-hidden rounded-xl border border-white/10 bg-[#11141D] hover:border-[#F5B400]/60 transition"
                  >
                    <button
                      type="button"
                      onMouseEnter={() => warmEpisode(ep)}
                      onTouchStart={() => warmEpisode(ep)}
                      onClick={() => handlePlayEpisode(ep, ep.topicName || activeCategory.name)}
                      className="w-full text-left"
                    >
                      <div className="relative aspect-video w-full bg-[#090B10] overflow-hidden">
                        {ep.thumb && !failedImages[`qs-${ep.id}`] ? (
                          <img
                            src={ep.thumb}
                            alt={ep.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => markImgFailed(`qs-${ep.id}`)}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1d180c] via-[#10131e] to-[#090B10]">
                            <Zap className="h-7 w-7 text-[#F5B400]" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                        {ep.duration && (
                          <span className="absolute bottom-2.5 left-2.5 font-mono tabular-nums text-[11px] font-semibold text-white/95">
                            {ep.duration}
                          </span>
                        )}
                        <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#F5B400] text-[#090B10] shadow-md group-hover:scale-110 transition-transform">
                          <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                        </span>
                      </div>
                    </button>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => handlePlayEpisode(ep, ep.topicName || activeCategory.name)}
                        className="min-w-0 flex-1 text-left space-y-0.5"
                      >
                        <div className="text-[11px] font-semibold text-[#F5B400] truncate">
                          {ep.topicName || activeCategory.name}
                        </div>
                        <h4 className="font-['Sora'] text-xs sm:text-sm font-bold text-white line-clamp-1">
                          {ep.title}
                        </h4>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openLectureDownloadModal({
                            batchId: ep.batchId || ep.programId || 'pi-ott',
                            programId: ep.programId,
                            subjectId: ep.subjectId,
                            topicId: ep.topicId,
                            videoId: ep.id,
                            findKey: ep.findKey,
                            videoDetailsId: ep.videoDetailsId,
                            title: ep.title,
                            videoImg: ep.thumb || '',
                            videoType: ep.videoType || 'new',
                            playType: 'Lecture',
                            rawVideoUrl: ep.rawVideoUrl || '',
                          })
                        }
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-[#161B29] text-slate-300 hover:border-[#F5B400]/50 hover:text-[#F5B400] transition"
                        title="Save Lecture Offline"
                        aria-label="Download Concept Shot"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 4. Top 10 Trending Series (OTT Rank Shelf) */}
          {(homeData?.top10Series || []).length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                  Top 10 Series in {activeCategory.name}
                </h3>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400">Select a series to stream</span>
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollRail(top10RailRef, 'left')}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#121622] text-slate-300 hover:text-white"
                      aria-label="Scroll Top 10 left"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollRail(top10RailRef, 'right')}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#121622] text-slate-300 hover:text-white"
                      aria-label="Scroll Top 10 right"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div
                ref={top10RailRef}
                className="flex gap-5 overflow-x-auto pb-2 no-scrollbar scroll-smooth"
              >
                {homeData!.top10Series.map((series, idx) => (
                  <button
                    key={`${series.id}-${idx}`}
                    type="button"
                    onClick={() => handleOpenSeries(series)}
                    className="group relative flex shrink-0 items-end text-left w-[212px] sm:w-[236px]"
                  >
                    <span className="font-['Sora'] tabular-nums text-6xl sm:text-7xl font-black leading-none tracking-tighter text-white/15 group-hover:text-[#F5B400]/75 select-none -mr-2.5 z-0 transition-colors">
                      {idx + 1}
                    </span>
                    <div className="relative z-10 flex-1 overflow-hidden rounded-xl border border-white/12 bg-[#11141D] group-hover:border-[#F5B400]/65 transition">
                      <div className="relative aspect-[4/3] w-full bg-[#090B10] overflow-hidden">
                        {series.poster && !failedImages[`top10-${series.id}`] ? (
                          <img
                            src={series.poster}
                            alt={series.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => markImgFailed(`top10-${series.id}`)}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#191f30] to-[#0b0d14] p-3">
                            <Video className="h-7 w-7 text-[#F5B400]/80" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                        <span className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#F5B400] text-[#090B10] shadow-md group-hover:scale-110 transition-transform">
                          <Play className="h-3 w-3 fill-current ml-0.5" />
                        </span>
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <div className="text-[11px] font-semibold text-[#F5B400] truncate">
                          {series.subjectName}
                        </div>
                        <h4 className="font-['Sora'] text-xs font-bold text-white line-clamp-1">
                          {series.title}
                        </h4>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 5. Star Educators Studio Grid */}
          {(homeData?.teachers || []).length > 0 && (() => {
            const followedCount = homeData!.teachers.filter((t) =>
              followedTeacherIds.includes(t.id)
            ).length;
            const visibleTeachers =
              followingOnly && followedCount > 0
                ? homeData!.teachers.filter((t) => followedTeacherIds.includes(t.id))
                : homeData!.teachers;

            return (
              <section className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                    Star Educators · Master Mentors
                  </h3>
                  <div className="flex items-center gap-3">
                    {followedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setFollowingOnly((prev) => !prev)}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                          followingOnly
                            ? 'bg-[#F5B400] text-[#090B10]'
                            : 'border border-white/15 bg-[#121622] text-slate-300 hover:text-white'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>Following ({followedCount})</span>
                      </button>
                    )}
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {visibleTeachers.length} Mentors
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                  {visibleTeachers.map((teacher, idx) => {
                    const isFollowed = followedTeacherIds.includes(teacher.id);
                    return (
                      <button
                        key={`${teacher.id}-${idx}`}
                        type="button"
                        onClick={() => handleOpenTeacher(teacher)}
                        className="group relative overflow-hidden rounded-xl border border-white/10 bg-[#11141D] p-3 text-center hover:border-[#F5B400]/60 transition"
                      >
                        {isFollowed && (
                          <span
                            className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#F5B400] text-[#090B10] shadow"
                            title="Following Mentor"
                          >
                            <UserCheck className="h-3 w-3" />
                          </span>
                        )}
                        <div className="mx-auto aspect-square w-full max-w-[104px] overflow-hidden rounded-xl bg-gradient-to-b from-white/5 to-[#090B10] p-1">
                          {teacher.image && !failedImages[`tch-${teacher.id}`] ? (
                            <img
                              src={upgradeTeacherPhotoHd(teacher.image)}
                              alt={teacher.name}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => markImgFailed(`tch-${teacher.id}`)}
                              className="h-full w-full object-contain object-bottom group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center font-['Sora'] text-lg font-extrabold text-[#F5B400]">
                              {getInitials(teacher.name)}
                            </div>
                          )}
                        </div>
                        <h4 className="mt-2.5 font-['Sora'] text-xs sm:text-sm font-bold text-white truncate">
                          {teacher.name}
                        </h4>
                        <p className="text-[11px] font-medium text-slate-400 truncate mt-0.5">
                          {teacher.subject}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* 6. Pocket Concept Series Posters (3:4 Vertical OTT Cards) */}
          {(homeData?.latestSeries || []).length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                  Latest Concept Series
                </h3>
                <span className="text-xs text-slate-400">
                  Full Episodes &amp; Class Notes
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                {homeData!.latestSeries.map((series, idx) => (
                  <button
                    key={`lat-${series.id}-${idx}`}
                    type="button"
                    onClick={() => handleOpenSeries(series)}
                    className="group overflow-hidden rounded-xl border border-white/10 bg-[#11141D] text-left hover:border-[#F5B400]/60 transition"
                  >
                    <div className="relative aspect-[3/4] w-full bg-[#090B10] overflow-hidden">
                      {series.poster && !failedImages[`lat-${series.id}`] ? (
                        <img
                          src={series.poster}
                          alt={series.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => markImgFailed(`lat-${series.id}`)}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#191f30] to-[#090B10] p-3 text-center">
                          <BookOpen className="h-7 w-7 text-[#F5B400] mb-1.5" />
                          <span className="text-[11px] font-semibold text-slate-200 line-clamp-2">
                            {series.subjectName}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/35 to-transparent" />
                      <div className="absolute bottom-3 inset-x-3 space-y-1">
                        <div className="text-[10px] font-semibold text-[#F5B400] truncate">
                          {series.subjectName} · {series.year}
                        </div>
                        <h4 className="font-['Sora'] text-xs sm:text-sm font-bold text-white line-clamp-2 leading-snug">
                          {series.title}
                        </h4>
                        <p className="text-[11px] text-slate-300 truncate">{series.teacherName}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 7. Most Watched Concept Playlists */}
          {(homeData?.conceptPlaylists || []).length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                  Most Watched Concept Playlists
                </h3>
                <span className="text-xs text-slate-400">Chapterwise Video Vault</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {homeData!.conceptPlaylists.slice(0, 8).map((pl, idx) => (
                  <button
                    key={`pl-${pl.id}-${idx}`}
                    type="button"
                    onClick={() => handleOpenSeries(pl)}
                    className="group overflow-hidden rounded-xl border border-white/10 bg-[#11141D] text-left hover:border-[#F5B400]/60 transition"
                  >
                    <div className="relative aspect-video w-full bg-[#090B10] overflow-hidden">
                      {pl.backdrop && !failedImages[`pl-${pl.id}`] ? (
                        <img
                          src={pl.backdrop}
                          alt={pl.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => markImgFailed(`pl-${pl.id}`)}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-tr from-[#0d1018] to-[#1a1f33]">
                          <Video className="h-8 w-8 text-[#F5B400]/80" />
                        </div>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F5B400] text-[#090B10] shadow-lg">
                          <Play className="h-4 w-4 fill-current ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <div className="p-3.5 space-y-1">
                      <div className="text-[11px] font-semibold text-[#F5B400] truncate">
                        {pl.subjectName} · {pl.year}
                      </div>
                      <h4 className="font-['Sora'] text-xs sm:text-sm font-bold text-white line-clamp-1">
                        {pl.title}
                      </h4>
                      <p className="text-xs text-slate-400 truncate">{pl.teacherName}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 8. Quiz of the Day · NTA CBT Test Arena */}
          {(homeData?.quizCards || []).length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-['Sora'] text-base sm:text-lg font-bold text-white">
                  Quiz of the Day · Test Arena
                </h3>
                <span className="text-xs font-mono tabular-nums text-emerald-400">
                  +4 / -1 NTA CBT Marking
                </span>
              </div>

              {quizError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200 flex items-center justify-between gap-2">
                  <span>{quizError}</span>
                  <button
                    type="button"
                    onClick={() => setQuizError(null)}
                    className="font-semibold text-red-300 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {homeData!.quizCards.map((card, idx) => {
                  const isBusy = loadingQuizId === card.id;
                  return (
                    <div
                      key={`${card.id}-${idx}`}
                      onMouseEnter={() =>
                        prefetchPwQuiz({
                          batchName: homeData?.category?.name || 'PW Pi Pro',
                          subjectName: card.subject,
                          topicName: card.title,
                          title: card.title,
                          count: card.questionsCount || 8,
                        })
                      }
                      className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#11141D] p-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-semibold text-[#F5B400]">{card.subject}</span>
                          <span className="font-mono tabular-nums">
                            {card.questionsCount} Qs · {card.durationMinutes} min
                          </span>
                        </div>
                        <h4 className="font-['Sora'] text-sm sm:text-base font-bold text-white leading-snug">
                          {card.title}
                        </h4>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(loadingQuizId)}
                        onClick={() => handleLaunchPiQuiz(card)}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#F5B400] px-4 py-2 text-xs font-extrabold text-[#090B10] hover:bg-[#ffc629] disabled:opacity-50 transition whitespace-nowrap"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        <span>{isBusy ? 'Preparing CBT...' : 'Attempt Sprint'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* MODAL 1: Choose Exam Stream Modal */}
      {showGoalPicker && (
        <div
          onClick={() => setShowGoalPicker(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1018] text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#131723] px-5 py-4">
              <div>
                <h2 className="font-['Sora'] text-lg sm:text-xl font-extrabold text-white">
                  Select Study Stream in p<span className="text-[#F5B400]">ı</span> Pro
                </h2>
                <p className="text-xs text-slate-400">
                  Switch exam category to load tailored Concept Series, Star Educators, and Test Sprints
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGoalPicker(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#191F2E] text-white hover:border-[#F5B400]/60 transition"
                aria-label="Close stream chooser"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 overflow-y-auto p-4 sm:p-5">
              {categories.map((cat, idx) => {
                const isSelected = cat.id === selectedGoalId;
                return (
                  <button
                    key={`${cat.id}-${idx}`}
                    type="button"
                    onClick={() => handleChooseGoal(cat.id)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-[#F5B400] bg-[#F5B400]/12'
                        : 'border-white/10 bg-[#121622] hover:border-white/25'
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#090B10] p-1.5">
                      {cat.icon && !failedImages[`cat-modal-${cat.id}`] ? (
                        <img
                          src={cat.icon}
                          alt={cat.name}
                          referrerPolicy="no-referrer"
                          onError={() => markImgFailed(`cat-modal-${cat.id}`)}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <GraduationCap className="h-5 w-5 text-[#F5B400]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-['Sora'] text-xs sm:text-sm font-bold text-white truncate">
                        {cat.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{cat.tagline}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Full Teacher Profile Overlay */}
      {selectedTeacher && (
        <div
          onClick={() => setSelectedTeacher(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1018] text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#131723] px-4 sm:px-6 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedTeacher(null)}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#191F2E] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#F5B400]/50 transition whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
                <span className="font-['Sora'] text-sm sm:text-base font-bold text-white truncate">
                  {selectedTeacher.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTeacher(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#191F2E] text-white"
                aria-label="Close mentor profile"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {/* Teacher Spotlight Stage */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/10 bg-gradient-to-r from-[#171c2c] to-[#11141D] p-4 sm:p-5">
                <div className="flex items-center gap-4">
                  <div className="h-24 w-24 sm:h-28 sm:w-28 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#090B10] p-1">
                    {selectedTeacher.image && !failedImages[`tprof-${selectedTeacher.id}`] ? (
                      <img
                        src={upgradeTeacherPhotoHd(selectedTeacher.image)}
                        alt={selectedTeacher.name}
                        referrerPolicy="no-referrer"
                        onError={() => markImgFailed(`tprof-${selectedTeacher.id}`)}
                        className="h-full w-full object-contain object-bottom"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-['Sora'] text-2xl font-extrabold text-[#F5B400]">
                        {getInitials(selectedTeacher.name)}
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#F5B400]">
                      {teacherProfile?.teacher?.subject || selectedTeacher.subject}
                    </div>
                    <h3 className="font-['Sora'] text-lg sm:text-xl font-extrabold text-white">
                      {selectedTeacher.name}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {teacherProfile?.teacher?.experience || selectedTeacher.experience} ·{' '}
                      {teacherProfile?.teacher?.featuredLine || selectedTeacher.featuredLine}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleFollow(selectedTeacher.id)}
                  className={`flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition whitespace-nowrap ${
                    followedTeacherIds.includes(selectedTeacher.id)
                      ? 'border border-[#F5B400]/50 bg-[#F5B400]/15 text-[#F5B400]'
                      : 'bg-[#F5B400] text-[#090B10]'
                  }`}
                >
                  {followedTeacherIds.includes(selectedTeacher.id) ? (
                    <>
                      <UserCheck className="h-4 w-4" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" />
                      <span>Follow Mentor</span>
                    </>
                  )}
                </button>
              </div>

              {loadingTeacher ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-xs text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin text-[#F5B400]" />
                  <span>Loading faculty series &amp; lecture playlists...</span>
                </div>
              ) : (
                <>
                  {/* Teacher Series */}
                  {(teacherProfile?.series || []).length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-['Sora'] text-sm sm:text-base font-bold text-white">
                        Series &amp; Courses ({teacherProfile!.series.length})
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {teacherProfile!.series.map((s, idx) => (
                          <button
                            key={`${s.id}-${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedTeacher(null);
                              handleOpenSeries(s);
                            }}
                            className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#121622] p-3 text-left hover:border-[#F5B400]/60 transition"
                          >
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#090B10]">
                              {s.poster ? (
                                <img
                                  src={s.poster}
                                  alt={s.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#F5B400]">
                                  <BookOpen className="h-5 w-5" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-semibold text-[#F5B400] truncate">
                                {s.subjectName} · {s.year}
                              </div>
                              <div className="font-['Sora'] text-xs sm:text-sm font-bold text-white line-clamp-2">
                                {s.title}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick Playlist Videos */}
                  {(teacherProfile?.playlistVideos || []).length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-['Sora'] text-sm sm:text-base font-bold text-white">
                        Quick Play Lectures
                      </h4>
                      <div className="space-y-2.5">
                        {teacherProfile!.playlistVideos.map((ep, idx) => (
                          <div
                            key={`${ep.id}-${idx}`}
                            onMouseEnter={() => warmEpisode(ep)}
                            onTouchStart={() => warmEpisode(ep)}
                            onClick={() => handlePlayEpisode(ep, selectedTeacher.name)}
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#121622] p-3 cursor-pointer hover:border-[#F5B400]/60 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5B400] text-[#090B10]">
                                <Play className="h-4 w-4 fill-current ml-0.5" />
                              </div>
                              <div className="min-w-0">
                                <div className="font-['Sora'] text-xs sm:text-sm font-bold text-white truncate">
                                  {ep.title}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {ep.topicName} {ep.duration ? `· ${ep.duration}` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openLectureDownloadModal({
                                    batchId: ep.batchId || ep.programId || 'pi-ott',
                                    programId: ep.programId,
                                    subjectId: ep.subjectId,
                                    topicId: ep.topicId,
                                    videoId: ep.id,
                                    findKey: ep.findKey,
                                    videoDetailsId: ep.videoDetailsId,
                                    title: ep.title,
                                    videoImg: ep.thumb || '',
                                    videoType: ep.videoType || 'new',
                                    playType: 'Lecture',
                                    rawVideoUrl: ep.rawVideoUrl || '',
                                  });
                                }}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#181D2D] text-slate-300 hover:border-[#F5B400]/60 hover:text-[#F5B400] transition"
                                title="Download Lecture"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <span className="flex items-center gap-1.5 rounded-lg bg-[#F5B400] px-3 py-1.5 text-xs font-bold text-[#090B10] whitespace-nowrap shrink-0">
                                <Play className="h-3 w-3 fill-current" />
                                <span>Watch</span>
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Series Episodes & Notes Drawer */}
      {selectedSeries && (
        <div
          onClick={() => setSelectedSeries(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1018] text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#131723] px-4 sm:px-6 py-3.5 gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5B400] truncate">
                  {selectedSeries.subjectName} · {selectedSeries.teacherName}
                </div>
                <h3 className="font-['Sora'] text-sm sm:text-base font-bold text-white truncate">
                  {selectedSeries.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!loadingSeries && (seriesDetail?.episodes?.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => handlePlayEpisode(seriesDetail!.episodes[0], selectedSeries.title)}
                    className="hidden sm:flex items-center gap-1.5 rounded-lg bg-[#F5B400] px-3 py-1.5 text-xs font-extrabold text-[#090B10] hover:bg-[#ffc629] transition whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play Ep 01</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleWatchlist(selectedSeries)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                    watchlist.some((w) => w.id === selectedSeries.id)
                      ? 'border-[#F5B400] bg-[#F5B400]/15 text-[#F5B400]'
                      : 'border-white/15 bg-[#191F2E] text-slate-300 hover:text-white'
                  }`}
                  title={watchlist.some((w) => w.id === selectedSeries.id) ? 'Saved in Watchlist' : 'Save to Watchlist'}
                  aria-label="Toggle Watchlist"
                >
                  <Bookmark
                    className={`h-4 w-4 ${
                      watchlist.some((w) => w.id === selectedSeries.id) ? 'fill-current' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSeries(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#191F2E] text-white"
                  aria-label="Close series drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* Subject Switcher if Batch Series */}
              {(seriesDetail?.subjects || []).length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {seriesDetail!.subjects!.map((subj, idx) => (
                    <button
                      key={`${subj.id}-${idx}`}
                      type="button"
                      onClick={() => handleOpenSeries(selectedSeries, subj.id)}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        seriesDetail?.activeSubjectId === subj.id
                          ? 'bg-[#F5B400] text-[#090B10] font-bold'
                          : 'border border-white/12 bg-[#121622] text-slate-300 hover:text-white'
                      }`}
                    >
                      {subj.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Topic / Chapter Selector */}
              {(seriesDetail?.topics || []).length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {seriesDetail!.topics.map((tp, idx) => (
                    <button
                      key={`${tp.id}-${idx}`}
                      type="button"
                      onClick={() =>
                        handleOpenSeries(selectedSeries, seriesDetail?.activeSubjectId, tp.id)
                      }
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        seriesDetail?.activeTopicId === tp.id
                          ? 'bg-emerald-500 text-[#090B10] font-bold'
                          : 'border border-white/12 bg-[#121622] text-slate-300 hover:text-white'
                      }`}
                    >
                      {tp.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Content Tabs: Concept Lectures / DPP Videos / Class Notes PDFs */}
              {!loadingSeries && !seriesError && (
                <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                  <button
                    type="button"
                    onClick={() => setSeriesTab('lectures')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                      seriesTab === 'lectures'
                        ? 'bg-[#F5B400] text-[#090B10]'
                        : 'border border-white/12 bg-[#121622] text-slate-300 hover:text-white'
                    }`}
                  >
                    Lectures ({seriesDetail?.episodes?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeriesTab('dpp')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                      seriesTab === 'dpp'
                        ? 'bg-[#F5B400] text-[#090B10]'
                        : 'border border-white/12 bg-[#121622] text-slate-300 hover:text-white'
                    }`}
                  >
                    DPP Videos ({seriesDetail?.dppEpisodes?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeriesTab('notes')}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                      seriesTab === 'notes'
                        ? 'bg-[#F5B400] text-[#090B10]'
                        : 'border border-white/12 bg-[#121622] text-slate-300 hover:text-white'
                    }`}
                  >
                    Notes &amp; PDFs ({seriesDetail?.notes?.length || 0})
                  </button>
                </div>
              )}

              {loadingSeries ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-xs text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin text-[#F5B400]" />
                  <span>Loading Concept Episodes, DPP Videos &amp; Class Notes...</span>
                </div>
              ) : seriesError ? (
                <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-center text-xs text-red-200 space-y-2.5">
                  <p>{seriesError}</p>
                  {!pwConnected && (
                    <button
                      type="button"
                      onClick={() => setShowPwLoginModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5B400] px-3.5 py-1.5 text-xs font-bold text-[#090B10]"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>Connect PW OTP</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Concept Episodes OR DPP Videos Tab */}
                  {(seriesTab === 'lectures' || seriesTab === 'dpp') && (() => {
                    const list =
                      seriesTab === 'dpp'
                        ? seriesDetail?.dppEpisodes || []
                        : seriesDetail?.episodes || [];
                    return (
                      <div className="space-y-2.5">
                        <h4 className="font-['Sora'] text-xs sm:text-sm font-bold text-slate-300">
                          {seriesTab === 'dpp'
                            ? `DPP Solution Videos (${list.length})`
                            : `Concept Episodes (${list.length})`}
                        </h4>
                        {list.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400 space-y-3">
                            <p>
                              {seriesTab === 'dpp'
                                ? 'No DPP solution videos uploaded for this chapter yet.'
                                : 'Try switching chapter or subject tab above to browse lectures.'}
                            </p>
                            {!pwConnected && (
                              <button
                                type="button"
                                onClick={() => setShowPwLoginModal(true)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5B400]/50 bg-[#F5B400]/10 px-3.5 py-1.5 text-xs font-bold text-[#F5B400]"
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                                <span>Connect PW OTP if enrolled</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          list.map((ep, idx) => (
                            <div
                              key={`${ep.id || 'ep'}-${idx}`}
                              onMouseEnter={() => warmEpisode(ep)}
                              onTouchStart={() => warmEpisode(ep)}
                              onClick={() => handlePlayEpisode(ep, selectedSeries.title)}
                              className="group flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#121622] p-3.5 cursor-pointer hover:border-[#F5B400]/60 transition"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5B400]/15 font-mono tabular-nums text-xs font-extrabold text-[#F5B400]">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="min-w-0">
                                  <h5 className="font-['Sora'] text-xs sm:text-sm font-bold text-white line-clamp-1 group-hover:text-[#F5B400] transition">
                                    {ep.title}
                                  </h5>
                                  <div className="text-[11px] text-slate-400 flex items-center gap-2">
                                    <span className="truncate">{ep.topicName}</span>
                                    {ep.duration && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">{ep.duration}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openLectureDownloadModal({
                                      batchId: ep.batchId || ep.programId || 'pi-ott',
                                      programId: ep.programId,
                                      subjectId: ep.subjectId,
                                      topicId: ep.topicId,
                                      videoId: ep.id,
                                      findKey: ep.findKey,
                                      videoDetailsId: ep.videoDetailsId,
                                      title: ep.title,
                                      videoImg: ep.thumb || '',
                                      videoType: ep.videoType || 'new',
                                      playType: 'Lecture',
                                      rawVideoUrl: ep.rawVideoUrl || '',
                                    });
                                  }}
                                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#181D2D] text-slate-300 hover:border-[#F5B400]/60 hover:text-[#F5B400] transition"
                                  title="Download Episode"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                                <span className="flex items-center gap-1.5 rounded-lg bg-[#F5B400] px-3.5 py-2 text-xs font-bold text-[#090B10] whitespace-nowrap shrink-0">
                                  <Play className="h-3 w-3 fill-current" />
                                  <span>Play</span>
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })()}

                  {/* Attached Notes PDFs Tab */}
                  {seriesTab === 'notes' && (
                    <div className="space-y-2.5">
                      <h4 className="font-['Sora'] text-xs sm:text-sm font-bold text-slate-300">
                        Study Notes &amp; PDFs
                      </h4>
                      {(seriesDetail?.notes || []).length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                          No class notes PDFs attached for this chapter.
                        </div>
                      ) : (
                        seriesDetail!.notes.map((n: BatchNoteItem, nIdx: number) =>
                          (n.homeworkIds || []).map((hw, hIdx) =>
                            (hw.attachmentIds || []).map((att, aIdx) => {
                              const directUrl = resolveAttachmentUrl(att);
                              if (!directUrl) return null;
                              const name = att.name || hw.topic || n.topic || 'Concept Notes.pdf';
                              return (
                                <div
                                  key={`${n._id || nIdx}-${hw._id || hIdx}-${att._id || aIdx}`}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#121622] px-3.5 py-2.5"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <FileText className="h-4 w-4 shrink-0 text-[#F5B400]" />
                                    <span className="text-xs font-semibold text-white truncate">
                                      {name}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openPdfViewer(directUrl, name)}
                                      className="rounded-lg border border-white/15 bg-[#181D2D] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#F5B400]/60 transition whitespace-nowrap"
                                    >
                                      View
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => downloadPdfFile(directUrl, name)}
                                      className="rounded-lg bg-[#F5B400] px-3 py-1.5 text-xs font-bold text-[#090B10] whitespace-nowrap"
                                    >
                                      Download
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                          )
                        )
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Practice Quiz of the Day CBT Overlay */}
      {activeQuiz && (
        <div
          onClick={() => setActiveQuiz(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1018] text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#131723] px-5 py-3.5">
              <div>
                <div className="text-xs font-semibold text-[#F5B400]">
                  pı Practice Arena · {activeQuiz.subject} (+4 / -1)
                </div>
                <h3 className="font-['Sora'] text-sm sm:text-base font-bold text-white">
                  {activeQuiz.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveQuiz(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#191F2E] text-white"
                aria-label="Close quiz"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {!quizSubmitted ? (
                <>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-400">
                    <span>
                      Question {quizIdx + 1} / {activeQuiz.questions.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuizSubmitted(true);
                        recordStudyActivity();
                        onActivityUpdate?.();
                      }}
                      className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-sans font-bold text-[#090B10] whitespace-nowrap"
                    >
                      Submit Quiz
                    </button>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#121622] p-4 space-y-3">
                    <p className="text-sm font-bold text-white leading-relaxed">
                      {activeQuiz.questions[quizIdx].question}
                    </p>
                    <div className="space-y-2">
                      {activeQuiz.questions[quizIdx].options.map((opt, oIdx) => {
                        const picked = quizAnswers[quizIdx] === oIdx;
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => setQuizAnswers((p) => ({ ...p, [quizIdx]: oIdx }))}
                            className={`flex w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left text-xs sm:text-sm transition ${
                              picked
                                ? 'border-[#F5B400] bg-[#F5B400]/15 font-bold text-white'
                                : 'border-white/10 bg-[#0D1018] text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#181D2D] font-mono tabular-nums text-xs font-bold text-[#F5B400]">
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      disabled={quizIdx === 0}
                      onClick={() => setQuizIdx((i) => Math.max(0, i - 1))}
                      className="rounded-lg border border-white/15 bg-[#121622] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap"
                    >
                      Previous
                    </button>
                    {quizIdx < activeQuiz.questions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setQuizIdx((i) => i + 1)}
                        className="rounded-lg bg-[#F5B400] px-4 py-2 text-xs font-bold text-[#090B10] whitespace-nowrap"
                      >
                        Next Question
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setQuizSubmitted(true);
                          recordStudyActivity();
                          onActivityUpdate?.();
                        }}
                        className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-[#090B10] whitespace-nowrap"
                      >
                        Finish &amp; Check Score
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  {(() => {
                    let correct = 0;
                    let wrong = 0;
                    activeQuiz.questions.forEach((q, i) => {
                      if (quizAnswers[i] === undefined) return;
                      if (quizAnswers[i] === q.correctIndex) correct++;
                      else wrong++;
                    });
                    const score = correct * 4 - wrong;
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-4">
                        <div>
                          <div className="text-xs font-semibold text-emerald-400">
                            Practice Result (+4/-1)
                          </div>
                          <div className="font-mono tabular-nums text-xl font-extrabold text-white">
                            {score} / {activeQuiz.questions.length * 4} Marks ({correct} Correct · {wrong} Wrong)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setQuizSubmitted(false);
                            setQuizAnswers({});
                            setQuizIdx(0);
                          }}
                          className="flex items-center gap-1.5 rounded-lg bg-[#F5B400] px-3.5 py-2 text-xs font-bold text-[#090B10] whitespace-nowrap"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Retake</span>
                        </button>
                      </div>
                    );
                  })()}

                  <div className="space-y-3">
                    {activeQuiz.questions.map((q, i) => {
                      const picked = quizAnswers[i];
                      const ok = picked === q.correctIndex;
                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-white/10 bg-[#121622] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="font-mono tabular-nums text-slate-300">Q{i + 1}</span>
                            <span
                              className={
                                picked === undefined
                                  ? 'text-slate-400'
                                  : ok
                                  ? 'text-emerald-400'
                                  : 'text-red-400'
                              }
                            >
                              {picked === undefined ? 'Skipped' : ok ? 'Correct (+4)' : 'Wrong (-1)'}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-semibold text-white">{q.question}</p>
                          <div className="text-xs text-emerald-400 font-semibold">
                            Answer: {String.fromCharCode(65 + q.correctIndex)}. {q.options[q.correctIndex]}
                          </div>
                          <div className="text-xs text-slate-300">{q.explanation}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Ask Pi AI Concept Solver */}
      {showAskPi && (
        <div
          onClick={() => setShowAskPi(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1018] text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[#131723] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F5B400]/15 text-[#F5B400]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold text-white">
                    Ask p<span className="text-[#F5B400]">ı</span> Concept Solver
                  </h3>
                  <p className="text-xs text-slate-400">
                    Instant NCERT + JEE/NEET derivations, formulas &amp; exam traps
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAskPi(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#191F2E] text-white"
                aria-label="Close Ask Pi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Subject & Depth Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['Physics', 'Chemistry', 'Mathematics', 'Biology', 'General'] as const).map((subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setAskSubject(subj)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                        askSubject === subj
                          ? 'bg-[#F5B400] text-[#090B10] font-bold'
                          : 'border border-white/12 bg-[#121622] text-slate-300 hover:text-white'
                      }`}
                    >
                      {subj}
                    </button>
                  ))}
                </div>

                <div className="flex items-center rounded-lg border border-white/12 bg-[#121622] p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAskMode('quick')}
                    className={`rounded-md px-2.5 py-1 transition whitespace-nowrap ${
                      askMode === 'quick'
                        ? 'bg-[#F5B400] text-[#090B10] font-bold'
                        : 'text-slate-300'
                    }`}
                  >
                    Quick Crisp
                  </button>
                  <button
                    type="button"
                    onClick={() => setAskMode('deep')}
                    className={`rounded-md px-2.5 py-1 transition whitespace-nowrap ${
                      askMode === 'deep'
                        ? 'bg-[#F5B400] text-[#090B10] font-bold'
                        : 'text-slate-300'
                    }`}
                  >
                    Deep + PYQ
                  </button>
                </div>
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAskPiSubmit();
                }}
                className="space-y-2.5"
              >
                <textarea
                  rows={3}
                  value={askQuery}
                  onChange={(e) => setAskQuery(e.target.value)}
                  placeholder={`Ask any ${askSubject} concept, formula, reaction mechanism, or numerical doubt...`}
                  className="w-full resize-none rounded-xl border border-white/12 bg-[#121622] p-3.5 text-xs sm:text-sm text-white placeholder-slate-400 focus:border-[#F5B400] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400">
                    Mode: {askMode === 'deep' ? 'Detailed derivation & edge cases' : 'Crisp 60-sec revision'}
                  </span>
                  <button
                    type="submit"
                    disabled={!askQuery.trim() || askLoading}
                    className="flex items-center gap-1.5 rounded-lg bg-[#F5B400] px-4 py-2 text-xs font-extrabold text-[#090B10] hover:bg-[#ffc629] disabled:opacity-50 transition whitespace-nowrap"
                  >
                    {askLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>{askLoading ? 'Solving...' : 'Solve Concept'}</span>
                  </button>
                </div>
              </form>

              {/* Quick Sample Prompts */}
              {!askAnswer && !askLoading && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-400">
                    Popular Concept Starters
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ASK_PI_SAMPLES.map((sample, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void handleAskPiSubmit(sample.text, sample.subject)}
                        className="rounded-xl border border-white/10 bg-[#121622] p-3 text-left hover:border-[#F5B400]/60 transition"
                      >
                        <div className="text-[11px] font-bold text-[#F5B400]">
                          {sample.subject}
                        </div>
                        <div className="text-xs font-semibold text-white line-clamp-2 mt-0.5">
                          {sample.text}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Loading / Error / Answer */}
              {askLoading && (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#121622] py-8 text-xs text-slate-300">
                  <Loader2 className="h-5 w-5 animate-spin text-[#F5B400]" />
                  <span>Preparing {askSubject} breakdown...</span>
                </div>
              )}

              {askError && (
                <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3.5 text-xs text-red-200">
                  {askError}
                </div>
              )}

              {askAnswer && (
                <div className="rounded-xl border border-[#F5B400]/30 bg-[#121622] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-[#F5B400]">
                    <span>
                      pı Concept Explanation · {askSubject}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAskAnswer(null);
                        setAskError(null);
                      }}
                      className="text-xs font-semibold text-slate-400 hover:text-white transition"
                    >
                      New Question
                    </button>
                  </div>
                  <div className="text-xs sm:text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {askAnswer}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showPwLoginModal && (
        <PwLoginModal
          onClose={() => setShowPwLoginModal(false)}
          onSuccess={handlePwAuthChanged}
        />
      )}
    </div>
  );
};
