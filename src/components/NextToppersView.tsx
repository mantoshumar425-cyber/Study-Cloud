import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  Folder,
  Loader2,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import { NextToppersBatchItem, NextToppersContentItem } from '../types';
import { openPdfViewer } from '../services/batchService';
import { ActiveLectureInput } from './VideoPlayerView';

interface NextToppersViewProps {
  onPlayLecture: (lecture: ActiveLectureInput) => void;
}

const NT_CATEGORIES = [
  'All',
  'Class 10',
  'Class 9',
  'Class 11',
  'Class 12',
  'Science',
  'Commerce',
  'Humanities',
] as const;

type ContentKindFilter = 'all' | 'folder' | 'video' | 'pdf';

function formatNtDuration(sec?: number): string {
  if (!sec || sec <= 0) return 'HD Video';
  const mins = Math.round(sec / 60);
  if (mins < 1) return `${sec}s`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${mins} min`;
}

function formatNtDate(ts?: number): string {
  if (!ts) return '';
  const ms = ts < 1e12 ? ts * 1000 : ts;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const NextToppersView: React.FC<NextToppersViewProps> = ({ onPlayLecture }) => {
  // Catalog state
  const [batches, setBatches] = useState<NextToppersBatchItem[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [batchSearch, setBatchSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Course / Folder Explorer state
  const [activeCourse, setActiveCourse] = useState<NextToppersBatchItem | null>(null);
  const [contentTabId, setContentTabId] = useState<string>('');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; title: string }>>([]);
  const [items, setItems] = useState<NextToppersContentItem[]>([]);
  const [loadingContent, setLoadingContent] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [kindFilter, setKindFilter] = useState<ContentKindFilter>('all');
  const [contentSearch, setContentSearch] = useState('');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadBatches = async () => {
    setLoadingBatches(true);
    setBatchesError(null);
    try {
      const res = await fetch('/api/platform/next-toppers/batches');
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Could not load Next Toppers batches.');
      }
      setBatches(Array.isArray(data.batches) ? data.batches : []);
    } catch (err: any) {
      setBatchesError(err?.message || 'Failed to sync Next Toppers batches.');
    } finally {
      setLoadingBatches(false);
    }
  };

  useEffect(() => {
    void loadBatches();
  }, []);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return batches.filter((b) => {
      if (selectedCategory !== 'All' && b.category !== selectedCategory) return false;
      if (q && !b.title.toLowerCase().includes(q) && !b.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [batches, batchSearch, selectedCategory]);

  const loadFolderItems = async (
    courseId: string,
    tabId: string,
    folderId: string,
    targetPage = 1,
    append = false
  ) => {
    if (append) setLoadingMore(true);
    else setLoadingContent(true);
    setContentError(null);
    setActionMsg(null);

    try {
      const res = await fetch(
        `/api/platform/next-toppers/course/${encodeURIComponent(
          courseId
        )}/content?tabId=${encodeURIComponent(tabId)}&folderId=${encodeURIComponent(
          folderId
        )}&page=${targetPage}`
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to load batch content.');
      }
      const nextItems: NextToppersContentItem[] = Array.isArray(data.items) ? data.items : [];
      setItems((prev) => (append ? [...prev, ...nextItems] : nextItems));
      setPage(targetPage);
      setHasMore(Boolean(data.hasMore));
    } catch (err: any) {
      setContentError(err?.message || 'Could not load folder items.');
    } finally {
      setLoadingContent(false);
      setLoadingMore(false);
    }
  };

  const openCourse = async (batch: NextToppersBatchItem) => {
    setActiveCourse(batch);
    setContentTabId('');
    setFolderStack([{ id: '0', title: batch.title }]);
    setItems([]);
    setKindFilter('all');
    setContentSearch('');
    setContentError(null);
    setActionMsg(null);
    setLoadingContent(true);

    try {
      const ovRes = await fetch(
        `/api/platform/next-toppers/course/${encodeURIComponent(batch.id)}/overview`
      );
      const ovData = await ovRes.json();
      if (!ovRes.ok || !ovData?.success || !ovData?.contentTabId) {
        throw new Error(ovData?.message || 'Course content is not available yet.');
      }
      const tabId = String(ovData.contentTabId);
      setContentTabId(tabId);
      await loadFolderItems(batch.id, tabId, '0', 1, false);
    } catch (err: any) {
      setContentError(err?.message || 'Could not open this batch.');
      setLoadingContent(false);
    }
  };

  const openSubFolder = (folder: NextToppersContentItem) => {
    if (!activeCourse || !contentTabId) return;
    setKindFilter('all');
    setContentSearch('');
    setFolderStack((prev) => [...prev, { id: folder.entityId, title: folder.title }]);
    void loadFolderItems(activeCourse.id, contentTabId, folder.entityId, 1, false);
  };

  const navigateBreadcrumb = (index: number) => {
    if (!activeCourse || !contentTabId) return;
    const nextStack = folderStack.slice(0, index + 1);
    const target = nextStack[nextStack.length - 1];
    if (!target) return;
    setKindFilter('all');
    setContentSearch('');
    setFolderStack(nextStack);
    void loadFolderItems(activeCourse.id, contentTabId, target.id, 1, false);
  };

  const handleOpenMediaItem = async (item: NextToppersContentItem) => {
    if (!activeCourse) return;
    if (item.kind === 'folder') {
      openSubFolder(item);
      return;
    }
    if (item.kind === 'test') {
      setActionMsg(
        'Online CBT quizzes from Next Toppers can be practiced inside Study Cloud Test Series.'
      );
      return;
    }

    setResolvingId(item.entityId);
    setActionMsg(null);
    try {
      const res = await fetch(
        `/api/platform/next-toppers/resolve?courseId=${encodeURIComponent(
          activeCourse.id
        )}&contentId=${encodeURIComponent(item.entityId)}`
      );
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.fileUrl) {
        throw new Error(data?.message || 'Media link unavailable for this item.');
      }

      if (data.isPdf) {
        openPdfViewer(data.fileUrl, data.title || item.title);
        return;
      }

      const currentFolder = folderStack[folderStack.length - 1];
      onPlayLecture({
        batchId: `nt_${activeCourse.id}`,
        batchName: activeCourse.title,
        subjectId: folderStack[1]?.id || 'nt-subject',
        subjectName: folderStack[1]?.title || 'Next Toppers',
        topicId: currentFolder?.id || '0',
        topicName: currentFolder?.title || activeCourse.title,
        videoId: item.entityId,
        title: data.title || item.title,
        videoImg: data.thumbnail || item.thumbnail || activeCourse.thumbnail,
        videoType: 'nexttoppers',
        playType: 'Lecture',
        rawVideoUrl: data.fileUrl,
      });
    } catch (err: any) {
      setActionMsg(err?.message || 'Unable to open this lecture or PDF right now.');
    } finally {
      setResolvingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (q && !item.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, kindFilter, contentSearch]);

  // VIEW B: INSIDE-BATCH FOLDER / LECTURES / NOTES EXPLORER
  if (activeCourse) {
    const currentFolder = folderStack[folderStack.length - 1];
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Top Navigation & Breadcrumb Header */}
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (folderStack.length > 1) {
                    navigateBreadcrumb(folderStack.length - 2);
                  } else {
                    setActiveCourse(null);
                    setFolderStack([]);
                    setItems([]);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-extrabold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{folderStack.length > 1 ? 'Back' : 'All Batches'}</span>
              </button>

              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[var(--primary-color)]">
                  Next Toppers · {activeCourse.category}
                </div>
                <h1 className="text-base sm:text-xl font-extrabold text-[var(--text-primary)] truncate">
                  {currentFolder?.title || activeCourse.title}
                </h1>
              </div>
            </div>

            {folderStack.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setActiveCourse(null);
                  setFolderStack([]);
                  setItems([]);
                }}
                className="text-xs font-bold text-[var(--primary-color)] hover:underline whitespace-nowrap"
              >
                Switch Batch
              </button>
            )}
          </div>

          {/* Clickable Breadcrumb Trail */}
          {folderStack.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs text-[var(--text-secondary)] no-scrollbar">
              {folderStack.map((crumb, idx) => {
                const isLast = idx === folderStack.length - 1;
                return (
                  <React.Fragment key={`${crumb.id}-${idx}`}>
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />}
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => navigateBreadcrumb(idx)}
                      className={`shrink-0 truncate max-w-[180px] ${
                        isLast
                          ? 'font-bold text-[var(--text-primary)] cursor-default'
                          : 'hover:text-[var(--primary-color)] hover:underline'
                      }`}
                    >
                      {crumb.title}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Filter Tabs & Quick Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-[var(--card-border)]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All Items' },
                  { id: 'folder', label: 'Folders' },
                  { id: 'video', label: 'Lectures' },
                  { id: 'pdf', label: 'PDF Notes' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setKindFilter(t.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                    kindFilter === t.id
                      ? 'bg-[var(--primary-color)] text-white shadow-sm'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-tertiary)]" />
              <input
                type="text"
                value={contentSearch}
                onChange={(e) => setContentSearch(e.target.value)}
                placeholder="Filter chapters or lectures..."
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
            {actionMsg}
          </div>
        )}

        {/* Content List */}
        {loadingContent ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-14 gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
            <span>Loading Next Toppers lectures &amp; notes...</span>
          </div>
        ) : contentError ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
            <p className="text-xs sm:text-sm font-semibold text-red-500">{contentError}</p>
            <button
              type="button"
              onClick={() => {
                if (contentTabId && currentFolder) {
                  void loadFolderItems(activeCourse.id, contentTabId, currentFolder.id, 1, false);
                } else {
                  void openCourse(activeCourse);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-1.5">
            <Folder className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
            <p className="text-sm font-bold text-[var(--text-primary)]">No items in this folder</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Try clearing your filter or go back to browse another chapter.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const isBusy = resolvingId === item.entityId;
              const dateText = formatNtDate(item.createdAt);
              const thumbOk = item.thumbnail && !brokenImages[item.id];

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleOpenMediaItem(item)}
                  className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5 text-left shadow-sm hover:border-[var(--primary-color)]/60 transition disabled:opacity-70"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {thumbOk ? (
                      <div className="relative h-14 w-20 sm:w-24 shrink-0 overflow-hidden rounded-xl bg-[var(--bg-secondary)] border border-[var(--card-border)]">
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                        {item.kind === 'video' && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#5A4BDA] shadow">
                              <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                          item.kind === 'folder'
                            ? 'bg-amber-500/10 text-amber-600'
                            : item.kind === 'video'
                            ? 'bg-[var(--primary-color)]/10 text-[var(--primary-color)]'
                            : item.kind === 'test'
                            ? 'bg-emerald-500/10 text-emerald-600'
                            : 'bg-sky-500/10 text-sky-600'
                        }`}
                      >
                        {item.kind === 'folder' ? (
                          <Folder className="h-5 w-5" />
                        ) : item.kind === 'video' ? (
                          <Play className="h-5 w-5 fill-current" />
                        ) : item.kind === 'test' ? (
                          <ClipboardCheck className="h-5 w-5" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-sm sm:text-[15px] font-bold text-[var(--text-primary)] line-clamp-2 group-hover:text-[var(--primary-color)] transition">
                        {item.title}
                      </h3>

                      {item.kind === 'folder' && item.counts ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                          {item.counts.folders > 0 && <span>{item.counts.folders} Folders</span>}
                          {item.counts.folders > 0 && <span aria-hidden="true">·</span>}
                          <span>{item.counts.videos} Lectures</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.counts.pdfs} PDFs</span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--primary-color)]">
                            {item.kind === 'video' && <Clock className="h-3 w-3" />}
                            <span>
                              {item.kind === 'video'
                                ? formatNtDuration(item.durationSeconds)
                                : item.kind === 'test'
                                ? 'Online Quiz'
                                : 'PDF Notes'}
                            </span>
                          </span>
                          {dateText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{dateText}</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-1.5">
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--primary-color)]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[var(--text-tertiary)] group-hover:text-[var(--primary-color)] transition" />
                    )}
                  </div>
                </button>
              );
            })}

            {hasMore && contentTabId && currentFolder && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    void loadFolderItems(
                      activeCourse.id,
                      contentTabId,
                      currentFolder.id,
                      page + 1,
                      true
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap disabled:opacity-60"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary-color)]" />
                      <span>Loading more...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                      <span>Load More Items</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // VIEW A: NEXT TOPPERS BATCHES CATALOG
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
            <Award className="h-4 w-4" />
            <span>Next Toppers · Built Inside Study Cloud</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
            Next Toppers Batches, Lectures &amp; Notes
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Watch all{' '}
            <span className="font-mono font-bold text-[var(--primary-color)] tabular-nums">
              {batches.length}
            </span>{' '}
            Next Toppers Class 9–12 &amp; Foundation batches directly inside Study Cloud with PDF notes &amp; HD streaming.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
          <input
            type="text"
            value={batchSearch}
            onChange={(e) => setBatchSearch(e.target.value)}
            placeholder="Search Aarambh, Abhay, Nirbhay, Prarambh..."
            className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {NT_CATEGORIES.map((cat) => {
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
            onClick={() => void loadBatches()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredBatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-2">
          <Award className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
          <p className="text-sm font-bold text-[var(--text-primary)]">No matching batches found</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Try switching category or searching another Next Toppers batch name.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredBatches.map((batch) => {
            const thumbFailed = !batch.thumbnail || brokenImages[`batch-${batch.id}`];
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
                          setBrokenImages((prev) => ({ ...prev, [`batch-${batch.id}`]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#312E81] to-[#5A4BDA] p-4 text-center text-white">
                        <Award className="h-7 w-7 mb-1.5 text-amber-300" />
                        <span className="text-xs font-extrabold line-clamp-2">{batch.title}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 pb-3 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--text-secondary)]">
                      <span className="text-[var(--primary-color)]">{batch.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>Lectures &amp; Notes</span>
                    </div>
                    <h3
                      title={batch.title}
                      className="text-sm sm:text-[15px] font-extrabold text-[var(--text-primary)] line-clamp-2 leading-snug"
                    >
                      {batch.title}
                    </h3>
                  </div>
                </div>

                <div className="px-4 pb-4">
                  <button
                    type="button"
                    onClick={() => void openCourse(batch)}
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
      )}
    </div>
  );
};
