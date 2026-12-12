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
  ArrowRight,
  BookOpenCheck,
  ClipboardCheck,
  Crown,
  Lock,
  Play,
  Sigma,
  Send,
  LibraryBig,
  Building2,
  CheckCircle2,
  Bot,
} from 'lucide-react';
import pwHeroStudyCloudImg from './assets/images/pw_hero_study_cloud_1796237636606.jpg';
import { AdventureState, BatchItem, WatchHistoryItem, ThemeId, NavTab, AppControls } from './types';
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
  openPdfViewer,
  prefetchPiHome,
  setStoredTheme,
  STUDY_CLOUD_TELEGRAM_URL,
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
import { StudyAiPanel } from './components/StudyAiPanel';
import { DashboardView } from './components/DashboardView';
import { LiveClassView } from './components/LiveClassView';
import { DppView } from './components/DppView';
import { DoubtSolvingView } from './components/DoubtSolvingView';
import { NotificationsView } from './components/NotificationsView';
import { ProfileView } from './components/ProfileView';
import { StoreCartView } from './components/StoreCartView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { HomeQuickToolsSection } from './components/HomeQuickToolsSection';
import { TelegramSplashModal } from './components/TelegramSplashModal';
import { InfinityAdGateModal } from './components/InfinityAdGateModal';
import { BooksLibraryView } from './components/BooksLibraryView';
import { InstitutesHubView } from './components/InstitutesHubView';
import { NextToppersView } from './components/NextToppersView';
import { PwMirrorView } from './components/PwMirrorView';
import { SelectionWayView } from './components/SelectionWayView';
import { InstitutePortalView } from './components/InstitutePortalView';
import { InstituteLockGate } from './components/InstituteLockGate';
import { LegalPoliciesView } from './components/LegalPoliciesView';
import {
  isInstituteUnlocked,
  subscribeInstituteLock,
} from './services/instituteLockService';
import {
  fetchInfinityAdStatus,
  getLocalInfinityUnlock,
  verifyInfinityAccessKey,
} from './services/infinityAdService';
import { registerDownloadActionHandlers } from './services/lectureDownloadManager';
import {
  getOfflineLectureRecord,
  listOfflineLectureMeta,
  OfflineLectureMeta,
  subscribeOfflineVault,
} from './services/offlineLectureDb';
import { syncLeaderboardScore } from './services/adventureService';

