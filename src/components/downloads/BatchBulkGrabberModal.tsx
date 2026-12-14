import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronRight,
  Download,
  FileText,
  Film,
  FolderOpen,
  Layers,
  Loader2,
  Lock,
  Search,
  Square,
  X,
} from 'lucide-react';
import {
  fetchAllBatches,
  fetchBatchDetails,
  fetchSubjectTopics,
  fetchTopicContents,
  resolveAttachmentUrl,
} from '../../services/batchService';
import {
  enqueueBulkDownloads,
  LectureDownloadTarget,
} from '../../services/lectureDownloadManager';
import {
  instituteFetch,
  isInstituteUnlocked,
  subscribeInstituteLock,
} from '../../services/instituteLockService';
import { INSTITUTE_PORTALS } from '../../data/institutePortals';
import { BatchItem, BatchNoteItem, BatchSubject, BatchTopic, BatchVideoItem } from '../../types';

interface BatchBulkGrabberModalProps {
  open: boolean;
  onClose: () => void;
}

type BulkQuality = '360p' | '480p' | '720p' | '1080p' | 'm4a';

interface SelectableGrabItem {
  key: string;
  kind: 'video' | 'pdf';
  title: string;
  subLabel?: string;
  target: LectureDownloadTarget;
}

const SUPPORTED_INSTITUTE_PORTALS = INSTITUTE_PORTALS.filter(
  (p) =>
    p.internalTab?.startsWith('inst-') || p.id === 'next-toppers'
);

