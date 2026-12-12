import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatchDppQuizItem,
  BatchNoteItem,
  BatchSubject,
  BatchTopic,
  BatchVideoItem,
} from '../../types';
import { fetchSubjectTopics, fetchTopicContents } from '../../services/batchService';
import { ChapterContentTab, getSubjectSlugOrId } from './batchHelpers';

interface CachedTopicsEntry {
  topics: BatchTopic[];
  page: number;
  hasMore: boolean;
}

interface CachedContentsEntry {
  items: Array<BatchVideoItem | BatchNoteItem | BatchDppQuizItem>;
  page: number;
  hasMore: boolean;
}

export function useBatchFolderNavigation(batchId: string | undefined) {
  const [selectedSubject, setSelectedSubject] = useState<BatchSubject | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<BatchTopic | null>(null);
  const [contentTab, setContentTab] = useState<ChapterContentTab>('videos');

  // Topics state for the currently selected subject
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [topics, setTopics] = useState<BatchTopic[]>([]);
  const [topicsPage, setTopicsPage] = useState(1);
  const [hasMoreTopics, setHasMoreTopics] = useState(false);
  const [topicsError, setTopicsError] = useState<string | null>(null);
  const [topicsNeedsPwLogin, setTopicsNeedsPwLogin] = useState(false);

  // Expanded subjects in the desktop/drawer folder tree
  const [treeTopicsBySubject, setTreeTopicsBySubject] = useState<Record<string, BatchTopic[]>>({});
  const [treeLoadingSubjects, setTreeLoadingSubjects] = useState<Record<string, boolean>>({});

  // Topic contents state (Lectures / Notes / DPP Notes / DPP Videos / DPP Quiz)
  const [loadingContents, setLoadingContents] = useState(false);
  const [loadingMoreContents, setLoadingMoreContents] = useState(false);
  const [videos, setVideos] = useState<BatchVideoItem[]>([]);
  const [notes, setNotes] = useState<BatchNoteItem[]>([]);
  const [dppNotes, setDppNotes] = useState<BatchNoteItem[]>([]);
  const [dppVideos, setDppVideos] = useState<BatchVideoItem[]>([]);
  const [dppQuizzes, setDppQuizzes] = useState<BatchDppQuizItem[]>([]);
  const [contentsPageByTab, setContentsPageByTab] = useState<Record<ChapterContentTab, number>>({
    videos: 1,
    notes: 1,
    DppNotes: 1,
    DppVideos: 1,
    DppQuiz: 1,
  });
  const [hasMoreByTab, setHasMoreByTab] = useState<Record<ChapterContentTab, boolean>>({
    videos: false,
    notes: false,
    DppNotes: false,
    DppVideos: false,
    DppQuiz: false,
  });
  const [contentsError, setContentsError] = useState<string | null>(null);
  const [contentsNeedsPwLogin, setContentsNeedsPwLogin] = useState(false);

  // Session caches scoped to current batch
  const topicsCacheRef = useRef<Record<string, CachedTopicsEntry>>({});
  const contentsCacheRef = useRef<Record<string, CachedContentsEntry>>({});

  useEffect(() => {
    setSelectedSubject(null);
    setSelectedTopic(null);
    setContentTab('videos');
    setTopics([]);
    setTopicsPage(1);
    setHasMoreTopics(false);
    setTopicsError(null);
    setTopicsNeedsPwLogin(false);
    setTreeTopicsBySubject({});
    setTreeLoadingSubjects({});
    setVideos([]);
    setNotes([]);
    setDppNotes([]);
    setDppVideos([]);
    setDppQuizzes([]);
    setContentsError(null);
    setContentsNeedsPwLogin(false);
    setContentsPageByTab({ videos: 1, notes: 1, DppNotes: 1, DppVideos: 1, DppQuiz: 1 });
    setHasMoreByTab({ videos: false, notes: false, DppNotes: false, DppVideos: false, DppQuiz: false });
    topicsCacheRef.current = {};
    contentsCacheRef.current = {};
  }, [batchId]);

  const loadSubjectTopicsForTree = useCallback(
    async (subj: BatchSubject) => {
      if (!batchId) return;
      const slugOrId = getSubjectSlugOrId(subj);
      if (topicsCacheRef.current[slugOrId]) {
        setTreeTopicsBySubject((prev) => ({
          ...prev,
          [slugOrId]: topicsCacheRef.current[slugOrId].topics,
        }));
        return;
      }
      setTreeLoadingSubjects((prev) => ({ ...prev, [slugOrId]: true }));
      try {
        const res = await fetchSubjectTopics(batchId, slugOrId, 1);
        const list = res.topics || [];
        const hasMore = list.length >= 20;
        topicsCacheRef.current[slugOrId] = { topics: list, page: 1, hasMore };
        setTreeTopicsBySubject((prev) => ({ ...prev, [slugOrId]: list }));
      } catch {
        // silent for background tree expand
      } finally {
        setTreeLoadingSubjects((prev) => ({ ...prev, [slugOrId]: false }));
      }
    },
    [batchId]
  );

  const selectSubject = useCallback(
    async (subj: BatchSubject) => {
      if (!batchId) return;
      const slugOrId = getSubjectSlugOrId(subj);
      setSelectedSubject(subj);
      setSelectedTopic(null);
      setTopicsError(null);
      setTopicsNeedsPwLogin(false);

      const cached = topicsCacheRef.current[slugOrId];
      if (cached) {
        setTopics(cached.topics);
        setTopicsPage(cached.page);
        setHasMoreTopics(cached.hasMore);
        setTreeTopicsBySubject((prev) => ({ ...prev, [slugOrId]: cached.topics }));
        return;
      }

      setTopics([]);
      setTopicsPage(1);
      setHasMoreTopics(false);
      setLoadingTopics(true);
      try {
        const res = await fetchSubjectTopics(batchId, slugOrId, 1);
        const list = res.topics || [];
        const hasMore = list.length >= 20;
        topicsCacheRef.current[slugOrId] = { topics: list, page: 1, hasMore };
        setTopics(list);
        setHasMoreTopics(hasMore);
        setTreeTopicsBySubject((prev) => ({ ...prev, [slugOrId]: list }));
      } catch (err: any) {
        setTopicsError(err?.message || 'Failed to load chapters');
        setTopicsNeedsPwLogin(Boolean(err?.needsPwLogin || /unauthori[sz]ed|otp|login/i.test(err?.message || '')));
      } finally {
        setLoadingTopics(false);
      }
    },
    [batchId]
  );

  const loadMoreTopics = useCallback(async () => {
    if (!batchId || !selectedSubject) return;
    const slugOrId = getSubjectSlugOrId(selectedSubject);
    const nextPage = topicsPage + 1;
    setLoadingTopics(true);
    try {
      const res = await fetchSubjectTopics(batchId, slugOrId, nextPage);
      const nextList = res.topics || [];
      setTopics((prev) => {
        const seen = new Set(prev.map((t) => t._id));
        const merged = [...prev];
        for (const t of nextList) {
          if (t?._id && !seen.has(t._id)) {
            seen.add(t._id);
            merged.push(t);
          }
        }
        const hasMore = nextList.length >= 20;
        topicsCacheRef.current[slugOrId] = { topics: merged, page: nextPage, hasMore };
        setTreeTopicsBySubject((tPrev) => ({ ...tPrev, [slugOrId]: merged }));
        return merged;
      });
      setTopicsPage(nextPage);
      setHasMoreTopics(nextList.length >= 20);
    } catch {
      setHasMoreTopics(false);
    } finally {
      setLoadingTopics(false);
    }
  }, [batchId, selectedSubject, topicsPage]);

  const applyTabItems = useCallback(
    (tab: ChapterContentTab, items: Array<BatchVideoItem | BatchNoteItem | BatchDppQuizItem>) => {
      if (tab === 'videos') setVideos(items as BatchVideoItem[]);
      if (tab === 'notes') setNotes(items as BatchNoteItem[]);
      if (tab === 'DppNotes') setDppNotes(items as BatchNoteItem[]);
      if (tab === 'DppVideos') setDppVideos(items as BatchVideoItem[]);
      if (tab === 'DppQuiz') setDppQuizzes(items as BatchDppQuizItem[]);
    },
    []
  );

  const loadTopicTab = useCallback(
    async (
      subj: BatchSubject,
      topic: BatchTopic,
      tab: ChapterContentTab,
      page = 1,
      force = false
    ) => {
      if (!batchId) return;
      const slugOrId = getSubjectSlugOrId(subj);
      const cacheKey = `${slugOrId}:${topic._id}:${tab}`;

      if (!force && page === 1 && contentsCacheRef.current[cacheKey]) {
        const cached = contentsCacheRef.current[cacheKey];
        applyTabItems(tab, cached.items);
        setContentsPageByTab((prev) => ({ ...prev, [tab]: cached.page }));
        setHasMoreByTab((prev) => ({ ...prev, [tab]: cached.hasMore }));
        setContentsError(null);
        setContentsNeedsPwLogin(false);
        return;
      }

      if (page === 1) {
        setLoadingContents(true);
      } else {
        setLoadingMoreContents(true);
      }
      setContentsError(null);
      setContentsNeedsPwLogin(false);

      try {
        const res = await fetchTopicContents(batchId, slugOrId, topic._id, tab, page);
        const fetched = res.items || [];
        const hasMore = fetched.length >= 20;

        if (page === 1) {
          contentsCacheRef.current[cacheKey] = { items: fetched, page: 1, hasMore };
          applyTabItems(tab, fetched);
        } else {
          const prevItems = contentsCacheRef.current[cacheKey]?.items || [];
          const seen = new Set(prevItems.map((it: any) => it._id));
          const merged = [...prevItems];
          for (const it of fetched) {
            if (!it?._id || !seen.has(it._id)) {
              if (it?._id) seen.add(it._id);
              merged.push(it);
            }
          }
          contentsCacheRef.current[cacheKey] = { items: merged, page, hasMore };
          applyTabItems(tab, merged);
        }

        setContentsPageByTab((prev) => ({ ...prev, [tab]: page }));
        setHasMoreByTab((prev) => ({ ...prev, [tab]: hasMore }));
      } catch (err: any) {
        if (page === 1) {
          setContentsError(err?.message || 'Could not load chapter materials.');
          setContentsNeedsPwLogin(
            Boolean(err?.needsPwLogin || /unauthori[sz]ed|otp|login/i.test(err?.message || ''))
          );
        }
      } finally {
        setLoadingContents(false);
        setLoadingMoreContents(false);
      }
    },
    [batchId, applyTabItems]
  );

  const selectTopic = useCallback(
    (topic: BatchTopic, overrideSubject?: BatchSubject, preferredTab?: ChapterContentTab) => {
      const activeSubj = overrideSubject || selectedSubject;
      if (!activeSubj) return;
      if (overrideSubject && overrideSubject._id !== selectedSubject?._id) {
        setSelectedSubject(overrideSubject);
        const slugOrId = getSubjectSlugOrId(overrideSubject);
        const cachedTopics = topicsCacheRef.current[slugOrId];
        if (cachedTopics) {
          setTopics(cachedTopics.topics);
          setTopicsPage(cachedTopics.page);
          setHasMoreTopics(cachedTopics.hasMore);
        }
      }
      setSelectedTopic(topic);
      const nextTab: ChapterContentTab =
        preferredTab ||
        ((topic.videos || 0) > 0 || (topic.notes || 0) === 0 ? 'videos' : 'notes');
      setContentTab(nextTab);
      setVideos([]);
      setNotes([]);
      setDppNotes([]);
      setDppVideos([]);
      setDppQuizzes([]);
      void loadTopicTab(activeSubj, topic, nextTab, 1);
    },
    [selectedSubject, loadTopicTab]
  );

  const switchContentTab = useCallback(
    (tab: ChapterContentTab) => {
      setContentTab(tab);
      if (!selectedSubject || !selectedTopic) return;
      void loadTopicTab(selectedSubject, selectedTopic, tab, 1);
    },
    [selectedSubject, selectedTopic, loadTopicTab]
  );

  const loadMoreContents = useCallback(() => {
    if (!selectedSubject || !selectedTopic || loadingMoreContents) return;
    const nextPage = (contentsPageByTab[contentTab] || 1) + 1;
    void loadTopicTab(selectedSubject, selectedTopic, contentTab, nextPage, true);
  }, [selectedSubject, selectedTopic, contentTab, contentsPageByTab, loadingMoreContents, loadTopicTab]);

  const retryCurrentTab = useCallback(() => {
    if (!selectedSubject || !selectedTopic) return;
    void loadTopicTab(selectedSubject, selectedTopic, contentTab, 1, true);
  }, [selectedSubject, selectedTopic, contentTab, loadTopicTab]);

  const resetToSubjects = useCallback(() => {
    setSelectedSubject(null);
    setSelectedTopic(null);
    setContentsError(null);
    setContentsNeedsPwLogin(false);
    setTopicsError(null);
    setTopicsNeedsPwLogin(false);
  }, []);

  const resetToChapters = useCallback(() => {
    setSelectedTopic(null);
    setContentsError(null);
    setContentsNeedsPwLogin(false);
  }, []);

  const refreshAfterAuth = useCallback(
    (activeSubj: BatchSubject | null, activeTopic: BatchTopic | null, activeTab: ChapterContentTab) => {
      topicsCacheRef.current = {};
      contentsCacheRef.current = {};
      setTopicsError(null);
      setTopicsNeedsPwLogin(false);
      setContentsError(null);
      setContentsNeedsPwLogin(false);
      if (activeSubj && batchId) {
        const slugOrId = getSubjectSlugOrId(activeSubj);
        setLoadingTopics(true);
        fetchSubjectTopics(batchId, slugOrId, 1)
          .then((res) => {
            const list = res.topics || [];
            const hasMore = list.length >= 20;
            topicsCacheRef.current[slugOrId] = { topics: list, page: 1, hasMore };
            setTopics(list);
            setHasMoreTopics(hasMore);
            setTreeTopicsBySubject((prev) => ({ ...prev, [slugOrId]: list }));
          })
          .catch((err: any) => {
            setTopicsError(err?.message || 'Failed to load chapters');
            setTopicsNeedsPwLogin(Boolean(err?.needsPwLogin));
          })
          .finally(() => setLoadingTopics(false));
      }
      if (activeSubj && activeTopic) {
        void loadTopicTab(activeSubj, activeTopic, activeTab, 1, true);
      }
    },
    [batchId, loadTopicTab]
  );

  return {
    selectedSubject,
    selectedTopic,
    contentTab,
    loadingTopics,
    topics,
    hasMoreTopics,
    topicsError,
    topicsNeedsPwLogin,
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
    contentsNeedsPwLogin,
    selectSubject,
    loadSubjectTopicsForTree,
    loadMoreTopics,
    selectTopic,
    switchContentTab,
    loadMoreContents,
    retryCurrentTab,
    resetToSubjects,
    resetToChapters,
    refreshAfterAuth,
  };
}
