import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  GraduationCap,
  Loader2,
  Megaphone,
  Play,
  Plus,
  Send,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  BatchItem,
  BatchNoteItem,
  NavTab,
  PiCategory,
  PiSeriesDetailResponse,
  PiSeriesItem,
  WatchHistoryItem,
} from '../types';
import {
  downloadPdfFile,
  fetchPiOttCategories,
  fetchPiOttHome,
  fetchPiOttSeriesDetail,
  openPdfViewer,
  resolveAttachmentUrl,
  STUDY_CLOUD_TELEGRAM_URL,
} from '../services/batchService';

interface HomeQuickToolsSectionProps {
  watchHistory: WatchHistoryItem[];
  downloadsCount: number;
  featuredBatch?: BatchItem | null;
  totalBatchesCount?: number;
  heroImageSrc?: string;
  onSelectFeaturedBatch?: (batch: BatchItem) => void;
  onResumeHistory: (item: WatchHistoryItem) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenAddBatch: () => void;
  onPlayQuickEpisode?: (params: {
    batchId: string;
    batchName: string;
    programId?: string;
    subjectId: string;
    subjectName: string;
    topicId: string;
    topicName: string;
    videoId: string;
    findKey?: string;
    videoDetailsId?: string;
    title: string;
    videoImg?: string;
    videoType: string;
    playType: string;
    rawVideoUrl?: string;
  }) => void;
}

