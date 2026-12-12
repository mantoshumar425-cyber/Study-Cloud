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
  Radio,
  BookOpenCheck,
  HelpCircle,
  ShoppingCart,
  Bell,
  User,
  Shield,
  Send,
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
} from 'lucide-react';
import { NavTab, ThemeId } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { STUDY_CLOUD_TELEGRAM_URL } from '../services/batchService';
import { INSTITUTE_PORTALS } from '../data/institutePortals';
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
  currentTheme,
  favoritesCount,
  downloadsCount = 0,
  unreadNotifications = 0,
  adventureStats,
  isMobileOpen,
  onCloseMobile,
  isDesktopCollapsed,
}) => {
  const { isAdmin } = useAuth();
  const [institutesExpanded, setInstitutesExpanded] = useState(true);
  const [instUnlocked, setInstUnlocked] = useState(() => isInstituteUnlocked());

  React.useEffect(() => {
    return subscribeInstituteLock(() => {
      setInstUnlocked(isInstituteUnlocked());
    });
  }, []);

  const mainItems: Array<{
    id: NavTab;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Dashboard', subtitle: 'Overview & continue learning', icon: LayoutDashboard },
    { id: 'ai-guru', label: 'AI Guru', subtitle: 'Academic · Support · PDF Bank', icon: Bot },
    { id: 'batches', label: 'Batches', subtitle: '18,000+ recorded courses', icon: BookOpen },
    { id: 'pw-mirror', label: 'PW Backup', subtitle: 'PW Mirror portal & batches', icon: Layers },
    { id: 'live', label: 'Live Classes', subtitle: 'Stream, Q&A & attendance', icon: Radio },
    { id: 'khazana', label: 'Khazana', subtitle: 'Faculty lecture vault', icon: Gem },
    { id: 'pi', label: 'Pi', subtitle: 'Pi Pro OTT concept vault', icon: Sigma },
    { id: 'dpp', label: 'Daily DPP', subtitle: 'MCQs & subjective sheets', icon: BookOpenCheck },
    { id: 'books', label: 'Free Books', subtitle: '4,760+ NCERT & PYQ books', icon: LibraryBig },
    { id: 'test', label: 'Test Series', subtitle: 'Chapter, weekly & CBT', icon: ClipboardCheck },
    { id: 'doubts', label: 'Doubt Center', subtitle: 'Text & photo doubts', icon: HelpCircle },
    { id: 'leaderboard', label: 'Leaderboard', subtitle: 'AIR, percentile & XP', icon: Trophy },
    { id: 'cart', label: 'Course Store', subtitle: 'Courses, coupons & orders', icon: ShoppingCart },
    { id: 'community', label: 'Community', subtitle: 'Channels & study lounge', icon: Users },
  ];

  const nextToppersBranchItems: Array<{
    id: NavTab;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'next-toppers', label: 'NT Batches & Notes', subtitle: 'Class 9-12 separate branch', icon: Award },
    { id: 'next-toppers-ai', label: 'Next Toppers AI', subtitle: 'CBSE & Board doubt mentor', icon: Bot },
    { id: 'next-toppers-downloads', label: 'NT Downloads', subtitle: 'Offline NT lecture vault', icon: FolderDown },
  ];

  const utilityItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'notifications', label: 'Notifications', icon: Bell, count: unreadNotifications },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'downloads', label: 'Download Junction', icon: Download, count: downloadsCount },
    { id: 'favorites', label: 'Favorites', icon: Heart, count: favoritesCount },
    { id: 'history', label: 'History', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings2 },
    ...(isAdmin ? [{ id: 'admin' as NavTab, label: 'Admin Console', icon: Shield }] : []),
  ];

  const handleNav = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const renderSidebarInner = (compact: boolean) => (
    <div className="flex h-full flex-col bg-[var(--bg-secondary)] text-[var(--text-primary)] select-none">
      {/* Brand Header */}
      <div className="flex h-[62px] shrink-0 items-center justify-between border-b border-[var(--card-border)] px-3">
        <button
          type="button"
          onClick={() => {
            onOpenAbout();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 min-w-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)] rounded-xl"
          title="About Study Cloud"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-sm ring-1 ring-slate-200 dark:ring-white/15">
            <img
              src={STUDY_CLOUD_LOGO}
              alt="Study Cloud Logo"
              className="h-full w-full object-cover"
            />
          </div>
          {!compact && (
            <div className="min-w-0">
              <div className="font-['Sora'] text-sm sm:text-base font-extrabold tracking-tight text-[var(--text-primary)] truncate">
                Study Cloud
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                Learn · Practice · Grow
              </div>
            </div>
          )}
        </button>

        {/* Close button shown inside mobile drawer */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:hidden"
          aria-label="Close slidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-4">
        {/* Section 1: PW / Study Cloud Workspace */}
        <div className="space-y-1">
          {!compact && (
            <div className="px-2.5 pb-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[var(--text-secondary)]/85">
              Study Cloud Workspace
            </div>
          )}
          {mainItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            const isLockedItem = !instUnlocked && (item.id === 'pw-mirror' || item.id === 'books');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={compact ? item.label : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all ${
                  isActive
                    ? 'bg-[var(--primary-color)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
                } ${compact ? 'justify-center px-2' : ''}`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-[var(--text-secondary)] group-hover:text-[var(--primary-color)]'
                  }`}
                />
                {!compact && (
                  <div className="min-w-0 flex-1">
                    <div className="font-['Sora'] text-[13px] font-bold tracking-[-0.01em] leading-tight whitespace-nowrap truncate">
                      {item.label}
                    </div>
                    <div
                      className={`text-[11px] font-medium truncate ${
                        isActive ? 'text-white/85' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                )}
                {!compact && isLockedItem && (
                  <Lock className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-white/90' : 'text-amber-500'}`} />
                )}
                {!compact && isActive && !isLockedItem && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-85" />
                )}
              </button>
            );
          })}
        </div>

        {/* Section 2: Next Toppers Separate Branch */}
        <div className="space-y-1 border-t border-[var(--card-border)] pt-3.5">
          {!compact && (
            <div className="px-2.5 pb-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[var(--primary-color)]">
              Next Toppers Branch
            </div>
          )}
          {nextToppersBranchItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={compact ? item.label : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all ${
                  isActive
                    ? 'bg-[var(--primary-color)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
                } ${compact ? 'justify-center px-2' : ''}`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-[var(--primary-color)]'
                  }`}
                />
                {!compact && (
                  <div className="min-w-0 flex-1">
                    <div className="font-['Sora'] text-[13px] font-bold tracking-[-0.01em] leading-tight whitespace-nowrap truncate">
                      {item.label}
                    </div>
                    <div
                      className={`text-[11px] font-medium truncate ${
                        isActive ? 'text-white/85' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                )}
                {!compact && !instUnlocked && (
                  <Lock className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-white/90' : 'text-amber-500'}`} />
                )}
                {!compact && instUnlocked && isActive && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-85" />
                )}
              </button>
            );
          })}
        </div>

        {/* Section 3: Selection Way & All Institutes Hub inside Slidebar */}
        <div className="space-y-1 border-t border-[var(--card-border)] pt-3.5">
          {!compact && (
            <div className="px-2.5 pb-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[var(--text-secondary)]/85">
              Selection Way &amp; Institutes
            </div>
          )}

          {/* Dedicated Selection Way AI Item */}
          <button
            type="button"
            onClick={() => handleNav('selection-way-ai')}
            title={compact ? 'Selection Way AI' : undefined}
            className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all ${
              currentTab === 'selection-way-ai'
                ? 'bg-[var(--primary-color)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
            } ${compact ? 'justify-center px-2' : ''}`}
          >
            <Bot
              className={`h-4 w-4 shrink-0 ${
                currentTab === 'selection-way-ai' ? 'text-white' : 'text-[var(--primary-color)]'
              }`}
            />
            {!compact && (
              <div className="min-w-0 flex-1">
                <div className="font-['Sora'] text-[13px] font-bold tracking-[-0.01em] leading-tight whitespace-nowrap truncate">
                  Selection Way AI
                </div>
                <div
                  className={`text-[11px] font-medium truncate ${
                    currentTab === 'selection-way-ai' ? 'text-white/85' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  SSC, Railway, Banking &amp; GK
                </div>
              </div>
            )}
            {!compact && !instUnlocked && (
              <Lock
                className={`h-3.5 w-3.5 shrink-0 ${
                  currentTab === 'selection-way-ai' ? 'text-white/90' : 'text-amber-500'
                }`}
              />
            )}
            {!compact && instUnlocked && currentTab === 'selection-way-ai' && (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-85" />
            )}
          </button>

          {/* All Institutes Grid Overview Button */}
          <button
            type="button"
            onClick={() => handleNav('institutes')}
            title={compact ? 'Institutes Hub' : undefined}
            className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all ${
              currentTab === 'institutes'
                ? 'bg-[var(--primary-color)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
            } ${compact ? 'justify-center px-2' : ''}`}
          >
            <Building2
              className={`h-4 w-4 shrink-0 ${
                currentTab === 'institutes' ? 'text-white' : 'text-[var(--text-secondary)] group-hover:text-[var(--primary-color)]'
              }`}
            />
            {!compact && (
              <div className="min-w-0 flex-1">
                <div className="font-['Sora'] text-[13px] font-bold tracking-[-0.01em] leading-tight whitespace-nowrap truncate">
                  All Institutes Hub
                </div>
                <div
                  className={`text-[11px] font-medium truncate ${
                    currentTab === 'institutes' ? 'text-white/85' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Unacademy, RWA, Selection &amp; more
                </div>
              </div>
            )}
            {!compact && !instUnlocked && (
              <Lock
                className={`h-3.5 w-3.5 shrink-0 ${
                  currentTab === 'institutes' ? 'text-white/90' : 'text-amber-500'
                }`}
              />
            )}
          </button>

          {/* Expandable Direct Coaching Portals inside Slidebar */}
          {!compact && (
            <div className="pt-1 space-y-0.5">
              <button
                type="button"
                onClick={() => setInstitutesExpanded((v) => !v)}
                className="flex w-full items-center justify-between px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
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
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition ${
                          isPortalActive
                            ? 'bg-[var(--bg-tertiary)] text-[var(--primary-color)] font-bold'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <img
                          src={portal.logoUrl}
                          alt={portal.shortName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-5 w-5 shrink-0 rounded-md object-contain bg-[var(--bg-primary)]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-semibold truncate">
                            {portal.shortName}
                          </div>
                        </div>
                        {!instUnlocked ? (
                          <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                        ) : (
                          <span className="text-[10px] font-semibold text-[var(--text-tertiary)] shrink-0">
                            In-App
                          </span>
                        )}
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
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] transition"
                      >
                        <img
                          src={portal.logoUrl}
                          alt={portal.shortName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-5 w-5 shrink-0 rounded-md object-contain bg-[var(--bg-primary)]"
                        />
                        <span className="min-w-0 flex-1 text-[12px] font-semibold truncate">
                          {portal.shortName}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-65" />
                      </a>
                    );
                  }

                  return (
                    <button
                      key={portal.id}
                      type="button"
                      onClick={() => handleNav('institutes')}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] transition"
                    >
                      <img
                        src={portal.logoUrl}
                        alt={portal.shortName}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-5 w-5 shrink-0 rounded-md object-contain bg-[var(--bg-primary)]"
                      />
                      <span className="min-w-0 flex-1 text-[12px] font-semibold truncate">
                        {portal.shortName}
                      </span>
                      <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        {/* Theme & Library Section */}
        <div className="space-y-1 border-t border-[var(--card-border)] pt-3.5">
          {!compact && (
            <div className="px-2.5 pb-1 text-[11px] font-bold tracking-wide text-[var(--text-secondary)]">
              Library &amp; Theme
            </div>
          )}

          {utilityItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={compact ? item.label : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${
                  isActive
                    ? 'bg-[var(--bg-tertiary)] text-[var(--primary-color)] font-bold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
                } ${compact ? 'justify-center px-2' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!compact && (
                  <span className="flex-1 text-[13px] font-semibold whitespace-nowrap truncate">
                    {item.label}
                  </span>
                )}
                {!compact && item.count !== undefined && item.count > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-bold text-[var(--primary-color)]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          {/* Official Telegram Channel */}
          <a
            href={STUDY_CLOUD_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onCloseMobile}
            title={compact ? 'Join Telegram' : undefined}
            className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[#229ED9]/10 hover:text-[#229ED9] transition ${
              compact ? 'justify-center px-2' : ''
            }`}
          >
            <Send className="h-4 w-4 shrink-0 text-[#229ED9]" />
            {!compact && (
              <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold whitespace-nowrap">Join Telegram</span>
                <span className="text-[10px] font-extrabold tracking-wide text-[#229ED9]">
                  @study_cloud
                </span>
              </div>
            )}
          </a>

          {/* Share & Promote Website Trigger */}
          {onOpenShare && (
            <button
              type="button"
              onClick={() => {
                onOpenShare();
                onCloseMobile();
              }}
              title={compact ? 'Share Website' : undefined}
              className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[var(--text-primary)] hover:bg-[var(--primary-color)]/10 hover:text-[var(--primary-color)] transition ${
                compact ? 'justify-center px-2' : ''
              }`}
            >
              <Share2 className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
              {!compact && (
                <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold whitespace-nowrap">Share Website</span>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                    QR &amp; Link
                  </span>
                </div>
              )}
            </button>
          )}

          {/* Theme Modal Trigger inside Slidebar */}
          <button
            type="button"
            onClick={() => {
              onOpenThemes();
              onCloseMobile();
            }}
            title={compact ? 'Theme' : undefined}
            className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] transition ${
              compact ? 'justify-center px-2' : ''
            }`}
          >
            <Palette className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
            {!compact && (
              <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold whitespace-nowrap">Theme</span>
                <span className="text-[11px] capitalize text-[var(--text-secondary)] truncate">
                  {currentTheme.replace('-', ' ')}
                </span>
              </div>
            )}
          </button>
        </div>

        {/* Legal & Policies Section */}
        <div className="space-y-1 border-t border-[var(--card-border)] pt-3.5">
          {!compact && (
            <div className="px-2.5 pb-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[var(--text-secondary)]/85">
              Legal &amp; Policies
            </div>
          )}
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
                title={compact ? doc.label : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left transition ${
                  active
                    ? 'bg-[var(--bg-tertiary)] text-[var(--primary-color)] font-bold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]'
                } ${compact ? 'justify-center px-2' : ''}`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {!compact && (
                  <span className="text-[12px] font-semibold whitespace-nowrap truncate">
                    {doc.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Adventure Summary */}
      {!compact ? (
        <div className="shrink-0 border-t border-[var(--card-border)] p-2.5">
          <button
            type="button"
            onClick={() => handleNav('leaderboard')}
            className="w-full text-left rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] hover:border-[var(--primary-color)]/50 p-2.5 space-y-1.5 transition"
            title="Open Total XP Leaderboard"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                <Compass className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                <span>Lv.{adventureStats.level} {adventureStats.rank}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <div className="flex items-center justify-between font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
              <span className="flex items-center gap-1 text-emerald-600 font-bold">
                <Trophy className="h-3 w-3" />
                {adventureStats.xp} XP
              </span>
              <span className="flex items-center gap-1 text-amber-600 font-bold">
                <Flame className="h-3 w-3" />
                {adventureStats.currentStreak}d Streak
              </span>
            </div>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => handleNav('leaderboard')}
          className="w-full shrink-0 border-t border-[var(--card-border)] py-2.5 flex flex-col items-center gap-0.5 font-mono tabular-nums text-[10px] font-bold text-amber-600 hover:bg-[var(--bg-tertiary)] transition"
          title="Open Total XP Leaderboard"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>{adventureStats.currentStreak}d</span>
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Collapsible Slidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-[var(--card-border)] bg-[var(--bg-secondary)] transition-[width] duration-200 sticky top-0 h-[100dvh] z-30 ${
          isDesktopCollapsed ? 'w-[70px]' : 'w-[252px]'
        }`}
      >
        {renderSidebarInner(isDesktopCollapsed)}
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm transition-opacity"
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[274px] max-w-[85vw] border-r border-[var(--card-border)] bg-[var(--bg-secondary)] shadow-2xl">
            {renderSidebarInner(false)}
          </aside>
        </div>
      )}
    </>
  );
};
