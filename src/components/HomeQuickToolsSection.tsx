import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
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
  onResumeHistory,
  onNavigateTab,
  onOpenAddBatch,
  onPlayQuickEpisode,
}) => {
  // Community Popup (#srOverlay equivalent)
  const [showCommunityPopup, setShowCommunityPopup] = useState(false);

  // Study Material Collapsible Explorer State
  const [materialOpen, setMaterialOpen] = useState(false);
  const [exams, setExams] = useState<PiCategory[]>([]);
  const [loadingExams, setLoadingExams] = useState(false);
  const [selectedExam, setSelectedExam] = useState<PiCategory | null>(null);
  const [seriesList, setSeriesList] = useState<PiSeriesItem[]>([]);
  const [loadingSeriesList, setLoadingSeriesList] = useState(false);
  const [selectedSeries, setSelectedSeries] = useState<PiSeriesItem | null>(null);
  const [seriesDetail, setSeriesDetail] = useState<PiSeriesDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Load Exam categories when Study Material accordion is opened first time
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
    <div className="space-y-4">
      {/* 1. Continue Watching Horizontal Slider (shown when watchHistory has items) */}
      {watchHistory.length > 0 && (
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 sm:p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--primary-color)]" />
              <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                Continue Watching
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('history')}
              className="text-xs font-bold text-[var(--primary-color)] hover:underline"
            >
              All History
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {watchHistory.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onResumeHistory(item)}
                className="group shrink-0 w-[215px] sm:w-[240px] rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-2.5 text-left hover:border-[var(--primary-color)] transition"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span className="truncate text-[var(--primary-color)]">
                    {item.batchName || 'Recorded Lecture'}
                  </span>
                  <span className="font-mono text-[var(--text-secondary)] shrink-0">
                    {item.progressPercent || 0}%
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-color)]/15 text-[var(--primary-color)]">
                    <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                  </span>
                  <span className="font-['Sora'] text-xs font-bold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)]">
                    {item.title}
                  </span>
                </div>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                  <div
                    className="h-full rounded-full bg-[var(--primary-color)]"
                    style={{ width: `${Math.min(100, Math.max(5, item.progressPercent || 0))}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2. Important Links Card + Community / Downloads Quick Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Important Links Hub */}
        <div className="lg:col-span-7 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)] flex flex-col justify-between space-y-3.5">
          <div>
            <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              Important Links &amp; Study Hub
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Instant access to Pi OTT Concept Series, Custom Batches, Official Telegram &amp; Doubt Support.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('pi')}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--primary-color)] px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 transition whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Pi Platform</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddBatch}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
              <span>Add Batches</span>
            </button>

            <a
              href={STUDY_CLOUD_TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[#229ED9] hover:text-[#229ED9] transition whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5 shrink-0 text-[#229ED9]" />
              <span>Telegram</span>
            </a>

            <button
              type="button"
              onClick={() => onNavigateTab('doubts')}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
              <span>Doubt Support</span>
            </button>
          </div>
        </div>

        {/* Open Community & Downloads Banner */}
        <div className="lg:col-span-5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)] flex flex-col justify-between space-y-3.5">
          <div>
            <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              Community &amp; Offline Vault
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Join official updates on @study_cloud or play your saved offline lectures anytime.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setShowCommunityPopup(true)}
              className="flex items-center justify-center gap-2 rounded-lg bg-[var(--primary-color)] px-3 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition whitespace-nowrap"
            >
              <Megaphone className="h-4 w-4 shrink-0" />
              <span>Open Community</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('downloads')}
              className="flex items-center justify-center gap-2 rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-emerald-600 hover:text-emerald-700 transition whitespace-nowrap"
            >
              <Download className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Downloads{downloadsCount > 0 ? ` (${downloadsCount})` : ''}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Collapsible Study Material Explorer */}
      <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setMaterialOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[var(--bg-secondary)] transition"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--primary-color)]/15 text-[var(--primary-color)]">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <div className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                Study Material Explorer
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Browse Exam PDFs, Notes &amp; Concept Lectures by Goal
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-bold text-[var(--primary-color)]">
              {selectedSeries ? selectedSeries.title : selectedExam ? selectedExam.name : 'Exams'}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-200 ${
                materialOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {materialOpen && (
          <div className="border-t border-[var(--card-border)] bg-[var(--bg-secondary)]/55 p-4 space-y-3.5">
            {/* Dynamic Breadcrumb */}
            {(selectedExam || selectedSeries) && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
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

            {/* Level 1: Exams Grid */}
            {!selectedExam ? (
              loadingExams ? (
                <div className="flex items-center justify-center py-6 gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--primary-color)]" />
                  <span>Loading Study Material exams...</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {exams.map((exam) => (
                    <button
                      key={exam.id}
                      type="button"
                      onClick={() => void handlePickExam(exam)}
                      className="flex items-center gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 text-left hover:border-[var(--primary-color)] transition"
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
                        <div className="font-['Sora'] text-xs font-extrabold text-[var(--text-primary)] truncate">
                          {exam.name}
                        </div>
                        <div className="text-[10px] text-[var(--text-secondary)] truncate">
                          {exam.tagline}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : !selectedSeries ? (
              /* Level 2: Subject / Series Folders */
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
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {seriesList.slice(0, 12).map((item, idx) => (
                    <button
                      key={`${item.id}-${idx}`}
                      type="button"
                      onClick={() => void handlePickSeries(item)}
                      className="flex items-center gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 text-left hover:border-[var(--primary-color)] transition"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                        <FolderOpen className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold text-[var(--primary-color)] truncate">
                          {item.subjectName} · {item.teacherName}
                        </div>
                        <div className="font-['Sora'] text-xs font-bold text-[var(--text-primary)] line-clamp-1">
                          {item.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : (
              /* Level 3: Chapters, Notes PDFs & Lectures */
              <div className="space-y-3">
                {(seriesDetail?.subjects || []).length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {seriesDetail!.subjects!.map((subj, idx) => (
                      <button
                        key={`${subj.id}-${idx}`}
                        type="button"
                        onClick={() => void handlePickSeries(selectedSeries, subj.id)}
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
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
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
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
                    {/* PDF Notes first */}
                    {(seriesDetail?.notes || []).map((n: BatchNoteItem, nIdx: number) =>
                      (n.homeworkIds || []).map((hw, hIdx) =>
                        (hw.attachmentIds || []).map((att, aIdx) => {
                          const directUrl = resolveAttachmentUrl(att);
                          if (!directUrl) return null;
                          const name = att.name || hw.topic || n.topic || 'Study Notes.pdf';
                          return (
                            <div
                              key={`${n._id || nIdx}-${hw._id || hIdx}-${att._id || aIdx}`}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FileText className="h-4 w-4 shrink-0 text-rose-500" />
                                <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                  {name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openPdfViewer(directUrl, name)}
                                  className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)]"
                                >
                                  View PDF
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadPdfFile(directUrl, name)}
                                  className="rounded-lg bg-[var(--primary-color)] px-2.5 py-1 text-[11px] font-bold text-white"
                                >
                                  Download
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )
                    )}

                    {/* Video Lectures */}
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
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-left hover:border-[var(--primary-color)] transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Video className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                          <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {ep.title}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-[var(--primary-color)] shrink-0">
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

      {/* Community Popup Modal (inspired by #srOverlay / #srPopup with Study Cloud Telegram) */}
      {showCommunityPopup && (
        <div
          onClick={() => setShowCommunityPopup(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setShowCommunityPopup(false)}
              className="absolute top-3.5 right-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              aria-label="Close community popup"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#229ED9] to-[#2563EB] text-white shadow-lg">
              <Send className="h-7 w-7" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-['Sora'] text-xl font-extrabold text-[var(--text-primary)]">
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
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#229ED9] px-4 text-sm font-bold text-white shadow hover:opacity-95 transition"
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
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-4 text-sm font-bold text-white shadow hover:opacity-95 transition"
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
