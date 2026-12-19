import React, { useState } from 'react';
import {
  BookOpen,
  Gem,
  Compass,
  Users,
  ClipboardCheck,
  Palette,
  Heart,
  History,
  Settings2,
  X,
  Trophy,
  Flame,
  ChevronRight,
  ChevronDown,
  Sigma,
  Download,
  Share2,
  LayoutDashboard,
  BookOpenCheck,
  HelpCircle,
  ShoppingCart,
  Bell,
  User,
  Shield,
  LibraryBig,
  Building2,
  Award,
  Layers,
  Bot,
  FolderDown,
  ExternalLink,
  Lock,
  ShieldCheck,
  Scale,
  FileCheck2,
  Copyright,
  Info,
  RotateCw,
  AlarmClock,
  Gift,
  Moon,
  Sun,
  LogOut,
  FileText,
} from 'lucide-react';
import { NavTab, ThemeId } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { INSTITUTE_PORTALS } from '../data/institutePortals';
import {
  formatCountdown,
  getStudyAlarmSnapshot,
  subscribeStudyAlarm,
} from '../services/studyAlarmService';
import {
  getUnlockedPortalUrl,
  isInstituteUnlocked,
  subscribeInstituteLock,
} from '../services/instituteLockService';
import studyCloudLogoImg from '../assets/images/study_cloud_logo_1796016886832.jpg';

