import React from 'react';
import { Menu, LogIn } from 'lucide-react';
import { NavTab } from '../types';
import { STUDY_CLOUD_LOGO } from './Sidebar';
import { useAuth } from '../contexts/AuthContext';
import { prefetchPiHome } from '../services/batchService';

const prefetchedChunks = new Set<string>();
function prefetchTabResources(tab: NavTab): void {
  if (prefetchedChunks.has(tab)) return;
  prefetchedChunks.add(tab);
  if (tab === 'pi') {
    void import('./PiView').catch(() => {});
    prefetchPiHome('iit-jee');
  } else if (tab === 'dashboard') {
    void import('./DashboardView').catch(() => {});
  } else if (tab === 'test') {
    void import('./TestView').catch(() => {});
  } else if (tab === 'institutes') {
    void import('./InstitutesHubView').catch(() => {});
  }
}

interface HeaderProps {
  currentTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenThemes: () => void;
  onOpenAbout: () => void;
  onRefresh: () => void;
  onOpenMobileSidebar: () => void;
  isDesktopSidebarCollapsed: boolean;
  onToggleDesktopSidebar: () => void;
  isRefreshing?: boolean;
  downloadsCount?: number;
  unreadNotifications?: number;
  onOpenShare?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onTabChange,
  onOpenMobileSidebar,
  unreadNotifications = 0,
}) => {
  const { user, profile, openAuthModal } = useAuth();

  const primaryNavLinks: Array<{ id: NavTab; label: string }> = [
    { id: 'study', label: 'Study' },
    { id: 'batches', label: 'Batches' },
    { id: 'downloads', label: 'Offline' },
    { id: 'pi', label: 'Pi OTT' },
    { id: 'test', label: 'Tests' },
  ];

  const initials = (profile?.displayName || user?.displayName || 'S')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[var(--card-border)]/80 bg-[var(--bg-primary)]/92 backdrop-blur-xl transition-colors">
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Workspace Drawer Trigger + Single-Line Brand Mark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 hover:text-[var(--primary-color)] transition shrink-0"
            title="Open All Workspace Tools & Portals"
            aria-label="Open Workspace Menu"
          >
            <Menu className="h-4 w-4" />
            {unreadNotifications > 0 && (
              <span
                className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[var(--primary-color)] ring-2 ring-[var(--bg-primary)]"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('study')}
            className="flex items-center gap-2.5 text-left transition hover:opacity-85 focus:outline-none whitespace-nowrap shrink-0"
            title="Study Cloud Home"
          >
            <img
              src={STUDY_CLOUD_LOGO}
              alt="Study Cloud"
              className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-[var(--card-border)]"
            />
            <span className="font-display text-base sm:text-[17px] font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              Study Cloud
            </span>
            <span className="hidden xs:inline-flex sm:inline-flex items-center rounded-md bg-gradient-to-r from-amber-400/20 to-yellow-300/20 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-600 dark:text-amber-300 ring-1 ring-amber-400/35">
              2027
            </span>
          </button>
        </div>

        {/* Zone 2: Clean 5-Link Primary Navigation */}
        <nav className="hidden md:flex items-center gap-6 text-[13.5px] font-medium">
          {primaryNavLinks.map((item) => {
            const isActive =
              item.id === 'institutes'
                ? currentTab === 'institutes' ||
                  currentTab === 'next-toppers' ||
                  currentTab === 'next-toppers-ai' ||
                  currentTab === 'next-toppers-downloads' ||
                  currentTab === 'selection-way-ai' ||
                  currentTab === 'pw-mirror' ||
                  currentTab.startsWith('inst-')
                : currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => prefetchTabResources(item.id)}
                onFocus={() => prefetchTabResources(item.id)}
                onClick={() => onTabChange(item.id)}
                className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                  isActive
                    ? 'text-[var(--primary-color)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] rounded-full bg-[var(--primary-color)]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Account Action */}
        <div className="flex items-center shrink-0">
          {user || profile ? (
            <button
              type="button"
              onClick={() => onTabChange('profile')}
              className={`flex h-9 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition shrink-0 whitespace-nowrap ${
                currentTab === 'profile'
                  ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10 text-[var(--primary-color)]'
                  : 'border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-primary)] hover:border-[var(--primary-color)]/60'
              }`}
              title="Student Profile"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--primary-color)] font-display text-[11px] font-bold text-white">
                {initials}
              </span>
              <span className="hidden sm:inline max-w-[110px] truncate">
                {profile?.displayName || user?.displayName || 'Profile'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="sc-card-cta flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold shadow-sm transition whitespace-nowrap shrink-0"
              title="Login / Register on Study Cloud"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Login / Register</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