export const HomeQuickToolsSection: React.FC<HomeQuickToolsSectionProps> = ({
  watchHistory,
  downloadsCount,
  featuredBatch,
  totalBatchesCount = 0,
  heroImageSrc,
  onSelectFeaturedBatch,
  onResumeHistory,
  onNavigateTab,
  onOpenAddBatch,
  onPlayQuickEpisode,
}) => {
  const [showCommunityPopup, setShowCommunityPopup] = useState(false);

  const [materialOpen, setMaterialOpen] = useState(false);
  const [exams, setExams] = useState<PiCategory[]>([]);
  const [loadingExams, setLoadingExams] = useState(false);
  const [selectedExam, setSelectedExam] = useState<PiCategory | null>(null);
  const [seriesList, setSeriesList] = useState<PiSeriesItem[]>([]);
  const [loadingSeriesList, setLoadingSeriesList] = useState(false);
  const [selectedSeries, setSelectedSeries] = useState<PiSeriesItem | null>(null);
  const [seriesDetail, setSeriesDetail] = useState<PiSeriesDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (!materialOpen || exams.length > 0) return;
    let cancelled = false;
    setLoadingExams(true);
    fetchPiOttCategories()
      .then((cats) => {
        if (!cancelled) setExams(cats);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingExams(false);
      });
    return () => {
      cancelled = true;
    };
  }, [materialOpen, exams.length]);

  const handlePickExam = async (exam: PiCategory) => {
    setSelectedExam(exam);
    setSelectedSeries(null);
    setSeriesDetail(null);
    setLoadingSeriesList(true);
    try {
      const home = await fetchPiOttHome(exam.id, 'all', '');
      const merged = [
        ...(home.top10Series || []),
        ...(home.latestSeries || []),
        ...(home.conceptPlaylists || []),
      ];
      const seen = new Set<string>();
      setSeriesList(
        merged.filter((s) => {
          if (!s?.id || seen.has(s.id)) return false;
          seen.add(s.id);
          return true;
        })
      );
    } catch {
      setSeriesList([]);
    } finally {
      setLoadingSeriesList(false);
    }
  };

  const handlePickSeries = async (
    series: PiSeriesItem,
    subjectOverride?: string,
    topicOverride?: string
  ) => {
    setSelectedSeries(series);
    setLoadingDetail(true);
    try {
      const res = await fetchPiOttSeriesDetail({
        seriesId: series.id,
        type: series.type,
        programId: series.programId,
        subjectId: subjectOverride || series.subjectId,
        topicId: topicOverride,
      });
      setSeriesDetail(res);
    } catch {
      setSeriesDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Asymmetric 12-Column Bento: Featured Spotlight + Resume & Launchpad */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Featured Batch Spotlight */}
        <div className="lg:col-span-5 flex flex-col">
          <div className="pw-spotlight-card flex-1 flex flex-col overflow-hidden rounded-2xl">
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-tertiary)] border-b border-[var(--card-border)]/70">
              {featuredBatch?.photo || heroImageSrc ? (
                <img
                  src={featuredBatch?.photo || heroImageSrc}
                  alt={featuredBatch?.name || 'Study Cloud Featured Batch'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[var(--bg-secondary)]">
                  <GraduationCap className="h-10 w-10 text-[var(--primary-color)]" />
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col justify-between p-5 gap-4">
              <div>
                <p className="text-xs font-semibold text-[var(--primary-color)] tabular-nums">
                  Featured Program ·{' '}
                  {totalBatchesCount > 0 ? `${totalBatchesCount.toLocaleString()} Batches` : 'Syncing'}
                </p>
                <h2 className="mt-1 font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] line-clamp-1">
                  {featuredBatch ? featuredBatch.name : 'PROJECT 45 · All Batches'}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)] line-clamp-2">
                  Complete HD lectures, structured PDF notes, daily practice sheets, and full CBT test access.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--card-border)]">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-base font-bold text-[var(--primary-color)] tabular-nums">
                    FREE
                  </span>
                  <span className="text-xs text-[var(--text-tertiary)]">Full Access</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (featuredBatch && onSelectFeaturedBatch) {
                      onSelectFeaturedBatch(featuredBatch);
                    } else {
                      document.getElementById('batches-catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  className="sc-card-cta rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition active:scale-95 whitespace-nowrap"
                >
                  Open Batch
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Continue Watching + Ecosystem Launchpad */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
          {/* Resume / Quick Tracks */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--primary-color)]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  {watchHistory.length > 0 ? 'Pick Up Where You Left Off' : 'Quick Study Pathways'}
                </h3>
              </div>
              {watchHistory.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigateTab('history')}
                  className="text-xs font-semibold text-[var(--primary-color)] hover:underline whitespace-nowrap"
                >
                  All History
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigateTab('dashboard')}
                  className="text-xs font-semibold text-[var(--primary-color)] hover:underline whitespace-nowrap"
                >
                  Student Dashboard
                </button>
              )}
            </div>

            {watchHistory.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {watchHistory.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onResumeHistory(item)}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/65 p-3.5 text-left hover:border-[var(--primary-color)]/60 transition"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span className="truncate text-[var(--primary-color)]">
                        {item.batchName || 'Lecture'}
                      </span>
                      <span className="font-mono tabular-nums text-[var(--text-tertiary)] shrink-0">
                        {item.progressPercent || 0}%
                      </span>
                    </div>
                    <div className="mt-2 font-display text-xs font-bold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition-colors">
                      {item.title}
                    </div>
                    <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                      <div
                        className="h-full rounded-full bg-[var(--primary-color)]"
                        style={{ width: `${Math.min(100, Math.max(6, item.progressPercent || 0))}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateTab('next-toppers')}
                  className="group rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/65 p-3.5 text-left hover:border-[var(--primary-color)]/60 transition"
                >
                  <div className="text-[11px] font-semibold text-[var(--primary-color)]">
                    Class 9–12 Boards
                  </div>
                  <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--primary-color)]">
                    Next Toppers
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Batches, Notes &amp; AI
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('khazana')}
                  className="group rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/65 p-3.5 text-left hover:border-[var(--primary-color)]/60 transition"
                >
                  <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    Faculty Archive
                  </div>
                  <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--primary-color)]">
                    Khazana Vault
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Chapter-wise lectures
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('live')}
                  className="group rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/65 p-3.5 text-left hover:border-[var(--primary-color)]/60 transition"
                >
                  <div className="text-[11px] font-semibold text-rose-500">
                    Interactive Sessions
                  </div>
                  <div className="mt-1 font-display text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--primary-color)]">
                    Live Classes
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Schedule &amp; Q&amp;A
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Unified Action Bar */}
          <div className="pt-3 border-t border-[var(--card-border)] grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('pi')}
              className="sc-card-cta flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold shadow-sm transition whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Pi OTT</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('ai-guru')}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--primary-color)]/25 bg-[var(--primary-color)]/10 px-3 text-xs font-semibold text-[var(--primary-color)] hover:bg-[var(--primary-color)] hover:text-white transition whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 shrink-0" />
              <span>AI Guru</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddBatch}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/70 px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 transition whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
              <span>Add Batch</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('downloads')}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/70 px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500/60 transition whitespace-nowrap tabular-nums"
            >
              <Download className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="truncate">Vault{downloadsCount > 0 ? ` (${downloadsCount})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCommunityPopup(true)}
              className="col-span-2 sm:col-span-1 flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/70 px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[#229ED9] hover:text-[#229ED9] transition whitespace-nowrap"
            >
              <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#229ED9]" />
              <span>Community</span>
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Study Material Explorer */}
      <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)] overflow-hidden">
        <button
          type="button"
          onClick={() => setMaterialOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--bg-secondary)]/60 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-color)]/12 text-[var(--primary-color)]">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                Study Material Explorer
              </div>
              <div className="text-xs text-[var(--text-secondary)] truncate">
                Browse Exam PDFs, Notes &amp; Concept Lectures by Goal
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[var(--primary-color)] max-w-[160px] truncate">
              {selectedSeries ? selectedSeries.title : selectedExam ? selectedExam.name : 'Open Explorer'}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                materialOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {materialOpen && (
          <div className="border-t border-[var(--card-border)] bg-[var(--bg-secondary)]/45 p-5 space-y-4">
            {(selectedExam || selectedSeries) && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedExam(null);
                    setSelectedSeries(null);
                    setSeriesDetail(null);
                  }}
                  className="text-[var(--text-secondary)] hover:text-[var(--primary-color)]"
                >
                  All Exams
                </button>
                {selectedExam && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeries(null);
                        setSeriesDetail(null);
                      }}
                      className={
                        selectedSeries
                          ? 'text-[var(--text-secondary)] hover:text-[var(--primary-color)]'
                          : 'text-[var(--primary-color)]'
                      }
                    >
                      {selectedExam.name}
                    </button>
                  </>
                )}
                {selectedSeries && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                    <span className="text-[var(--primary-color)] truncate max-w-[260px]">
                      {selectedSeries.title}
                    </span>
                  </>
                )}
              </div>
            )}

            {!selectedExam ? (
              loadingExams ? (
                <div className="flex items-center justify-center py-6 gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--primary-color)]" />
                  <span>Loading Study Material exams...</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {exams.map((exam) => (
                    <button
                      key={exam.id}
                      type="button"
                      onClick={() => void handlePickExam(exam)}
                      className="flex items-center gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 text-left hover:border-[var(--primary-color)]/60 transition"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-secondary)] p-1">
                        {exam.icon ? (
                          <img
                            src={exam.icon}
                            alt={exam.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <GraduationCap className="h-4 w-4 text-[var(--primary-color)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-bold text-[var(--text-primary)] truncate">
                          {exam.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate">
                          {exam.tagline}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : !selectedSeries ? (
              loadingSeriesList ? (
                <div className="flex items-center justify-center py-6 gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--primary-color)]" />
                  <span>Loading {selectedExam.name} study folders...</span>
                </div>
              ) : seriesList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--card-border)] p-6 text-center text-xs text-[var(--text-secondary)]">
                  No study folders returned for this exam right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {seriesList.slice(0, 12).map((item, idx) => (
                    <button
                      key={`${item.id}-${idx}`}
                      type="button"
                      onClick={() => void handlePickSeries(item)}
                      className="flex items-center gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 text-left hover:border-[var(--primary-color)]/60 transition"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                        <FolderOpen className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-[var(--primary-color)] truncate">
                          {item.subjectName} · {item.teacherName}
                        </div>
                        <div className="font-display text-xs font-bold text-[var(--text-primary)] line-clamp-1">
                          {item.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-3">
                {(seriesDetail?.subjects || []).length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {seriesDetail!.subjects!.map((subj, idx) => (
                      <button
                        key={`${subj.id}-${idx}`}
                        type="button"
                        onClick={() => void handlePickSeries(selectedSeries, subj.id)}
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          seriesDetail?.activeSubjectId === subj.id
                            ? 'bg-[var(--primary-color)] text-white'
                            : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {subj.name}
                      </button>
                    ))}
                  </div>
                )}

                {(seriesDetail?.topics || []).length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {seriesDetail!.topics.slice(0, 16).map((tp, idx) => (
                      <button
                        key={`${tp.id}-${idx}`}
                        type="button"
                        onClick={() =>
                          void handlePickSeries(selectedSeries, seriesDetail?.activeSubjectId, tp.id)
                        }
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          seriesDetail?.activeTopicId === tp.id
                            ? 'bg-emerald-600 text-white'
                            : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {tp.name}
                      </button>
                    ))}
                  </div>
                )}

                {loadingDetail ? (
                  <div className="flex items-center justify-center py-6 gap-2 text-xs text-[var(--text-secondary)]">
                    <Loader2 className="h-5 w-5 animate-spin text-[var(--primary-color)]" />
                    <span>Loading notes &amp; chapters...</span>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {(seriesDetail?.notes || []).map((n: BatchNoteItem, nIdx: number) =>
                      (n.homeworkIds || []).map((hw, hIdx) =>
                        (hw.attachmentIds || []).map((att, aIdx) => {
                          const directUrl = resolveAttachmentUrl(att);
                          if (!directUrl) return null;
                          const name = att.name || hw.topic || n.topic || 'Study Notes.pdf';
                          return (
                            <div
                              key={`${n._id || nIdx}-${hw._id || hIdx}-${att._id || aIdx}`}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FileText className="h-4 w-4 shrink-0 text-rose-500" />
                                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                  {name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openPdfViewer(directUrl, name)}
                                  className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]"
                                >
                                  View PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadPdfFile(directUrl, name)}
                                  className="rounded-lg bg-[var(--primary-color)] px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                  Download
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )
                    )}

                    {(seriesDetail?.episodes || []).slice(0, 8).map((ep, eIdx) => (
                      <button
                        key={`${ep.id}-${eIdx}`}
                        type="button"
                        onClick={() =>
                          onPlayQuickEpisode?.({
                            batchId: ep.batchId || ep.programId || 'pi-ott',
                            batchName: selectedSeries.title,
                            programId: ep.programId,
                            subjectId: ep.subjectId,
                            subjectName: selectedSeries.subjectName || 'Study Material',
                            topicId: ep.topicId,
                            topicName: ep.topicName || selectedSeries.title,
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
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-left hover:border-[var(--primary-color)] transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Video className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {ep.title}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[var(--primary-color)] shrink-0">
                          Play
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Community Popup Modal */}
      {showCommunityPopup && (
        <div
          onClick={() => setShowCommunityPopup(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setShowCommunityPopup(false)}
              className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              aria-label="Close community popup"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#229ED9] text-white shadow-md">
              <Send className="h-6 w-6" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Join Study Cloud Community
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Get instant batch alerts, daily PDF notes, lecture updates, and direct support on our
                official Telegram channel.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <a
                href={STUDY_CLOUD_TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95 transition"
              >
                <Send className="h-4 w-4" />
                <span>Join Telegram (@study_cloud)</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
              </a>

              <button
                type="button"
                onClick={() => {
                  setShowCommunityPopup(false);
                  onNavigateTab('community');
                }}
                className="sc-card-cta flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-sm transition"
              >
                <Users className="h-4 w-4" />
                <span>Open In-App Community Lounge</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
