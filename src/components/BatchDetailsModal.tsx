import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gem,
  Heart,
  Loader2,
  Plus,
  Share2,
  Tag,
  X,
} from 'lucide-react';
import {
  AdventureState,
  BatchItem,
  BatchSubject,
  BatchVideoItem,
  ScheduledClassItem,
  WeeklyRoutineSlot,
} from '../types';
import {
  buildPdfProxyUrl,
  downloadPdfFile,
  fetchBatchDetails,
  fetchTodaySchedule,
  fetchWeeklySchedule,
  resolveAttachmentUrl,
} from '../services/batchService';
import { getAdventureMetrics } from '../services/adventureService';
import { BatchTestsPanel } from './BatchTestsPanel';
import {
  BatchTopTab,
  formatDisplayDate,
  formatTimeRangeIst,
  getIstTodayStr,
  getSubjectSlugOrId,
  getWeekBoundsMonToSun,
  InfinitySubView,
  stripHtmlTags,
} from './batch/batchHelpers';
import { useBatchFolderNavigation } from './batch/useBatchFolderNavigation';
import { BatchCourseFolderExplorer } from './batch/BatchCourseFolderExplorer';
import { BatchDescriptionTab } from './batch/BatchDescriptionTab';
import { BatchInfinityTab, StudyMaterialCardItem } from './batch/BatchInfinityTab';
import { BatchScheduleTab } from './batch/BatchScheduleTab';

export interface PlayLecturePayload {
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
  typeId?: string;
  title: string;
  videoImg?: string;
  videoType: string;
  playType: string;
  rawVideoUrl?: string;
  durationText?: string;
}

interface BatchDetailsModalProps {
  batch: BatchItem | null;
  onClose: () => void;
  isFavorite: boolean;
  onToggleFavorite: (batchId: string) => void;
  adventureState: AdventureState;
  isEnrolled: boolean;
  onToggleEnroll: (batchId: string) => void;
  onToggleLectureComplete: (params: {
    batchId: string;
    subjectId: string;
    topicId: string;
    videoId: string;
    title: string;
  }) => void;
  onPlayLecture: (lecture: PlayLecturePayload) => void;
  onSelectSubBatch?: (batch: BatchItem) => void;
  onAdventureUpdate?: () => void;
}

