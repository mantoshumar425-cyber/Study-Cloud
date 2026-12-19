import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Gem,
  Heart,
  KeyRound,
  Loader2,
  Plus,
  Share2,
  Tag,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AdventureState,
  BatchFaqItem,
  BatchItem,
  BatchSubject,
  BatchVideoItem,
  ScheduledClassItem,
  WeeklyRoutineSlot,
} from '../types';
import {
  buildPdfProxyUrl,
  clearBatchDetailsCache,
  downloadPdfFile,
  fetchBatchDetails,
  fetchTodaySchedule,
  fetchWeeklySchedule,
  openPdfViewer,
  prefetchVideoStream,
  resolveAttachmentUrl,
} from '../services/batchService';
import { getAdventureMetrics } from '../services/adventureService';
import { BatchTestsPanel } from './BatchTestsPanel';
import {
  BatchTopTab,
  extractNoticeAttachments,
  formatDisplayDate,
  formatTimeRangeIst,
  getIstTodayStr,
  getSubjectSlugOrId,
  getWeekBoundsMonToSun,
  InfinitySubView,
  splitTextWithUrls,
  stripHtmlTags,
} from './batch/batchHelpers';
import { useBatchFolderNavigation } from './batch/useBatchFolderNavigation';
import { BatchCourseFolderExplorer } from './batch/BatchCourseFolderExplorer';
import { BatchDescriptionTab } from './batch/BatchDescriptionTab';
import { BatchInfinityTab, StudyMaterialCardItem } from './batch/BatchInfinityTab';
import { BatchScheduleTab } from './batch/BatchScheduleTab';
import { InfinityAdGateModal } from './InfinityAdGateModal';
import { PwLoginModal } from './PwLoginModal';
import {
  fetchInfinityAdStatus,
  getLocalInfinityUnlock,
} from '../services/infinityAdService';
import { useAuth } from '../contexts/AuthContext';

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
  const { getIdToken } = useAuth();
  const [activeTopTab, setActiveTopTab] = useState<BatchTopTab>('classes');
  const [showNoticesView, setShowNoticesView] = useState(false);

  // Description Tab State
  const [selectedPlan, setSelectedPlan] = useState<'regular' | 'infinity'>('regular');
  const [planIncludesOpen, setPlanIncludesOpen] = useState(true);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Infinity Tab Sub-View & Rewarded Ad Unlock State
  const [infinitySubView, setInfinitySubView] = useState<InfinitySubView>('menu');
  const [infinityUnlock, setInfinityUnlock] = useState(() => getLocalInfinityUnlock());
  const [showInfinityAdGate, setShowInfinityAdGate] = useState(false);
  const [infinityAdFeature, setInfinityAdFeature] = useState('Infinity Pro');

  // Batch Metadata & Subjects
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [batchDetails, setBatchDetails] = useState<any>(null);
  const [subjects, setSubjects] = useState<BatchSubject[]>([]);
  const [mahapackBatches, setMahapackBatches] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [announcementsNeedsLogin, setAnnouncementsNeedsLogin] = useState(false);
  const [batchFaqs, setBatchFaqs] = useState<BatchFaqItem[]>([]);
  const [showPwLoginModal, setShowPwLoginModal] = useState(false);

  // Today's Classes & Weekly Schedule State
  const todayStr = getIstTodayStr();
  const [todayClasses, setTodayClasses] = useState<ScheduledClassItem[]>([]);
  const [loadingToday, setLoadingToday] = useState(false);
  const [todayNeedsPwLogin, setTodayNeedsPwLogin] = useState(false);
  const [selectedScheduleDate, setSelectedScheduleDate] = useState<string>(todayStr);
  const [weeklyClasses, setWeeklyClasses] = useState<ScheduledClassItem[]>([]);
  const [weeklyRoutine, setWeeklyRoutine] = useState<WeeklyRoutineSlot[]>([]);
  const [loadingWeekly, setLoadingWeekly] = useState(false);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const [scheduleSubjectFilter, setScheduleSubjectFilter] = useState<string>('all');
  const [scheduleNoticeMsg, setScheduleNoticeMsg] = useState<string | null>(null);
  const [reminderClassIds, setReminderClassIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('studycloud_class_reminders_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  // PDF Download Status & Notice Image Lightbox
  const [downloadingPdfKey, setDownloadingPdfKey] = useState<string | null>(null);
  const [downloadedPdfKey, setDownloadedPdfKey] = useState<string | null>(null);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);
  const [noticeLightbox, setNoticeLightbox] = useState<{ url: string; name: string } | null>(null);
  const [brokenNoticeImgs, setBrokenNoticeImgs] = useState<Record<string, boolean>>({});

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
        if (noticeLightbox) {
          setNoticeLightbox(null);
        } else if (showCompareModal) {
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
  }, [batch, onClose, showCompareModal, noticeLightbox]);

  // Sync Infinity Pro unlock state with server/ad gate setting
  useEffect(() => {
    if (!batch) return;
    setInfinityUnlock(getLocalInfinityUnlock());
    let cancelled = false;
    (async () => {
      try {
        const token = await getIdToken().catch(() => undefined);
        const status = await fetchInfinityAdStatus(token || undefined);
        if (!cancelled) {
          setInfinityUnlock({ unlocked: status.unlocked, expiresAt: status.expiresAt });
        }
      } catch {
        // fallback to local check
      }
    })();

    const onUnlockedEvt = (e: Event) => {
      const exp = Number((e as CustomEvent)?.detail?.expiresAt || 0);
      if (exp > Date.now()) {
        setInfinityUnlock({ unlocked: true, expiresAt: exp });
      }
    };
    window.addEventListener('studycloud-infinity-unlocked', onUnlockedEvt);
    return () => {
      cancelled = true;
      window.removeEventListener('studycloud-infinity-unlocked', onUnlockedEvt);
    };
  }, [batch, getIdToken]);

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
    setAnnouncementsNeedsLogin(false);
    setBatchFaqs([]);
    setTodayNeedsPwLogin(false);

    setLoadingDetails(true);
    setDetailsError(null);
    fetchBatchDetails(batch.batch_id)
      .then((res) => {
        setBatchDetails(res.batch || null);
        setSubjects(res.subjects || []);
        setMahapackBatches(res.mahapackBatches || []);
        setAnnouncements(res.announcements || []);
        setAnnouncementsNeedsLogin(Boolean(res.announcementsNeedsLogin));
        setBatchFaqs(Array.isArray(res.faqs) ? res.faqs : []);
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
        setTodayNeedsPwLogin(Boolean(res.needsPwLogin));
      })
      .catch(() => {
        setTodayClasses([]);
        setTodayNeedsPwLogin(false);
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

  const handleToggleScheduledReminder = async (cls: ScheduledClassItem) => {
    const nextVal = !reminderClassIds[cls._id];
    const nextMap = { ...reminderClassIds, [cls._id]: nextVal };
    setReminderClassIds(nextMap);
    try {
      localStorage.setItem('studycloud_class_reminders_v1', JSON.stringify(nextMap));
    } catch {
      // ignore storage failure
    }
    if (nextVal && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => 'default');
      }
      if (Notification.permission === 'granted') {
        new Notification('Study Cloud Class Reminder', {
          body: `${cls.topic} (${cls.subjectName || 'Class'}) at ${formatTimeRangeIst(cls.startTime, cls.endTime)} IST`,
        });
      }
    }
    setScheduleNoticeMsg(
      nextVal
        ? `Reminder set for ${cls.topic} (${formatTimeRangeIst(cls.startTime, cls.endTime)} IST).`
        : `Reminder removed for ${cls.topic}.`
    );
  };

  const handlePlayScheduledClass = (cls: ScheduledClassItem) => {
    if (cls.liveStatus === 'UPCOMING') {
      void handleToggleScheduledReminder(cls);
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

  const handlePrefetchScheduledClass = (cls: ScheduledClassItem) => {
    if (cls.liveStatus === 'UPCOMING') return;
    if ((cls.urlType || '').toLowerCase() === 'youtube') return;
    const rawUrl = cls.videoDetails?.embedCode || cls.videoDetails?.videoUrl || cls.url || '';
    const subjSlug = cls.subjectSlug || cls.batchSubjectId || 'subject';
    const topicId = cls.topicId || cls.tags?.[0]?._id || cls._id;
    prefetchVideoStream({
      batchId: batch.batch_id,
      subjectId: subjSlug,
      topicId,
      videoId: cls._id,
      findKey: cls.videoDetails?.findKey,
      videoDetailsId: cls.videoDetails?.id || cls.videoDetails?._id,
      typeId: cls.typeId,
      videoName: cls.topic || cls.videoDetails?.name || 'Scheduled Lecture',
      videoImg: cls.videoDetails?.image || '',
      videoType: 'new',
      playType: cls.isDPPVideos ? 'solutions' : 'Lecture',
      videoUrl: rawUrl,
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
      {/* 1. Crisp Batch Workspace Header + Tab Strip */}
      <div className="shrink-0 bg-[var(--card-bg)] border-b border-[var(--card-border)]">
        <div className="flex h-14 sm:h-16 items-center justify-between gap-2 px-3 sm:px-6 border-b border-[var(--card-border)]/70 bg-[var(--card-bg)] text-[var(--text-primary)]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleBackNavigation}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition"
              title="Back"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1">
              <h2 className="font-display text-sm sm:text-base font-bold truncate text-[var(--text-primary)]">
                {folderNav.selectedTopic
                  ? folderNav.selectedTopic.name
                  : folderNav.selectedSubject
                    ? folderNav.selectedSubject.subject
                    : showNoticesView
                      ? 'Notices & Announcements'
                      : batch.name}
              </h2>
              {atRootLevel && (batch.exam || batch.class) && (
                <p className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                  {[batch.exam, batch.class ? `Class ${batch.class}` : '', batch.language]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleEnroll(batch.batch_id)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                isEnrolled
                  ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25'
                  : 'bg-[var(--primary-color)] text-white hover:opacity-92 shadow-sm'
              }`}
              title={isEnrolled ? 'Enrolled in this batch (tap to unenroll)' : 'Enroll in this batch'}
            >
              {isEnrolled ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Enrolled</span>
                </>
              ) : (
                <span>Enroll Now</span>
              )}
            </button>

            <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-bold tabular-nums text-[var(--text-primary)]">
              <Gem className="h-3.5 w-3.5 text-[var(--primary-color)]" />
              <span className="font-mono">
                {batchMetrics.xp > 0 ? batchMetrics.xp : overallMetrics.xp} XP
              </span>
            </div>

            <button
              type="button"
              onClick={handleShare}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-emerald-500 transition"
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
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-pink-500'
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
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--primary-color)] px-1 font-mono text-[10px] font-bold text-white">
                  {announcements.length > 9 ? '9+' : announcements.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500 transition"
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
            /* NOTICES & ANNOUNCEMENTS SCREEN (with inline Images, Links & PDFs) */
            <div className="space-y-4">
              {announcements.length === 0 ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-6 sm:p-8 text-center space-y-3">
                    <Bell className="mx-auto h-7 w-7 text-[var(--primary-color)]" />
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {announcementsNeedsLogin
                        ? 'Connect your Physics Wallah OTP session to sync live batch announcements.'
                        : 'No announcements posted for this batch yet.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {announcementsNeedsLogin && (
                        <button
                          type="button"
                          onClick={() => setShowPwLoginModal(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90 transition"
                        >
                          <KeyRound className="h-4 w-4" />
                          <span>Connect PW OTP</span>
                        </button>
                      )}
                      {(() => {
                        const noticesSubject = subjects.find((s) =>
                          /^notices?\b/i.test(String(s.subject || '').trim())
                        );
                        if (!noticesSubject) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => handleOpenSubjectFolder(noticesSubject)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
                          >
                            <span>Open Notices Subject Folder</span>
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        );
                      })()}
                    </div>
                  </div>

                  {batchFaqs.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="font-['Sora'] text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                        Official Batch Information &amp; FAQs ({batchFaqs.length})
                      </h3>
                      {batchFaqs.map((faq, fIdx) => {
                        const cleanAnswer = stripHtmlTags(faq.description);
                        return (
                          <div
                            key={`${faq._id || 'faq'}-${fIdx}`}
                            className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-1.5"
                          >
                            <h4 className="font-['Sora'] text-sm font-bold text-[var(--text-primary)]">
                              {faq.title}
                            </h4>
                            {cleanAnswer && (
                              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                                {cleanAnswer}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                announcements.map((ann, idx) => {
                  const attachments = extractNoticeAttachments(ann);
                  const imageAttachments = attachments.filter((a) => a.isImage);
                  const docAttachments = attachments.filter((a) => !a.isImage);
                  const bodyText = String(ann?.announcement || ann?.title || 'Notice update').trim();
                  const headingText =
                    ann?.heading && ann.heading !== bodyText
                      ? String(ann.heading).trim()
                      : ann?.title && ann.title !== bodyText
                        ? String(ann.title).trim()
                        : '';
                  const noticeType = String(ann?.type || 'Batch Notice').trim();

                  return (
                    <article
                      key={`${ann._id || 'ann'}-${idx}`}
                      className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 space-y-3 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--primary-color)]">
                          <Bell className="h-3.5 w-3.5" />
                          <span>{noticeType}</span>
                        </span>
                        {ann.createdAt && (
                          <span className="font-mono tabular-nums">
                            {new Date(ann.createdAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>

                      {headingText && (
                        <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                          {headingText}
                        </h3>
                      )}

                      <p className="text-xs sm:text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed break-words">
                        {splitTextWithUrls(bodyText).map((part, pIdx) =>
                          part.type === 'url' ? (
                            <a
                              key={pIdx}
                              href={part.value}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-[var(--primary-color)] underline underline-offset-2 hover:opacity-80"
                            >
                              {part.value}
                              <ExternalLink className="inline h-3 w-3 shrink-0" />
                            </a>
                          ) : (
                            <React.Fragment key={pIdx}>{part.value}</React.Fragment>
                          )
                        )}
                      </p>

                      {/* Inline Image Attachments */}
                      {imageAttachments.length > 0 && (
                        <div
                          className={`grid gap-3 pt-1 ${
                            imageAttachments.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                          }`}
                        >
                          {imageAttachments.map((imgAtt, aIdx) => {
                            const imgKey = `${ann._id || idx}-img-${aIdx}`;
                            if (brokenNoticeImgs[imgKey]) {
                              return (
                                <a
                                  key={imgKey}
                                  href={imgAtt.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-xs font-bold text-[var(--primary-color)]"
                                >
                                  <span className="truncate">{imgAtt.name}</span>
                                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                </a>
                              );
                            }
                            return (
                              <button
                                key={imgKey}
                                type="button"
                                onClick={() => setNoticeLightbox({ url: imgAtt.url, name: imgAtt.name })}
                                className="group relative overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-left transition hover:border-[var(--primary-color)]"
                              >
                                <img
                                  src={imgAtt.url}
                                  alt={imgAtt.name || 'Notice attachment'}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenNoticeImgs((prev) => ({ ...prev, [imgKey]: true }))
                                  }
                                  className="max-h-[420px] w-full object-contain bg-black/5 dark:bg-black/25 transition-transform duration-300 group-hover:scale-[1.01]"
                                />
                                <span className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-xl bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                                  <ZoomIn className="h-3.5 w-3.5" />
                                  <span>Zoom</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* PDF / Document Attachments */}
                      {docAttachments.length > 0 && (
                        <div className="space-y-2 border-t border-[var(--card-border)] pt-3">
                          {docAttachments.map((docAtt, dIdx) => {
                            const dlKey = `notice-${ann._id || idx}-${dIdx}`;
                            const isBusy = downloadingPdfKey === dlKey;
                            const isDone = downloadedPdfKey === dlKey;
                            return (
                              <div
                                key={dlKey}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText className="h-4 w-4 shrink-0 text-pink-400" />
                                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                    {docAtt.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openPdfViewer(docAtt.url, docAtt.name)}
                                    className="flex items-center gap-1 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
                                  >
                                    <Eye className="h-3.5 w-3.5 text-indigo-400" />
                                    <span>View PDF</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handlePdfDownload(dlKey, docAtt.url, docAtt.name)}
                                    className="flex items-center gap-1 rounded-lg bg-[var(--primary-color)] px-2.5 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60 transition"
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Download className="h-3.5 w-3.5" />
                                    )}
                                    <span>{isDone ? 'Saved' : 'Download'}</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })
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
              todayNeedsPwLogin={todayNeedsPwLogin}
              announcementsNeedsLogin={announcementsNeedsLogin}
              mahapackBatches={mahapackBatches}
              adventureState={adventureState}
              selectedSubject={folderNav.selectedSubject}
              selectedTopic={folderNav.selectedTopic}
              contentTab={folderNav.contentTab}
              loadingTopics={folderNav.loadingTopics}
              topics={folderNav.topics}
              hasMoreTopics={folderNav.hasMoreTopics}
              topicsError={folderNav.topicsError}
              topicsNeedsPwLogin={folderNav.topicsNeedsPwLogin}
              treeTopicsBySubject={folderNav.treeTopicsBySubject}
              treeLoadingSubjects={folderNav.treeLoadingSubjects}
              loadingContents={folderNav.loadingContents}
              loadingMoreContents={folderNav.loadingMoreContents}
              videos={folderNav.videos}
              notes={folderNav.notes}
              dppNotes={folderNav.dppNotes}
              dppVideos={folderNav.dppVideos}
              dppQuizzes={folderNav.dppQuizzes}
              hasMoreByTab={folderNav.hasMoreByTab}
              contentsError={folderNav.contentsError}
              contentsNeedsPwLogin={folderNav.contentsNeedsPwLogin}
              onActivityUpdate={onAdventureUpdate}
              onOpenPwLogin={() => setShowPwLoginModal(true)}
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
              reminderClassIds={reminderClassIds}
              onToggleReminder={(cls) => void handleToggleScheduledReminder(cls)}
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
              infinityUnlocked={infinityUnlock.unlocked}
              infinityExpiresAt={infinityUnlock.expiresAt}
              onRequestUnlock={(label) => {
                setInfinityAdFeature(label || 'Infinity Pro');
                setShowInfinityAdGate(true);
              }}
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
              reminderClassIds={reminderClassIds}
              onToggleReminder={(cls) => void handleToggleScheduledReminder(cls)}
              onPlayScheduledClass={handlePlayScheduledClass}
              onPrefetchScheduledClass={handlePrefetchScheduledClass}
              onDownloadPdf={(itemKey, rawUrl, fileName) =>
                void handlePdfDownload(itemKey, rawUrl, fileName)
              }
              onOpenSubjectFromRoutine={handleOpenSubjectFolder}
            />
          )}
        </div>
      </div>

      {/* 4. Sticky Bottom Action Bar (hidden once enrolled so FREE ₹price bar disappears) */}
      {!isEnrolled && (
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
                onToggleEnroll(batch.batch_id);
                setActiveTopTab('classes');
                folderNav.resetToSubjects();
                setShowNoticesView(false);
              }}
              className="flex items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-7 sm:px-10 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wide text-white shadow-lg hover:opacity-95 active:scale-[0.99] transition whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Enroll Now</span>
            </button>
          </div>
        </div>
      )}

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

            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs font-semibold text-amber-500 text-center">
              Regular batches 100% Free hain — aur Infinity Pro (Khazana, Complimentary Batches &amp; Test Pass) 1 short ad dekh kar 24 hours ke liye Free unlock hota hai!
            </div>
          </div>
        </div>
      )}
      {/* Notice Image Lightbox Modal */}
      {noticeLightbox && (
        <div
          onClick={() => setNoticeLightbox(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-3 sm:p-6 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
              <span className="text-xs sm:text-sm font-bold truncate">{noticeLightbox.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={noticeLightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open</span>
                </a>
                <button
                  type="button"
                  onClick={() => setNoticeLightbox(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 transition"
                  aria-label="Close image preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-3 flex items-center justify-center">
              <img
                src={noticeLightbox.url}
                alt={noticeLightbox.name}
                referrerPolicy="no-referrer"
                className="max-h-[80dvh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Infinity Pro Rewarded Ad Gate Modal */}
      <InfinityAdGateModal
        open={showInfinityAdGate}
        featureLabel={infinityAdFeature}
        onClose={() => setShowInfinityAdGate(false)}
        onUnlocked={(expiresAt) => {
          setInfinityUnlock({ unlocked: true, expiresAt });
          setShowInfinityAdGate(false);
        }}
      />

      {/* Physics Wallah OTP Login Modal */}
      {showPwLoginModal && (
        <PwLoginModal
          onClose={() => setShowPwLoginModal(false)}
          onSuccess={() => {
            clearBatchDetailsCache(batch.batch_id);
            setShowPwLoginModal(false);
            setLoadingDetails(true);
            fetchBatchDetails(batch.batch_id)
              .then((res) => {
                setBatchDetails(res.batch || null);
                setSubjects(res.subjects || []);
                setMahapackBatches(res.mahapackBatches || []);
                setAnnouncements(res.announcements || []);
                setAnnouncementsNeedsLogin(Boolean(res.announcementsNeedsLogin));
                setBatchFaqs(Array.isArray(res.faqs) ? res.faqs : []);
              })
              .catch(() => {})
              .finally(() => setLoadingDetails(false));

            setLoadingToday(true);
            fetchTodaySchedule(batch.batch_id)
              .then((res) => {
                setTodayClasses(res.classes || []);
                setTodayNeedsPwLogin(Boolean(res.needsPwLogin));
              })
              .catch(() => {
                setTodayClasses([]);
              })
              .finally(() => setLoadingToday(false));

            folderNav.refreshAfterAuth(
              folderNav.selectedSubject,
              folderNav.selectedTopic,
              folderNav.contentTab
            );
          }}
        />
      )}
    </div>
  );
};