export const STUDY_CLOUD_LOGO = studyCloudLogoImg;

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenThemes: () => void;
  onOpenAbout: () => void;
  onOpenShare?: () => void;
  onRefresh?: () => void;
  onToggleDarkMode?: () => void;
  isRefreshing?: boolean;
  currentTheme: ThemeId;
  favoritesCount: number;
  downloadsCount?: number;
  unreadNotifications?: number;
  adventureStats: {
    xp: number;
    level: number;
    rank: string;
    currentStreak: number;
  };
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  isDesktopCollapsed: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  onOpenThemes,
  onOpenAbout,
  onOpenShare,
  onRefresh,
  onToggleDarkMode,
  isRefreshing = false,
  currentTheme,
  favoritesCount,
  downloadsCount = 0,
  unreadNotifications = 0,
  adventureStats,
  isMobileOpen,
  onCloseMobile,
}) => {
  const { user, profile, isAdmin, otpSessionActive, logout, openAuthModal } = useAuth();
  const isSignedIn = Boolean(user || otpSessionActive);
  const displayName = profile?.displayName || user?.displayName || 'Student';
  const isDarkTheme = currentTheme !== 'light' && currentTheme !== 'sandalwood' && currentTheme !== 'lavender-mist' && currentTheme !== 'sakura-blossom';
  const [institutesExpanded, setInstitutesExpanded] = useState(false);
  const [instUnlocked, setInstUnlocked] = useState(() => isInstituteUnlocked());
  const [alarmSnap, setAlarmSnap] = useState(() => getStudyAlarmSnapshot());

  React.useEffect(() => {
    return subscribeInstituteLock(() => {
      setInstUnlocked(isInstituteUnlocked());
    });
  }, []);

  React.useEffect(() => {
    return subscribeStudyAlarm(() => {
      setAlarmSnap(getStudyAlarmSnapshot());
    });
  }, []);

  React.useEffect(() => {
    if (!isMobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMobileOpen, onCloseMobile]);

  const mainItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'study', label: 'My Study Zone', icon: Compass },
    { id: 'batches', label: 'Explore Batches', icon: BookOpen },
    { id: 'dashboard', label: 'Student Dashboard', icon: LayoutDashboard },
    { id: 'study-timer', label: 'Study Timer & Alarm', icon: AlarmClock },
    { id: 'ai-guru', label: 'AI Guru Mentor', icon: Bot },
    { id: 'pw-mirror', label: 'PW Backup Mirror', icon: Layers },
    { id: 'khazana', label: 'Khazana Vault', icon: Gem },
    { id: 'pi', label: 'Pi Pro OTT', icon: Sigma },
    { id: 'dpp', label: 'Daily DPP', icon: BookOpenCheck },
    { id: 'pdf-bank', label: 'PDF Bank', icon: FileText },
    { id: 'books', label: 'Free Books', icon: LibraryBig },
    { id: 'test', label: 'CBT Test Series', icon: ClipboardCheck },
    { id: 'doubts', label: 'Doubt Center', icon: HelpCircle },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'cart', label: 'Course Store', icon: ShoppingCart },
    { id: 'community', label: 'Community', icon: Users },
  ];

  const nextToppersBranchItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'next-toppers', label: 'NT Batches & Notes', icon: Award },
    { id: 'next-toppers-ai', label: 'Next Toppers AI', icon: Bot },
    { id: 'next-toppers-downloads', label: 'NT Downloads', icon: FolderDown },
  ];

  const utilityItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'refer-earn', label: 'Refer & Share', icon: Gift },
    { id: 'notifications', label: 'Notifications', icon: Bell, count: unreadNotifications },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'downloads', label: 'Download Junction', icon: Download, count: downloadsCount },
    { id: 'favorites', label: 'Favorites', icon: Heart, count: favoritesCount },
    { id: 'history', label: 'Watch History', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings2 },
    ...(isAdmin ? [{ id: 'admin' as NavTab, label: 'Admin Console', icon: Shield }] : []),
  ];

  const handleNav = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  if (!isMobileOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div
        onClick={onCloseMobile}
        className="fixed inset-0 bg-black/55 backdrop-blur-sm transition-opacity"
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-[310px] sm:w-[340px] max-w-[90vw] flex-col border-r border-[var(--card-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-2xl select-none">
        {/* Drawer User Greeting Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--card-border)] px-4 py-4">
          <button
            type="button"
            onClick={() => {
              if (isSignedIn) {
                handleNav('profile');
              } else {
                openAuthModal();
                onCloseMobile();
              }
            }}
            className="flex items-center gap-3 min-w-0 text-left group"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-[var(--primary-color)]/40"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--primary-color)]/15 font-display text-base font-bold text-[var(--primary-color)] ring-1 ring-[var(--primary-color)]/30">
                {isSignedIn ? displayName[0]?.toUpperCase() || 'S' : <User className="h-5 w-5" />}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-display text-base font-bold text-[var(--text-primary)] truncate">
                {isSignedIn ? `Hi, ${displayName}` : 'Hi, Student'}
              </div>
              <div className="inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--primary-color)] group-hover:underline">
                <span>{isSignedIn ? 'View profile' : 'Login / Sign up'}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
            aria-label="Close workspace directory"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Inline Dark Mode Toggle Switch */}
        {onToggleDarkMode && (
          <div className="flex shrink-0 items-center justify-between border-b border-[var(--card-border)] px-4 py-2.5 bg-[var(--bg-primary)]">
            <div className="flex items-center gap-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
              {isDarkTheme ? (
                <Moon className="h-4 w-4 text-indigo-400" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              <span>Dark Mode</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isDarkTheme}
              aria-label="Toggle dark mode"
              onClick={onToggleDarkMode}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                isDarkTheme ? 'bg-[var(--primary-color)]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  isDarkTheme ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        )}

        {/* Quick Action Row */}
        <div className="grid grid-cols-4 gap-2 border-b border-[var(--card-border)] bg-[var(--bg-secondary)]/55 px-4 py-3">
          <button
            type="button"
            onClick={() => {
              onOpenThemes();
              onCloseMobile();
            }}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-2 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-color)]/60 hover:text-[var(--text-primary)] transition"
          >
            <Palette className="h-4 w-4 text-[var(--primary-color)]" />
            <span>Theme</span>
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={() => {
                onRefresh();
                onCloseMobile();
              }}
              disabled={isRefreshing}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-2 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-color)]/60 hover:text-[var(--text-primary)] transition"
            >
              <RotateCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-[var(--primary-color)]' : ''}`} />
              <span>Sync</span>
            </button>
          )}

          {onOpenShare && (
            <button
              type="button"
              onClick={() => {
                onOpenShare();
                onCloseMobile();
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-2 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-color)]/60 hover:text-[var(--text-primary)] transition"
            >
              <Share2 className="h-4 w-4 text-[var(--primary-color)]" />
              <span>Share</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenAbout();
              onCloseMobile();
            }}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-2 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--primary-color)]/60 hover:text-[var(--text-primary)] transition"
          >
            <Info className="h-4 w-4 text-[var(--text-secondary)]" />
            <span>About</span>
          </button>
        </div>

        {/* Scrollable Directory */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {/* Learning Workspace */}
          <div className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--text-tertiary)]">
              Learning Workspace
            </div>
            <div className="grid grid-cols-1 gap-0.5">
              {mainItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                const isLockedItem = !instUnlocked && (item.id === 'pw-mirror' || item.id === 'books');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`group flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                      isActive
                        ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                        : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-[var(--primary-color)]'
                          : 'text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)]'
                      }`}
                    />
                    <span className="min-w-0 flex-1 whitespace-nowrap truncate">{item.label}</span>
                    {item.id === 'study-timer' && alarmSnap.timer.isRunning && (
                      <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--primary-color)]">
                        {formatCountdown(alarmSnap.timer.remainingSeconds)}
                      </span>
                    )}
                    {item.id === 'study-timer' &&
                      !alarmSnap.timer.isRunning &&
                      alarmSnap.alarms.some((a) => a.enabled) && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Alarm active" />
                      )}
                    {isLockedItem && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Next Toppers Branch */}
          <div className="space-y-1 border-t border-[var(--card-border)] pt-4">
            <div className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--text-tertiary)]">
              Next Toppers Branch
            </div>
            {nextToppersBranchItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`group flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                      : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? 'text-[var(--primary-color)]'
                        : 'text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)]'
                    }`}
                  />
                  <span className="min-w-0 flex-1 whitespace-nowrap truncate">{item.label}</span>
                  {!instUnlocked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                </button>
              );
            })}
          </div>

          {/* Portals & Institutes */}
          <div className="space-y-1 border-t border-[var(--card-border)] pt-4">
            <div className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--text-tertiary)]">
              Portals &amp; Institutes
            </div>

            <button
              type="button"
              onClick={() => handleNav('selection-way-ai')}
              className={`group flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                currentTab === 'selection-way-ai'
                  ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                  : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Bot className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 whitespace-nowrap truncate">Selection Way AI</span>
              {!instUnlocked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
            </button>

            <button
              type="button"
              onClick={() => handleNav('institutes')}
              className={`group flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                currentTab === 'institutes'
                  ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                  : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 whitespace-nowrap truncate">Institutes Hub</span>
              {!instUnlocked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
            </button>

            <div className="pt-1 space-y-0.5">
              <button
                type="button"
                onClick={() => setInstitutesExpanded((v) => !v)}
                className="flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[12px] font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition"
              >
                <span>Coaching Portals ({INSTITUTE_PORTALS.length})</span>
                {institutesExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>

              {institutesExpanded &&
                INSTITUTE_PORTALS.map((portal) => {
                  const isPortalActive = portal.internalTab ? currentTab === portal.internalTab : false;
                  if (portal.internalTab) {
                    return (
                      <button
                        key={portal.id}
                        type="button"
                        onClick={() => handleNav(portal.internalTab!)}
                        className={`flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12.5px] transition ${
                          isPortalActive
                            ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                            : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <img
                          src={portal.logoUrl}
                          alt={portal.shortName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 shrink-0 rounded object-contain bg-[var(--card-bg)]"
                        />
                        <span className="min-w-0 flex-1 truncate">{portal.shortName}</span>
                        {!instUnlocked && <Lock className="h-3 w-3 shrink-0 text-amber-500" />}
                      </button>
                    );
                  }

                  const externalUrl = instUnlocked ? getUnlockedPortalUrl(portal.id) : '';
                  if (externalUrl) {
                    return (
                      <a
                        key={portal.id}
                        href={externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={onCloseMobile}
                        className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] transition"
                      >
                        <img
                          src={portal.logoUrl}
                          alt={portal.shortName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 shrink-0 rounded object-contain bg-[var(--card-bg)]"
                        />
                        <span className="min-w-0 flex-1 truncate">{portal.shortName}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                      </a>
                    );
                  }

                  return (
                    <button
                      key={portal.id}
                      type="button"
                      onClick={() => handleNav('institutes')}
                      className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] transition"
                    >
                      <img
                        src={portal.logoUrl}
                        alt={portal.shortName}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-4 w-4 shrink-0 rounded object-contain bg-[var(--card-bg)]"
                      />
                      <span className="min-w-0 flex-1 truncate">{portal.shortName}</span>
                      <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Library & Account */}
          <div className="space-y-1 border-t border-[var(--card-border)] pt-4">
            <div className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--text-tertiary)]">
              Library &amp; Account
            </div>

            {utilityItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`group flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                      : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 whitespace-nowrap truncate">{item.label}</span>
                  {item.count !== undefined && item.count > 0 && (
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--primary-color)]">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                onOpenThemes();
                onCloseMobile();
              }}
              className="group flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] transition"
            >
              <Palette className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
              <span className="flex-1 whitespace-nowrap">Appearance</span>
              <span className="text-[11px] capitalize text-[var(--text-tertiary)] truncate">
                {currentTheme.replace('-', ' ')}
              </span>
            </button>
          </div>

          {/* Legal */}
          <div className="space-y-1 border-t border-[var(--card-border)] pt-4">
            <div className="px-2.5 pb-1 text-[11px] font-semibold text-[var(--text-tertiary)]">
              Legal
            </div>
            {(
              [
                { id: 'privacy-policy', label: 'Privacy Policy', icon: ShieldCheck },
                { id: 'disclaimer', label: 'Disclaimer', icon: Scale },
                { id: 'terms-conditions', label: 'Terms & Conditions', icon: FileCheck2 },
                { id: 'copyright', label: 'Copyright © 2026', icon: Copyright },
              ] as const
            ).map((doc) => {
              const Icon = doc.icon;
              const active = currentTab === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => handleNav(doc.id)}
                  className={`group flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12.5px] transition-colors ${
                    active
                      ? 'bg-[var(--primary-color)]/12 text-[var(--primary-color)] font-semibold'
                      : 'text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap truncate">{doc.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Adventure Summary & Footer */}
        <div className="shrink-0 border-t border-[var(--card-border)] p-3 bg-[var(--bg-secondary)]/55 space-y-2">
          <button
            type="button"
            onClick={() => handleNav('leaderboard')}
            className="w-full text-left rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] hover:border-[var(--primary-color)]/50 p-3 space-y-1.5 transition"
            title="Open Total XP Leaderboard"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Compass className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                <span>Lv.{adventureStats.level} {adventureStats.rank}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
            </div>
            <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <Trophy className="h-3 w-3" />
                {adventureStats.xp} XP
              </span>
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                <Flame className="h-3 w-3" />
                {adventureStats.currentStreak}d streak
              </span>
            </div>
          </button>

          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                void logout();
              }}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/8 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/15 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          )}

          <div className="text-center text-[10px] font-medium text-[var(--text-tertiary)] pt-0.5">
            Study Cloud · Made with ♥ in India
          </div>
        </div>
      </aside>
    </div>
  );
};
