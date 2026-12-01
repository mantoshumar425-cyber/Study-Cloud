import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  GraduationCap,
  Sparkles,
  WifiOff,
  Flame,
  RefreshCw,
  Compass,
  Trophy,
  Plus,
  Gem,
  Users,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import { AdventureState, BatchItem, WatchHistoryItem, ThemeId, FontStyleId, NavTab, AppControls } from './types';
import {
  clearBatchCatalogCache,
  fetchFastBatchesAndHydrate,
  fetchPiOttCategories,
  fetchAppControls,
  getFavorites,
  toggleFavorite as toggleFavoriteService,
  getWatchHistory,
  clearWatchHistory as clearWatchHistoryService,
  removeWatchHistoryItem as removeWatchHistoryItemService,
  getStoredTheme,
  prefetchPiHome,
  setStoredTheme,
  getStoredFontScale,
  setStoredFontScale,
  getStoredFontStyle,
  setStoredFontStyle,
} from './services/batchService';
import {
  addCustomBatch,
  getAdventureMetrics,
  getAdventureState,
  resetAdventureProgress,
  toggleEnrolledBatch,
  toggleLectureCompleted,
} from './services/adventureService';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { Header } from './components/Header';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { BatchCard } from './components/BatchCard';
import { BatchDetailsModal } from './components/BatchDetailsModal';
import { VideoPlayerView, ActiveLectureInput } from './components/VideoPlayerView';
import { ThemeModal } from './components/ThemeModal';
import { AboutModal } from './components/AboutModal';
import { AddBatchModal } from './components/AddBatchModal';
import { FavoritesView } from './components/FavoritesView';
import { WatchHistoryView } from './components/WatchHistoryView';
import { SettingsView } from './components/SettingsView';
import { KhazanaExplorer } from './components/KhazanaExplorer';
import { Sidebar } from './components/Sidebar';
import { PiView } from './components/PiView';
import { CommunityView } from './components/CommunityView';
import { TestView } from './components/TestView';
import { LeaderboardView } from './components/LeaderboardView';
import { LectureDownloadCenter } from './components/LectureDownloadCenter';
import { DownloadsView } from './components/DownloadsView';
import { ShareWebsiteModal } from './components/ShareWebsiteModal';
import { PdfViewerModal } from './components/PdfViewerModal';
import { FloatingStudyAi } from './components/FloatingStudyAi';
import { DashboardView } from './components/DashboardView';
import { LiveClassView } from './components/LiveClassView';
import { DppView } from './components/DppView';
import { DoubtSolvingView } from './components/DoubtSolvingView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { StoreCartView } from './components/StoreCartView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { registerDownloadActionHandlers } from './services/lectureDownloadManager';
import {
  listOfflineLectureMeta,
  OfflineLectureMeta,
  subscribeOfflineVault,
} from './services/offlineLectureDb';
import { syncLeaderboardScore } from './services/adventureService';

const VALID_NAV_TABS: NavTab[] = [
  'dashboard',
  'batches',
  'live',
  'khazana',
  'pi',
  'dpp',
  'community',
  'test',
  'doubts',
  'leaderboard',
  'notifications',
  'profile',
  'cart',
  'admin',
  'downloads',
  'favorites',
  'history',
  'settings',
];

function getInitialNavTab(): NavTab {
  if (typeof window === 'undefined') return 'batches';
  try {
    const t = new URLSearchParams(window.location.search).get('tab') as NavTab | null;
    if (t && VALID_NAV_TABS.includes(t)) return t;
  } catch {
    // ignore
  }
  return 'batches';
}