const VALID_NAV_TABS: NavTab[] = [
  'dashboard',
  'ai-guru',
  'batches',
  'next-toppers',
  'next-toppers-ai',
  'next-toppers-downloads',
  'selection-way-ai',
  'pw-mirror',
  'inst-rwa',
  'inst-selection-way',
  'inst-mission-jeet',
  'inst-yes-officer',
  'inst-study-fun',
  'inst-futurekul',
  'inst-master-sahab',
  'inst-vibrant',
  'inst-sachin-academy',
  'live',
  'khazana',
  'pi',
  'dpp',
  'books',
  'institutes',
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
  'privacy-policy',
  'disclaimer',
  'terms-conditions',
  'copyright',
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
  const [isSearchFocused, setIsSearchFocused] = useState(false);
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
  const [showTelegramSplash, setShowTelegramSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !sessionStorage.getItem('studycloud_tg_splash_seen');
    } catch {
      return true;
    }
  });
  const [currentTheme, setCurrentTheme] = useState<ThemeId>('light');
  const [appControls, setAppControls] = useState<AppControls | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isGoalPickerOpen, setIsGoalPickerOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [infinityUnlock, setInfinityUnlock] = useState(() => getLocalInfinityUnlock());
  const [showKhazanaAdGate, setShowKhazanaAdGate] = useState(false);
  const [verifyBannerMsg, setVerifyBannerMsg] = useState<string | null>(null);

  // Pagination for large 18k batch catalog
  const [displayCount, setDisplayCount] = useState(36);
  const [instUnlocked, setInstUnlocked] = useState<boolean>(() => isInstituteUnlocked());

  useEffect(() => {
    return subscribeInstituteLock(() => {
      setInstUnlocked(isInstituteUnlocked());
    });
  }, []);

  const playOfflineItem = (item: OfflineLectureMeta) => {
    const isNtOffline =
      item.branch === 'next-toppers' ||
      /next toppers|next_toppers|aarambh|abhay|nirbhay|prarambh/i.test(
        `${item.batchName || ''} ${item.fileName || ''}`
      );
    if (isNtOffline && !isInstituteUnlocked()) {
      navigateToTab('next-toppers-downloads');
      return;
    }
    if (item.format === 'pdf') {
      void getOfflineLectureRecord(item.id).then((rec) => {
        if (rec?.blob) {
          const blobUrl = URL.createObjectURL(rec.blob);
          openPdfViewer(blobUrl, item.fileName || `${item.title}.pdf`);
        }
      });
      return;
    }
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

  // Initialize theme, fixed typography, favorites, history, offline vault count, and controls
  useEffect(() => {
    const savedTheme = getStoredTheme();
    setCurrentTheme(savedTheme);
    setStoredTheme(savedTheme);

    // Enforce locked clean typography across sessions
    document.documentElement.style.fontSize = '16px';
    document.documentElement.removeAttribute('data-font-style');
    try {
      localStorage.removeItem('studycloud_font_scale_v1');
      localStorage.removeItem('studycloud_font_style_v1');
    } catch {
      // ignore
    }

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

    void fetchInfinityAdStatus()
      .then((status) => {
        setInfinityUnlock({ unlocked: status.unlocked, expiresAt: status.expiresAt });
      })
      .catch(() => {});

    // Auto-verify ?sc_verify_key=... callback from external shortener
    try {
      const url = new URL(window.location.href);
      const callbackKey = url.searchParams.get('sc_verify_key');
      if (callbackKey) {
        url.searchParams.delete('sc_verify_key');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        void verifyInfinityAccessKey(callbackKey)
          .then((res) => {
            setInfinityUnlock({ unlocked: true, expiresAt: res.expiresAt });
            setVerifyBannerMsg(
              `Infinity Pro unlocked free for ${res.unlockHours} hours! Khazana & Complimentary Batches are ready.`
            );
          })
          .catch(() => {
            setVerifyBannerMsg(
              'Access key verification failed or expired. Please generate a fresh key.'
            );
          });
      }
    } catch {
      // ignore URL parsing error
    }

    const onInfinityUnlocked = (e: Event) => {
      const exp = Number((e as CustomEvent)?.detail?.expiresAt || 0);
      if (exp > Date.now()) {
        setInfinityUnlock({ unlocked: true, expiresAt: exp });
      }
    };
    window.addEventListener('studycloud-infinity-unlocked', onInfinityUnlocked);

    return () => {
      unsubVault();
      window.clearTimeout(idlePiTimer);
      window.removeEventListener('studycloud-infinity-unlocked', onInfinityUnlocked);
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
    if (!isInstituteUnlocked() && item.batchId?.startsWith('nt_')) {
      navigateToTab('next-toppers');
      return;
    }
    if (!isInstituteUnlocked() && item.batchId?.startsWith('inst_')) {
      const rest = item.batchId.slice(5);
      const instId = rest.split('_')[0];
      if (instId) {
        navigateToTab(`inst-${instId}` as NavTab);
        return;
      }
      navigateToTab('institutes');
      return;
    }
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

  const searchSuggestions = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return filteredBatches.slice(0, 6);
  }, [filteredBatches, searchQuery]);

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

        {/* Key Verification Callback Banner */}
        {verifyBannerMsg && (
          <div className="mx-3 sm:mx-5 lg:mx-6 mt-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              <span className="truncate">{verifyBannerMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setVerifyBannerMsg(null)}
              className="shrink-0 rounded-lg px-2 py-1 hover:bg-emerald-500/15"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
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
          ) : currentTab === 'books' ? (
            /* VIEW 0C2: FREE BOOKS & MODULES LIBRARY */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              {!instUnlocked ? (
                <InstituteLockGate
                  title="Free Books Library Locked"
                  onUnlocked={() => setInstUnlocked(true)}
                  onBack={() => navigateToTab('batches')}
                />
              ) : (
                <BooksLibraryView />
              )}
            </div>
          ) : currentTab === 'institutes' ? (
            /* VIEW 0C3: MULTI-INSTITUTE COACHING HUB */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              {!instUnlocked ? (
                <InstituteLockGate
                  title="Coaching Institutes Hub Locked"
                  onUnlocked={() => setInstUnlocked(true)}
                  onBack={() => navigateToTab('batches')}
                />
              ) : (
                <InstitutesHubView
                  onOpenBooks={() => navigateToTab('books')}
                  onOpenNextToppers={() => navigateToTab('next-toppers')}
                  onOpenPwMirror={() => navigateToTab('pw-mirror')}
                  onOpenSelectionWay={() => navigateToTab('selection-way-ai')}
                  onSelectTab={navigateToTab}
                />
              )}
            </div>
          ) : currentTab === 'next-toppers' ||
            currentTab === 'next-toppers-ai' ||
            currentTab === 'next-toppers-downloads' ? (
            /* VIEW 0C4: IN-APP NEXT TOPPERS SEPARATE BRANCH (BATCHES, AI, DOWNLOADS) */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              {!instUnlocked ? (
                <InstituteLockGate
                  title="Next Toppers Branch Locked"
                  onUnlocked={() => setInstUnlocked(true)}
                  onBack={() => navigateToTab('batches')}
                />
              ) : (
                <NextToppersView
                  initialSubTab={
                    currentTab === 'next-toppers-ai'
                      ? 'ai'
                      : currentTab === 'next-toppers-downloads'
                      ? 'downloads'
                      : 'batches'
                  }
                  onSubTabChange={(sub) =>
                    navigateToTab(
                      sub === 'ai'
                        ? 'next-toppers-ai'
                        : sub === 'downloads'
                        ? 'next-toppers-downloads'
                        : 'next-toppers'
                    )
                  }
                  onPlayLecture={(lec) => {
                    setActiveLecture(lec);
                    handleRefreshHistory();
                  }}
                  onPlayOffline={(item) => playOfflineItem(item)}
                />
              )}
            </div>
          ) : currentTab === 'selection-way-ai' ? (
            /* VIEW 0C4B: DEDICATED SELECTION WAY & EXAM AI */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              {!instUnlocked ? (
                <InstituteLockGate
                  title="Selection Way AI Locked"
                  onUnlocked={() => setInstUnlocked(true)}
                  onBack={() => navigateToTab('batches')}
                />
              ) : (
                <SelectionWayView />
              )}
            </div>
          ) : currentTab === 'pw-mirror' ? (
            /* VIEW 0C5: IN-APP PW BACKUP / PW MIRROR PORTAL */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              {!instUnlocked ? (
                <InstituteLockGate
                  title="PW Backup & Mirror Locked"
                  onUnlocked={() => setInstUnlocked(true)}
                  onBack={() => navigateToTab('batches')}
                />
              ) : (
                <PwMirrorView
                  onPlayLecture={(lec) => {
                    setActiveLecture(lec);
                    handleRefreshHistory();
                  }}
                />
              )}
            </div>
          ) : currentTab.startsWith('inst-') ? (
            /* VIEW 0C6: IN-APP MULTI-INSTITUTE PORTALS (RWA, MISSION JEET, SCIENCE & FUN, ETC.) */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              {!instUnlocked ? (
                <InstituteLockGate
                  title="Coaching Institute Portal Locked"
                  onUnlocked={() => setInstUnlocked(true)}
                  onBack={() => navigateToTab('batches')}
                />
              ) : (
                <InstitutePortalView
                  key={currentTab}
                  instituteId={currentTab.replace(/^inst-/, '')}
                  onPlayLecture={(lec) => {
                    setActiveLecture(lec);
                    handleRefreshHistory();
                  }}
                />
              )}
            </div>
          ) : currentTab === 'ai-guru' ? (
            /* VIEW 0D0: HOME AI GURU EXPERIENCE */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              <StudyAiPanel
                variant="page"
                aiPersona="study-cloud"
                scopeKey="home:global"
                onClose={() => navigateToTab('batches')}
              />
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
            /* VIEW 1D: KHAZANA LECTURE VAULT (INFINITY PRO AD UNLOCK) */
            <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5">
              {!infinityUnlock.unlocked ? (
                <div className="mx-auto max-w-2xl rounded-3xl border border-[#5A4BDA]/30 bg-[var(--card-bg)] p-6 sm:p-8 text-center shadow-lg space-y-5">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5A4BDA] to-amber-500 text-white shadow-md">
                    <Crown className="h-8 w-8" />
                  </div>
                  <div className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1 text-xs font-extrabold text-amber-500">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Infinity Pro Feature · Watch 1 Ad to Unlock</span>
                    </div>
                    <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                      Unlock Khazana Recorded Faculty Archive
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-lg mx-auto">
                      Khazana ke sabhi star faculty lectures aur chapter notes unlock karne ke liye ek chhota sponsor ad dekhein. Ek baar ad dekhne par 24 hours ke liye Infinity Pro free unlock ho jayega!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowKhazanaAdGate(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#5A4BDA] hover:bg-[#4B3CC4] px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Watch Ad &amp; Unlock Khazana Free</span>
                  </button>
                </div>
              ) : (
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
              )}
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
        ) : currentTab === 'privacy-policy' ||
          currentTab === 'disclaimer' ||
          currentTab === 'terms-conditions' ||
          currentTab === 'copyright' ? (
          /* VIEW 4B: LEGAL POLICIES (PRIVACY, DISCLAIMER, TERMS, COPYRIGHT 2026) */
          <div className="mx-auto max-w-6xl px-3 sm:px-5 py-4 sm:py-5">
            <LegalPoliciesView
              initialDoc={currentTab}
              onSelectDoc={(doc) => navigateToTab(doc)}
              onBack={() => navigateToTab('batches')}
            />
          </div>
        ) : (
          /* VIEW 5: PHYSICS WALLAH (PW.LIVE) WEBSITE HOME & BATCHES DISCOVERY */
          <div className="w-full">
            {/* 1. PW Two-Column Hero & Prominent Search */}
            <section className="pw-hero-backdrop border-b border-[var(--card-border)] py-6 sm:py-9 lg:py-11">
              <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6 space-y-6">
                {/* Search Bar + Class/Goal Quick Picker Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                  {/* Search Bar + Live Suggestions */}
                  <div className="lg:col-span-8 relative z-30">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onFocus={() => setIsSearchFocused(true)}
                      onBlur={() => window.setTimeout(() => setIsSearchFocused(false), 180)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setIsSearchFocused(false);
                        }
                      }}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setIsSearchFocused(true);
                        setDisplayCount(36);
                      }}
                      placeholder="Search batches, exams (JEE, NEET, UPSC), teachers, or class..."
                      className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-3 pl-10 pr-12 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] shadow-sm focus:border-[var(--primary-color)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/20 transition"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setIsSearchFocused(false);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        aria-label="Clear search"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {isSearchFocused && searchQuery.trim().length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1.5 shadow-xl">
                        {searchSuggestions.length > 0 ? (
                          searchSuggestions.map((batch) => (
                            <button
                              key={`suggest-${batch.batch_id}`}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setSelectedBatch(batch);
                                setIsSearchFocused(false);
                              }}
                              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-secondary)] transition"
                            >
                              {batch.photo ? (
                                <img
                                  src={batch.photo}
                                  alt={batch.name}
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-12 shrink-0 rounded-md object-cover bg-[var(--bg-tertiary)]"
                                />
                              ) : (
                                <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                                  <GraduationCap className="h-4 w-4" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="font-['Sora'] text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                                  {batch.name}
                                </div>
                                <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                  {[batch.exam, batch.class ? `Class ${batch.class}` : '', batch.language]
                                    .filter(Boolean)
                                    .join(' · ') || 'Open Batch'}
                                </div>
                              </div>
                            </button>
                          ))
                        ) : (
                          <div className="px-3 py-3 text-center text-xs text-[var(--text-secondary)]">
                            No batches matching "{searchQuery}"
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Goal / Class Selector */}
                  <div className="lg:col-span-4 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Users className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                        <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                          {activeGoalLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsGoalPickerOpen((prev) => !prev)}
                        className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-[var(--primary-color)] hover:bg-[var(--primary-color)]/10 transition whitespace-nowrap shrink-0"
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
                      <div className="mt-2.5 pt-2.5 border-t border-[var(--card-border)] grid grid-cols-2 gap-2">
                        <select
                          aria-label="Class or target"
                          value={selectedClass}
                          onChange={(e) => {
                            setSelectedClass(e.target.value);
                            setDisplayCount(36);
                          }}
                          className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
                        >
                          <option value="all">All Classes</option>
                          <option value="12">Class 12</option>
                          <option value="11">Class 11</option>
                          <option value="10">Class 10</option>
                          <option value="9">Class 9</option>
                          <option value="dropper">Dropper</option>
                        </select>
                        <select
                          aria-label="Language medium"
                          value={selectedLanguage}
                          onChange={(e) => {
                            setSelectedLanguage(e.target.value);
                            setDisplayCount(36);
                          }}
                          className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
                        >
                          <option value="all">All Mediums</option>
                          <option value="hinglish">Hinglish</option>
                          <option value="hindi">Hindi</option>
                          <option value="english">English</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                {/* Hero 2-Column Split */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
                  {/* Left Editorial Headline & Primary Actions */}
                  <div className="lg:col-span-7 flex flex-col justify-center space-y-4">
                    <p className="text-xs sm:text-sm font-bold text-[var(--primary-color)]">
                      Study Cloud · India&apos;s Free Learning Ecosystem
                    </p>

                    <h1
                      className="font-['Sora'] text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-[var(--text-primary)] leading-[1.15]"
                      style={{ textWrap: 'balance' }}
                    >
                      Bharat&apos;s Trusted &amp;{' '}
                      <span className="text-[var(--primary-color)]">Free</span> Learning Platform
                    </h1>

                    <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl leading-relaxed">
                      Unlock your potential across JEE, NEET, Boards &amp; UPSC with 18,000+ free
                      batches, Khazana faculty lectures, Pi OTT playlists, Daily DPPs, and CBT Mock
                      Tests.
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          document
                            .getElementById('batches-catalog')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="sc-card-cta inline-flex items-center gap-2 rounded-lg px-5 py-3 text-xs sm:text-sm font-bold shadow-sm transition active:scale-[0.98] whitespace-nowrap"
                      >
                        <span>Explore Batches</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => navigateToTab('ai-guru')}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#4F46E5]/35 bg-[#EEF2FF] px-4 py-3 text-xs sm:text-sm font-bold text-[#4F46E5] hover:bg-[#4F46E5] hover:text-white transition whitespace-nowrap"
                      >
                        <Bot className="h-4 w-4" />
                        <span>AI Guru</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigateToTab('pi')}
                        className="inline-flex items-center gap-2 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
                      >
                        <Sigma className="h-4 w-4 text-[var(--primary-color)]" />
                        <span>Open Pi OTT</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigateToTab('leaderboard')}
                        className="inline-flex items-center gap-2 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-3 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap tabular-nums"
                      >
                        <Trophy className="h-4 w-4 text-amber-500" />
                        <span>{adventureMetrics.xp} XP</span>
                        <span aria-hidden="true" className="text-[var(--text-tertiary)]">·</span>
                        <Flame className="h-4 w-4 text-orange-500" />
                        <span>{adventureMetrics.currentStreak}d</span>
                      </button>
                    </div>
                  </div>

                  {/* Right Visual Showcase + Featured Spotlight Card */}
                  <div className="lg:col-span-5 flex flex-col">
                    <div className="pw-spotlight-card flex-1 flex flex-col overflow-hidden rounded-2xl">
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-[#EEF2FF] via-[#F5F3FF] to-[#FEF3C7]">
                        <img
                          src={pwHeroStudyCloudImg}
                          alt="Study Cloud Interactive Classroom & Concept Learning"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4 gap-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-[var(--primary-color)]">
                              Featured Batch ·{' '}
                              {allBatches.length > 0
                                ? `${allBatches.length.toLocaleString()} Batches`
                                : 'Syncing...'}
                            </p>
                            <h2 className="mt-0.5 font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)] line-clamp-1">
                              {featuredSpotlightBatch
                                ? featuredSpotlightBatch.name
                                : 'PROJECT 45 · All Batches'}
                            </h2>
                            <p className="sc-spotlight-sub text-xs line-clamp-1">
                              HD Lectures, PDF Notes, Daily DPPs &amp; Free Access
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (featuredSpotlightBatch) {
                                setSelectedBatch(featuredSpotlightBatch);
                              }
                            }}
                            className="sc-card-cta shrink-0 rounded-lg px-4 py-2 text-xs font-bold shadow-sm transition active:scale-95 whitespace-nowrap"
                          >
                            Enroll Now
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Full-Width 4-Column PW Stats Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--card-border)] rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)]">
                  <div className="px-4 py-3.5 text-center sm:text-left">
                    <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--primary-color)] tabular-nums">
                      18,000+
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Live &amp; Recorded Batches
                    </div>
                  </div>
                  <div className="px-4 py-3.5 text-center sm:text-left">
                    <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
                      2,200+
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Vidyapeeth Learning Centers
                    </div>
                  </div>
                  <div className="px-4 py-3.5 text-center sm:text-left">
                    <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-emerald-600 tabular-nums">
                      100% Free
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      PDF Notes, DPPs &amp; CBT Tests
                    </div>
                  </div>
                  <div className="px-4 py-3.5 text-center sm:text-left">
                    <div className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
                      24×7 AI
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Instant Doubt Solving Support
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. PW Signature "Exam Categories" Grid */}
            <section className="bg-[var(--bg-primary)] border-b border-[var(--card-border)] py-6 sm:py-8">
              <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div>
                    <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                      Exam Categories
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                      Study Cloud prepares students across competitive exams, boards, and Vidyapeeth streams.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('all');
                      setDisplayCount(36);
                    }}
                    className="self-start sm:self-auto text-xs font-bold text-[var(--primary-color)] hover:underline whitespace-nowrap"
                  >
                    View All Categories
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
                  {categories.map((cat) => {
                    const isActive = activeCategory === cat.id;
                    const Icon = cat.icon || GraduationCap;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveCategory(cat.id);
                          setDisplayCount(36);
                          document
                            .getElementById('batches-catalog')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                          isActive
                            ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/8 shadow-sm'
                            : 'border-[var(--card-border)] bg-[var(--card-bg)] hover:border-[var(--primary-color)]/50 hover:shadow-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                              isActive
                                ? 'bg-[var(--primary-color)] text-white'
                                : 'bg-[var(--bg-tertiary)] text-[var(--primary-color)]'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          {cat.count !== undefined && (
                            <span className="font-mono text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                              {cat.count}
                            </span>
                          )}
                        </div>
                        <div className="mt-3">
                          <div className="font-['Sora'] text-xs sm:text-sm font-extrabold text-[var(--text-primary)] truncate">
                            {cat.label}
                          </div>
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary-color)]">
                            <span>Explore</span>
                            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. Continue Watching, Quick Hub, Explorer & Explore All Batches */}
            <section className="pw-section-band py-6 sm:py-8">
              <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6 space-y-6">
                <HomeQuickToolsSection
                  watchHistory={watchHistory}
                  downloadsCount={downloadsCount}
                  onResumeHistory={handleResumeHistoryItem}
                  onNavigateTab={navigateToTab}
                  onOpenAddBatch={() => setIsAddBatchModalOpen(true)}
                  onPlayQuickEpisode={(lec) => {
                    setActiveLecture(lec);
                    handleRefreshHistory();
                  }}
                />

                {/* Section Header + Quick Workspace Actions */}
                <div
                  id="batches-catalog"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1"
                >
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
                      onClick={() => navigateToTab('khazana')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
                    >
                      <Compass className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                      <span>My Batches ({myBatches.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddBatchModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary-color)] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 transition active:scale-95 whitespace-nowrap"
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

                {/* Batches Grid */}
                {isLoadingBatches ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex flex-col overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] animate-pulse"
                      >
                        <div className="aspect-[16/9] w-full bg-[var(--bg-tertiary)]" />
                        <div className="p-4 space-y-2.5">
                          <div className="h-3 w-1/2 rounded bg-[var(--bg-tertiary)]" />
                          <div className="h-4 w-5/6 rounded bg-[var(--bg-tertiary)]" />
                          <div className="h-9 w-full rounded-lg bg-[var(--bg-tertiary)]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredBatches.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
                    <GraduationCap className="h-10 w-10 text-[var(--text-tertiary)] mb-2.5" />
                    <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                      No Batches Found
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)] max-w-sm">
                      We couldn&apos;t find any batches matching your filter. Try adjusting your
                      keyword or selecting &quot;All Batches&quot;.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveCategory('all');
                        setSelectedLanguage('all');
                        setSelectedClass('all');
                      }}
                      className="mt-4 rounded-lg bg-[var(--primary-color)] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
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
                      className="flex items-center gap-2 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition active:scale-95"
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

            {/* 4. PW Free Study Resources Section */}
            <section className="bg-[var(--bg-primary)] border-t border-[var(--card-border)] py-7 sm:py-9">
              <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6 space-y-5">
                <div>
                  <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                    Study Resources
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    A complete digital toolkit for daily practice, mock CBT exams, and concept revision.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <button
                    type="button"
                    onClick={() => navigateToTab('dpp')}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                        <BookOpenCheck className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                        Daily DPP Sheets
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        Practice daily objective &amp; subjective sheets with instant solution checks.
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary-color)]">
                      <span>Open DPP</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab('books')}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600">
                        <LibraryBig className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                        Free Books &amp; Modules
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        Search 4,760+ free NCERTs, reference books, PW modules &amp; PYQ banks.
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary-color)]">
                      <span>Browse Books</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab('institutes')}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                        Institutes Learning Hub
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        Open Next Toppers, RWA, Selection Bee, Unacademy, Vibrant &amp; more portals.
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary-color)]">
                      <span>Open Institutes Hub</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab('test')}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                        <ClipboardCheck className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                        CBT Mock Test Series
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        Attempt timed NTA-pattern chapter tests, full syllabus tests &amp; AI quizzes.
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary-color)]">
                      <span>Attempt Tests</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab('khazana')}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
                        <Gem className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                        Khazana Faculty Archive
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        Browse complete chapter-wise lecture series taught by top faculty mentors.
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary-color)]">
                      <span>Explore Khazana</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateToTab('pi')}
                    className="group flex flex-col justify-between rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                        <Sigma className="h-5 w-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                        Pi Pro OTT Vault
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        Watch high-yield concept shots, curated playlists &amp; instant topic explainers.
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary-color)]">
                      <span>Launch Pi OTT</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {/* 5. Authentic PW-Style Multi-Column Footer */}
            <footer className="bg-[var(--bg-secondary)] border-t border-[var(--card-border)] py-8">
              <div className="mx-auto max-w-7xl px-3 sm:px-5 lg:px-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pb-6 border-b border-[var(--card-border)]">
                  <div className="space-y-2.5">
                    <div className="font-['Sora'] text-lg font-extrabold text-[var(--text-primary)]">
                      Study Cloud
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Free educational streaming portal for JEE, NEET, Board Exams, UPSC &amp;
                      Vidyapeeth students. Learn, practice, and track progress seamlessly.
                    </p>
                    <a
                      href={STUDY_CLOUD_TELEGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#229ED9] hover:underline"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Join Official Telegram (@study_cloud)</span>
                    </a>
                  </div>

                  <div className="space-y-2">
                    <div className="font-['Sora'] text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                      Exam Streams
                    </div>
                    <div className="flex flex-col items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                      {[
                        { id: 'jee', label: 'IIT-JEE Preparation' },
                        { id: 'neet', label: 'NEET Medical' },
                        { id: 'class12', label: 'Class 12 Boards' },
                        { id: 'vidyapeeth', label: 'Vidyapeeth Centers' },
                        { id: 'upsc', label: 'UPSC Civil Services' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveCategory(item.id);
                            setDisplayCount(36);
                            document
                              .getElementById('batches-catalog')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="hover:text-[var(--primary-color)] transition"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-['Sora'] text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                      Learning Workspace
                    </div>
                    <div className="flex flex-col items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                      {[
                        { id: 'next-toppers' as NavTab, label: 'Next Toppers' },
                        { id: 'pw-mirror' as NavTab, label: 'PW Backup Mirror' },
                        { id: 'pi' as NavTab, label: 'Pi Pro OTT' },
                        { id: 'khazana' as NavTab, label: 'Khazana Vault' },
                        { id: 'books' as NavTab, label: 'Free Books Library' },
                        { id: 'institutes' as NavTab, label: 'Institutes Hub' },
                        { id: 'test' as NavTab, label: 'CBT Test Series' },
                        { id: 'downloads' as NavTab, label: 'Download Junction' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateToTab(item.id)}
                          className="hover:text-[var(--primary-color)] transition"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-['Sora'] text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                      Legal &amp; Preferences
                    </div>
                    <div className="flex flex-col items-start gap-1.5 text-xs text-[var(--text-secondary)]">
                      <button
                        type="button"
                        onClick={() => navigateToTab('privacy-policy')}
                        className="hover:text-[var(--primary-color)] transition"
                      >
                        Privacy Policy
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateToTab('disclaimer')}
                        className="hover:text-[var(--primary-color)] transition"
                      >
                        Disclaimer &amp; DMCA
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateToTab('terms-conditions')}
                        className="hover:text-[var(--primary-color)] transition"
                      >
                        Terms &amp; Conditions
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateToTab('copyright')}
                        className="hover:text-[var(--primary-color)] transition"
                      >
                        Copyright &copy; 2026
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsThemeModalOpen(true)}
                        className="hover:text-[var(--primary-color)] transition"
                      >
                        Appearance &amp; Theme
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsShareModalOpen(true)}
                        className="hover:text-[var(--primary-color)] transition"
                      >
                        Share Study Cloud
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAboutModalOpen(true)}
                        className="hover:text-[var(--primary-color)] transition"
                      >
                        About Study Cloud
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[var(--text-tertiary)]">
                  <span>Copyright &copy; 2026 Study Cloud. All rights reserved.</span>
                  <div className="flex flex-wrap items-center gap-3">
                    <a href="/privacy-policy.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--primary-color)] transition">
                      Privacy Policy
                    </a>
                    <span aria-hidden="true">·</span>
                    <a href="/disclaimer.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--primary-color)] transition">
                      Disclaimer
                    </a>
                    <span aria-hidden="true">·</span>
                    <a href="/terms-and-conditions.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--primary-color)] transition">
                      Terms &amp; Conditions
                    </a>
                    <span aria-hidden="true">·</span>
                    <a href="/copyright.html" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--primary-color)] transition">
                      Copyright Notice
                    </a>
                  </div>
                </div>
              </div>
            </footer>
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

      {/* Theme Selector Modal */}
      {isThemeModalOpen && (
        <ThemeModal
          currentTheme={currentTheme}
          onSelectTheme={handleSelectTheme}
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

      {/* Telegram Join Splash Popup on Website Open */}
      <TelegramSplashModal
        open={showTelegramSplash && !activeLecture}
        onClose={() => {
          setShowTelegramSplash(false);
          try {
            sessionStorage.setItem('studycloud_tg_splash_seen', '1');
          } catch {
            // ignore
          }
        }}
      />

      {/* Infinity Pro Ad Unlock Modal (Standalone Khazana Vault) */}
      <InfinityAdGateModal
        open={showKhazanaAdGate}
        featureLabel="Khazana Vault (Infinity Pro)"
        onClose={() => setShowKhazanaAdGate(false)}
        onUnlocked={(expiresAt) => {
          setInfinityUnlock({ unlocked: true, expiresAt });
          setShowKhazanaAdGate(false);
        }}
      />

      {/* Draggable Floating AI Icon (Switches AI mentor automatically per branch) */}
      {!activeLecture && <FloatingStudyAi currentTab={currentTab} />}
      </div>
    </div>
  );
}
