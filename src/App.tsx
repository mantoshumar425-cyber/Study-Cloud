import { Suspense, lazy, useState, useEffect, useMemo } from 'react';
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
  LibraryBig,
  Building2,
  CheckCircle2,
  Bot,
  Palette,
  Bell,
  FolderDown,
  SlidersHorizontal,
} from 'lucide-react';
import studyCloudAtelierHeroImg from './assets/images/study_cloud_atelier_hero_1797277922890.jpg';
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
} from './services/batchService';
import {
  addCustomBatch,
  getAdventureMetrics,
  getAdventureState,
  resetAdventureProgress,
  syncLeaderboardScore,
  toggleEnrolledBatch,
  toggleLectureCompleted,
} from './services/adventureService';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { BatchCard } from './components/BatchCard';
import { Sidebar } from './components/Sidebar';
import { FloatingStudyAi } from './components/FloatingStudyAi';
import { AuthModal } from './components/AuthModal';
import { HomeQuickToolsSection } from './components/HomeQuickToolsSection';
import { InstituteLockGate } from './components/InstituteLockGate';
import { VideoPlayerView, type ActiveLectureInput } from './components/VideoPlayerView';
import { LectureDownloadCenter } from './components/LectureDownloadCenter';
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

// Route-level & heavy modal code splitting for world-class initial boot speed
const BatchDetailsModal = lazy(() =>
  import('./components/BatchDetailsModal').then((m) => ({ default: m.BatchDetailsModal }))
);
const ThemeModal = lazy(() =>
  import('./components/ThemeModal').then((m) => ({ default: m.ThemeModal }))
);
const AboutModal = lazy(() =>
  import('./components/AboutModal').then((m) => ({ default: m.AboutModal }))
);
const AddBatchModal = lazy(() =>
  import('./components/AddBatchModal').then((m) => ({ default: m.AddBatchModal }))
);
const FavoritesView = lazy(() =>
  import('./components/FavoritesView').then((m) => ({ default: m.FavoritesView }))
);
const WatchHistoryView = lazy(() =>
  import('./components/WatchHistoryView').then((m) => ({ default: m.WatchHistoryView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const KhazanaExplorer = lazy(() =>
  import('./components/KhazanaExplorer').then((m) => ({ default: m.KhazanaExplorer }))
);
const PiView = lazy(() =>
  import('./components/PiView').then((m) => ({ default: m.PiView }))
);
const CommunityView = lazy(() =>
  import('./components/CommunityView').then((m) => ({ default: m.CommunityView }))
);
const TestView = lazy(() =>
  import('./components/TestView').then((m) => ({ default: m.TestView }))
);
const LeaderboardView = lazy(() =>
  import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView }))
);
const DownloadsView = lazy(() =>
  import('./components/DownloadsView').then((m) => ({ default: m.DownloadsView }))
);
const ShareWebsiteModal = lazy(() =>
  import('./components/ShareWebsiteModal').then((m) => ({ default: m.ShareWebsiteModal }))
);
const PdfViewerModal = lazy(() =>
  import('./components/PdfViewerModal').then((m) => ({ default: m.PdfViewerModal }))
);
const StudyAiPanel = lazy(() =>
  import('./components/StudyAiPanel').then((m) => ({ default: m.StudyAiPanel }))
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const DppView = lazy(() =>
  import('./components/DppView').then((m) => ({ default: m.DppView }))
);
const DoubtSolvingView = lazy(() =>
  import('./components/DoubtSolvingView').then((m) => ({ default: m.DoubtSolvingView }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const StoreCartView = lazy(() =>
  import('./components/StoreCartView').then((m) => ({ default: m.StoreCartView }))
);
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const InfinityAdGateModal = lazy(() =>
  import('./components/InfinityAdGateModal').then((m) => ({ default: m.InfinityAdGateModal }))
);
const BooksLibraryView = lazy(() =>
  import('./components/BooksLibraryView').then((m) => ({ default: m.BooksLibraryView }))
);
const InstitutesHubView = lazy(() =>
  import('./components/InstitutesHubView').then((m) => ({ default: m.InstitutesHubView }))
);
const NextToppersView = lazy(() =>
  import('./components/NextToppersView').then((m) => ({ default: m.NextToppersView }))
);
const PwMirrorView = lazy(() =>
  import('./components/PwMirrorView').then((m) => ({ default: m.PwMirrorView }))
);
const SelectionWayView = lazy(() =>
  import('./components/SelectionWayView').then((m) => ({ default: m.SelectionWayView }))
);
const InstitutePortalView = lazy(() =>
  import('./components/InstitutePortalView').then((m) => ({ default: m.InstitutePortalView }))
);
const LegalPoliciesView = lazy(() =>
  import('./components/LegalPoliciesView').then((m) => ({ default: m.LegalPoliciesView }))
);

function ViewLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="h-28 rounded-2xl border border-[var(--card-border)] sc-skeleton" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-56 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-3"
          >
            <div className="h-28 rounded-xl sc-skeleton" />
            <div className="h-4 w-3/4 rounded sc-skeleton" />
            <div className="h-3 w-1/2 rounded sc-skeleton" />
          </div>
        ))}
      </div>
    </div>
  );
}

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
  const [currentTheme, setCurrentTheme] = useState<ThemeId>('light');
  const [appControls, setAppControls] = useState<AppControls | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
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
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)] transition-colors">
      {/* Universal Slide-Over Workspace Directory Drawer */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={navigateToTab}
        onOpenThemes={() => setIsThemeModalOpen(true)}
        onOpenAbout={() => setIsAboutModalOpen(true)}
        onOpenShare={() => setIsShareModalOpen(true)}
        onRefresh={async () => {
          await clearBatchCatalogCache();
          await loadBatches();
        }}
        isRefreshing={isLoadingBatches}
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
        isDesktopCollapsed={false}
      />

      {/* Top Navigation Shell */}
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
        isDesktopSidebarCollapsed={false}
        onToggleDesktopSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        isRefreshing={isLoadingBatches}
        downloadsCount={downloadsCount}
        unreadNotifications={unreadNotifications}
      />

      {/* PWA Install Banner */}
      <PWAInstallBanner />

      {/* Offline Toast */}
      {!isOnline && (
        <div className="sticky top-14 sm:top-16 z-20 flex items-center justify-center gap-2 bg-amber-500 py-1.5 px-3 text-xs font-bold text-white shadow-md">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Offline Mode — Cached study batches and saved history are active.</span>
        </div>
      )}

      {/* Key Verification Callback Banner */}
      {verifyBannerMsg && (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 mt-3">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 shadow-sm">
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
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 pb-20 md:pb-8">
        <Suspense fallback={<ViewLoadingSkeleton />}>
          {currentTab === 'dashboard' ? (
            /* VIEW 0: STUDENT DASHBOARD */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <DashboardView
                adventureState={adventureState}
                watchHistory={watchHistory}
                onNavigateTab={navigateToTab}
                onResumeHistory={handleResumeHistoryItem}
              />
            </div>
          ) : currentTab === 'dpp' ? (
            /* VIEW 0C: DAILY PRACTICE PROBLEMS (DPP) */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <DppView />
            </div>
          ) : currentTab === 'books' ? (
            /* VIEW 0C2: FREE BOOKS & MODULES LIBRARY */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <StudyAiPanel
                variant="page"
                aiPersona="study-cloud"
                scopeKey="home:global"
                onClose={() => navigateToTab('batches')}
              />
            </div>
          ) : currentTab === 'doubts' ? (
            /* VIEW 0D: DOUBT SOLVING CENTER */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <DoubtSolvingView />
            </div>
          ) : currentTab === 'notifications' ? (
            /* VIEW 0E: NOTIFICATIONS & ALERTS */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <NotificationsView />
            </div>
          ) : currentTab === 'profile' ? (
            /* VIEW 0F: STUDENT PROFILE & CERTIFICATES */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <ProfileView adventureState={adventureState} />
            </div>
          ) : currentTab === 'cart' ? (
            /* VIEW 0G: COURSE STORE & CHECKOUT */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <StoreCartView />
            </div>
          ) : currentTab === 'admin' ? (
            /* VIEW 0H: ADMIN CONTROL CONSOLE */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <AdminDashboardView />
            </div>
          ) : currentTab === 'pi' ? (
            /* VIEW 1A: PW PI PRO (OTT) WORKSPACE */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <CommunityView
                appControls={appControls}
                myBatches={myBatches}
                allBatches={allBatches}
                onSelectBatch={(batch) => setSelectedBatch(batch)}
              />
            </div>
          ) : currentTab === 'test' ? (
            /* VIEW 1C: TEST CBT PRACTICE & MOCK EXAM */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <TestView
                myBatches={myBatches}
                allBatches={allBatches}
                onActivityUpdate={() => setAdventureState(getAdventureState())}
              />
            </div>
          ) : currentTab === 'leaderboard' ? (
            /* VIEW 1C2: TOTAL XP LEADERBOARD */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
              <LeaderboardView
                adventureState={adventureState}
                onBrowseBatches={() => navigateToTab('batches')}
                onAttemptTests={() => navigateToTab('test')}
              />
            </div>
          ) : currentTab === 'khazana' ? (
            /* VIEW 1D: KHAZANA LECTURE VAULT (INFINITY PRO AD UNLOCK) */
            <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
            <DownloadsView
              onPlayOffline={(item) => playOfflineItem(item)}
              onBrowseBatches={() => navigateToTab('batches')}
            />
          </div>
          ) : currentTab === 'favorites' ? (
          /* VIEW 2: FAVORITES */
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
            <FavoritesView
              favoriteBatches={favoriteBatchItems}
              onToggleFavorite={handleToggleFavorite}
              onSelectBatch={(batch) => setSelectedBatch(batch)}
              onBrowseBatches={() => navigateToTab('batches')}
            />
          </div>
        ) : currentTab === 'history' ? (
          /* VIEW 3: WATCH HISTORY */
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
            <LegalPoliciesView
              initialDoc={currentTab}
              onSelectDoc={(doc) => navigateToTab(doc)}
              onBack={() => navigateToTab('batches')}
            />
          </div>
        ) : (
          /* VIEW 5: STUDY CLOUD RE-ARCHITECTED HOME & SPLIT CATALOG */
          <div className="w-full">
            {/* Band 1: Centered Atelier Command Hero & Stream Switcher */}
            <section className="pw-hero-backdrop border-b border-[var(--card-border)] py-8 sm:py-12">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-7">
                {/* Centered Display Header */}
                <div className="mx-auto max-w-3xl text-center space-y-3.5">
                  <p className="text-xs sm:text-sm font-semibold tracking-wide text-[var(--primary-color)]">
                    Study Cloud · Complete Free Academic Workspace
                  </p>
                  <h1
                    className="font-display font-extrabold tracking-[-0.03em] text-[var(--text-primary)] leading-[1.06]"
                    style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.35rem)', textWrap: 'balance' }}
                  >
                    Master Every Exam Across{' '}
                    <span className="text-[var(--primary-color)] tabular-nums">18,000+</span> Batches
                  </h1>
                  <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
                    Instant HD streaming for JEE, NEET, Class 9–12 Boards, Vidyapeeth &amp; UPSC with
                    Khazana lectures, Pi OTT channels, Daily DPPs, and rapid CBT Mock Tests.
                  </p>
                </div>

                {/* Centered Command Search + Class/Medium Selector */}
                <div className="mx-auto max-w-3xl space-y-2.5">
                  <div className="relative z-30 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="relative flex-1">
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
                        className="h-12 w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] pl-10 pr-10 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] shadow-sm focus:border-[var(--primary-color)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/20 transition"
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
                        <div className="absolute left-0 right-0 top-full mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1.5 shadow-xl text-left">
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
                                  <div className="font-display text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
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
                              No batches matching &quot;{searchQuery}&quot;
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsGoalPickerOpen((prev) => !prev)}
                      className="flex h-12 items-center justify-between sm:justify-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 text-xs font-semibold text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)]/60 transition whitespace-nowrap shrink-0"
                    >
                      <Users className="h-4 w-4 text-[var(--primary-color)] shrink-0" />
                      <span className="max-w-[180px] truncate">{activeGoalLabel}</span>
                      {isGoalPickerOpen ? (
                        <ChevronUp className="h-3.5 w-3.5 text-[var(--text-tertiary)] shrink-0" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-tertiary)] shrink-0" />
                      )}
                    </button>
                  </div>

                  {isGoalPickerOpen && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 shadow-sm">
                      <select
                        aria-label="Class or target"
                        value={selectedClass}
                        onChange={(e) => {
                          setSelectedClass(e.target.value);
                          setDisplayCount(36);
                        }}
                        className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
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
                        className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
                      >
                        <option value="all">All Mediums</option>
                        <option value="hinglish">Hinglish</option>
                        <option value="hindi">Hindi</option>
                        <option value="english">English</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Centered Scrollable Stream Switcher Rail */}
                <div className="flex items-center justify-start lg:justify-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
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
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white shadow-sm'
                            : 'border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:border-[var(--primary-color)]/60 hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{cat.label}</span>
                        {cat.count !== undefined && (
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              isActive ? 'text-white/85' : 'text-[var(--text-tertiary)]'
                            }`}
                          >
                            {cat.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Compact Workspace Utility Strip */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      document
                        .getElementById('batches-catalog')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="sc-card-cta inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold shadow-sm transition whitespace-nowrap"
                  >
                    <span>Browse Catalog</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToTab('ai-guru')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--primary-color)]/30 bg-[var(--primary-color)]/10 px-3.5 text-xs font-semibold text-[var(--primary-color)] hover:bg-[var(--primary-color)] hover:text-white transition whitespace-nowrap"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    <span>AI Guru</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToTab('leaderboard')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 transition whitespace-nowrap tabular-nums"
                  >
                    <Trophy className="h-3.5 w-3.5 text-amber-500" />
                    <span>{adventureMetrics.xp} XP</span>
                    <span aria-hidden="true" className="text-[var(--text-tertiary)]">·</span>
                    <Flame className="h-3.5 w-3.5 text-orange-500" />
                    <span>{adventureMetrics.currentStreak}d</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToTab('downloads')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 transition whitespace-nowrap tabular-nums"
                  >
                    <FolderDown className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                    <span>Offline ({downloadsCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToTab('notifications')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 transition whitespace-nowrap tabular-nums"
                  >
                    <Bell className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                    <span>Alerts{unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsThemeModalOpen(true)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 transition whitespace-nowrap"
                  >
                    <Palette className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                    <span>Theme</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearBatchCatalogCache();
                      await loadBatches();
                    }}
                    disabled={isLoadingBatches}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 transition whitespace-nowrap disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-[var(--primary-color)] ${isLoadingBatches ? 'animate-spin' : ''}`} />
                    <span>{isLoadingBatches ? 'Syncing...' : 'Sync'}</span>
                  </button>
                </div>

                {/* Hairline 4-Column Platform Metrics Bar */}
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--card-border)] rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)]">
                  <div className="px-5 py-3.5 text-center sm:text-left">
                    <div className="font-display text-xl sm:text-2xl font-bold text-[var(--primary-color)] tabular-nums">
                      18,000+
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Live &amp; Recorded Batches
                    </div>
                  </div>
                  <div className="px-5 py-3.5 text-center sm:text-left">
                    <div className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                      4,760+
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Free Books, Modules &amp; PYQs
                    </div>
                  </div>
                  <div className="px-5 py-3.5 text-center sm:text-left">
                    <div className="font-display text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      100% Free
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      PDF Notes, DPPs &amp; CBT Tests
                    </div>
                  </div>
                  <div className="px-5 py-3.5 text-center sm:text-left">
                    <div className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                      24×7 AI
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)]">
                      Instant Doubt Solving Support
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Band 2: Asymmetric Workspace Bento (Spotlight + Resume + Launchpad + Material Explorer) */}
            <section className="bg-[var(--bg-primary)] border-b border-[var(--card-border)] py-8 sm:py-10">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <HomeQuickToolsSection
                  watchHistory={watchHistory}
                  downloadsCount={downloadsCount}
                  featuredBatch={featuredSpotlightBatch}
                  totalBatchesCount={allBatches.length}
                  heroImageSrc={studyCloudAtelierHeroImg}
                  onSelectFeaturedBatch={(batch) => setSelectedBatch(batch)}
                  onResumeHistory={handleResumeHistoryItem}
                  onNavigateTab={navigateToTab}
                  onOpenAddBatch={() => setIsAddBatchModalOpen(true)}
                  onPlayQuickEpisode={(lec) => {
                    setActiveLecture(lec);
                    handleRefreshHistory();
                  }}
                />
              </div>
            </section>

            {/* Band 3: 2-Column Split-Layout Catalog Explorer (Sticky Facet Rail + 3-Col Grid) */}
            <section id="batches-catalog" className="pw-section-band py-8 sm:py-10">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col lg:flex-row gap-7 items-start">
                  {/* Left Sticky Filter Facet Rail */}
                  <aside className="w-full lg:w-64 shrink-0 lg:sticky lg:top-20 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[var(--card-shadow)] space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--card-border)]">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-4 w-4 text-[var(--primary-color)]" />
                        <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                          Catalog Filters
                        </span>
                      </div>
                      {(activeCategory !== 'all' ||
                        selectedClass !== 'all' ||
                        selectedLanguage !== 'all' ||
                        searchQuery.trim().length > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setActiveCategory('all');
                            setSelectedClass('all');
                            setSelectedLanguage('all');
                            setDisplayCount(36);
                          }}
                          className="text-[11px] font-semibold text-[var(--primary-color)] hover:underline whitespace-nowrap"
                        >
                          Reset All
                        </button>
                      )}
                    </div>

                    {/* Class & Medium Facets */}
                    <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
                      <div>
                        <label
                          htmlFor="facet-class-select"
                          className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                        >
                          Class / Target
                        </label>
                        <select
                          id="facet-class-select"
                          value={selectedClass}
                          onChange={(e) => {
                            setSelectedClass(e.target.value);
                            setDisplayCount(36);
                          }}
                          className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
                        >
                          <option value="all">All Classes</option>
                          <option value="12">Class 12</option>
                          <option value="11">Class 11</option>
                          <option value="10">Class 10</option>
                          <option value="9">Class 9</option>
                          <option value="dropper">Dropper</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="facet-medium-select"
                          className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                        >
                          Medium
                        </label>
                        <select
                          id="facet-medium-select"
                          value={selectedLanguage}
                          onChange={(e) => {
                            setSelectedLanguage(e.target.value);
                            setDisplayCount(36);
                          }}
                          className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary-color)]"
                        >
                          <option value="all">All Mediums</option>
                          <option value="hinglish">Hinglish</option>
                          <option value="hindi">Hindi</option>
                          <option value="english">English</option>
                        </select>
                      </div>
                    </div>

                    {/* Stream Facet List */}
                    <div className="space-y-1 pt-2 border-t border-[var(--card-border)]">
                      <div className="text-[11px] font-semibold text-[var(--text-secondary)] pb-1">
                        Exam Streams
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
                        {categories.map((cat) => {
                          const isActive = activeCategory === cat.id;
                          return (
                            <button
                              key={`facet-${cat.id}`}
                              type="button"
                              onClick={() => {
                                setActiveCategory(cat.id);
                                setDisplayCount(36);
                              }}
                              className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                isActive
                                  ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] font-medium'
                              }`}
                            >
                              <span className="truncate">{cat.label}</span>
                              {cat.count !== undefined && (
                                <span className="font-mono text-[10px] text-[var(--text-tertiary)] tabular-nums shrink-0">
                                  {cat.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quick Sidebar Actions */}
                    <div className="space-y-2 pt-2 border-t border-[var(--card-border)]">
                      <button
                        type="button"
                        onClick={() => setIsAddBatchModalOpen(true)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-3 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 transition"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Custom Batch</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateToTab('khazana')}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition"
                      >
                        <Gem className="h-3.5 w-3.5 text-amber-500" />
                        <span>Khazana Archive</span>
                      </button>
                    </div>
                  </aside>

                  {/* Right Batch Catalog Results */}
                  <div className="flex-1 min-w-0 w-full space-y-5">
                    {/* Toolbar Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-4 shadow-[var(--card-shadow)]">
                      <div className="min-w-0">
                        <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] truncate">
                          {activeCategory === 'mybatches'
                            ? 'My Enrolled Batches'
                            : activeCategory === 'all'
                            ? 'Explore All Batches'
                            : `${categories.find((c) => c.id === activeCategory)?.label || 'Filtered'} Batches`}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Showing{' '}
                          <strong className="text-[var(--text-primary)] tabular-nums">
                            {displayedBatches.length}
                          </strong>{' '}
                          of{' '}
                          <strong className="text-[var(--text-primary)] tabular-nums">
                            {filteredBatches.length.toLocaleString()}
                          </strong>{' '}
                          batches
                          {searchQuery && (
                            <span>
                              {' '}
                              · Query:{' '}
                              <span className="font-semibold text-[var(--primary-color)]">
                                &quot;{searchQuery}&quot;
                              </span>
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCategory(activeCategory === 'mybatches' ? 'all' : 'mybatches');
                            setDisplayCount(36);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition whitespace-nowrap ${
                            activeCategory === 'mybatches'
                              ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10 text-[var(--primary-color)]'
                              : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)]'
                          }`}
                        >
                          <Compass className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                          <span>My Batches ({myBatches.length})</span>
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

                    {/* 3-Column Spacious Batch Grid */}
                    {isLoadingBatches ? (
                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div
                            key={i}
                            className="flex flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]"
                          >
                            <div className="aspect-[16/9] w-full sc-skeleton" />
                            <div className="p-4 space-y-2.5">
                              <div className="h-3 w-1/2 rounded sc-skeleton" />
                              <div className="h-4 w-5/6 rounded sc-skeleton" />
                              <div className="h-9 w-full rounded-xl sc-skeleton" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : filteredBatches.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center">
                        <GraduationCap className="h-10 w-10 text-[var(--text-tertiary)] mb-2.5" />
                        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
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
                          className="sc-card-cta mt-4 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold shadow-sm"
                        >
                          Reset Filters
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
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
                          className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] shadow-sm hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition active:scale-95"
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                          <span>
                            Load More Batches (
                            {(filteredBatches.length - displayedBatches.length).toLocaleString()} remaining)
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Band 4: Compact Horizontal Ecosystem Pathways */}
            <section className="bg-[var(--bg-primary)] border-t border-[var(--card-border)] py-8 sm:py-10">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                      Complete Study Toolkit
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                      Direct entry points to practice sheets, books, institute portals, CBT mock exams, and Pi OTT.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {[
                    {
                      tab: 'dpp' as NavTab,
                      icon: BookOpenCheck,
                      tint: 'bg-[var(--primary-color)]/10 text-[var(--primary-color)]',
                      title: 'Daily DPP Sheets',
                      desc: 'Objective & subjective practice sheets with instant checks.',
                    },
                    {
                      tab: 'books' as NavTab,
                      icon: LibraryBig,
                      tint: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
                      title: 'Free Books & Modules',
                      desc: '4,760+ NCERTs, modules & chapter PYQ banks.',
                    },
                    {
                      tab: 'institutes' as NavTab,
                      icon: Building2,
                      tint: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
                      title: 'Institutes Learning Hub',
                      desc: 'Next Toppers, RWA, Selection Way, Unacademy & more.',
                    },
                    {
                      tab: 'test' as NavTab,
                      icon: ClipboardCheck,
                      tint: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                      title: 'CBT Mock Test Series',
                      desc: 'Timed NTA-pattern chapter tests & AI scorecards.',
                    },
                    {
                      tab: 'khazana' as NavTab,
                      icon: Gem,
                      tint: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                      title: 'Khazana Faculty Archive',
                      desc: 'Chapter-wise recorded series by senior faculty mentors.',
                    },
                    {
                      tab: 'pi' as NavTab,
                      icon: Sigma,
                      tint: 'bg-[var(--primary-color)]/10 text-[var(--primary-color)]',
                      title: 'Pi Pro OTT Vault',
                      desc: 'Concept shorts, curated playlists & topic explainers.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.tab}
                        type="button"
                        onClick={() => navigateToTab(item.tab)}
                        className="group flex items-center gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
                      >
                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.tint}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                            {item.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-1">
                            {item.desc}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--primary-color)] group-hover:translate-x-0.5 transition" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 5. Editorial Multi-Column Footer */}
            <footer className="bg-[var(--bg-secondary)] border-t border-[var(--card-border)] py-10">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-[var(--card-border)]">
                  <div className="space-y-3">
                    <div className="font-display text-lg font-bold text-[var(--text-primary)]">
                      Study Cloud
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Free educational streaming portal for JEE, NEET, Board Exams, UPSC &amp;
                      Vidyapeeth students. Learn, practice, and track progress seamlessly.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="font-display text-xs font-bold text-[var(--text-primary)]">
                      Exam Streams
                    </div>
                    <div className="flex flex-col items-start gap-2 text-xs text-[var(--text-secondary)]">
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

                  <div className="space-y-2.5">
                    <div className="font-display text-xs font-bold text-[var(--text-primary)]">
                      Learning Workspace
                    </div>
                    <div className="flex flex-col items-start gap-2 text-xs text-[var(--text-secondary)]">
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

                  <div className="space-y-2.5">
                    <div className="font-display text-xs font-bold text-[var(--text-primary)]">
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
        </Suspense>
      </main>

      {/* Batch Details Modal (Own Suspense with visible backdrop) */}
      {selectedBatch && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-primary)]/95">
              <div className="h-9 w-9 rounded-full border-[3px] border-[var(--primary-color)]/20 border-t-[var(--primary-color)] animate-spin" />
            </div>
          }
        >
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
        </Suspense>
      )}

      {/* Full Video Player Screen (Eager, z-[75] so tapping any lecture opens immediately) */}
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

      {/* Global In-Browser Lecture Download Center (Eager, z-[85]) */}
      <LectureDownloadCenter />

      {/* Lazy Secondary Modals */}
      <Suspense fallback={null}>
        {isAddBatchModalOpen && (
          <AddBatchModal
            onClose={() => setIsAddBatchModalOpen(false)}
            onAddBatch={(batch) => {
              setAdventureState(addCustomBatch(batch));
              setActiveCategory('mybatches');
            }}
          />
        )}

        {isThemeModalOpen && (
          <ThemeModal
            currentTheme={currentTheme}
            onSelectTheme={handleSelectTheme}
            onClose={() => setIsThemeModalOpen(false)}
          />
        )}

        {isAboutModalOpen && <AboutModal onClose={() => setIsAboutModalOpen(false)} />}

        {isShareModalOpen && <ShareWebsiteModal onClose={() => setIsShareModalOpen(false)} />}

        <PdfViewerModal />

        <AuthModal />

        <InfinityAdGateModal
          open={showKhazanaAdGate}
          featureLabel="Khazana Vault (Infinity Pro)"
          onClose={() => setShowKhazanaAdGate(false)}
          onUnlocked={(expiresAt) => {
            setInfinityUnlock({ unlocked: true, expiresAt });
            setShowKhazanaAdGate(false);
          }}
        />
      </Suspense>

      {/* Draggable Floating AI Icon (Switches AI mentor automatically per branch) */}
      {!activeLecture && <FloatingStudyAi currentTab={currentTab} />}

      {/* Mobile Bottom Navigation Bar */}
      {!activeLecture && (
        <BottomNav
          currentTab={currentTab}
          onTabChange={navigateToTab}
          onOpenSlidebar={() => setIsMobileSidebarOpen(true)}
        />
      )}
    </div>
  );
}