export default function App() {
  const isOnline = useOnlineStatus();

  // State
  const [allBatches, setAllBatches] = useState<BatchItem[]>([]);
  const [vidyapeethBatches, setVidyapeethBatches] = useState<BatchItem[]>([]);
  const [isLoadingBatches, setIsLoadingBatches] = useState(true);
  const [batchError, setBatchError] = useState<string | null>(null);

  const [currentTab, setCurrentTab] = useState<NavTab>(() => getInitialNavTab());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');

  // Favorites, History & Batch Adventure
  const [favorites, setFavorites] = useState<string[]>([]);
  const [watchHistory, setWatchHistory] = useState<WatchHistoryItem[]>([]);
  const [downloadsCount, setDownloadsCount] = useState<number>(0);
  const [adventureState, setAdventureState] = useState<AdventureState>(() => getAdventureState());

  // Modals & Active Viewers
  const [selectedBatch, setSelectedBatch] = useState<BatchItem | null>(null);
  const [activeLecture, setActiveLecture] = useState<ActiveLectureInput | null>(null);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isAddBatchModalOpen, setIsAddBatchModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [currentTheme, setCurrentTheme] = useState<ThemeId>('light');
  const [fontScale, setFontScale] = useState<number>(() => getStoredFontScale());
  const [fontStyle, setFontStyle] = useState<FontStyleId>(() => getStoredFontStyle());
  const [appControls, setAppControls] = useState<AppControls | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isGoalPickerOpen, setIsGoalPickerOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);

  // Pagination for large 18k batch catalog
  const [displayCount, setDisplayCount] = useState(36);

  const playOfflineItem = (item: OfflineLectureMeta) => {
    setActiveLecture({
      batchId: 'offline-vault',
      batchName: item.batchName || 'Offline Downloads',
      subjectId: 'offline-subject',
      subjectName: item.subjectName || item.qualityLabel,
      topicId: 'offline-topic',
      videoId: item.id,
      title: item.title,
      videoImg: item.thumbnail,
      offlineId: item.id,
      offlineFormat: item.format,
    });
  };

  const navigateToTab = (tab: NavTab) => {
    setCurrentTab(tab);
    if (tab === 'notifications') {
      setUnreadNotifications(0);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Initialize theme, favorites, history, offline vault count, and controls
  useEffect(() => {
    const savedTheme = getStoredTheme();
    setCurrentTheme(savedTheme);
    setStoredTheme(savedTheme);

    const savedFontScale = getStoredFontScale();
    setFontScale(savedFontScale);
    setStoredFontScale(savedFontScale);

    const savedFontStyle = getStoredFontStyle();
    setFontStyle(savedFontStyle);
    setStoredFontStyle(savedFontStyle);

    setFavorites(getFavorites());
    setWatchHistory(getWatchHistory());

    const refreshOfflineCount = () => {
      void listOfflineLectureMeta().then((list) => setDownloadsCount(list.length));
    };
    refreshOfflineCount();
    const unsubVault = subscribeOfflineVault(refreshOfflineCount);

    registerDownloadActionHandlers({
      onOpenDownloadsTab: () => {
        navigateToTab('downloads');
      },
      onPlayOffline: (meta) => playOfflineItem(meta),
    });

    fetchAppControls().then((ctrl) => {
      setAppControls(ctrl);
    });

    void fetch('/api/notifications')
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.notifications)) {
          setUnreadNotifications(d.notifications.length);
        }
      })
      .catch(() => {});

    loadBatches();

    const idlePiTimer = window.setTimeout(() => {
      void fetchPiOttCategories().catch(() => {});
      prefetchPiHome('iit-jee');
    }, 1000);

    return () => {
      unsubVault();
      window.clearTimeout(idlePiTimer);
    };
  }, []);

  const loadBatches = async () => {
    setIsLoadingBatches(true);
    setBatchError(null);
    try {
      const data = await fetchFastBatchesAndHydrate((fullData) => {
        setAllBatches(fullData.batches || []);
        setVidyapeethBatches(fullData.vidyapeeth || []);
      });
      setAllBatches(data.batches || []);
      setVidyapeethBatches(data.vidyapeeth || []);
    } catch (err: any) {
      setBatchError(err.message || 'Failed to load batches');
    } finally {
      setIsLoadingBatches(false);
    }
  };

  const handleSelectTheme = (theme: ThemeId) => {
    setCurrentTheme(theme);
    setStoredTheme(theme);
  };

  const handleChangeFontScale = (scale: number) => {
    const next = setStoredFontScale(scale);
    setFontScale(next);
  };

  const handleChangeFontStyle = (style: FontStyleId) => {
    const next = setStoredFontStyle(style);
    setFontStyle(next);
  };

  const handleToggleFavorite = (batchId: string) => {
    toggleFavoriteService(batchId);
    setFavorites(getFavorites());
  };

  const handleClearHistory = () => {
    clearWatchHistoryService();
    setWatchHistory([]);
  };

  const handleDeleteHistoryItem = (id: string) => {
    removeWatchHistoryItemService(id);
    setWatchHistory(getWatchHistory());
  };

  const handleRefreshHistory = () => {
    setWatchHistory(getWatchHistory());
  };

  const handleResumeHistoryItem = (item: WatchHistoryItem) => {
    if (item.batchId && item.subjectId && item.topicId && item.videoId) {
      setActiveLecture({
        batchId: item.batchId,
        batchName: item.batchName,
        programId: item.programId,
        subjectId: item.subjectId,
        topicId: item.topicId,
        videoId: item.videoId,
        videoType: item.videoType || 'new',
        playType: item.playType || 'Lecture',
        title: item.title,
        rawVideoUrl: item.videoUrl,
        resumeSeconds: item.progressSeconds,
      });
    } else {
      const found = [...allBatches, ...vidyapeethBatches].find(
        (b) => b.batch_id === item.batchId
      );
      if (found) setSelectedBatch(found);
    }
  };

  const adventureMetrics = useMemo(() => getAdventureMetrics(adventureState), [adventureState]);

  useEffect(() => {
    void syncLeaderboardScore(adventureState).catch(() => {});
  }, [adventureState]);

  const myBatches = useMemo(() => {
    const enrolledSet = new Set(adventureState.enrolledBatchIds);
    const customMap = new Map(adventureState.customBatches.map((b) => [b.batch_id, b]));
    const combined = [...allBatches, ...vidyapeethBatches];
    const seen = new Set<string>();
    const out: BatchItem[] = [];

    for (const cb of adventureState.customBatches) {
      if (!seen.has(cb.batch_id)) {
        seen.add(cb.batch_id);
        out.push(cb);
      }
    }
    for (const b of combined) {
      if (enrolledSet.has(b.batch_id) && !seen.has(b.batch_id)) {
        seen.add(b.batch_id);
        out.push(customMap.get(b.batch_id) || b);
      }
    }
    return out;
  }, [allBatches, vidyapeethBatches, adventureState.enrolledBatchIds, adventureState.customBatches]);

  // Filter batches
  const filteredBatches = useMemo(() => {
    let source =
      activeCategory === 'mybatches'
        ? myBatches
        : activeCategory === 'vidyapeeth'
        ? vidyapeethBatches
        : [...adventureState.customBatches, ...allBatches.filter((b) => !adventureState.customBatches.some((c) => c.batch_id === b.batch_id))];

    if (activeCategory !== 'all' && activeCategory !== 'vidyapeeth' && activeCategory !== 'mybatches') {
      const catLower = activeCategory.toLowerCase();
      source = source.filter((b) => {
        const exam = (b.exam || '').toLowerCase();
        const name = (b.name || '').toLowerCase();
        const cls = (b.class || '').toLowerCase();

        if (catLower === 'jee') return exam.includes('jee') || name.includes('jee');
        if (catLower === 'neet') return exam.includes('neet') || name.includes('neet');
        if (catLower === 'class12') return cls === '12' || name.includes('12');
        if (catLower === 'class11') return cls === '11' || name.includes('11');
        if (catLower === 'class10') return cls === '10' || name.includes('10');
        if (catLower === 'class9') return cls === '9' || name.includes('9');
        if (catLower === 'dropper') return cls.includes('dropper') || name.includes('dropper');
        if (catLower === 'upsc') return exam.includes('upsc') || name.includes('upsc');
        return true;
      });
    }

    if (selectedLanguage !== 'all') {
      source = source.filter((b) => (b.language || '').toLowerCase() === selectedLanguage.toLowerCase());
    }

    if (selectedClass !== 'all') {
      source = source.filter((b) => (b.class || '').toLowerCase() === selectedClass.toLowerCase());
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const terms = q.split(/\s+/).filter(Boolean);
      source = source
        .filter((b) => {
          const hay = `${b.name || ''} ${b.exam || ''} ${b.byName || ''} ${b.class || ''}`.toLowerCase();
          return terms.every((t) => hay.includes(t));
        })
        .sort((a, b) => {
          const aName = (a.name || '').toLowerCase();
          const bName = (b.name || '').toLowerCase();
          const aExact = aName.includes(q) ? 1 : 0;
          const bExact = bName.includes(q) ? 1 : 0;
          if (aExact !== bExact) return bExact - aExact;
          const ta = a.start_date ? Date.parse(a.start_date) : 0;
          const tb = b.start_date ? Date.parse(b.start_date) : 0;
          return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
        });
    }

    const seenBatchIds = new Set<string>();
    return source.filter((b) => {
      if (!b?.batch_id || seenBatchIds.has(b.batch_id)) return false;
      seenBatchIds.add(b.batch_id);
      return true;
    });
  }, [allBatches, vidyapeethBatches, myBatches, adventureState.customBatches, activeCategory, selectedLanguage, selectedClass, searchQuery]);

  const displayedBatches = useMemo(() => {
    return filteredBatches.slice(0, displayCount);
  }, [filteredBatches, displayCount]);

  const favoriteBatchItems = useMemo(() => {
    const favSet = new Set(favorites);
    const combined = [...adventureState.customBatches, ...allBatches, ...vidyapeethBatches];
    const seen = new Set<string>();
    return combined.filter((b) => {
      if (!favSet.has(b.batch_id) || seen.has(b.batch_id)) return false;
      seen.add(b.batch_id);
      return true;
    });
  }, [allBatches, vidyapeethBatches, adventureState.customBatches, favorites]);

  // Categories list
  const categories = [
    { id: 'all', label: 'All Batches', count: allBatches.length || '18K+' },
    { id: 'mybatches', label: 'My Batches', icon: Compass, count: myBatches.length },
    { id: 'jee', label: 'IIT-JEE', icon: Flame },
    { id: 'neet', label: 'NEET', icon: Sparkles },
    { id: 'class12', label: 'Class 12' },
    { id: 'class11', label: 'Class 11' },
    { id: 'class10', label: 'Class 10' },
    { id: 'class9', label: 'Class 9' },
    { id: 'vidyapeeth', label: 'Vidyapeeth', count: vidyapeethBatches.length || '2.2K+' },
    { id: 'dropper', label: 'Droppers' },
    { id: 'upsc', label: 'UPSC' },
  ];

  const activeGoalLabel = useMemo(() => {
    const classLabel =
      selectedClass !== 'all'
        ? selectedClass === 'dropper'
          ? 'Dropper Batch'
          : `Class ${selectedClass}`
        : '';
    const catObj = categories.find((c) => c.id === activeCategory);
    if (classLabel && activeCategory !== 'all') {
      return `${classLabel} · ${catObj?.label || activeCategory}`;
    }
    if (classLabel) {
      return `${classLabel} - CBSE & Boards`;
    }
    if (activeCategory === 'all') {
      return 'All Classes - CBSE, JEE & NEET';
    }
    return `${catObj?.label || activeCategory} · Study Cloud`;
  }, [activeCategory, selectedClass, allBatches.length, vidyapeethBatches.length, myBatches.length]);

  const featuredSpotlightBatch = useMemo(() => {
    return (
      filteredBatches.find((b) => (b.name || '').toLowerCase().includes('project 45')) ||
      filteredBatches[0] ||
      allBatches[0] ||
      null
    );
  }, [filteredBatches, allBatches]);

  return (
    <div className="min-h-screen flex bg-[var(--bg-primary)] text-[var(--text-primary)] transition-colors">
      {/* Persistent Collapsible Desktop Slidebar & Mobile Slide-Over Drawer */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={navigateToTab}
        onOpenThemes={() => setIsThemeModalOpen(true)}
        onOpenAbout={() => setIsAboutModalOpen(true)}
        onOpenShare={() => setIsShareModalOpen(true)}
        currentTheme={currentTheme}
        favoritesCount={favorites.length}
        downloadsCount={downloadsCount}
        unreadNotifications={unreadNotifications}
        adventureStats={{
          xp: adventureMetrics.xp,
          level: adventureMetrics.level,
          rank: adventureMetrics.rank,
          currentStreak: adventureMetrics.currentStreak,
        }}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isDesktopCollapsed={isDesktopSidebarCollapsed}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* App Header */}
        <Header
          currentTab={currentTab}
          onTabChange={navigateToTab}
          onOpenThemes={() => setIsThemeModalOpen(true)}
          onOpenAbout={() => setIsAboutModalOpen(true)}
          onOpenShare={() => setIsShareModalOpen(true)}
          onRefresh={async () => {
            await clearBatchCatalogCache();
            await loadBatches();
          }}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          isDesktopSidebarCollapsed={isDesktopSidebarCollapsed}
          onToggleDesktopSidebar={() => setIsDesktopSidebarCollapsed((prev) => !prev)}
          isRefreshing={isLoadingBatches}
          downloadsCount={downloadsCount}
          unreadNotifications={unreadNotifications}
        />

        {/* PWA Install Banner */}
        <PWAInstallBanner />

        {/* Offline Toast */}
        {!isOnline && (
          <div className="sticky top-[58px] z-20 flex items-center justify-center gap-2 bg-amber-500 py-1.5 px-3 text-xs font-bold text-white shadow-md">
            <WifiOff className="h-3.5 w-3.5" />
            <span>Offline Mode — Cached study batches and saved history are active.</span>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 pb-6">
          {currentTab === 'dashboard' ? (
            /* VIEW 0: STUDENT DASHBOARD */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <DashboardView
                adventureState={adventureState}
                watchHistory={watchHistory}
                onNavigateTab={navigateToTab}
                onResumeHistory={handleResumeHistoryItem}
              />
            </div>
          ) : currentTab === 'live' ? (
            /* VIEW 0B: LIVE CLASSROOM */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <LiveClassView />
            </div>
          ) : currentTab === 'dpp' ? (
            /* VIEW 0C: DAILY PRACTICE PROBLEMS (DPP) */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <DppView />
            </div>
          ) : currentTab === 'doubts' ? (
            /* VIEW 0D: DOUBT SOLVING CENTER */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <DoubtSolvingView />
            </div>
          ) : currentTab === 'notifications' ? (
            /* VIEW 0E: NOTIFICATIONS & ALERTS */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <NotificationsView />
            </div>
          ) : currentTab === 'profile' ? (
            /* VIEW 0F: STUDENT PROFILE & CERTIFICATES */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <ProfileView adventureState={adventureState} />
            </div>
          ) : currentTab === 'cart' ? (
            /* VIEW 0G: COURSE STORE & CHECKOUT */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <StoreCartView />
            </div>
          ) : currentTab === 'admin' ? (
            /* VIEW 0H: ADMIN CONTROL CONSOLE */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <AdminDashboardView />
            </div>
          ) : currentTab === 'pi' ? (
            /* VIEW 1A: PW PI PRO (OTT) WORKSPACE */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <PiView
                onActivityUpdate={() => setAdventureState(getAdventureState())}
                xp={adventureMetrics.xp}
                onPlayLecture={(lec) => {
                  setActiveLecture({
                    batchId: lec.batchId,
                    batchName: lec.batchName,
                    programId: lec.programId,
                    subjectId: lec.subjectId,
                    subjectName: lec.subjectName,
                    topicId: lec.topicId,
                    topicName: lec.topicName,
                    videoId: lec.videoId,
                    findKey: lec.findKey,
                    videoDetailsId: lec.videoDetailsId,
                    typeId: lec.typeId,
                    title: lec.title,
                    videoImg: lec.videoImg,
                    videoType: lec.videoType,
                    playType: lec.playType,
                    rawVideoUrl: lec.rawVideoUrl,
                  });
                  handleRefreshHistory();
                }}
              />
            </div>
          ) : currentTab === 'community' ? (
            /* VIEW 1B: STUDENT COMMUNITY & CHANNELS */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <CommunityView
                appControls={appControls}
                myBatches={myBatches}
                allBatches={allBatches}
                onSelectBatch={(batch) => setSelectedBatch(batch)}
              />
            </div>
          ) : currentTab === 'test' ? (
            /* VIEW 1C: TEST CBT PRACTICE & MOCK EXAM */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <TestView
                myBatches={myBatches}
                allBatches={allBatches}
                onActivityUpdate={() => setAdventureState(getAdventureState())}
              />
            </div>
          ) : currentTab === 'leaderboard' ? (
            /* VIEW 1C2: TOTAL XP LEADERBOARD */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <LeaderboardView
                adventureState={adventureState}
                onBrowseBatches={() => navigateToTab('batches')}
                onAttemptTests={() => navigateToTab('test')}
              />
            </div>
          ) : currentTab === 'khazana' ? (
            /* VIEW 1D: KHAZANA LECTURE VAULT */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <KhazanaExplorer
                adventureState={adventureState}
                onToggleLectureComplete={(params) => setAdventureState(toggleLectureCompleted(params))}
                onPlayLecture={(lec) => {
                  setActiveLecture({
                    batchId: lec.batchId,
                    batchName: lec.batchName,
                    programId: lec.programId,
                    subjectId: lec.subjectId,
                    subjectName: lec.subjectName,
                    topicId: lec.topicId,
                    topicName: lec.topicName,
                    videoId: lec.videoId,
                    findKey: lec.findKey,
                    videoDetailsId: lec.videoDetailsId,
                    typeId: lec.typeId,
                    title: lec.title,
                    videoImg: lec.videoImg,
                    videoType: lec.videoType,
                    playType: lec.playType,
                    rawVideoUrl: lec.rawVideoUrl,
                  });
                  handleRefreshHistory();
                }}
              />
            </div>
          ) : currentTab === 'downloads' ? (
          /* VIEW 1E: IN-APP OFFLINE DOWNLOADS VAULT */
          <div className="mx-auto max-w-6xl px-3 sm:px-5 py-4 sm:py-5">
            <DownloadsView
              onPlayOffline={(item) => playOfflineItem(item)}
              onBrowseBatches={() => navigateToTab('batches')}
            />
          </div>
          ) : currentTab === 'favorites' ? (
          /* VIEW 2: FAVORITES */
          <div className="mx-auto max-w-6xl px-3 sm:px-5 py-4 sm:py-5">
            <FavoritesView
              favoriteBatches={favoriteBatchItems}
              onToggleFavorite={handleToggleFavorite}
              onSelectBatch={(batch) => setSelectedBatch(batch)}
              onBrowseBatches={() => navigateToTab('batches')}
            />
          </div>
        ) : currentTab === 'history' ? (
          /* VIEW 3: WATCH HISTORY */
          <div className="mx-auto max-w-6xl px-3 sm:px-5 py-4 sm:py-5">
            <WatchHistoryView
              history={watchHistory}
              onPlayItem={handleResumeHistoryItem}
              onDeleteItem={handleDeleteHistoryItem}
              onClearHistory={handleClearHistory}
              onBrowseBatches={() => navigateToTab('batches')}
            />
          </div>
        ) : currentTab === 'settings' ? (
          /* VIEW 4: SETTINGS */
          <div className="mx-auto max-w-6xl px-3 sm:px-5 py-4 sm:py-5">
            <SettingsView
              currentTheme={currentTheme}
              fontScale={fontScale}
              onChangeFontScale={handleChangeFontScale}
              fontStyle={fontStyle}
              onChangeFontStyle={handleChangeFontStyle}
              onOpenThemes={() => setIsThemeModalOpen(true)}
              onOpenAbout={() => setIsAboutModalOpen(true)}
              onOpenAddBatch={() => setIsAddBatchModalOpen(true)}
              onResetAdventure={() => setAdventureState(resetAdventureProgress())}
              adventureStats={{
                xp: adventureMetrics.xp,
                level: adventureMetrics.level,
                rank: adventureMetrics.rank,
                currentStreak: adventureMetrics.currentStreak,
                completedCount: adventureMetrics.completedCount,
                enrolledCount: myBatches.length,
              }}
              appControls={appControls}
              onClearCache={async () => {
                await clearBatchCatalogCache();
                await loadBatches();
              }}
            />
          </div>
        ) : (
          /* VIEW 5: PW-STYLE LIGHT HOME & BATCHES DISCOVERY */
          <div className="w-full">
            {/* Top Sunburst Hero Section */}
            <section className="sc-hero-sunburst relative overflow-hidden pt-3.5 sm:pt-5 pb-10 sm:pb-12">
              <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6 space-y-3.5">
                {/* 1. Search Bar */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setDisplayCount(36);
                    }}
                    placeholder="Search for batches, exams (JEE, NEET), teachers, or class..."
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-2.5 sm:py-3 pl-10 pr-14 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] shadow-sm focus:border-[var(--primary-color)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/20 transition"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      aria-label="Clear search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* 2. Selected Class / Goal Selector Bar */}
                <div className="rounded-2xl border border-amber-200/70 bg-[var(--card-bg)]/85 backdrop-blur-md px-3.5 py-2.5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                        <Users className="h-4 w-4" />
                      </span>
                      <span className="font-['Sora'] text-xs sm:text-sm font-extrabold text-[var(--text-primary)] truncate">
                        {activeGoalLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsGoalPickerOpen((prev) => !prev)}
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs sm:text-sm font-extrabold text-[var(--primary-color)] hover:bg-[var(--primary-color)]/10 transition whitespace-nowrap shrink-0"
                    >
                      <span>{isGoalPickerOpen ? 'Done' : 'Change'}</span>
                      {isGoalPickerOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {isGoalPickerOpen && (
                    <div className="mt-3 pt-3 border-t border-[var(--card-border)] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-tertiary)] mb-1">
                          Class / Target
                        </label>
                        <select
                          value={selectedClass}
                          onChange={(e) => {
                            setSelectedClass(e.target.value);
                            setDisplayCount(36);
                          }}
                          className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
                        >
                          <option value="all">Class: All Classes</option>
                          <option value="12">Class 12</option>
                          <option value="11">Class 11</option>
                          <option value="10">Class 10</option>
                          <option value="9">Class 9</option>
                          <option value="dropper">Dropper</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-tertiary)] mb-1">
                          Medium / Language
                        </label>
                        <select
                          value={selectedLanguage}
                          onChange={(e) => {
                            setSelectedLanguage(e.target.value);
                            setDisplayCount(36);
                          }}
                          className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
                        >
                          <option value="all">Language: All Mediums</option>
                          <option value="hinglish">Hinglish</option>
                          <option value="hindi">Hindi</option>
                          <option value="english">English</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. VIEW OTHER BATCHES Quick Chips (clean spacing — never overlaps Text Art) */}
                <div className="flex items-center gap-3 pt-0.5">
                  <div className="shrink-0 text-[10px] font-extrabold uppercase leading-tight tracking-wider text-[var(--text-secondary)]">
                    VIEW OTHER
                    <br />
                    BATCHES
                  </div>
                  <div className="flex flex-1 items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {categories.map((cat) => {
                      const isActive = activeCategory === cat.id;
                      const Icon = cat.icon;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setActiveCategory(cat.id);
                            setDisplayCount(36);
                          }}
                          className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                            isActive
                              ? 'bg-slate-900 text-white shadow-sm'
                              : 'border border-amber-200/80 bg-[var(--card-bg)] text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)]'
                          }`}
                        >
                          {Icon && <Icon className="h-3.5 w-3.5" />}
                          <span>{cat.label}</span>
                          {cat.count !== undefined && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {cat.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Hero Text Art + Custom Vector Study Kit Showcase */}
                <div className="pt-3 sm:pt-4 flex flex-col items-center text-center">
                  {/* Improved 3D Extruded Text Art */}
                  <div className="relative select-none">
                    <h1 className="sc-text-art text-4xl sm:text-5xl lg:text-6xl font-black uppercase leading-none tracking-tight">
                      STUDY CLOUD
                    </h1>
                  </div>

                  {/* Clean Dark Sub-banner Pill */}
                  <div className="mt-2.5 inline-flex items-center justify-center rounded-full bg-slate-950 px-4 py-1 text-[10.5px] sm:text-xs font-extrabold uppercase tracking-[0.08em] text-amber-300 shadow-md">
                    ALL BATCHES · 100% FREE COMEBACK ACCESS
                  </div>

                  {/* Crisp Inline Vector Study Kit & Lightning Bolts */}
                  <div className="mt-4 flex items-center justify-center gap-4 sm:gap-8">
                    {/* Left Lightning Bolt */}
                    <svg
                      viewBox="0 0 64 84"
                      className="h-12 w-10 sm:h-16 sm:w-12 drop-shadow-[0_4px_10px_rgba(245,158,11,0.35)] -rotate-12"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="boltLeft" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#fef08a" />
                          <stop offset="100%" stopColor="#f59e0b" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M38 4L10 46h20l-6 34 30-44H34L38 4z"
                        fill="url(#boltLeft)"
                        stroke="#0f172a"
                        strokeWidth="3.5"
                        strokeLinejoin="round"
                      />
                    </svg>

                    {/* Center Study Kit Vector Podium */}
                    <svg
                      viewBox="0 0 220 135"
                      className="h-28 w-44 sm:h-36 sm:w-56 drop-shadow-[0_10px_18px_rgba(234,88,12,0.18)]"
                      aria-hidden="true"
                    >
                      {/* Orange circular podium */}
                      <ellipse cx="110" cy="117" rx="82" ry="13" fill="#ea580c" />
                      <ellipse cx="110" cy="113" rx="82" ry="11" fill="#fb923c" />
                      <ellipse cx="110" cy="112" rx="70" ry="7" fill="#fed7aa" />

                      {/* Clipboard behind */}
                      <rect x="64" y="14" width="92" height="98" rx="10" fill="#c2410c" stroke="#7c2d12" strokeWidth="2.5" />
                      <rect x="71" y="24" width="78" height="82" rx="5" fill="#fffbeb" />
                      <rect x="92" y="8" width="36" height="12" rx="4" fill="#334155" />
                      <circle cx="110" cy="48" r="14" fill="#0f172a" />
                      <text x="110" y="53" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="'Arial Rounded MT Bold', 'Arial Rounded', 'Nunito', sans-serif">
                        SC
                      </text>

                      {/* Highlighter box on left */}
                      <rect x="34" y="58" width="44" height="54" rx="6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
                      <rect x="40" y="64" width="7" height="34" rx="2" fill="#f43f5e" />
                      <rect x="49" y="62" width="7" height="36" rx="2" fill="#facc15" />
                      <rect x="58" y="64" width="7" height="34" rx="2" fill="#22c55e" />
                      <rect x="67" y="66" width="7" height="32" rx="2" fill="#3b82f6" />

                      {/* Dark Notebook center-front */}
                      <rect x="86" y="64" width="44" height="50" rx="5" fill="#0f172a" stroke="#334155" strokeWidth="2" />
                      <circle cx="108" cy="84" r="9" fill="#2563eb" />
                      <text x="108" y="87" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="800" fontFamily="'Arial Rounded MT Bold', 'Arial Rounded', 'Nunito', sans-serif">
                        NOTES
                      </text>

                      {/* Pencil Pouch on right */}
                      <rect x="136" y="82" width="52" height="29" rx="7" fill="#d97706" stroke="#78350f" strokeWidth="2" />
                      <rect x="142" y="89" width="40" height="7" rx="3" fill="#fef3c7" />
                    </svg>

                    {/* Right Lightning Bolt */}
                    <svg
                      viewBox="0 0 64 84"
                      className="h-12 w-10 sm:h-16 sm:w-12 drop-shadow-[0_4px_10px_rgba(245,158,11,0.35)] rotate-12"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="boltRight" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#fef08a" />
                          <stop offset="100%" stopColor="#f59e0b" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M38 4L10 46h20l-6 34 30-44H34L38 4z"
                        fill="url(#boltRight)"
                        stroke="#0f172a"
                        strokeWidth="3.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  {/* 5. Featured Spotlight Card */}
                  <div className="sc-spotlight-card mt-4 w-full max-w-2xl rounded-2xl p-4 sm:p-5 text-left">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-amber-600">
                          Study Cloud Spotlight · {allBatches.length > 0 ? `${allBatches.length.toLocaleString()} Batches` : 'Syncing...'}
                        </div>
                        <h2 className="font-['Sora'] text-base sm:text-xl font-black line-clamp-1">
                          {featuredSpotlightBatch ? featuredSpotlightBatch.name : 'PROJECT 45 · All Batches'}
                        </h2>
                        <p className="sc-spotlight-sub text-xs font-semibold line-clamp-1">
                          HD Lectures, DPP Notes, Khazana &amp; Free Batch Access
                        </p>
                        <div className="pt-1.5 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (featuredSpotlightBatch) {
                                setSelectedBatch(featuredSpotlightBatch);
                              }
                            }}
                            className="sc-card-cta rounded-full px-5 py-2 text-xs sm:text-sm font-extrabold shadow-sm transition active:scale-95 whitespace-nowrap"
                          >
                            Enroll Now
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentTab('leaderboard');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap"
                          >
                            <Trophy className="h-3.5 w-3.5 text-amber-600" />
                            <span className="tabular-nums">{adventureMetrics.xp} XP · Rank</span>
                          </button>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/90 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-900 tabular-nums whitespace-nowrap">
                            <Flame className="h-3.5 w-3.5 text-orange-600" />
                            <span>{adventureMetrics.currentStreak}d Streak</span>
                          </span>
                        </div>
                      </div>

                      {/* Large Lightning Bolt Accent */}
                      <svg
                        viewBox="0 0 64 84"
                        className="hidden sm:block h-20 w-16 shrink-0 drop-shadow-[0_6px_12px_rgba(245,158,11,0.35)]"
                        aria-hidden="true"
                      >
                        <path
                          d="M38 4L10 46h20l-6 34 30-44H34L38 4z"
                          fill="#facc15"
                          stroke="#0f172a"
                          strokeWidth="3.2"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>

              {/* Scalloped Wavy Divider */}
              <div className="pointer-events-none absolute inset-x-0 -bottom-px overflow-hidden leading-none">
                <svg
                  viewBox="0 0 1200 40"
                  preserveAspectRatio="none"
                  className="block h-5 sm:h-7 w-full"
                  aria-hidden="true"
                >
                  <path
                    d="M0,20 Q30,0 60,20 T120,20 T180,20 T240,20 T300,20 T360,20 T420,20 T480,20 T540,20 T600,20 T660,20 T720,20 T780,20 T840,20 T900,20 T960,20 T1020,20 T1080,20 T1140,20 T1200,20 L1200,40 L0,40 Z"
                    className="sc-wave-fill"
                  />
                </svg>
              </div>
            </section>

            {/* Warm Peach Batches Section */}
            <section className="sc-warm-band py-5 sm:py-7">
              <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6 space-y-4">
                {/* Section Header + Quick Workspace Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)]">
                      {activeCategory === 'mybatches'
                        ? 'My Enrolled Batches'
                        : activeCategory === 'all'
                        ? 'Explore All Batches'
                        : `${categories.find((c) => c.id === activeCategory)?.label || 'Filtered'} Batches`}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Showing <strong className="text-[var(--text-primary)] tabular-nums">{displayedBatches.length}</strong> of{' '}
                      <strong className="text-[var(--text-primary)] tabular-nums">{filteredBatches.length.toLocaleString()}</strong> batches
                      {searchQuery && (
                        <span>
                          {' '}· Search: <span className="font-semibold text-[var(--primary-color)]">"{searchQuery}"</span>
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentTab('khazana');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-[var(--card-bg)] px-3 py-2 text-xs font-extrabold text-amber-700 shadow-sm hover:bg-amber-50 transition whitespace-nowrap"
                    >
                      <Gem className="h-3.5 w-3.5 text-amber-600" />
                      <span>Khazana</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory('mybatches');
                        setDisplayCount(36);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-xs font-extrabold text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)] transition whitespace-nowrap"
                    >
                      <Compass className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                      <span>My Batches ({myBatches.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddBatchModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-90 transition active:scale-95 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Batch</span>
                    </button>
                  </div>
                </div>

                {/* Error Banner if catalog failed */}
                {batchError && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700">
                    <span>Could not refresh batch catalog: {batchError}</span>
                    <button
                      type="button"
                      onClick={() => loadBatches()}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 transition"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {/* Batches Grid (2-col mobile, 3-col tablet, 4-col desktop) */}
                {isLoadingBatches ? (
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] animate-pulse"
                      >
                        <div className="aspect-[16/10] w-full bg-[var(--bg-tertiary)]" />
                        <div className="p-3.5 space-y-2.5">
                          <div className="h-3 w-1/2 rounded bg-[var(--bg-tertiary)]" />
                          <div className="h-4 w-5/6 rounded bg-[var(--bg-tertiary)]" />
                          <div className="h-8 w-full rounded-xl bg-[var(--bg-tertiary)]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredBatches.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
                    <GraduationCap className="h-10 w-10 text-[var(--text-tertiary)] mb-2.5" />
                    <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                      No Batches Found
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)] max-w-sm">
                      We couldn't find any batches matching your filter. Try adjusting your keyword or
                      selecting "All Batches".
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveCategory('all');
                        setSelectedLanguage('all');
                        setSelectedClass('all');
                      }}
                      className="mt-4 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-90"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                    {displayedBatches.map((batch, idx) => (
                      <BatchCard
                        key={`${batch.batch_id}-${idx}`}
                        batch={batch}
                        isFavorite={favorites.includes(batch.batch_id)}
                        isEnrolled={adventureState.enrolledBatchIds.includes(batch.batch_id)}
                        onToggleFavorite={handleToggleFavorite}
                        onSelect={(b) => setSelectedBatch(b)}
                        onQuickPlay={(b) => setSelectedBatch(b)}
                      />
                    ))}
                  </div>
                )}

                {/* Load More Button */}
                {displayedBatches.length < filteredBatches.length && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setDisplayCount((prev) => prev + 36)}
                      className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)] hover:bg-[var(--bg-secondary)] transition active:scale-95"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                      <span>
                        Load More Batches ({(filteredBatches.length - displayedBatches.length).toLocaleString()} remaining)
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Batch Details Modal */}
      {selectedBatch && (
        <BatchDetailsModal
          batch={selectedBatch}
          isFavorite={favorites.includes(selectedBatch.batch_id)}
          onToggleFavorite={handleToggleFavorite}
          adventureState={adventureState}
          isEnrolled={
            adventureState.enrolledBatchIds.includes(selectedBatch.batch_id) ||
            adventureState.customBatches.some((b) => b.batch_id === selectedBatch.batch_id)
          }
          onToggleEnroll={(batchId) => setAdventureState(toggleEnrolledBatch(batchId))}
          onToggleLectureComplete={(params) => setAdventureState(toggleLectureCompleted(params))}
          onClose={() => setSelectedBatch(null)}
          onPlayLecture={(lec) => {
            setActiveLecture({
              batchId: lec.batchId,
              batchName: lec.batchName,
              programId: lec.programId,
              subjectId: lec.subjectId,
              subjectName: lec.subjectName,
              topicId: lec.topicId,
              topicName: lec.topicName,
              videoId: lec.videoId,
              findKey: lec.findKey,
              videoDetailsId: lec.videoDetailsId,
              typeId: lec.typeId,
              title: lec.title,
              videoImg: lec.videoImg,
              videoType: lec.videoType,
              playType: lec.playType,
              rawVideoUrl: lec.rawVideoUrl,
            });
            handleRefreshHistory();
          }}
          onSelectSubBatch={(subBatch) => setSelectedBatch(subBatch)}
          onAdventureUpdate={() => setAdventureState(getAdventureState())}
        />
      )}

      {/* Full Video Player Screen */}
      {activeLecture && (
        <VideoPlayerView
          lecture={activeLecture}
          onAdventureUpdate={() => setAdventureState(getAdventureState())}
          onBack={() => {
            setActiveLecture(null);
            setAdventureState(getAdventureState());
            handleRefreshHistory();
          }}
        />
      )}

      {/* Add Batch Modal */}
      {isAddBatchModalOpen && (
        <AddBatchModal
          onClose={() => setIsAddBatchModalOpen(false)}
          onAddBatch={(batch) => {
            setAdventureState(addCustomBatch(batch));
            setActiveCategory('mybatches');
          }}
        />
      )}

      {/* Theme & Typography Selector Modal */}
      {isThemeModalOpen && (
        <ThemeModal
          currentTheme={currentTheme}
          onSelectTheme={handleSelectTheme}
          fontScale={fontScale}
          onChangeFontScale={handleChangeFontScale}
          fontStyle={fontStyle}
          onChangeFontStyle={handleChangeFontStyle}
          onClose={() => setIsThemeModalOpen(false)}
        />
      )}

      {/* About Modal */}
      {isAboutModalOpen && <AboutModal onClose={() => setIsAboutModalOpen(false)} />}

      {/* Share & Promote Website Modal */}
      {isShareModalOpen && <ShareWebsiteModal onClose={() => setIsShareModalOpen(false)} />}

      {/* Global Lecture Download Center (Quality Picker + Progress Queue) */}
      <LectureDownloadCenter />

      {/* Global In-App PDF Reader Modal */}
      <PdfViewerModal />

      {/* Global Student Authentication Modal */}
      <AuthModal />

      {/* Draggable Floating AI Icon on Home Screen */}
      {!activeLecture && <FloatingStudyAi />}
      </div>
    </div>
  );
}
