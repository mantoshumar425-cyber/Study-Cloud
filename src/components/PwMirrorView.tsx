import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Folder,
  KeyRound,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Unlink,
} from 'lucide-react';
import { BatchNoteItem, BatchSubject, BatchTopic, BatchVideoItem } from '../types';
import { getPwAccessToken, openPdfViewer } from '../services/batchService';
import { fastInstituteFetchJson } from '../services/instituteFastCache';
import { instituteFetch } from '../services/instituteLockService';
import { PwLoginModal } from './PwLoginModal';
import { ActiveLectureInput } from './VideoPlayerView';
import { ChapterDppQuizPanel } from './batch/ChapterDppQuizPanel';

interface PwMirrorViewProps {
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

interface PwMirrorBatch {
  id: string;
  title: string;
  thumbnail: string;
  byName?: string;
  exam?: string;
  classLevel?: string;
  language?: string;
  startDate?: string;
  endDate?: string;
  amount?: number;
  isVidyapeeth?: boolean;
  source?: 'mirror' | 'backup';
}

const PW_MIRROR_CATEGORIES = [
  'All',
  'IIT-JEE',
  'NEET',
  'Class 12',
  'Class 11',
  'Class 10',
  'Class 9',
  'Foundation',
  'Vidyapeeth',
] as const;

const PWM_TOKEN_KEY = 'studycloud_pw_mirror_token_v1';

function getStoredMirrorToken(): string {
  try {
    return localStorage.getItem(PWM_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function getPwAttachmentUrl(att: any): string {
  if (!att) return '';
  if (att.resolvedUrl) return String(att.resolvedUrl);
  if (att.url) return String(att.url);
  if (att.baseUrl && att.key) return `${att.baseUrl}${att.key}`;
  return '';
}

function formatDateLabel(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const PwMirrorView: React.FC<PwMirrorViewProps> = ({ onPlayLecture }) => {
  // Optional StudyBeePro PW Mirror OTP session
  const [mirrorToken, setMirrorToken] = useState<string>(() => getStoredMirrorToken());
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpStep, setOtpStep] = useState<'phone' | 'verify'>('phone');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState<string | null>(null);

  // Catalog state
  const [batches, setBatches] = useState<PwMirrorBatch[]>([]);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [totalCatalog, setTotalCatalog] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingMoreBatches, setLoadingMoreBatches] = useState(false);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [dataSource, setDataSource] = useState<'backup' | 'mirror'>('backup');

  // Inside-Batch Explorer state
  const [activeBatch, setActiveBatch] = useState<PwMirrorBatch | null>(null);
  const [subjects, setSubjects] = useState<BatchSubject[]>([]);
  const [mahapackBatches, setMahapackBatches] = useState<any[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [activeSubject, setActiveSubject] = useState<BatchSubject | null>(null);

  const [topics, setTopics] = useState<BatchTopic[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [topicsNeedsPwLogin, setTopicsNeedsPwLogin] = useState(false);
  const [topicSearch, setTopicSearch] = useState('');

  const [activeTopic, setActiveTopic] = useState<BatchTopic | null>(null);
  const [contentType, setContentType] = useState<'videos' | 'notes' | 'DppNotes' | 'DppVideos' | 'DppQuiz'>('videos');
  const [contents, setContents] = useState<any[]>([]);
  const [loadingContents, setLoadingContents] = useState(false);
  const [contentsError, setContentsError] = useState<string | null>(null);
  const [contentsNeedsPwLogin, setContentsNeedsPwLogin] = useState(false);
  const [showPwOtpModal, setShowPwOtpModal] = useState(false);

  const buildMirrorHeaders = (): Record<string, string> | undefined => {
    const h: Record<string, string> = {};
    if (mirrorToken) h['x-pwm-token'] = mirrorToken;
    const pwTok = getPwAccessToken();
    if (pwTok) h['x-pw-token'] = pwTok;
    return Object.keys(h).length > 0 ? h : undefined;
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadBatches = async (targetPage = 1, append = false, tokenOverride?: string) => {
    if (append) setLoadingMoreBatches(true);
    else setLoadingBatches(true);
    setBatchesError(null);

    const activeTok = tokenOverride !== undefined ? tokenOverride : mirrorToken;
    try {
      const qs = new URLSearchParams({
        page: String(targetPage),
        limit: '24',
        search: debouncedSearch,
        category: selectedCategory,
      });
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/pw-mirror/batches?${qs.toString()}`,
        {
          cacheKey: `pwm:batches:${selectedCategory}:${debouncedSearch}:p${targetPage}`,
          headers: activeTok ? { 'x-pwm-token': activeTok } : undefined,
          force: Boolean(activeTok),
          persist: targetPage === 1 && !debouncedSearch && !activeTok,
          label: 'PW Backup',
        }
      );
      const nextList: PwMirrorBatch[] = Array.isArray(data.batches) ? data.batches : [];
      setBatches((prev) => (append ? [...prev, ...nextList] : nextList));
      setPage(targetPage);
      setHasMore(Boolean(data.hasMore));
      setTotalFiltered(Number(data.total || nextList.length));
      if (data.totalCatalog) setTotalCatalog(Number(data.totalCatalog));
      if (data.source === 'mirror' || data.source === 'backup') {
        setDataSource(data.source);
      }
    } catch (err: any) {
      setBatchesError(err?.message || 'Failed to sync PW Backup catalog.');
    } finally {
      setLoadingBatches(false);
      setLoadingMoreBatches(false);
    }
  };

  useEffect(() => {
    void loadBatches(1, false);
  }, [debouncedSearch, selectedCategory, mirrorToken]);

  const handleSendMirrorOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpBusy(true);
    setOtpMsg(null);
    try {
      const res = await instituteFetch('/api/platform/pw-mirror/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: otpPhone }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to send OTP.');
      }
      setOtpStep('verify');
      setOtpMsg(data.message || 'OTP sent to your PW registered number.');
    } catch (err: any) {
      setOtpMsg(err?.message || 'Could not send OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyMirrorOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpBusy(true);
    setOtpMsg(null);
    try {
      const res = await instituteFetch('/api/platform/pw-mirror/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: otpPhone, otp: otpCode }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.mirrorToken) {
        throw new Error(data?.message || 'OTP verification failed.');
      }
      const tok = String(data.mirrorToken);
      try {
        localStorage.setItem(PWM_TOKEN_KEY, tok);
      } catch {
        // ignore
      }
      setMirrorToken(tok);
      setShowOtpModal(false);
      setOtpCode('');
      setOtpStep('phone');
    } catch (err: any) {
      setOtpMsg(err?.message || 'Invalid OTP. Please check and retry.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleUnlinkMirror = () => {
    try {
      localStorage.removeItem(PWM_TOKEN_KEY);
    } catch {
      // ignore
    }
    setMirrorToken('');
  };

  const loadTopicsForSubject = async (batchId: string, subj: BatchSubject) => {
    setActiveSubject(subj);
    setActiveTopic(null);
    setContents([]);
    setTopics([]);
    setTopicSearch('');
    setTopicsError(null);
    setTopicsNeedsPwLogin(false);
    setLoadingTopics(true);

    try {
      const subjParam = subj._id || subj.slug;
      const hdrs = buildMirrorHeaders();
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/pw-mirror/batch/${encodeURIComponent(batchId)}/topics?subjectId=${encodeURIComponent(
          subjParam
        )}&page=1`,
        {
          cacheKey: `pwm:topics:${batchId}:${subjParam}:p1`,
          headers: hdrs,
          force: Boolean(hdrs),
          persist: !hdrs,
          label: 'PW Backup',
        }
      );
      setTopics(Array.isArray(data.topics) ? data.topics : []);
    } catch (err: any) {
      if (err?.needsPwLogin || err?.status === 401) {
        setTopicsNeedsPwLogin(true);
      }
      setTopicsError(err?.message || 'Failed to load chapters.');
    } finally {
      setLoadingTopics(false);
    }
  };

  const openBatch = async (batch: PwMirrorBatch) => {
    setActiveBatch(batch);
    setSubjects([]);
    setMahapackBatches([]);
    setActiveSubject(null);
    setTopics([]);
    setActiveTopic(null);
    setContents([]);
    setSubjectsError(null);
    setLoadingSubjects(true);

    try {
      const hdrs = buildMirrorHeaders();
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/pw-mirror/batch/${encodeURIComponent(batch.id)}/info`,
        {
          cacheKey: `pwm:info:${batch.id}`,
          headers: hdrs,
          force: Boolean(hdrs),
          persist: !hdrs,
          label: 'PW Backup',
        }
      );
      const list: BatchSubject[] = Array.isArray(data.subjects) ? data.subjects : [];
      const subBatches: any[] = Array.isArray(data.mahapackBatches) ? data.mahapackBatches : [];
      setSubjects(list);
      setMahapackBatches(subBatches);
      const defaultSubj = list.find((s) => !/notice/i.test(s.subject || '')) || list[0];
      if (defaultSubj) {
        await loadTopicsForSubject(batch.id, defaultSubj);
      }
    } catch (err: any) {
      setSubjectsError(err?.message || 'Failed to open batch.');
    } finally {
      setLoadingSubjects(false);
    }
  };

  const loadTopicContents = async (
    batchId: string,
    subj: BatchSubject,
    topic: BatchTopic,
    type: 'videos' | 'notes' | 'DppNotes' | 'DppVideos' | 'DppQuiz'
  ) => {
    setActiveTopic(topic);
    setContentType(type);
    setContents([]);
    setContentsError(null);
    setContentsNeedsPwLogin(false);
    setLoadingContents(true);

    try {
      const subjParam = subj._id || subj.slug;
      const hdrs = buildMirrorHeaders();
      const data = await fastInstituteFetchJson<any>(
        `/api/platform/pw-mirror/batch/${encodeURIComponent(
          batchId
        )}/contents?subjectId=${encodeURIComponent(subjParam)}&topicId=${encodeURIComponent(
          topic._id
        )}&contentType=${encodeURIComponent(type)}&page=1`,
        {
          cacheKey: `pwm:cnt:${batchId}:${subjParam}:${topic._id}:${type}:p1`,
          headers: hdrs,
          force: Boolean(hdrs),
          persist: !hdrs,
          label: 'PW Backup',
        }
      );
      setContents(Array.isArray(data.items) ? data.items : []);
    } catch (err: any) {
      if (err?.needsPwLogin || err?.status === 401) {
        setContentsNeedsPwLogin(true);
      }
      setContentsError(err?.message || 'Failed to load contents.');
    } finally {
      setLoadingContents(false);
    }
  };

  const filteredTopics = topics.filter((t) => {
    const q = topicSearch.trim().toLowerCase();
    if (!q) return true;
    return String(t.name || '').toLowerCase().includes(q);
  });

  // VIEW B: INSIDE PW BACKUP / PW MIRROR BATCH EXPLORER
  if (activeBatch) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (activeTopic) {
                    setActiveTopic(null);
                    setContents([]);
                  } else {
                    setActiveBatch(null);
                    setSubjects([]);
                    setTopics([]);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-extrabold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{activeTopic ? 'Back to Chapters' : 'All PW Backup'}</span>
              </button>

              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[var(--primary-color)]">
                  PW Backup · {dataSource === 'mirror' ? 'PW Mirror Portal Synced' : 'Live Archive'}
                </div>
                <h1 className="text-base sm:text-xl font-extrabold text-[var(--text-primary)] truncate">
                  {activeTopic ? activeTopic.name : activeBatch.title}
                </h1>
              </div>
            </div>

            {activeTopic && (
              <button
                type="button"
                onClick={() => {
                  setActiveBatch(null);
                  setSubjects([]);
                  setTopics([]);
                  setActiveTopic(null);
                }}
                className="text-xs font-bold text-[var(--primary-color)] hover:underline whitespace-nowrap"
              >
                Switch Batch
              </button>
            )}
          </div>

          {/* Subject Tabs */}
          {subjects.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-0.5 border-t border-[var(--card-border)] no-scrollbar">
              {subjects.map((subj) => {
                const isSelected = activeSubject?._id === subj._id;
                return (
                  <button
                    key={subj._id}
                    type="button"
                    onClick={() => void loadTopicsForSubject(activeBatch.id, subj)}
                    className={`shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                      isSelected
                        ? 'bg-[var(--primary-color)] text-white shadow-sm'
                        : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {subj.subject}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loadingSubjects ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-14 gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
            <span>Loading PW Backup subjects...</span>
          </div>
        ) : subjectsError ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
            <p className="text-xs sm:text-sm font-semibold text-red-500">{subjectsError}</p>
            <button
              type="button"
              onClick={() => void openBatch(activeBatch)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : subjects.length === 0 ? (
          mahapackBatches.length > 0 ? (
            <div className="space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                Included Batches ({mahapackBatches.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {mahapackBatches.map((sb: any, sIdx: number) => {
                  const subId = String(sb?.batchId || sb?._id || sb?.id || '').trim();
                  const subName = String(sb?.name || sb?.title || `Included Batch ${sIdx + 1}`).trim();
                  const subImg =
                    sb?.previewImage?.baseUrl && sb?.previewImage?.key
                      ? `${sb.previewImage.baseUrl}${sb.previewImage.key}`
                      : typeof sb?.previewImage === 'string'
                      ? sb.previewImage
                      : '';
                  if (!subId) return null;
                  return (
                    <button
                      key={subId}
                      type="button"
                      onClick={() =>
                        void openBatch({
                          id: subId,
                          title: subName,
                          thumbnail: subImg,
                          byName: sb?.byName || activeBatch.byName,
                          exam: activeBatch.exam,
                        })
                      }
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left shadow-sm hover:border-[var(--primary-color)]/60 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                          <Layers className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition">
                            {subName}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)]">Tap to open batch lectures</p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--primary-color)] transition" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-3">
              <BookOpen className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  No lecture subjects available in this batch yet
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  This may be a Pass bundle, Test Series, or upcoming batch. Try searching for its main batch (e.g. Arjuna, Lakshya, Prayas, Yakeen).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveBatch(null);
                  setSubjects([]);
                  setTopics([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to PW Backup Batches</span>
              </button>
            </div>
          )
        ) : activeTopic && activeSubject ? (
          /* LECTURES, NOTES, DPP NOTES, DPP VIDEOS INSIDE CHAPTER */
          <div className="space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {(
                [
                  { id: 'videos', label: 'Lectures' },
                  { id: 'notes', label: 'PDF Notes' },
                  { id: 'DppNotes', label: 'DPP PDFs' },
                  { id: 'DppVideos', label: 'DPP Videos' },
                  { id: 'DppQuiz', label: activeTopic.exercises ? `DPP Quiz (${activeTopic.exercises})` : 'DPP Quiz' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    void loadTopicContents(activeBatch.id, activeSubject, activeTopic, tab.id)
                  }
                  className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition whitespace-nowrap ${
                    contentType === tab.id
                      ? 'bg-[var(--primary-color)] text-white shadow-sm'
                      : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {contentType === 'DppQuiz' ? (
              <ChapterDppQuizPanel
                batchName={activeBatch.title}
                examName={activeBatch.exam || activeBatch.title}
                subjectName={activeSubject.subject}
                topicName={activeTopic.name}
                quizzes={contents}
                loading={loadingContents}
                error={contentsError}
                onRetry={() =>
                  void loadTopicContents(activeBatch.id, activeSubject, activeTopic, 'DppQuiz')
                }
              />
            ) : loadingContents ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-14 gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
                <span>Loading chapter lectures &amp; notes...</span>
              </div>
            ) : contentsError ? (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
                <p className="text-xs sm:text-sm font-semibold text-red-500">{contentsError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {contentsNeedsPwLogin && (
                    <button
                      type="button"
                      onClick={() => setShowPwOtpModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-2 text-xs font-bold text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Login with PW OTP</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void loadTopicContents(activeBatch.id, activeSubject, activeTopic, contentType)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>
            ) : contents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-1.5">
                <Folder className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  No {contentType === 'videos' ? 'lectures' : 'items'} in this section yet
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Switch tabs above or choose another chapter.
                </p>
              </div>
            ) : contentType === 'videos' || contentType === 'DppVideos' ? (
              <div className="space-y-2.5">
                {contents.map((vid: BatchVideoItem, idx) => {
                  const title =
                    vid.topic || vid.videoDetails?.name || `Lecture ${idx + 1}`;
                  const thumb = vid.videoDetails?.image || activeBatch.thumbnail;
                  const dur = vid.videoDetails?.duration || 'HD Video';
                  const dateTxt = formatDateLabel(vid.date || vid.startTime);

                  return (
                    <button
                      key={vid._id || idx}
                      type="button"
                      onClick={() => {
                        onPlayLecture({
                          batchId: activeBatch.id,
                          batchName: activeBatch.title,
                          subjectId: activeSubject._id || activeSubject.slug,
                          subjectName: activeSubject.subject,
                          topicId: activeTopic._id,
                          topicName: activeTopic.name,
                          videoId: vid._id,
                          findKey: vid.videoDetails?.findKey,
                          videoDetailsId: vid.videoDetails?.id || vid.videoDetails?._id,
                          typeId: vid.typeId,
                          title,
                          videoImg: thumb,
                          videoType: vid.urlType === 'youtube' ? 'youtube' : vid.urlType || 'new',
                          playType: contentType === 'DppVideos' ? 'DppVideo' : 'Lecture',
                          rawVideoUrl: vid.url || vid.videoDetails?.videoUrl || vid.videoDetails?.embedCode,
                          aiPersona: 'pw-mirror',
                        });
                      }}
                      className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 text-left shadow-sm hover:border-[var(--primary-color)]/60 transition"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-[var(--bg-secondary)] border border-[var(--card-border)]">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#5A4BDA] shadow">
                              <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                            </div>
                          </div>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <h3 className="text-sm sm:text-[15px] font-bold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition">
                            {title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--primary-color)]">
                              <Clock className="h-3 w-3" />
                              <span>{dur}</span>
                            </span>
                            {dateTxt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{dateTxt}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--primary-color)] transition" />
                    </button>
                  );
                })}
              </div>
            ) : (
              /* NOTES / DPP PDFs */
              <div className="space-y-2.5">
                {contents.map((note: BatchNoteItem, idx) => {
                  const homeworkList = Array.isArray(note.homeworkIds) ? note.homeworkIds : [];
                  const flatAttachments = homeworkList.flatMap((hw) =>
                    (hw.attachmentIds || []).map((att) => ({
                      att,
                      label: hw.topic || note.topic || att.name || `Study PDF ${idx + 1}`,
                    }))
                  );
                  if (flatAttachments.length === 0) return null;

                  return flatAttachments.map(({ att, label }, aIdx) => {
                    const pdfUrl = getPwAttachmentUrl(att);
                    if (!pdfUrl) return null;
                    return (
                      <button
                        key={`${note._id || idx}-${aIdx}`}
                        type="button"
                        onClick={() => openPdfViewer(pdfUrl, label)}
                        className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 text-left shadow-sm hover:border-[var(--primary-color)]/60 transition"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600">
                            <FileText className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <h3 className="text-sm font-bold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition">
                              {label}
                            </h3>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {contentType === 'DppNotes' ? 'DPP Sheet PDF' : 'Class Notes PDF'} · Tap to view in-app
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--primary-color)] transition" />
                      </button>
                    );
                  });
                })}
              </div>
            )}
          </div>
        ) : (
          /* CHAPTERS / TOPICS LIST FOR SELECTED SUBJECT */
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                {activeSubject?.subject || 'Chapters'} ·{' '}
                <span className="font-mono text-[var(--primary-color)] tabular-nums">
                  {filteredTopics.length}
                </span>{' '}
                Chapters
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                <input
                  type="text"
                  value={topicSearch}
                  onChange={(e) => setTopicSearch(e.target.value)}
                  placeholder="Filter chapters..."
                  className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-2 pl-9 pr-3 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
                />
              </div>
            </div>

            {loadingTopics ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-14 gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
                <span>Loading chapters...</span>
              </div>
            ) : topicsError ? (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
                <p className="text-xs sm:text-sm font-semibold text-red-500">{topicsError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {topicsNeedsPwLogin && (
                    <button
                      type="button"
                      onClick={() => setShowPwOtpModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-2 text-xs font-bold text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Login with PW OTP</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => activeSubject && void loadTopicsForSubject(activeBatch.id, activeSubject)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>
            ) : filteredTopics.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-1.5">
                <BookOpen className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  No chapters posted in {activeSubject?.subject || 'this subject'} yet
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Select another subject tab above to browse lectures and notes.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredTopics.map((topic) => (
                  <button
                    key={topic._id}
                    type="button"
                    onClick={() =>
                      activeSubject &&
                      void loadTopicContents(activeBatch.id, activeSubject, topic, 'videos')
                    }
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left shadow-sm hover:border-[var(--primary-color)]/60 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                        <Folder className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-sm font-extrabold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition">
                          {topic.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                          <span>{Number(topic.videos || 0)} Lectures</span>
                          <span aria-hidden="true">·</span>
                          <span>{Number(topic.notes || 0)} Notes</span>
                          {Number(topic.exercises || 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{topic.exercises} DPPs</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--primary-color)] transition" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {showPwOtpModal && (
          <PwLoginModal
            onClose={() => setShowPwOtpModal(false)}
            onSuccess={() => {
              if (activeBatch && activeSubject && activeTopic) {
                void loadTopicContents(activeBatch.id, activeSubject, activeTopic, contentType);
              } else if (activeBatch && activeSubject) {
                void loadTopicsForSubject(activeBatch.id, activeSubject);
              } else if (activeBatch) {
                void openBatch(activeBatch);
              }
            }}
          />
        )}
      </div>
    );
  }

  // VIEW A: PW BACKUP / PW MIRROR PORTAL BATCHES CATALOG
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
            <Layers className="h-4 w-4" />
            <span>PW Backup · PW Mirror Portal</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
            PW Backup &amp; Mirror Portal Batches
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Access{' '}
            <span className="font-mono font-bold text-[var(--primary-color)] tabular-nums">
              {(totalCatalog || totalFiltered || batches.length).toLocaleString()}
            </span>{' '}
            PW batches, recorded lectures, class PDFs &amp; DPPs directly inside Study Cloud with instant HD playback.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Arjuna, Lakshya, Yakeen, Udaan..."
              className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
            />
          </div>

          {mirrorToken ? (
            <button
              type="button"
              onClick={handleUnlinkMirror}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/15 transition whitespace-nowrap"
              title="Connected to StudyBeePro PW Mirror. Click to unlink."
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Mirror Synced</span>
              <Unlink className="h-3.5 w-3.5 ml-0.5 opacity-75" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOtpMsg(null);
                setShowOtpModal((prev) => !prev);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)] px-3.5 py-2.5 text-xs font-extrabold text-[var(--text-primary)] transition whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5 text-[var(--primary-color)]" />
              <span>Link Mirror OTP</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional StudyBeePro PW Mirror OTP Panel */}
      {showOtpModal && !mirrorToken && (
        <div className="rounded-2xl border border-[var(--primary-color)]/35 bg-[var(--card-bg)] p-4 sm:p-5 shadow-md space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                Sync StudyBeePro PW Mirror Session (Optional)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                All PW Backup batches already play free without login. Optionally link your PW mobile OTP to pull enrolled mirror batches directly from physicswallah.studybeepro.in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowOtpModal(false)}
              className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Close
            </button>
          </div>

          {otpMsg && (
            <div className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]">
              {otpMsg}
            </div>
          )}

          {otpStep === 'phone' ? (
            <form onSubmit={handleSendMirrorOtp} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="tel"
                value={otpPhone}
                onChange={(e) => setOtpPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="Enter 10-digit PW registered mobile number"
                className="flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={otpBusy || otpPhone.length < 10}
                className="sc-card-cta inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold whitespace-nowrap disabled:opacity-60"
              >
                {otpBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Send OTP</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyMirrorOtp} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Enter 6-digit OTP"
                className="flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-xs sm:text-sm font-mono font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={otpBusy || otpCode.length < 4}
                className="sc-card-cta inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold whitespace-nowrap disabled:opacity-60"
              >
                {otpBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Verify &amp; Sync</span>
              </button>
              <button
                type="button"
                onClick={() => setOtpStep('phone')}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2.5 text-xs font-bold text-[var(--text-secondary)]"
              >
                Change Number
              </button>
            </form>
          )}
        </div>
      )}

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {PW_MIRROR_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition whitespace-nowrap ${
                active
                  ? 'bg-[var(--primary-color)] text-white shadow-sm'
                  : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--primary-color)]/50'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {loadingBatches ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] overflow-hidden animate-pulse"
            >
              <div className="aspect-[16/9] w-full bg-[var(--bg-tertiary)]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-1/3 rounded bg-[var(--bg-tertiary)]" />
                <div className="h-4 w-5/6 rounded bg-[var(--bg-tertiary)]" />
                <div className="h-9 w-full rounded-xl bg-[var(--bg-tertiary)]" />
              </div>
            </div>
          ))}
        </div>
      ) : batchesError ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
          <p className="text-xs sm:text-sm font-semibold text-red-500">{batchesError}</p>
          <button
            type="button"
            onClick={() => void loadBatches(1, false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : batches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-2">
          <Layers className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
          <p className="text-sm font-bold text-[var(--text-primary)]">No PW Backup batches found</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Try switching exam filter or searching another batch name.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {batches.map((batch) => {
              const thumbFailed = !batch.thumbnail || brokenImages[`pwm-${batch.id}`];
              const startText = formatDateLabel(batch.startDate);
              return (
                <div
                  key={batch.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/60 transition"
                >
                  <div>
                    <div className="aspect-[16/9] w-full overflow-hidden bg-[var(--bg-secondary)]">
                      {!thumbFailed ? (
                        <img
                          src={batch.thumbnail}
                          alt={batch.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [`pwm-${batch.id}`]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#312E81] to-[#5A4BDA] p-4 text-center text-white">
                          <Layers className="h-7 w-7 mb-1.5 text-amber-300" />
                          <span className="text-xs font-extrabold line-clamp-2">{batch.title}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 pb-3 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[var(--text-secondary)]">
                        <span className="text-[var(--primary-color)]">
                          {batch.exam || batch.classLevel || 'PW Backup'}
                        </span>
                        {batch.language && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{batch.language}</span>
                          </>
                        )}
                      </div>
                      <h3
                        title={batch.title}
                        className="text-sm sm:text-[15px] font-extrabold text-[var(--text-primary)] line-clamp-2 leading-snug"
                      >
                        {batch.title}
                      </h3>
                      {startText && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                          <Calendar className="h-3 w-3 shrink-0" />
                          <span>Starts {startText}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    <button
                      type="button"
                      onClick={() => void openBatch(batch)}
                      className="sc-card-cta flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm transition whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Open Batch Lectures</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMoreBatches}
                onClick={() => void loadBatches(page + 1, true)}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap disabled:opacity-60"
              >
                {loadingMoreBatches ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary-color)]" />
                    <span>Loading more...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                    <span>Load More PW Backup Batches</span>
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
