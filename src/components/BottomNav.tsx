import React from 'react';
import { BookOpen, LayoutDashboard, ClipboardCheck, Sigma, Menu } from 'lucide-react';
import { NavTab } from '../types';

interface BottomNavProps {
  currentTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenSlidebar: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onTabChange,
  onOpenSlidebar,
}) => {
  const tabs = [
    { id: 'batches' as NavTab, label: 'Explore', icon: BookOpen },
    { id: 'dashboard' as NavTab, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'pi' as NavTab, label: 'Pi OTT', icon: Sigma },
    { id: 'test' as NavTab, label: 'Tests', icon: ClipboardCheck },
  ];

  const isDrawerTabActive = !['batches', 'dashboard', 'pi', 'test'].includes(currentTab);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--card-border)]/80 bg-[var(--bg-primary)]/95 backdrop-blur-lg md:hidden pb-safe">
      <div className="flex h-14 items-center justify-around px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1 px-3 transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-[var(--primary-color)] font-semibold'
                  : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className={`h-4.5 w-4.5 ${isActive ? 'stroke-[2.2]' : 'stroke-[1.75]'}`} />
              <span className="text-[11px] tracking-tight">{tab.label}</span>
              {isActive && (
                <span className="absolute -bottom-0.5 h-0.5 w-5 rounded-full bg-[var(--primary-color)]" />
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenSlidebar}
          className={`relative flex flex-col items-center justify-center gap-0.5 py-1 px-3 transition-colors whitespace-nowrap ${
            isDrawerTabActive
              ? 'text-[var(--primary-color)] font-semibold'
              : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]'
          }`}
        >
          <Menu className="h-4.5 w-4.5 stroke-[1.75]" />
          <span className="text-[11px] tracking-tight">Menu</span>
          {isDrawerTabActive && (
            <span className="absolute -bottom-0.5 h-0.5 w-5 rounded-full bg-[var(--primary-color)]" />
          )}
        </button>
      </div>
    </nav>
  );
};
