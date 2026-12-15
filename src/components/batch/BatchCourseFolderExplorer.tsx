import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  KeyRound,
  Layers,
  Loader2,
  Play,
  Search,
  Video,
  X,
} from 'lucide-react';
import {
  AdventureState,
  BatchDppQuizItem,
  BatchItem,
  BatchNoteItem,
  BatchSubject,
  BatchTopic,
  BatchVideoItem,
  ScheduledClassItem,
} from '../../types';
import { resolveAttachmentUrl, openPdfViewer, prefetchVideoStream } from '../../services/batchService';
import { getAdventureMetrics, isLectureCompleted } from '../../services/adventureService';
import {
  enqueueBulkDownloads,
  LectureDownloadTarget,
  openLectureDownloadModal,
} from '../../services/lectureDownloadManager';
import { SubjectIconBadge } from '../SubjectIconBadge';
import {
  ChapterContentTab,
  getSubjectCompletedCount,
  getSubjectSlugOrId,
  getTeacherNamesLine,
  resolveScheduledTeacherVisual,
} from './batchHelpers';
import { UpcomingClassCard } from './UpcomingClassCard';
import { ChapterDppQuizPanel } from './ChapterDppQuizPanel';

interface BatchCourseFolderExplorerProps {
  batch: BatchItem;
  subjects: BatchSubject[];
  announcements: any[];
  todayClasses: ScheduledClassItem[];
  loadingToday: boolean;
  todayNeedsPwLogin?: boolean;
  announcementsNeedsLogin?: boolean;
  mahapackBatches: any[];
  adventureState: AdventureState;
  // Navigation state from useBatchFolderNavigation
  selectedSubject: BatchSubject | null;
  selectedTopic: BatchTopic | null;
  contentTab: ChapterContentTab;
  loadingTopics: boolean;
  topics: BatchTopic[];
  hasMoreTopics: boolean;
  topicsError: string | null;
  topicsNeedsPwLogin?: boolean;
  treeTopicsBySubject: Record<string, BatchTopic[]>;
  treeLoadingSubjects: Record<string, boolean>;
  loadingContents: boolean;
  loadingMoreContents: boolean;
  videos: BatchVideoItem[];
  notes: BatchNoteItem[];
  dppNotes: BatchNoteItem[];
  dppVideos: BatchVideoItem[];
  dppQuizzes: BatchDppQuizItem[];
  hasMoreByTab: Record<ChapterContentTab, boolean>;
  contentsError: string | null;
  contentsNeedsPwLogin?: boolean;
  onActivityUpdate?: () => void;
  onOpenPwLogin?: () => void;
  // Actions
  onSelectSubject: (subj: BatchSubject) => Promise<void> | void;
  onLoadSubjectTree: (subj: BatchSubject) => Promise<void> | void;
  onLoadMoreTopics: () => Promise<void> | void;
  onSelectTopic: (
    topic: BatchTopic,
    overrideSubject?: BatchSubject,
    preferredTab?: ChapterContentTab
  ) => void;
  onSwitchContentTab: (tab: ChapterContentTab) => void;
  onLoadMoreContents: () => void;
  onRetryContents: () => void;
  onResetToChapters: () => void;
  onOpenNotices: () => void;
  onOpenScheduleTab: () => void;
  onPlayLecture: (vid: BatchVideoItem, isDpp?: boolean) => void;
  onPlayScheduledClass: (cls: ScheduledClassItem) => void;
  reminderClassIds?: Record<string, boolean>;
  onToggleReminder?: (cls: ScheduledClassItem) => void;
  onToggleLectureComplete: (params: {
    batchId: string;
    subjectId: string;
    topicId: string;
    videoId: string;
    title: string;
  }) => void;
  onSelectSubBatch?: (batch: BatchItem) => void;
  downloadingPdfKey: string | null;
  downloadedPdfKey: string | null;
  pdfDownloadError: string | null;
  onDownloadPdf: (itemKey: string, rawUrl: string, fileName: string) => void;
}