export const BatchDetailsModal: React.FC<BatchDetailsModalProps> = ({
  batch,
  onClose,
  isFavorite,
  onToggleFavorite,
  adventureState,
  isEnrolled,
  onToggleEnroll,
  onToggleLectureComplete,
  onPlayLecture,
  onSelectSubBatch,
  onAdventureUpdate,
}) => {
  const [activeTopTab, setActiveTopTab] = useState<BatchTopTab>('classes');
  const [showNoticesView, setShowNoticesView] = useState(false);

  // Description Tab State
  const [selectedPlan, setSelectedPlan] = useState<'regular' | 'infinity'>('regular');
  const [planIncludesOpen, setPlanIncludesOpen] = useState(true);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Infinity Tab Sub-View
  const [infinitySubView, setInfinitySubView] = useState<InfinitySubView>('menu');

  // Batch Metadata & Subjects
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [batchDetails, setBatchDetails] = useState<any>(null);
  const [subjects, setSubjects] = useState<BatchSubject[]>([]);
  const [mahapackBatches, setMahapackBatches] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);

  // Today's Classes & Weekly Schedule State
  const todayStr = getIstTodayStr();
  const [todayClasses, setTodayClasses] = useState<ScheduledClassItem[]>([]);
  const [loadingToday, setLoadingToday] = useState(false);
  const [selectedScheduleDate, setSelectedScheduleDate] = useState<string>(todayStr);
  const [weeklyClasses, setWeeklyClasses] = useState<ScheduledClassItem[]>([]);
  const [weeklyRoutine, setWeeklyRoutine] = useState<WeeklyRoutineSlot[]>([]);
  const [loadingWeekly, setLoadingWeekly] = useState(false);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const [scheduleSubjectFilter, setScheduleSubjectFilter] = useState<string>('all');
  const [scheduleNoticeMsg, setScheduleNoticeMsg] = useState<string | null>(null);

  // PDF Download Status
  const [downloadingPdfKey, setDownloadingPdfKey] = useState<string | null>(null);
  const [downloadedPdfKey, setDownloadedPdfKey] = useState<string | null>(null);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);

  // Hierarchical Subject > Chapter > Lectures Navigation Hook
  const folderNav = useBatchFolderNavigation(batch?.batch_id);

  // Lock background page scroll while full-screen batch view is open
  useEffect(() => {
    if (!batch) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCompareModal) {
          setShowCompareModal(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [batch, onClose, showCompareModal]);

  // Load batch details & Today's Schedule when batch changes
  useEffect(() => {
    if (!batch) return;
    setShowNoticesView(false);
    setInfinitySubView('menu');
    setActiveTopTab('classes');
    setSelectedScheduleDate(getIstTodayStr());
    setScheduleSubjectFilter('all');
    setWeeklyClasses([]);
    setWeeklyRoutine([]);
    setScheduleNoticeMsg(null);
    setPdfDownloadError(null);
    setBatchDetails(null);

    setLoadingDetails(true);
    setDetailsError(null);
    fetchBatchDetails(batch.batch_id)
      .then((res) => {
        setBatchDetails(res.batch || null);
        setSubjects(res.subjects || []);
        setMahapackBatches(res.mahapackBatches || []);
        setAnnouncements(res.announcements || []);
      })
      .catch((err) => {
        setDetailsError(err.message || 'Could not load batch subjects.');
      })
      .finally(() => {
        setLoadingDetails(false);
      });

    setLoadingToday(true);
    fetchTodaySchedule(batch.batch_id)
      .then((res) => {
        setTodayClasses(res.classes || []);
      })
      .catch(() => {
        setTodayClasses([]);
      })
      .finally(() => {
        setLoadingToday(false);
      });
  }, [batch]);

  // Load weekly schedule whenever schedule tab is active or week bounds change
  const weekBounds = getWeekBoundsMonToSun(selectedScheduleDate);
  useEffect(() => {
    if (!batch || activeTopTab !== 'schedule') return;
    let cancelled = false;
    setLoadingWeekly(true);
    setWeeklyError(null);
    fetchWeeklySchedule(batch.batch_id, weekBounds.startDate, weekBounds.endDate, 1)
      .then((res) => {
        if (cancelled) return;
        setWeeklyClasses(res.classes || []);
        setWeeklyRoutine(res.weeklyRoutine || []);
      })
      .catch((err) => {
        if (cancelled) return;
        setWeeklyError(err?.message || 'Could not load weekly schedule.');
      })
      .finally(() => {
        if (!cancelled) setLoadingWeekly(false);
      });
    return () => {
      cancelled = true;
    };
  }, [batch, activeTopTab, weekBounds.startDate, weekBounds.endDate]);

  // Derived batch info for Description & Infinity Learning tabs
  const teachersList = useMemo(() => {
    const names = new Set<string>();
    for (const subj of subjects) {
      for (const t of subj.teacherIds || []) {
        const full = `${t.firstName || ''} ${t.lastName || ''}`.trim();
        if (full) names.add(full);
      }
    }
    return Array.from(names);
  }, [subjects]);

  const studyMaterialsCards = useMemo(() => {
    const cards: StudyMaterialCardItem[] = [];

    const apiBooks = Array.isArray(batchDetails?.books)
      ? batchDetails.books
      : Array.isArray(batchDetails?.config?.books)
        ? batchDetails.config.books
        : [];
    for (let i = 0; i < apiBooks.length; i++) {
      const b = apiBooks[i];
      const img =
        b?.image?.baseUrl && b?.image?.key
          ? `${b.image.baseUrl}${b.image.key}`
          : b?.imageUrl || batch?.photo;
      cards.push({
        id: `book-${b?._id || i}`,
        title: b?.name || b?.title || `${batch?.name || 'Batch'} Study Book`,
        subtitle: b?.description ? stripHtmlTags(b.description).slice(0, 48) : 'Study Material',
        image: img,
        pdfUrl: b?.url || b?.pdfUrl,
      });
    }

    for (const subj of subjects) {
      if (subj.fileId) {
        const pdfUrl = resolveAttachmentUrl(subj.fileId);
        if (pdfUrl) {
          cards.push({
            id: `subj-pdf-${subj._id}`,
            title: `${subj.subject} Planner & Syllabus`,
            subtitle: subj.fileId.name || 'PDF Guide',
            image:
              subj.imageId?.baseUrl && subj.imageId?.key
                ? `${subj.imageId.baseUrl}${subj.imageId.key}`
                : undefined,
            pdfUrl,
            subject: subj,
          });
        }
      }
    }

    if (cards.length === 0) {
      for (const subj of subjects.slice(0, 5)) {
        cards.push({
          id: `subj-kit-${subj._id}`,
          title: `${subj.subject} Notes & DPPs`,
          subtitle: `${subj.tagCount || subj.lectureCount || 'All'} Chapters`,
          image:
            subj.imageId?.baseUrl && subj.imageId?.key
              ? `${subj.imageId.baseUrl}${subj.imageId.key}`
              : undefined,
          subject: subj,
        });
      }
    }

    return cards;
  }, [batchDetails, batch?.name, batch?.photo, subjects]);

  if (!batch) return null;

  const batchMetrics = getAdventureMetrics(adventureState, batch.batch_id);
  const overallMetrics = getAdventureMetrics(adventureState);
  const startDateLabel = formatDisplayDate(batchDetails?.startDate || batch.start_date);
  const endDateLabel = formatDisplayDate(batchDetails?.endDate || batch.end_date);
  const validityLabel = batchDetails?.packValidity
    ? `${batchDetails.packValidity}`
    : endDateLabel || 'Full Course Validity';
  const originalFee = Number(
    batchDetails?.fee?.total ?? batchDetails?.feeId?.total ?? batch.amount ?? 0
  );
  const khazanaProgramId =
    batchDetails?.khazanaProgramId || batchDetails?.programId || undefined;
  const cleanBatchDescription = stripHtmlTags(
    batchDetails?.shortDescription || batchDetails?.description
  );

  const regularIncludes: string[] = (() => {
    const fromApi: string[] = Array.isArray(batchDetails?.meta)
      ? batchDetails.meta
          .map((m: any) => stripHtmlTags(m?.text || m?.title || m?.value))
          .filter(Boolean)
          .slice(0, 8)
      : [];
    if (fromApi.length >= 4) return fromApi;
    return [
      'Live & Recorded Lectures by Top Faculties',
      'DPPs with Video Solutions',
      'Regular Tests with Detailed Analysis',
      'Doubt Solving Support',
      'Lecture & Handwritten Notes PDF',
      'Offline Lecture & Audio Download',
      'Weekly Class Timetable & Notices',
      'Chapter-wise XP & Streak Tracking',
    ];
  })();

  const infinityIncludes = [
    ...regularIncludes.slice(0, 6),
    'Khazana Faculty Recorded Lectures',
    'All-Batch Test Pass & Mock Quizzes',
    'Complimentary Revision Batches Access',
    'Study Cloud AI Doubt Assistant',
  ];

  const handleBackNavigation = () => {
    if (folderNav.selectedTopic) {
      folderNav.resetToChapters();
      return;
    }
    if (folderNav.selectedSubject) {
      folderNav.resetToSubjects();
      return;
    }
    if (showNoticesView) {
      setShowNoticesView(false);
      return;
    }
    if (activeTopTab === 'infinity' && infinitySubView !== 'menu') {
      setInfinitySubView('menu');
      return;
    }
    onClose();
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/?batch_id=${batch.batch_id}`;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleOpenSubjectFolder = (subj: BatchSubject) => {
    setShowNoticesView(false);
    setActiveTopTab('classes');
    void folderNav.selectSubject(subj);
  };

  const triggerPlayVideo = (vid: BatchVideoItem, isDpp = false) => {
    if (!folderNav.selectedSubject || !folderNav.selectedTopic) return;
    const urlType = (vid.urlType || '').toLowerCase();
    const isYt = urlType === 'youtube';
    const rawUrl = vid.videoDetails?.embedCode || vid.videoDetails?.videoUrl || vid.url || '';
    const title = vid.topic || vid.videoDetails?.name || 'Lecture Video';
    const img = vid.videoDetails?.image || '';

    onPlayLecture({
      batchId: batch.batch_id,
      batchName: batch.name,
      subjectId: getSubjectSlugOrId(folderNav.selectedSubject),
      subjectName: folderNav.selectedSubject.subject,
      topicId: folderNav.selectedTopic._id,
      topicName: folderNav.selectedTopic.name,
      videoId: vid._id,
      findKey: vid.videoDetails?.findKey,
      videoDetailsId: vid.videoDetails?.id || vid.videoDetails?._id,
      typeId: vid.typeId,
      title,
      videoImg: img,
      videoType: isYt ? 'youtube' : 'new',
      playType: isDpp ? 'solutions' : 'Lecture',
      rawVideoUrl: rawUrl,
      durationText: vid.videoDetails?.duration,
    });
  };

  const handlePdfDownload = async (itemKey: string, rawUrl: string, fileName: string) => {
    setPdfDownloadError(null);
    setDownloadingPdfKey(itemKey);
    try {
      await downloadPdfFile(rawUrl, fileName);
      setDownloadedPdfKey(itemKey);
      window.setTimeout(() => setDownloadedPdfKey((prev) => (prev === itemKey ? null : prev)), 2500);
    } catch {
      try {
        window.location.assign(buildPdfProxyUrl(rawUrl, fileName, true));
      } catch {
        setPdfDownloadError('Could not download this PDF right now. Try "View PDF".');
      }
    } finally {
      setDownloadingPdfKey(null);
    }
  };

  const handlePlayScheduledClass = (cls: ScheduledClassItem) => {
    if (cls.liveStatus === 'UPCOMING') {
      setScheduleNoticeMsg(
        `${cls.topic} (${cls.subjectName || 'Class'}) starts at ${formatTimeRangeIst(cls.startTime, cls.endTime)} IST.`
      );
      return;
    }
    setScheduleNoticeMsg(null);
    const urlType = (cls.urlType || '').toLowerCase();
    const isYt = urlType === 'youtube';
    const rawUrl = cls.videoDetails?.embedCode || cls.videoDetails?.videoUrl || cls.url || '';
    const subjSlug = cls.subjectSlug || cls.batchSubjectId || 'subject';
    const topicId = cls.topicId || cls.tags?.[0]?._id || cls._id;
    onPlayLecture({
      batchId: batch.batch_id,
      batchName: batch.name,
      subjectId: subjSlug,
      subjectName: cls.subjectName || 'Class',
      topicId,
      topicName: cls.topicName || cls.tags?.[0]?.name || 'Scheduled Class',
      videoId: cls._id,
      findKey: cls.videoDetails?.findKey,
      videoDetailsId: cls.videoDetails?.id || cls.videoDetails?._id,
      typeId: cls.typeId,
      title: cls.topic || cls.videoDetails?.name || 'Scheduled Lecture',
      videoImg: cls.videoDetails?.image || '',
      videoType: isYt ? 'youtube' : 'new',
      playType: cls.isDPPVideos ? 'solutions' : 'Lecture',
      rawVideoUrl: rawUrl,
      durationText: cls.videoDetails?.duration,
    });
  };

  const atRootLevel = !folderNav.selectedSubject && !showNoticesView;
  const contentTabLabel =
    folderNav.contentTab === 'videos'
      ? 'Lectures'
      : folderNav.contentTab === 'notes'
        ? 'Class Notes PDF'
        : folderNav.contentTab === 'DppNotes'
          ? 'DPP PDFs'
          : 'DPP Videos';

  return (
    <div className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* 1. PW-Style Compact Top Header Bar */}
      <div className="shrink-0 border-b border-[var(--card-border)] bg-[var(--card-bg)]">
        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleBackNavigation}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              title="Back"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <h2 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] truncate">
              {folderNav.selectedTopic
                ? folderNav.selectedTopic.name
                : folderNav.selectedSubject
                  ? folderNav.selectedSubject.subject
                  : showNoticesView
                    ? 'Notices & Announcements'
                    : batch.name}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-extrabold text-[var(--text-primary)] tabular-nums">
              <Gem className="h-3.5 w-3.5 text-indigo-400" />
              <span className="font-mono">
                {batchMetrics.xp > 0 ? batchMetrics.xp : overallMetrics.xp} XP
              </span>
            </div>

            <button
              type="button"
              onClick={handleShare}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-emerald-400 transition"
              title="Share Batch Link"
            >
              <Share2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(batch.batch_id)}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                isFavorite
                  ? 'bg-pink-500/15 text-pink-500'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-pink-400'
              }`}
              title={isFavorite ? 'Remove Favorite' : 'Add to Favorites'}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                folderNav.resetToSubjects();
                setShowNoticesView((prev) => !prev);
              }}
              className={`relative flex h-9 w-9 items-center justify-center rounded-full transition ${
                showNoticesView
                  ? 'bg-[var(--primary-color)]/15 text-[var(--primary-color)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title={`Notices (${announcements.length})`}
            >
              <Bell className="h-4 w-4" />
              {announcements.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--primary-color)] px-1 font-mono text-[10px] font-extrabold text-white">
                  {announcements.length > 9 ? '9+' : announcements.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-400 transition"
              title="Close Batch"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 2. PW-Style Horizontal Underline Tab Strip or Hierarchical Folder Breadcrumb */}
        {atRootLevel ? (
          <div className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar px-4 sm:px-6 border-t border-[var(--card-border)]/50">
            {(
              [
                { id: 'description', label: 'Description' },
                { id: 'classes', label: 'All Classes' },
                { id: 'infinity', label: 'Infinity Learning', crown: true },
                { id: 'tests', label: 'Tests' },
                { id: 'schedule', label: 'Schedule' },
              ] as Array<{ id: BatchTopTab; label: string; crown?: boolean }>
            ).map((tab) => {
              const active = activeTopTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTopTab(tab.id);
                    if (tab.id === 'infinity') setInfinitySubView('menu');
                  }}
                  className={`relative flex shrink-0 items-center gap-1.5 py-3 text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                    active
                      ? 'text-[var(--primary-color)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.crown && <Crown className="h-4 w-4 text-amber-400 fill-amber-400/80" />}
                  <span>{tab.label}</span>
                  {tab.id === 'schedule' && todayClasses.length > 0 && (
                    <span className="font-mono text-[11px] font-extrabold text-emerald-400 tabular-nums">
                      ({todayClasses.length})
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-[3px] rounded-t-full bg-[var(--primary-color)]" />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          /* Hierarchical Breadcrumb: All Classes > Subject > Chapter > Content Type */
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-4 sm:px-6 py-2.5 border-t border-[var(--card-border)]/50 text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => {
                folderNav.resetToSubjects();
                setShowNoticesView(false);
                setActiveTopTab('classes');
              }}
              className="font-bold whitespace-nowrap shrink-0 text-[var(--text-secondary)] hover:text-[var(--primary-color)] transition"
            >
              All Classes
            </button>

            {showNoticesView && (
              <>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <span className="font-bold text-[var(--primary-color)] whitespace-nowrap">
                  Notices
                </span>
              </>
            )}

            {folderNav.selectedSubject && (
              <>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <button
                  type="button"
                  onClick={folderNav.resetToChapters}
                  className={`font-bold whitespace-nowrap shrink-0 transition ${
                    !folderNav.selectedTopic
                      ? 'text-[var(--primary-color)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {folderNav.selectedSubject.subject}
                </button>
              </>
            )}

            {folderNav.selectedTopic && (
              <>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <span className="font-bold text-[var(--text-primary)] truncate max-w-[180px] sm:max-w-[280px] shrink-0">
                  {folderNav.selectedTopic.name}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <span className="font-bold text-[var(--primary-color)] whitespace-nowrap shrink-0">
                  {contentTabLabel}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {copied && (
        <div className="fixed top-16 right-4 z-50 flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4" />
          <span>Batch link copied!</span>
        </div>
      )}

      {/* 3. Main Scrollable Workspace */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-5">
        <div
          className={`mx-auto space-y-5 transition-[max-width] ${
            folderNav.selectedSubject ? 'max-w-6xl' : 'max-w-4xl'
          }`}
        >
          {loadingDetails ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-sm text-[var(--text-secondary)]">
              <Loader2 className="h-10 w-10 animate-spin text-[var(--primary-color)]" />
              <span>Loading batch subjects &amp; syllabus...</span>
            </div>
          ) : detailsError && subjects.length === 0 && mahapackBatches.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center">
              <AlertCircle className="h-8 w-8 text-red-600 dark:text-red-400 mb-2" />
              <p className="text-xs sm:text-sm text-red-700 dark:text-red-300 max-w-md">{detailsError}</p>
            </div>
          ) : showNoticesView ? (
            /* NOTICES & ANNOUNCEMENTS SCREEN */
            <div className="space-y-3.5">
              {announcements.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-12 text-center text-sm text-[var(--text-secondary)]">
                  No announcements posted for this batch yet.
                </div>
              ) : (
                announcements.map((ann, idx) => (
                  <div
                    key={`${ann._id || 'ann'}-${idx}`}
                    className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 space-y-2 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--primary-color)]">
                        <Bell className="h-3.5 w-3.5" />
                        Batch Notice
                      </span>
                      {ann.createdAt && (
                        <span className="tabular-nums">
                          {new Date(ann.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                      {ann.announcement || ann.title || 'Notice update'}
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : folderNav.selectedSubject || activeTopTab === 'classes' ? (
            /* HIERARCHICAL COURSE FOLDERS: Subject > Chapter > Lectures */
            <BatchCourseFolderExplorer
              batch={batch}
              subjects={subjects}
              announcements={announcements}
              todayClasses={todayClasses}
              loadingToday={loadingToday}
              mahapackBatches={mahapackBatches}
              adventureState={adventureState}
              selectedSubject={folderNav.selectedSubject}
              selectedTopic={folderNav.selectedTopic}
              contentTab={folderNav.contentTab}
              loadingTopics={folderNav.loadingTopics}
              topics={folderNav.topics}
              hasMoreTopics={folderNav.hasMoreTopics}
              topicsError={folderNav.topicsError}
              treeTopicsBySubject={folderNav.treeTopicsBySubject}
              treeLoadingSubjects={folderNav.treeLoadingSubjects}
              loadingContents={folderNav.loadingContents}
              loadingMoreContents={folderNav.loadingMoreContents}
              videos={folderNav.videos}
              notes={folderNav.notes}
              dppNotes={folderNav.dppNotes}
              dppVideos={folderNav.dppVideos}
              hasMoreByTab={folderNav.hasMoreByTab}
              contentsError={folderNav.contentsError}
              onSelectSubject={folderNav.selectSubject}
              onLoadSubjectTree={folderNav.loadSubjectTopicsForTree}
              onLoadMoreTopics={folderNav.loadMoreTopics}
              onSelectTopic={folderNav.selectTopic}
              onSwitchContentTab={folderNav.switchContentTab}
              onLoadMoreContents={folderNav.loadMoreContents}
              onRetryContents={folderNav.retryCurrentTab}
              onResetToChapters={folderNav.resetToChapters}
              onOpenNotices={() => setShowNoticesView(true)}
              onOpenScheduleTab={() => setActiveTopTab('schedule')}
              onPlayLecture={triggerPlayVideo}
              onPlayScheduledClass={handlePlayScheduledClass}
              onToggleLectureComplete={onToggleLectureComplete}
              onSelectSubBatch={onSelectSubBatch}
              downloadingPdfKey={downloadingPdfKey}
              downloadedPdfKey={downloadedPdfKey}
              pdfDownloadError={pdfDownloadError}
              onDownloadPdf={(itemKey, rawUrl, fileName) =>
                void handlePdfDownload(itemKey, rawUrl, fileName)
              }
            />
          ) : activeTopTab === 'description' ? (
            /* TAB 1: DESCRIPTION */
            <BatchDescriptionTab
              selectedPlan={selectedPlan}
              onSelectPlan={setSelectedPlan}
              planIncludesOpen={planIncludesOpen}
              onTogglePlanIncludes={() => setPlanIncludesOpen((prev) => !prev)}
              onOpenCompareModal={() => setShowCompareModal(true)}
              regularIncludes={regularIncludes}
              infinityIncludes={infinityIncludes}
              startDateLabel={startDateLabel}
              endDateLabel={endDateLabel}
              validityLabel={validityLabel}
              subjects={subjects}
              teachersList={teachersList}
              cleanBatchDescription={cleanBatchDescription}
              onOpenSubject={handleOpenSubjectFolder}
            />
          ) : activeTopTab === 'infinity' ? (
            /* TAB 3: INFINITY LEARNING */
            <BatchInfinityTab
              batch={batch}
              khazanaProgramId={khazanaProgramId}
              adventureState={adventureState}
              infinitySubView={infinitySubView}
              onChangeSubView={setInfinitySubView}
              mahapackBatches={mahapackBatches}
              studyMaterialsCards={studyMaterialsCards}
              onOpenTestsTab={() => setActiveTopTab('tests')}
              onOpenSubject={handleOpenSubjectFolder}
              onSelectSubBatch={onSelectSubBatch}
              onToggleLectureComplete={onToggleLectureComplete}
              onPlayLecture={onPlayLecture}
            />
          ) : activeTopTab === 'tests' ? (
            /* TAB 4: TESTS */
            <BatchTestsPanel
              batch={batch}
              subjects={subjects}
              onActivityUpdate={onAdventureUpdate}
            />
          ) : (
            /* TAB 5: WEEKLY SCHEDULE */
            <BatchScheduleTab
              todayStr={todayStr}
              selectedScheduleDate={selectedScheduleDate}
              onSelectDate={setSelectedScheduleDate}
              todayClasses={todayClasses}
              weeklyClasses={weeklyClasses}
              weeklyRoutine={weeklyRoutine}
              loadingWeekly={loadingWeekly}
              weeklyError={weeklyError}
              scheduleSubjectFilter={scheduleSubjectFilter}
              onChangeSubjectFilter={setScheduleSubjectFilter}
              scheduleNoticeMsg={scheduleNoticeMsg}
              onClearNoticeMsg={() => setScheduleNoticeMsg(null)}
              subjects={subjects}
              onPlayScheduledClass={handlePlayScheduledClass}
              onDownloadPdf={(itemKey, rawUrl, fileName) =>
                void handlePdfDownload(itemKey, rawUrl, fileName)
              }
              onOpenSubjectFromRoutine={handleOpenSubjectFolder}
            />
          )}
        </div>
      </div>

      {/* 4. Sticky Bottom Action Bar */}
      <div className="shrink-0 border-t border-[var(--card-border)] bg-[var(--card-bg)]/95 px-4 sm:px-6 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-baseline gap-2">
              <span className="font-['Sora'] text-lg sm:text-xl font-extrabold text-[var(--primary-color)]">
                FREE
              </span>
              {originalFee > 0 && (
                <span className="text-xs sm:text-sm text-[var(--text-secondary)] line-through tabular-nums">
                  ₹{originalFee}
                </span>
              )}
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-400">
              <Tag className="h-3 w-3" />
              <span>100% FREE ACCESS</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!isEnrolled) {
                onToggleEnroll(batch.batch_id);
                setActiveTopTab('classes');
                folderNav.resetToSubjects();
                setShowNoticesView(false);
              } else if (!atRootLevel || activeTopTab !== 'classes') {
                folderNav.resetToSubjects();
                setShowNoticesView(false);
                setActiveTopTab('classes');
              } else {
                onToggleEnroll(batch.batch_id);
              }
            }}
            className="flex items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-7 sm:px-10 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wide text-white shadow-lg hover:opacity-95 active:scale-[0.99] transition whitespace-nowrap shrink-0"
          >
            {!isEnrolled ? (
              <>
                <Plus className="h-4 w-4" />
                <span>Enroll Now</span>
              </>
            ) : !atRootLevel || activeTopTab !== 'classes' ? (
              <span>Open Classes</span>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>Enrolled</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compare Plan Modal */}
      {showCompareModal && (
        <div
          onClick={() => setShowCompareModal(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                Compare Plans — {batch.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3.5 space-y-2">
                <div className="font-['Sora'] text-sm font-extrabold text-sky-400">Regular</div>
                <ul className="space-y-1.5 text-[var(--text-primary)]">
                  <li>✓ All Subject Lectures</li>
                  <li>✓ Class Notes &amp; DPP PDFs</li>
                  <li>✓ Weekly Timetable</li>
                  <li>✓ Offline MP4/M4A Download</li>
                </ul>
              </div>
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2">
                <div className="font-['Sora'] text-sm font-extrabold text-emerald-400 flex items-center gap-1">
                  <Crown className="h-3.5 w-3.5 text-amber-400" />
                  <span>Infinity Pro</span>
                </div>
                <ul className="space-y-1.5 text-[var(--text-primary)]">
                  <li>✓ Everything in Regular</li>
                  <li>✓ Khazana Recorded Library</li>
                  <li>✓ Test Pass &amp; CBT Quizzes</li>
                  <li>✓ Study Cloud AI Tutor</li>
                </ul>
              </div>
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs font-semibold text-emerald-400 text-center">
              StudyCloud par dono Regular aur Infinity Learning features 100% Free unlocked hain!
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