export const BatchBulkGrabberModal: React.FC<BatchBulkGrabberModalProps> = ({
  open,
  onClose,
}) => {
  const [sourcePlatform, setSourcePlatform] = useState<'pw' | string>('pw');
  const [searchTerm, setSearchTerm] = useState('');
  const [preferredQuality, setPreferredQuality] = useState<BulkQuality>('480p');
  const [instUnlocked, setInstUnlocked] = useState(() => isInstituteUnlocked());

  useEffect(() => {
    setInstUnlocked(isInstituteUnlocked());
    return subscribeInstituteLock(() => {
      setInstUnlocked(isInstituteUnlocked());
    });
  }, [open]);

  // PW states
  const [pwBatches, setPwBatches] = useState<BatchItem[]>([]);
  const [pwLoadingBatches, setPwLoadingBatches] = useState(false);
  const [selectedPwBatch, setSelectedPwBatch] = useState<BatchItem | null>(null);
  const [pwSubjects, setPwSubjects] = useState<BatchSubject[]>([]);
  const [selectedPwSubject, setSelectedPwSubject] = useState<BatchSubject | null>(null);
  const [pwTopics, setPwTopics] = useState<BatchTopic[]>([]);
  const [selectedPwTopic, setSelectedPwTopic] = useState<BatchTopic | null>(null);

  // NT / Institute states
  const [instCourses, setInstCourses] = useState<Array<{ id: string; title: string; thumbnail?: string }>>([]);
  const [selectedInstCourse, setSelectedInstCourse] = useState<{
    id: string;
    title: string;
    thumbnail?: string;
  } | null>(null);
  const [instTabId, setInstTabId] = useState<string>('');
  const [instTabs, setInstTabs] = useState<Array<{ id: string; title: string }>>([]);
  const [instFolderStack, setInstFolderStack] = useState<Array<{ id: string; title: string }>>([
    { id: '0', title: 'Root' },
  ]);
  const [instFolders, setInstFolders] = useState<Array<{ id: string; title: string }>>([]);

  // Shared content items + selection
  const [items, setItems] = useState<SelectableGrabItem[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [loadingStep, setLoadingStep] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [queuing, setQueuing] = useState(false);

  // Load PW catalog or Institute courses when platform changes
  useEffect(() => {
    if (!open) return;
    setStepError(null);
    setItems([]);
    setSelectedKeys(new Set());
    setSearchTerm('');

    if (sourcePlatform === 'pw') {
      setSelectedPwBatch(null);
      setPwSubjects([]);
      setSelectedPwSubject(null);
      setPwTopics([]);
      setSelectedPwTopic(null);
      if (pwBatches.length === 0) {
        setPwLoadingBatches(true);
        void fetchAllBatches()
          .then((res) => {
            setPwBatches([...(res.batches || []), ...(res.vidyapeeth || [])]);
          })
          .catch((err) => setStepError(err?.message || 'Failed to load batches.'))
          .finally(() => setPwLoadingBatches(false));
      }
      return;
    }

    // Next Toppers or Institute
    setSelectedInstCourse(null);
    setInstTabs([]);
    setInstTabId('');
    setInstFolderStack([{ id: '0', title: 'Root' }]);
    setInstFolders([]);
    if (!instUnlocked) return;

    setLoadingStep(true);
    const endpoint =
      sourcePlatform === 'next-toppers'
        ? '/api/platform/next-toppers/batches'
        : `/api/platform/institute/${encodeURIComponent(sourcePlatform)}/batches`;

    void instituteFetch(endpoint)
      .then(async (r) => {
        const text = await r.text();
        try {
          return JSON.parse(text);
        } catch {
          throw new Error('Server returned an unexpected response while loading courses.');
        }
      })
      .then((data) => {
        if (!data?.success) throw new Error(data?.message || 'Unable to load portal courses.');
        setInstCourses(
          (data.batches || []).map((b: any) => ({
            id: String(b.id),
            title: String(b.title || b.name || 'Course'),
            thumbnail: b.thumbnail,
          }))
        );
      })
      .catch((err) => setStepError(err?.message || 'Failed to load portal courses.'))
      .finally(() => setLoadingStep(false));
  }, [open, sourcePlatform, instUnlocked, pwBatches.length]);

  const filteredPwBatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? pwBatches.filter((b) => `${b.name || ''} ${b.exam || ''} ${b.class || ''}`.toLowerCase().includes(q))
      : pwBatches;
    return list.slice(0, 60);
  }, [pwBatches, searchTerm]);

  const filteredInstCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? instCourses.filter((c) => c.title.toLowerCase().includes(q))
      : instCourses;
    return list.slice(0, 80);
  }, [instCourses, searchTerm]);

  const pickPwBatch = async (batch: BatchItem) => {
    setSelectedPwBatch(batch);
    setSelectedPwSubject(null);
    setPwTopics([]);
    setSelectedPwTopic(null);
    setItems([]);
    setSelectedKeys(new Set());
    setLoadingStep(true);
    setStepError(null);
    try {
      const details = await fetchBatchDetails(batch.batch_id);
      setPwSubjects(details.subjects || []);
    } catch (err: any) {
      setStepError(err?.message || 'Could not load subjects.');
    } finally {
      setLoadingStep(false);
    }
  };

  const pickPwSubject = async (subj: BatchSubject) => {
    if (!selectedPwBatch) return;
    setSelectedPwSubject(subj);
    setSelectedPwTopic(null);
    setItems([]);
    setSelectedKeys(new Set());
    setLoadingStep(true);
    setStepError(null);
    try {
      const res = await fetchSubjectTopics(selectedPwBatch.batch_id, subj.slug || subj._id, 1);
      setPwTopics(res.topics || []);
    } catch (err: any) {
      setStepError(err?.message || 'Could not load chapters.');
    } finally {
      setLoadingStep(false);
    }
  };

  const pickPwTopic = async (topic: BatchTopic) => {
    if (!selectedPwBatch || !selectedPwSubject) return;
    setSelectedPwTopic(topic);
    setItems([]);
    setSelectedKeys(new Set());
    setLoadingStep(true);
    setStepError(null);
    try {
      const subjSlug = selectedPwSubject.slug || selectedPwSubject._id;
      const [vidRes, noteRes] = await Promise.all([
        fetchTopicContents(selectedPwBatch.batch_id, subjSlug, topic._id, 'videos', 1).catch(() => ({
          items: [],
        })),
        fetchTopicContents(selectedPwBatch.batch_id, subjSlug, topic._id, 'notes', 1).catch(() => ({
          items: [],
        })),
      ]);

      const nextItems: SelectableGrabItem[] = [];
      for (const v of (vidRes.items || []) as BatchVideoItem[]) {
        const videoId = v._id || v.videoDetails?.id || v.url || '';
        const title = v.topic || v.videoDetails?.name || 'Lecture';
        if (!videoId) continue;
        nextItems.push({
          key: `vid_${videoId}`,
          kind: 'video',
          title,
          subLabel: v.videoDetails?.duration ? `Lecture · ${v.videoDetails.duration}` : 'Lecture Video',
          target: {
            batchId: selectedPwBatch.batch_id,
            batchName: selectedPwBatch.name,
            subjectId: subjSlug,
            subjectName: selectedPwSubject.subject,
            topicId: topic._id,
            videoId,
            findKey: v.videoDetails?.findKey || v.url,
            videoDetailsId: v.videoDetails?.id,
            parentScheduleId: v.parentScheduleId || v._id,
            title,
            videoImg: v.videoDetails?.image || selectedPwBatch.photo,
            videoType: v.videoType || 'new',
            playType: 'Lecture',
            rawVideoUrl: v.videoDetails?.videoUrl || v.url,
            urlType: v.urlType,
            branch: 'pw',
          },
        });
      }

      for (const n of (noteRes.items || []) as BatchNoteItem[]) {
        for (const hw of n.homeworkIds || []) {
          const noteTitle = hw.topic || n.topic || 'Class Notes';
          for (const att of hw.attachmentIds || []) {
            const pdfUrl = resolveAttachmentUrl(att);
            if (!pdfUrl) continue;
            const key = `pdf_${hw._id || att._id || att.key || pdfUrl}`;
            nextItems.push({
              key,
              kind: 'pdf',
              title: att.name ? `${noteTitle} - ${att.name}` : noteTitle,
              subLabel: 'Class Notes PDF',
              target: {
                batchId: selectedPwBatch.batch_id,
                batchName: selectedPwBatch.name,
                subjectId: subjSlug,
                subjectName: selectedPwSubject.subject,
                topicId: topic._id,
                videoId: key,
                title: att.name ? `${noteTitle} - ${att.name}` : noteTitle,
                rawVideoUrl: pdfUrl,
                isPdf: true,
                branch: 'pw',
              },
            });
          }
        }
      }

      setItems(nextItems);
    } catch (err: any) {
      setStepError(err?.message || 'Could not load chapter contents.');
    } finally {
      setLoadingStep(false);
    }
  };

  const loadInstFolder = async (
    course: { id: string; title: string; thumbnail?: string },
    tabId: string,
    parentId: string,
    stack: Array<{ id: string; title: string }>
  ) => {
    setLoadingStep(true);
    setStepError(null);
    setItems([]);
    setSelectedKeys(new Set());
    try {
      const isNt = sourcePlatform === 'next-toppers';
      const contentUrl = isNt
        ? `/api/platform/next-toppers/course/${encodeURIComponent(
            course.id
          )}/content?folderId=${encodeURIComponent(parentId)}&tabId=${encodeURIComponent(tabId)}&page=1`
        : `/api/platform/institute/${encodeURIComponent(sourcePlatform)}/course/${encodeURIComponent(
            course.id
          )}/content?folderId=${encodeURIComponent(parentId)}&tabId=${encodeURIComponent(tabId)}&page=1`;
      const res = await instituteFetch(contentUrl);
      const rawText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error('Invalid response from course content server.');
      }
      if (!res.ok || !data?.success) throw new Error(data?.message || 'Unable to load folder.');

      setInstFolderStack(stack);
      const rawList = Array.isArray(data.items) ? data.items : [];
      setInstFolders(
        rawList
          .filter((it: any) => it.kind === 'folder')
          .map((f: any) => ({
            id: String(f.entityId || f.id),
            title: String(f.title || 'Folder'),
          }))
      );

      const portalMeta = INSTITUTE_PORTALS.find((p) => p.id === sourcePlatform);
      const nextItems: SelectableGrabItem[] = rawList
        .filter((it: any) => it.kind === 'video' || it.kind === 'pdf')
        .map((it: any) => {
          const isPdf = it.kind === 'pdf';
          const entityId = String(it.entityId || it.id);
          return {
            key: `${isPdf ? 'pdf' : 'vid'}_${entityId}`,
            kind: isPdf ? 'pdf' : 'video',
            title: String(it.title || (isPdf ? 'PDF Notes' : 'Lecture')),
            subLabel: isPdf ? 'Notes PDF' : 'Video Lecture',
            target: {
              batchId: isNt ? `nt_${course.id}` : `inst_${sourcePlatform}_${course.id}`,
              batchName: course.title,
              subjectId: stack[1]?.id || sourcePlatform,
              subjectName: stack[stack.length - 1]?.title || portalMeta?.shortName || sourcePlatform,
              topicId: parentId,
              videoId: entityId,
              title: String(it.title || 'Lecture'),
              videoImg: it.thumbnail || course.thumbnail,
              videoType: isNt ? 'nexttoppers' : 'institute',
              playType: 'Lecture',
              rawVideoUrl: it.directUrl,
              isPdf,
              branch: isNt ? 'next-toppers' : 'institute',
              instituteName: portalMeta?.shortName,
              ref: isNt ? 'nt' : sourcePlatform,
            },
          };
        });
      setItems(nextItems);
    } catch (err: any) {
      setStepError(err?.message || 'Could not load folder contents.');
    } finally {
      setLoadingStep(false);
    }
  };

  const pickInstCourse = async (course: { id: string; title: string; thumbnail?: string }) => {
    setSelectedInstCourse(course);
    setLoadingStep(true);
    setStepError(null);
    setItems([]);
    setInstFolders([]);
    try {
      const isNt = sourcePlatform === 'next-toppers';
      const overviewUrl = isNt
        ? `/api/platform/next-toppers/course/${encodeURIComponent(course.id)}/overview`
        : `/api/platform/institute/${encodeURIComponent(sourcePlatform)}/course/${encodeURIComponent(
            course.id
          )}/overview`;
      const res = await instituteFetch(overviewUrl);
      const rawText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error('Invalid response from course overview server.');
      }
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Could not load course overview.');
      }
      const tabs = Array.isArray(data?.tabs) ? data.tabs : [];
      setInstTabs(tabs);
      const firstTab = String(data?.contentTabId || tabs[0]?.id || '0');
      const rootFolder = String(data?.rootFolderId || '0');
      setInstTabId(firstTab);
      await loadInstFolder(course, firstTab, rootFolder, [{ id: rootFolder, title: 'Root' }]);
    } catch (err: any) {
      setStepError(err?.message || 'Could not load course overview.');
      setLoadingStep(false);
    }
  };

  if (!open) return null;

  const toggleItem = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectByFilter = (mode: 'all' | 'video' | 'pdf' | 'none') => {
    if (mode === 'none') {
      setSelectedKeys(new Set());
      return;
    }
    const keys = items
      .filter((i) => mode === 'all' || i.kind === mode)
      .map((i) => i.key);
    setSelectedKeys(new Set(keys));
  };

  const handleQueueSelected = async () => {
    const selectedTargets = items
      .filter((i) => selectedKeys.has(i.key))
      .map((i) => i.target);
    if (!selectedTargets.length) return;
    setQueuing(true);
    try {
      await enqueueBulkDownloads(selectedTargets, preferredQuality);
      onClose();
    } finally {
      setQueuing(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-primary)] shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] bg-[var(--bg-secondary)] px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-color)]/15 text-[var(--primary-color)]">
              <Layers className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-['Sora'] text-sm sm:text-base font-extrabold truncate">
                Batch &amp; Chapter Bulk Grabber
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                Multiple lectures aur PDF notes select karke ek click mein queue mein lagayein
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Source Platform & Quality Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[var(--card-border)] bg-[var(--bg-primary)]/50 px-5 py-3 shrink-0">
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">
              Platform:
            </label>
            <select
              value={sourcePlatform}
              onChange={(e) => setSourcePlatform(e.target.value)}
              className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
            >
              <option value="pw">PW All Batches</option>
              {SUPPORTED_INSTITUTE_PORTALS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shortName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-[var(--text-secondary)] whitespace-nowrap">
              Video Quality:
            </label>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
              {(['360p', '480p', '720p', '1080p', 'm4a'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setPreferredQuality(q)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                    preferredQuality === q
                      ? 'bg-[var(--primary-color)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {q === 'm4a' ? 'Audio' : q}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {sourcePlatform !== 'pw' && !instUnlocked ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 p-8 text-center space-y-2">
              <Lock className="h-8 w-8 text-amber-500" />
              <div className="font-['Sora'] text-sm font-extrabold text-[var(--text-primary)]">
                Institute Portal Locked
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-md">
                Next Toppers ya kisi bhi Coaching Institute ka batch bulk download karne ke liye pehle Institutes Hub tab mein jaakar passcode se unlock karein.
              </p>
            </div>
          ) : stepError ? (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300 font-medium">
              {stepError}
            </div>
          ) : loadingStep || pwLoadingBatches ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2.5">
              <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Loading courses and chapters...
              </span>
            </div>
          ) : sourcePlatform === 'pw' ? (
            /* PW 4-step drilldown */
            !selectedPwBatch ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search PW batch (e.g. Lakshya, Arjuna, Yakeen, Sankalp)..."
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-[var(--primary-color)] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredPwBatches.map((b) => (
                    <button
                      key={b.batch_id}
                      type="button"
                      onClick={() => void pickPwBatch(b)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-left hover:border-[var(--primary-color)] transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {b.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate">
                          {[b.exam, b.class ? `Class ${b.class}` : ''].filter(Boolean).join(' · ') || 'Batch'}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    </button>
                  ))}
                </div>
              </div>
            ) : !selectedPwSubject ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedPwBatch(null)}
                  className="text-xs font-bold text-[var(--primary-color)] hover:underline"
                >
                  ← Back to Batches ({selectedPwBatch.name})
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pwSubjects.map((s) => (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => void pickPwSubject(s)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-left hover:border-[var(--primary-color)] transition"
                    >
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {s.subject}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    </button>
                  ))}
                </div>
              </div>
            ) : !selectedPwTopic ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedPwSubject(null)}
                  className="text-xs font-bold text-[var(--primary-color)] hover:underline"
                >
                  ← Back to Subjects ({selectedPwSubject.subject})
                </button>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pwTopics.map((t) => (
                    <button
                      key={t._id}
                      type="button"
                      onClick={() => void pickPwTopic(t)}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-left hover:border-[var(--primary-color)] transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {t.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          {t.videos || 0} Lectures · {t.notes || 0} Notes
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPwTopic(null)}
                    className="text-xs font-bold text-[var(--primary-color)] hover:underline"
                  >
                    ← Back to Chapters ({selectedPwTopic.name})
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => selectByFilter('all')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-[var(--primary-color)]"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => selectByFilter('video')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-[var(--primary-color)]"
                    >
                      Videos Only
                    </button>
                    <button
                      type="button"
                      onClick={() => selectByFilter('pdf')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-[var(--primary-color)]"
                    >
                      PDFs Only
                    </button>
                    <button
                      type="button"
                      onClick={() => selectByFilter('none')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-red-500"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-6 text-center text-xs text-[var(--text-secondary)]">
                    No lectures or notes found in this chapter.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {items.map((item) => {
                      const checked = selectedKeys.has(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleItem(item.key)}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                            checked
                              ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10'
                              : 'border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)]/45'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                          )}
                          {item.kind === 'pdf' ? (
                            <FileText className="h-4 w-4 shrink-0 text-sky-500" />
                          ) : (
                            <Film className="h-4 w-4 shrink-0 text-indigo-500" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[var(--text-primary)] line-clamp-1">
                              {item.title}
                            </div>
                            {item.subLabel && (
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                {item.subLabel}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          ) : /* NT / Institute Portal Drilldown */
          !selectedInstCourse ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search portal batch..."
                  className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-[var(--primary-color)] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {filteredInstCourses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => void pickInstCourse(c)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-left hover:border-[var(--primary-color)] transition"
                  >
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {c.title}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedInstCourse(null)}
                  className="text-xs font-bold text-[var(--primary-color)] hover:underline"
                >
                  ← Back to Batches ({selectedInstCourse.title})
                </button>
                {instTabs.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {instTabs.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setInstTabId(t.id);
                          void loadInstFolder(selectedInstCourse, t.id, '0', [
                            { id: '0', title: 'Root' },
                          ]);
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          instTabId === t.id
                            ? 'bg-[var(--primary-color)] text-white'
                            : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Breadcrumb */}
              <div className="flex flex-wrap items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                {instFolderStack.map((f, idx) => (
                  <React.Fragment key={f.id}>
                    {idx > 0 && <span>/</span>}
                    <button
                      type="button"
                      onClick={() =>
                        void loadInstFolder(
                          selectedInstCourse,
                          instTabId,
                          f.id,
                          instFolderStack.slice(0, idx + 1)
                        )
                      }
                      className={
                        idx === instFolderStack.length - 1
                          ? 'text-[var(--primary-color)] font-bold'
                          : 'hover:text-[var(--text-primary)]'
                      }
                    >
                      {f.title}
                    </button>
                  </React.Fragment>
                ))}
              </div>

              {instFolders.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {instFolders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() =>
                        void loadInstFolder(selectedInstCourse, instTabId, folder.id, [
                          ...instFolderStack,
                          folder,
                        ])
                      }
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-left hover:border-[var(--primary-color)] transition"
                    >
                      <span className="flex items-center gap-2 min-w-0 text-xs font-bold truncate">
                        <FolderOpen className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                        <span className="truncate">{folder.title}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    </button>
                  ))}
                </div>
              )}

              {items.length > 0 && (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => selectByFilter('all')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-[var(--primary-color)]"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => selectByFilter('video')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-[var(--primary-color)]"
                    >
                      Videos Only
                    </button>
                    <button
                      type="button"
                      onClick={() => selectByFilter('pdf')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-[var(--primary-color)]"
                    >
                      PDFs Only
                    </button>
                    <button
                      type="button"
                      onClick={() => selectByFilter('none')}
                      className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 hover:border-red-500"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {items.map((item) => {
                      const checked = selectedKeys.has(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleItem(item.key)}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                            checked
                              ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10'
                              : 'border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)]/45'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                          )}
                          {item.kind === 'pdf' ? (
                            <FileText className="h-4 w-4 shrink-0 text-sky-500" />
                          ) : (
                            <Film className="h-4 w-4 shrink-0 text-indigo-500" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[var(--text-primary)] line-clamp-1">
                              {item.title}
                            </div>
                            {item.subLabel && (
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                {item.subLabel}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--card-border)] bg-[var(--bg-secondary)] px-5 py-3.5 shrink-0">
          <div className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
            {selectedKeys.size} items selected ({preferredQuality === 'm4a' ? 'Audio M4A' : preferredQuality})
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-primary)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedKeys.size === 0 || queuing}
              onClick={() => void handleQueueSelected()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary-color)] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition whitespace-nowrap"
            >
              {queuing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>Queue Selected ({selectedKeys.size})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