export const BatchCourseFolderExplorer: React.FC<BatchCourseFolderExplorerProps> = ({
  batch,
  subjects,
  announcements,
  todayClasses,
  loadingToday,
  todayNeedsPwLogin = false,
  announcementsNeedsLogin = false,
  mahapackBatches,
  adventureState,
  selectedSubject,
  selectedTopic,
  contentTab,
  loadingTopics,
  topics,
  hasMoreTopics,
  topicsError,
  topicsNeedsPwLogin = false,
  treeTopicsBySubject,
  treeLoadingSubjects,
  loadingContents,
  loadingMoreContents,
  videos,
  notes,
  dppNotes,
  dppVideos,
  dppQuizzes,
  hasMoreByTab,
  contentsError,
  contentsNeedsPwLogin = false,
  onActivityUpdate,
  onOpenPwLogin,
  onSelectSubject,
  onLoadSubjectTree,
  onLoadMoreTopics,
  onSelectTopic,
  onSwitchContentTab,
  onLoadMoreContents,
  onRetryContents,
  onResetToChapters,
  onOpenNotices,
  onOpenScheduleTab,
  onPlayLecture,
  onPlayScheduledClass,
  reminderClassIds = {},
  onToggleReminder,
  onToggleLectureComplete,
  onSelectSubBatch,
  downloadingPdfKey,
  downloadedPdfKey,
  pdfDownloadError,
  onDownloadPdf,
}) => {
  const [chapterQuery, setChapterQuery] = useState('');
  const [lectureQuery, setLectureQuery] = useState('');
  const [lectureFilter, setLectureFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
  const [expandedTreeSubjects, setExpandedTreeSubjects] = useState<Record<string, boolean>>({});
  const [chapterBulkQuality, setChapterBulkQuality] = useState<'360p' | '480p' | '720p' | '1080p' | 'm4a'>('480p');
  const [chapterBulkFeedback, setChapterBulkFeedback] = useState<string | null>(null);

  const batchMetrics = getAdventureMetrics(adventureState, batch.batch_id);

  const warmLecture = useCallback(
    (vid: BatchVideoItem, isDpp = false) => {
      if (!selectedSubject || !selectedTopic || !vid?._id) return;
      const urlType = (vid.urlType || '').toLowerCase();
      if (urlType === 'youtube') return;
      const rawUrl = vid.videoDetails?.embedCode || vid.videoDetails?.videoUrl || vid.url || '';
      const title = vid.topic || vid.videoDetails?.name || 'Lecture Video';
      prefetchVideoStream({
        batchId: batch.batch_id,
        subjectId: getSubjectSlugOrId(selectedSubject),
        topicId: selectedTopic._id,
        videoId: vid._id,
        findKey: vid.videoDetails?.findKey,
        videoDetailsId: vid.videoDetails?.id || vid.videoDetails?._id,
        typeId: vid.typeId,
        videoName: title,
        videoImg: vid.videoDetails?.image || '',
        videoType: 'new',
        playType: isDpp ? 'solutions' : 'Lecture',
        videoUrl: rawUrl,
      });
    },
    [batch.batch_id, selectedSubject, selectedTopic]
  );

  // Auto-prefetch the first pending lecture when opening a chapter folder so Play starts near-instantly
  useEffect(() => {
    if (!selectedSubject || !selectedTopic) return;
    const activeList =
      contentTab === 'videos' ? videos : contentTab === 'DppVideos' ? dppVideos : [];
    if (activeList.length === 0) return;
    const isDpp = contentTab === 'DppVideos';
    const nextPending =
      activeList.find((v) => !isLectureCompleted(batch.batch_id, v._id, adventureState)) ||
      activeList[0];
    if (nextPending) {
      warmLecture(nextPending, isDpp);
    }
  }, [batch.batch_id, selectedSubject, selectedTopic, contentTab, videos, dppVideos, warmLecture]);

  // Filtered chapters in current subject
  const filteredTopics = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter((t) => (t.name || '').toLowerCase().includes(q));
  }, [topics, chapterQuery]);

  // Filtered videos for Lectures / DPP Videos
  const filterVideoList = (list: BatchVideoItem[]) => {
    const q = lectureQuery.trim().toLowerCase();
    return list.filter((vid) => {
      const title = (vid.topic || vid.videoDetails?.name || '').toLowerCase();
      if (q && !title.includes(q)) return false;
      if (lectureFilter === 'all') return true;
      const cleared = isLectureCompleted(batch.batch_id, vid._id, adventureState);
      return lectureFilter === 'completed' ? cleared : !cleared;
    });
  };

  const toggleTreeSubject = (subj: BatchSubject) => {
    const slugOrId = getSubjectSlugOrId(subj);
    const isCurrentlyOpen =
      expandedTreeSubjects[slugOrId] ??
      (selectedSubject ? getSubjectSlugOrId(selectedSubject) === slugOrId : false);
    const nextOpen = !isCurrentlyOpen;
    setExpandedTreeSubjects((prev) => ({ ...prev, [slugOrId]: nextOpen }));
    if (nextOpen) {
      void onLoadSubjectTree(subj);
    }
  };

  // Folder Tree Component (shared between Desktop Sidebar & Mobile Expandable Drawer)
  const renderFolderTree = (compact = false) => (
    <div className="space-y-1">
      <div className="flex items-center justify-between px-2 pb-2">
        <span className="font-['Sora'] text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
          Course Folders
        </span>
        {compact && (
          <button
            type="button"
            onClick={() => setMobileTreeOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--bg-secondary)] text-[var(--text-secondary)]"
            aria-label="Close folder tree"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {subjects.map((subj) => {
        const slugOrId = getSubjectSlugOrId(subj);
        const isActiveSubj = selectedSubject && getSubjectSlugOrId(selectedSubject) === slugOrId;
        const isExpanded = expandedTreeSubjects[slugOrId] ?? Boolean(isActiveSubj);
        const subjChapters =
          treeTopicsBySubject[slugOrId] || (isActiveSubj ? topics : []);
        const isLoadingSubjTree = Boolean(treeLoadingSubjects[slugOrId]);

        return (
          <div key={subj._id} className="space-y-0.5">
            <div
              className={`flex items-center gap-1.5 rounded-xl px-2 py-2 transition ${
                isActiveSubj && !selectedTopic
                  ? 'bg-[var(--primary-color)]/15 text-[var(--primary-color)]'
                  : isActiveSubj
                    ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleTreeSubject(subj)}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:bg-black/10"
                title={isExpanded ? 'Collapse subject' : 'Expand subject'}
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setChapterQuery('');
                  setExpandedTreeSubjects((prev) => ({ ...prev, [slugOrId]: true }));
                  void onSelectSubject(subj);
                  if (compact) setMobileTreeOpen(false);
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                {isExpanded ? (
                  <FolderOpen className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                ) : (
                  <Folder className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                )}
                <span className="truncate text-xs font-bold">{subj.subject}</span>
              </button>
              {subj.tagCount !== undefined && (
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                  {subj.tagCount}
                </span>
              )}
            </div>

            {isExpanded && (
              <div className="ml-4 border-l border-[var(--card-border)] pl-2.5 space-y-0.5 py-0.5">
                {isLoadingSubjTree && subjChapters.length === 0 ? (
                  <div className="flex items-center gap-2 px-2 py-2 text-[11px] text-[var(--text-secondary)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary-color)]" />
                    <span>Loading chapters...</span>
                  </div>
                ) : subjChapters.length === 0 ? (
                  <div className="px-2 py-1.5 text-[11px] text-[var(--text-secondary)]">
                    No chapters
                  </div>
                ) : (
                  subjChapters.map((chap, cIdx) => {
                    const isChapActive = selectedTopic?._id === chap._id;
                    const cleared = batchMetrics.completedTopicCounts[chap._id] || 0;
                    const total = chap.videos || 0;
                    const chapDone = total > 0 && cleared >= total;

                    return (
                      <div key={`${chap._id}-${cIdx}`} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setLectureQuery('');
                            setLectureFilter('all');
                            onSelectTopic(chap, subj);
                            if (compact) setMobileTreeOpen(false);
                          }}
                          className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                            isChapActive
                              ? 'bg-[var(--primary-color)] text-white shadow-sm'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {chapDone ? (
                            <CheckCircle2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                isChapActive ? 'text-white' : 'text-emerald-400'
                              }`}
                            />
                          ) : isChapActive ? (
                            <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Folder className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="flex-1 truncate text-xs font-semibold">
                            {String(cIdx + 1).padStart(2, '0')}. {chap.name}
                          </span>
                        </button>

                        {/* Sub-folder leaves inside active chapter */}
                        {isChapActive && (
                          <div className="ml-4 border-l border-[var(--card-border)] pl-2 space-y-0.5 py-0.5">
                            {(
                              [
                                { id: 'videos', label: 'Lectures', count: chap.videos },
                                { id: 'notes', label: 'Notes PDF', count: chap.notes },
                                { id: 'DppNotes', label: 'DPP PDFs' },
                                { id: 'DppVideos', label: 'DPP Videos', count: chap.dppVideos },
                                { id: 'DppQuiz', label: 'DPP Quiz', count: chap.exercises },
                              ] as Array<{ id: ChapterContentTab; label: string; count?: number }>
                            ).map((leaf) => {
                              const leafActive = contentTab === leaf.id;
                              return (
                                <button
                                  key={leaf.id}
                                  type="button"
                                  onClick={() => {
                                    onSwitchContentTab(leaf.id);
                                    if (compact) setMobileTreeOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                                    leafActive
                                      ? 'bg-[var(--primary-color)]/15 text-[var(--primary-color)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  <span className="truncate">{leaf.label}</span>
                                  {leaf.count !== undefined && (
                                    <span className="font-mono tabular-nums opacity-80">
                                      {leaf.count}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  // Render PDF List for Class Notes / DPP Notes
  const renderPdfList = (list: BatchNoteItem[], emptyMsg: string) => {
    if (loadingContents) {
      return (
        <div className="flex flex-col items-center justify-center py-10 gap-2 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--primary-color)]" />
          <span>Loading PDF materials...</span>
        </div>
      );
    }
    if (contentsError) {
      return (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center">
          <AlertCircle className="h-7 w-7 text-red-400" />
          <p className="text-sm text-red-300 max-w-md">{contentsError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {contentsNeedsPwLogin && onOpenPwLogin && (
              <button
                type="button"
                onClick={onOpenPwLogin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 transition"
              >
                <KeyRound className="h-4 w-4" />
                <span>Login with PW OTP</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRetryContents}
              className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    if (list.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-8 text-center text-xs text-[var(--text-secondary)]">
          {emptyMsg}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {pdfDownloadError && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs sm:text-sm text-amber-300">
            {pdfDownloadError}
          </div>
        )}
        {list.map((noteItem, nIdx) =>
          (noteItem.homeworkIds || []).map((hw, hIdx) =>
            (hw.attachmentIds || []).map((att, aIdx) => {
              const itemKey = `${noteItem._id || nIdx}-${hw._id || hIdx}-${att._id || aIdx}`;
              const directUrl = resolveAttachmentUrl(att);
              const fileName = att.name || hw.topic || noteItem.topic || 'Study Notes.pdf';
              const isDownloading = downloadingPdfKey === itemKey;
              const isDone = downloadedPdfKey === itemKey;

              return (
                <div
                  key={itemKey}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-4 sm:p-5"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-['Sora'] text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                        {fileName}
                      </h5>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] truncate">
                        {hw.topic || 'PDF Attachment'}
                      </p>
                    </div>
                  </div>
                  {directUrl ? (
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openPdfViewer(directUrl, fileName)}
                        className="flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-4 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-emerald-500 transition whitespace-nowrap"
                      >
                        <Eye className="h-4 w-4 text-emerald-400" />
                        <span>View PDF</span>
                      </button>
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => onDownloadPdf(itemKey, directUrl, fileName)}
                        className="flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-60 transition whitespace-nowrap"
                      >
                        {isDownloading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : isDone ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        <span>{isDownloading ? 'Saving...' : isDone ? 'Downloaded' : 'Download'}</span>
                      </button>
                    </div>
                  ) : (
                    <span className="shrink-0 text-xs font-semibold text-[var(--text-secondary)]">
                      PDF Unavailable
                    </span>
                  )}
                </div>
              );
            })
          )
        )}

        {hasMoreByTab[contentTab] && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={onLoadMoreContents}
              disabled={loadingMoreContents}
              className="flex items-center gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)]"
            >
              {loadingMoreContents && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Load More PDFs</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  // Render Video List for Lectures / DPP Videos
  const renderVideoList = (list: BatchVideoItem[], isDpp = false) => {
    if (loadingContents) {
      return (
        <div className="flex flex-col items-center justify-center py-12 gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
          <span>Loading video lectures...</span>
        </div>
      );
    }
    if (contentsError) {
      return (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center">
          <AlertCircle className="h-7 w-7 text-red-400" />
          <p className="text-sm text-red-300 max-w-md">{contentsError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {contentsNeedsPwLogin && onOpenPwLogin && (
              <button
                type="button"
                onClick={onOpenPwLogin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 transition"
              >
                <KeyRound className="h-4 w-4" />
                <span>Login with PW OTP</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRetryContents}
              className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    if (list.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-10 text-center text-sm text-[var(--text-secondary)]">
          No videos found in this folder. Check the Class Notes PDF tab for study materials!
        </div>
      );
    }

    const visibleList = filterVideoList(list);

    return (
      <div className="space-y-3.5">
        {list.length > 3 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={lectureQuery}
                onChange={(e) => setLectureQuery(e.target.value)}
                placeholder="Search lectures in this chapter..."
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2 pl-9 pr-8 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
              {lectureQuery && (
                <button
                  type="button"
                  onClick={() => setLectureQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-secondary)] p-1 shrink-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'completed', label: 'Cleared' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLectureFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                    lectureFilter === f.id
                      ? 'bg-[var(--primary-color)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {visibleList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-8 text-center text-xs sm:text-sm text-[var(--text-secondary)]">
            No lectures match your current filter.
          </div>
        ) : (
          visibleList.map((vid, idx) => {
            const originalIndex = list.indexOf(vid);
            const lecNumber = String((originalIndex >= 0 ? originalIndex : idx) + 1).padStart(
              2,
              '0'
            );
            const thumb = vid.videoDetails?.image;
            const dur = vid.videoDetails?.duration;
            const dateStr = vid.date ? new Date(vid.date).toLocaleDateString('en-IN') : '';
            const title = vid.topic || vid.videoDetails?.name || 'Recorded Lecture';
            const isCleared = isLectureCompleted(batch.batch_id, vid._id, adventureState);

            return (
              <div
                key={`${vid._id}-${idx}`}
                onMouseEnter={() => warmLecture(vid, isDpp)}
                onTouchStart={() => warmLecture(vid, isDpp)}
                onClick={() => onPlayLecture(vid, isDpp)}
                className="group flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-4 sm:p-5 cursor-pointer transition hover:border-[var(--primary-color)]/60 hover:bg-[var(--bg-tertiary)]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0 flex-1">
                  <div className="relative aspect-video w-full sm:h-24 sm:w-44 md:h-28 md:w-48 shrink-0 overflow-hidden rounded-2xl bg-slate-900">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-indigo-950">
                        <Video className="h-8 w-8 text-indigo-400" />
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/20 transition">
                      <div className="sc-play-orb h-12 w-12">
                        <Play className="h-5 w-5 fill-current ml-0.5" />
                      </div>
                    </div>
                    <span className="absolute top-1.5 left-1.5 rounded-md bg-black/80 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
                      {isDpp ? `DPP ${lecNumber}` : `Lec ${lecNumber}`}
                    </span>
                    {dur && (
                      <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/85 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-white">
                        {dur}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="font-['Sora'] text-sm sm:text-base lg:text-lg font-extrabold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition">
                      {title}
                    </h4>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
                      {dateStr && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          {dateStr}
                        </span>
                      )}
                      {dateStr && dur && <span aria-hidden="true">·</span>}
                      {dur && (
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Clock className="h-3.5 w-3.5 text-indigo-400" />
                          {dur}
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{vid.urlType === 'youtube' ? 'YouTube' : 'HD Stream'}</span>
                      {isCleared && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-emerald-400">Cleared</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!selectedSubject || !selectedTopic) return;
                      onToggleLectureComplete({
                        batchId: batch.batch_id,
                        subjectId: getSubjectSlugOrId(selectedSubject),
                        topicId: selectedTopic._id,
                        videoId: vid._id,
                        title,
                      });
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                      isCleared
                        ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30'
                        : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title={isCleared ? 'Lecture completed' : 'Mark lecture complete'}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{isCleared ? 'Cleared' : 'Complete'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!selectedSubject || !selectedTopic) return;
                      const urlType = (vid.urlType || '').toLowerCase();
                      const isYt = urlType === 'youtube';
                      const rawUrl =
                        vid.videoDetails?.embedCode || vid.videoDetails?.videoUrl || vid.url || '';
                      void openLectureDownloadModal({
                        batchId: batch.batch_id,
                        batchName: batch.name,
                        subjectId: getSubjectSlugOrId(selectedSubject),
                        subjectName: selectedSubject.subject,
                        topicId: selectedTopic._id,
                        videoId: vid._id,
                        findKey: vid.videoDetails?.findKey,
                        videoDetailsId: vid.videoDetails?.id || vid.videoDetails?._id,
                        typeId: vid.typeId,
                        title,
                        videoImg: thumb || '',
                        videoType: isYt ? 'youtube' : 'new',
                        playType: isDpp ? 'solutions' : 'Lecture',
                        rawVideoUrl: rawUrl,
                      });
                    }}
                    className="flex h-10 w-10 sm:w-auto sm:px-3.5 items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] text-xs font-bold text-emerald-400 hover:border-emerald-500/60 hover:bg-emerald-500/10 transition whitespace-nowrap"
                    title="Download Lecture (MP4 / Audio)"
                  >
                    <Download className="h-4 w-4" />
                    <span className="hidden lg:inline">Download</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayLecture(vid, isDpp);
                    }}
                    className="sc-play-btn shrink-0 px-4 py-2 text-xs sm:text-sm whitespace-nowrap"
                  >
                    <span className="sc-play-btn-badge h-6 w-6">
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                    </span>
                    <span>Play</span>
                  </button>
                </div>
              </div>
            );
          })
        )}

        {hasMoreByTab[contentTab] && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={onLoadMoreContents}
              disabled={loadingMoreContents}
              className="flex items-center gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)]"
            >
              {loadingMoreContents && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Load More Lectures</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // LEVEL 2 & 3 WORKSPACE: SUBJECT > CHAPTERS > LECTURES (with Folder Tree)
  // =========================================================================
  if (selectedSubject) {
    const syllabusUrl = selectedSubject.fileId
      ? resolveAttachmentUrl(selectedSubject.fileId)
      : '';
    const teacherLine = getTeacherNamesLine(selectedSubject);
    const subjectImgUrl =
      selectedSubject.imageId?.baseUrl && selectedSubject.imageId?.key
        ? `${selectedSubject.imageId.baseUrl}${selectedSubject.imageId.key}`
        : null;
    const subjectCompleted = getSubjectCompletedCount(
      adventureState,
      batch.batch_id,
      selectedSubject
    );

    const chapterCompletedCount = selectedTopic
      ? batchMetrics.completedTopicCounts[selectedTopic._id] || 0
      : 0;
    const chapterTotalVids = selectedTopic?.videos || 0;
    const chapterPct =
      chapterTotalVids > 0
        ? Math.min(100, Math.round((chapterCompletedCount / chapterTotalVids) * 100))
        : 0;

    return (
      <div className="space-y-4">
        {/* Mobile Quick Folder Tree Toggle */}
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTreeOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap"
          >
            <FolderOpen className="h-4 w-4 text-[var(--primary-color)]" />
            <span>{mobileTreeOpen ? 'Hide Folder Tree' : 'Switch Folder'}</span>
            {mobileTreeOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>

          {selectedTopic && (
            <button
              type="button"
              onClick={onResetToChapters}
              className="text-xs font-bold text-[var(--primary-color)] hover:underline whitespace-nowrap"
            >
              All Chapters
            </button>
          )}
        </div>

        {mobileTreeOpen && (
          <div className="lg:hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 max-h-80 overflow-y-auto shadow-sm">
            {renderFolderTree(true)}
          </div>
        )}

        <div className="lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start lg:gap-5">
          {/* Desktop Persistent Folder Tree (Subject > Chapter > Leaves) */}
          <aside className="hidden lg:block sticky top-0 max-h-[calc(100dvh-13rem)] overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
            {renderFolderTree(false)}
          </aside>

          {/* Right Main Folder Content Area */}
          <div className="min-w-0 space-y-4">
            {selectedTopic ? (
              /* LEVEL 3: SUBJECT > CHAPTER > LECTURES / NOTES / DPPs */
              <>
                {/* Chapter Folder Banner */}
                <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                        <FolderOpen className="h-3.5 w-3.5 text-[var(--primary-color)] shrink-0" />
                        <span className="truncate">{selectedSubject.subject}</span>
                        <span aria-hidden="true">/</span>
                        <span className="text-[var(--primary-color)] font-bold">Chapter Folder</span>
                      </div>
                      <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                        {selectedTopic.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                        <span>{selectedTopic.videos || 0} Lectures</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedTopic.notes || 0} Class Notes</span>
                        {selectedTopic.dppVideos !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{selectedTopic.dppVideos} DPP Videos</span>
                          </>
                        )}
                        {chapterCompletedCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-emerald-400">
                              {chapterCompletedCount} Cleared ({chapterPct}%)
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(videos.length > 0 || notes.length > 0) && (
                        <div className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                          <select
                            aria-label="Chapter download quality"
                            value={chapterBulkQuality}
                            onChange={(e) =>
                              setChapterBulkQuality(
                                e.target.value as '360p' | '480p' | '720p' | '1080p' | 'm4a'
                              )
                            }
                            className="rounded-lg bg-transparent px-2 py-1 text-xs font-bold text-[var(--text-primary)] focus:outline-none"
                          >
                            <option value="360p">360p</option>
                            <option value="480p">480p</option>
                            <option value="720p">720p</option>
                            <option value="1080p">1080p</option>
                            <option value="m4a">Audio</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const subjId = getSubjectSlugOrId(selectedSubject);
                              const targets: LectureDownloadTarget[] = [];
                              for (const vid of videos) {
                                const vidId = vid._id || vid.videoDetails?.id || vid.url || '';
                                if (!vidId || (vid.urlType || '').toLowerCase() === 'youtube') continue;
                                targets.push({
                                  batchId: batch.batch_id,
                                  batchName: batch.name,
                                  subjectId: subjId,
                                  subjectName: selectedSubject.subject,
                                  topicId: selectedTopic._id,
                                  videoId: vidId,
                                  findKey: vid.videoDetails?.findKey || vid.url,
                                  videoDetailsId: vid.videoDetails?.id,
                                  parentScheduleId: vid.parentScheduleId || vid._id,
                                  title: vid.topic || vid.videoDetails?.name || 'Lecture',
                                  videoImg: vid.videoDetails?.image || batch.photo,
                                  videoType: vid.videoType || 'new',
                                  playType: 'Lecture',
                                  rawVideoUrl: vid.videoDetails?.videoUrl || vid.url,
                                  urlType: vid.urlType,
                                  branch: 'pw',
                                });
                              }
                              for (const n of notes) {
                                for (const hw of n.homeworkIds || []) {
                                  const noteTitle = hw.topic || n.topic || 'Class Notes';
                                  for (const att of hw.attachmentIds || []) {
                                    const pdfUrl = resolveAttachmentUrl(att);
                                    if (!pdfUrl) continue;
                                    targets.push({
                                      batchId: batch.batch_id,
                                      batchName: batch.name,
                                      subjectId: subjId,
                                      subjectName: selectedSubject.subject,
                                      topicId: selectedTopic._id,
                                      videoId: `pdf_${hw._id || att._id || att.key || noteTitle}`,
                                      title: att.name ? `${noteTitle} - ${att.name}` : noteTitle,
                                      rawVideoUrl: pdfUrl,
                                      isPdf: true,
                                      branch: 'pw',
                                    });
                                  }
                                }
                              }
                              if (targets.length > 0) {
                                void enqueueBulkDownloads(targets, chapterBulkQuality).then((res) => {
                                  setChapterBulkFeedback(`${res.queuedCount} queued in Download Junction`);
                                  window.setTimeout(() => setChapterBulkFeedback(null), 3500);
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary-color)] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm hover:opacity-95 transition whitespace-nowrap"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>
                              {chapterBulkFeedback
                                ? chapterBulkFeedback
                                : `Download Chapter (${videos.length + notes.length})`}
                            </span>
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={onResetToChapters}
                        className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap shrink-0"
                      >
                        <Folder className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                        <span>All Chapters</span>
                      </button>
                    </div>
                  </div>

                  {chapterTotalVids > 0 && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          chapterPct >= 100 ? 'bg-emerald-500' : 'bg-[var(--primary-color)]'
                        }`}
                        style={{ width: `${chapterPct}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Chapter Content Sub-Folder Tabs */}
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                  {[
                    { id: 'videos' as const, label: 'Lectures', count: selectedTopic.videos },
                    { id: 'notes' as const, label: 'Class Notes PDF', count: selectedTopic.notes },
                    { id: 'DppNotes' as const, label: 'DPP PDFs' },
                    {
                      id: 'DppVideos' as const,
                      label: 'DPP Videos',
                      count: selectedTopic.dppVideos,
                    },
                    {
                      id: 'DppQuiz' as const,
                      label: 'DPP Quiz',
                      count: selectedTopic.exercises,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setLectureQuery('');
                        setLectureFilter('all');
                        onSwitchContentTab(tab.id);
                      }}
                      className={`flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                        contentTab === tab.id
                          ? 'bg-[var(--primary-color)] text-white shadow-sm'
                          : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span className="rounded-lg bg-black/20 px-2 py-0.5 text-xs font-mono tabular-nums">
                          {tab.count}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {contentTab === 'videos' && renderVideoList(videos, false)}
                {contentTab === 'DppVideos' && renderVideoList(dppVideos, true)}
                {contentTab === 'notes' &&
                  renderPdfList(notes, 'No class notes PDFs available for this chapter.')}
                {contentTab === 'DppNotes' &&
                  renderPdfList(dppNotes, 'No DPP PDFs available for this chapter.')}
                {contentTab === 'DppQuiz' && (
                  <ChapterDppQuizPanel
                    batchName={batch.name}
                    examName={batch.exam || batch.name}
                    subjectName={selectedSubject.subject}
                    topicName={selectedTopic.name}
                    quizzes={dppQuizzes}
                    loading={loadingContents}
                    error={contentsError}
                    onRetry={onRetryContents}
                    onActivityUpdate={onActivityUpdate}
                  />
                )}
              </>
            ) : (
              /* LEVEL 2: SUBJECT > CHAPTERS FOLDER LIST */
              <>
                {/* Subject Summary Folder Header */}
                <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <SubjectIconBadge
                        subjectName={selectedSubject.subject}
                        imageUrl={subjectImgUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)] truncate">
                          {selectedSubject.subject}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                          {topics.length || selectedSubject.tagCount || 0} Chapters
                          {teacherLine ? ` · ${teacherLine}` : ''}
                          {subjectCompleted > 0 ? ` · ${subjectCompleted} Lectures Cleared` : ''}
                        </p>
                      </div>
                    </div>

                    {syllabusUrl && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openPdfViewer(
                              syllabusUrl,
                              `${selectedSubject.subject} Syllabus & Planner.pdf`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-emerald-500 transition whitespace-nowrap"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Syllabus PDF</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {topics.length > 3 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                      <input
                        type="text"
                        value={chapterQuery}
                        onChange={(e) => setChapterQuery(e.target.value)}
                        placeholder={`Search chapters in ${selectedSubject.subject}...`}
                        className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-9 pr-8 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
                      />
                      {chapterQuery && (
                        <button
                          type="button"
                          onClick={() => setChapterQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {loadingTopics && topics.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-3 text-sm text-[var(--text-secondary)]">
                    <Loader2 className="h-8 w-8 animate-spin text-[var(--primary-color)]" />
                    <span>Loading chapters for {selectedSubject.subject}...</span>
                  </div>
                ) : topicsError ? (
                  <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center">
                    <AlertCircle className="h-7 w-7 text-red-400" />
                    <p className="text-sm text-red-300 max-w-md">{topicsError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {topicsNeedsPwLogin && onOpenPwLogin && (
                        <button
                          type="button"
                          onClick={onOpenPwLogin}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 transition"
                        >
                          <KeyRound className="h-4 w-4" />
                          <span>Login with PW OTP</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onSelectSubject(selectedSubject)}
                        className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
                      >
                        Retry
                      </button>
                    </div>
                  </div>
                ) : topics.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-10 text-center text-sm text-[var(--text-secondary)]">
                    No chapters uploaded under {selectedSubject.subject} yet.
                  </div>
                ) : filteredTopics.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-8 text-center text-sm text-[var(--text-secondary)]">
                    No chapters matching &ldquo;{chapterQuery}&rdquo;.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {filteredTopics.map((topic, idx) => {
                        const origIdx = topics.indexOf(topic);
                        const chapterNum = String((origIdx >= 0 ? origIdx : idx) + 1).padStart(
                          2,
                          '0'
                        );
                        const clearedCount = batchMetrics.completedTopicCounts[topic._id] || 0;
                        const totalVids = topic.videos || 0;
                        const pct =
                          totalVids > 0
                            ? Math.min(100, Math.round((clearedCount / totalVids) * 100))
                            : 0;
                        const stageDone = totalVids > 0 && clearedCount >= totalVids;

                        return (
                          <button
                            key={`${topic._id}-${idx}`}
                            type="button"
                            onClick={() => {
                              setLectureQuery('');
                              setLectureFilter('all');
                              onSelectTopic(topic);
                            }}
                            className="group flex flex-col gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 text-left transition hover:border-[var(--primary-color)]/60 hover:bg-[var(--bg-secondary)]"
                          >
                            <div className="flex items-center justify-between gap-3 w-full">
                              <div className="flex items-start gap-3.5 min-w-0">
                                <span
                                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-mono tabular-nums text-sm font-extrabold ${
                                    stageDone
                                      ? 'bg-emerald-500/20 text-emerald-400'
                                      : 'bg-indigo-500/15 text-indigo-400'
                                  }`}
                                >
                                  {stageDone ? <CheckCircle2 className="h-5 w-5" /> : chapterNum}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-[var(--text-secondary)] font-mono tabular-nums">
                                    Chapter {chapterNum}
                                    {clearedCount > 0
                                      ? ` · ${clearedCount}/${totalVids || clearedCount} done`
                                      : ''}
                                  </div>
                                  <h4 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition">
                                    {topic.name}
                                  </h4>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                                    <span>{totalVids} Videos</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{topic.notes || 0} Notes</span>
                                    {topic.dppVideos !== undefined && topic.dppVideos > 0 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{topic.dppVideos} DPPs</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-secondary)] group-hover:translate-x-0.5 group-hover:text-[var(--primary-color)] transition" />
                            </div>
                            {totalVids > 0 && (
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    stageDone ? 'bg-emerald-500' : 'bg-[var(--primary-color)]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {hasMoreTopics && (
                      <div className="flex justify-center pt-2">
                        <button
                          type="button"
                          onClick={() => void onLoadMoreTopics()}
                          disabled={loadingTopics}
                          className="flex items-center gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-3 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)]"
                        >
                          {loadingTopics && <Loader2 className="h-4 w-4 animate-spin" />}
                          <span>Load More Chapters</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 1: ALL CLASSES ROOT (Notices + Today's Upcoming Cards + Subjects + Mahapack)
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* Notices Folder Row */}
      <button
        type="button"
        onClick={onOpenNotices}
        className="group flex w-full items-center gap-3.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 sm:p-4 text-left shadow-sm transition hover:border-[var(--primary-color)]/60"
      >
        <SubjectIconBadge subjectName="Notices" size="md" />
        <div className="min-w-0 flex-1">
          <h4 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] group-hover:text-[var(--primary-color)] transition">
            Notices &amp; Announcements
          </h4>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
            {announcements.length > 0
              ? `${announcements.length} ${announcements.length === 1 ? 'Update' : 'Updates'}`
              : announcementsNeedsLogin
                ? 'Tap to view Batch FAQs & sync Notices'
                : '0 Updates'}
          </p>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-secondary)] group-hover:translate-x-0.5 transition" />
      </button>

      {/* PW-Style Today's & Upcoming Classes Section (Prominent above Subjects) */}
      <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 space-y-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--primary-color)]" />
            <span className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
              Today&apos;s &amp; Upcoming Classes ({todayClasses.length})
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenScheduleTab}
            className="flex items-center gap-1 text-xs font-bold text-[var(--primary-color)] hover:underline whitespace-nowrap"
          >
            <span>Weekly Timetable</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {loadingToday ? (
          <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--primary-color)]" />
            <span>Loading today&apos;s teachers &amp; class timings...</span>
          </div>
        ) : todayClasses.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
            <span>
              {todayNeedsPwLogin
                ? 'Connect your Physics Wallah OTP session to sync today’s live classes & announcements — or tap any subject folder below.'
                : 'No live or upcoming class scheduled for today — tap any subject folder below to browse chapters, lectures & notes.'}
            </span>
            {todayNeedsPwLogin && onOpenPwLogin && (
              <button
                type="button"
                onClick={onOpenPwLogin}
                className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-auto rounded-xl bg-[var(--primary-color)] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-90 transition whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Connect PW OTP</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {todayClasses.slice(0, 4).map((cls, idx) => {
              const { teacherName, teacherImage } = resolveScheduledTeacherVisual(cls, subjects);
              const firstAtt = cls.homeworkIds?.flatMap((h) => h.attachmentIds || [])[0];
              const firstAttUrl = firstAtt ? resolveAttachmentUrl(firstAtt) : '';
              const status = cls.liveStatus || 'UPCOMING';

              return (
                <UpcomingClassCard
                  key={`${cls._id}-${idx}`}
                  title={cls.topic}
                  subjectName={cls.subjectName || 'Class'}
                  teacherName={teacherName}
                  teacherImage={teacherImage}
                  startTime={cls.startTime || cls.date}
                  endTime={cls.endTime}
                  liveStatus={status}
                  hasNotes={Boolean(firstAttUrl && firstAtt)}
                  isReminderActive={Boolean(reminderClassIds[cls._id])}
                  onHoverPrefetch={() => {
                    if (cls.liveStatus === 'UPCOMING' || (cls.urlType || '').toLowerCase() === 'youtube') return;
                    prefetchVideoStream({
                      batchId: batch.batch_id,
                      subjectId: cls.subjectSlug || cls.batchSubjectId || 'subject',
                      topicId: cls.topicId || cls.tags?.[0]?._id || cls._id,
                      videoId: cls._id,
                      findKey: cls.videoDetails?.findKey,
                      videoDetailsId: cls.videoDetails?.id || cls.videoDetails?._id,
                      typeId: cls.typeId,
                      videoName: cls.topic || cls.videoDetails?.name || 'Scheduled Lecture',
                      videoImg: cls.videoDetails?.image || '',
                      videoType: 'new',
                      playType: cls.isDPPVideos ? 'solutions' : 'Lecture',
                      videoUrl: cls.videoDetails?.embedCode || cls.videoDetails?.videoUrl || cls.url || '',
                    });
                  }}
                  onCardClick={() => onPlayScheduledClass(cls)}
                  onDownloadNotes={
                    firstAttUrl && firstAtt
                      ? () =>
                          onDownloadPdf(
                            `today-${cls._id}`,
                            firstAttUrl,
                            firstAtt.name || `${cls.topic}.pdf`
                          )
                      : undefined
                  }
                  onToggleReminder={
                    status === 'UPCOMING' && onToggleReminder
                      ? () => onToggleReminder(cls)
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}
      </div>

      {/* All Subject Folders */}
      <div className="space-y-2.5">
        {subjects.map((subj, idx) => {
          const imgUrl =
            subj.imageId?.baseUrl && subj.imageId?.key
              ? `${subj.imageId.baseUrl}${subj.imageId.key}`
              : null;
          const countText =
            subj.tagCount !== undefined
              ? `${subj.tagCount} Chapters`
              : subj.lectureCount !== undefined
                ? `${subj.lectureCount} Lectures`
                : '0 Chapters';
          const teacherLine = getTeacherNamesLine(subj);
          const completedInSubject = getSubjectCompletedCount(
            adventureState,
            batch.batch_id,
            subj
          );
          const syllabusUrl = subj.fileId ? resolveAttachmentUrl(subj.fileId) : '';

          return (
            <div
              key={`${subj._id}-${idx}`}
              role="button"
              tabIndex={0}
              onClick={() => {
                setChapterQuery('');
                void onSelectSubject(subj);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setChapterQuery('');
                  void onSelectSubject(subj);
                }
              }}
              className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 sm:p-4 text-left shadow-[var(--card-shadow)] transition hover:border-[var(--primary-color)]/60 hover:shadow-md"
            >
              <SubjectIconBadge subjectName={subj.subject} imageUrl={imgUrl} size="md" />
              <div className="min-w-0 flex-1">
                <h4 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] truncate group-hover:text-[var(--primary-color)] transition">
                  {subj.subject}
                </h4>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span>{countText}</span>
                  {teacherLine && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[200px] sm:max-w-[320px]">{teacherLine}</span>
                    </>
                  )}
                  {completedInSubject > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {completedInSubject} Done
                      </span>
                    </>
                  )}
                </div>
              </div>

              {syllabusUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openPdfViewer(syllabusUrl, `${subj.subject} Syllabus.pdf`);
                  }}
                  className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition whitespace-nowrap shrink-0"
                  title="Open Subject Syllabus PDF"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Syllabus</span>
                </button>
              )}

              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-tertiary)] group-hover:translate-x-0.5 group-hover:text-[var(--primary-color)] transition" />
            </div>
          );
        })}
      </div>

      {/* Included Mahapack Batches if applicable */}
      {mahapackBatches.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            <Layers className="h-4 w-4 text-purple-400" />
            <span>Included Mahapack Batches ({mahapackBatches.length})</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mahapackBatches.map((mb: any, idx: number) => (
              <button
                key={`${mb._id || mb.batchId || 'mb'}-${idx}`}
                type="button"
                onClick={() => {
                  if (onSelectSubBatch) {
                    onSelectSubBatch({
                      batch_id: mb._id || mb.batchId,
                      name: mb.name,
                      byName: mb.byName,
                      photo: mb.previewImage?.baseUrl
                        ? `${mb.previewImage.baseUrl}${mb.previewImage.key}`
                        : batch.photo,
                      language: mb.language,
                      exam: mb.exam?.[0] || batch.exam,
                    });
                  }
                }}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left hover:border-[var(--primary-color)] transition"
              >
                <div className="min-w-0">
                  <h4 className="font-['Sora'] text-sm font-bold text-[var(--text-primary)] truncate">
                    {mb.name}
                  </h4>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)] truncate">
                    Tap to open batch folders
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
              </button>
            ))}
          </div>
        </div>
      )}

      {subjects.length === 0 && mahapackBatches.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-10 text-center text-sm text-[var(--text-secondary)]">
          No subjects found for this batch yet.
        </div>
      )}
    </div>
  );
};
