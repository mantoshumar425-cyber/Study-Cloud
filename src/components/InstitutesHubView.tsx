import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Layers,
  Lock,
  Search,
} from 'lucide-react';
import { INSTITUTE_PORTALS } from '../data/institutePortals';
import {
  prefetchInstituteUrl,
  warmupAllInstitutesClient,
} from '../services/instituteFastCache';
import {
  getUnlockedPortalUrl,
  isInstituteUnlocked,
  lockInstitutes,
} from '../services/instituteLockService';
import { NavTab } from '../types';

interface InstitutesHubViewProps {
  onOpenBooks: () => void;
  onOpenNextToppers?: () => void;
  onOpenPwMirror?: () => void;
  onOpenSelectionWay?: () => void;
  onSelectTab?: (tab: NavTab) => void;
}

const PASTEL_TILES = [
  'bg-[#D1F5E3] dark:bg-emerald-950/60',
  'bg-[#E0F2FE] dark:bg-sky-950/60',
  'bg-[#FDE6BC] dark:bg-amber-950/50',
  'bg-[#EDE9FE] dark:bg-violet-950/55',
];

function getPrefetchUrlForPortal(internalTab?: NavTab): string {
  if (!internalTab || !isInstituteUnlocked()) return '';
  if (internalTab === 'next-toppers') return '/api/platform/next-toppers/batches';
  if (internalTab === 'pw-mirror')
    return '/api/platform/pw-mirror/batches?page=1&limit=24&search=&category=All';
  if (internalTab === 'books') return '/api/platform/books';
  if (internalTab.startsWith('inst-')) {
    const instId = internalTab.slice(5);
    return `/api/platform/institute/${encodeURIComponent(instId)}/batches`;
  }
  return '';
}

export const InstitutesHubView: React.FC<InstitutesHubViewProps> = ({
  onOpenBooks,
  onOpenNextToppers,
  onOpenPwMirror,
  onOpenSelectionWay,
  onSelectTab,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    warmupAllInstitutesClient();
  }, []);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    INSTITUTE_PORTALS.forEach((p) => {
      if (p.category) unique.add(p.category);
    });
    return ['All', ...Array.from(unique).slice(0, 6)];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INSTITUTE_PORTALS.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory]);

  const handleOpenInternal = (tab: NavTab) => {
    if (tab === 'books') onOpenBooks();
    else if (tab === 'next-toppers' && onOpenNextToppers) onOpenNextToppers();
    else if (tab === 'pw-mirror' && onOpenPwMirror) onOpenPwMirror();
    else if (tab === 'selection-way-ai' && onOpenSelectionWay) onOpenSelectionWay();
    else onSelectTab?.(tab);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-8">
      {/* Clean Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Coaching Institutes
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Browse batches, lectures &amp; PDFs inside one clean Study Cloud layout
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => lockInstitutes()}
            title="Lock all coaching institutes"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-400/60 hover:text-amber-600 transition shadow-[0_1px_2px_rgba(0,0,0,0.04)] whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search institute or exam..."
          className="h-11 w-full rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] pl-11 pr-4 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 shadow-[0_1px_3px_rgba(15,23,42,0.03)] focus:border-[#2B2B30] dark:focus:border-white/40 focus:outline-none"
        />
      </div>

      {/* Dark Pill Category Filter Strip */}
      {categories.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold transition whitespace-nowrap ${
                  active
                    ? 'bg-[#2B2B30] text-white dark:bg-white dark:text-slate-950 shadow-sm'
                    : 'border border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}

      {/* Clean White Pastel-Tile Institute Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-white/15 bg-white dark:bg-[var(--card-bg)] p-12 text-center space-y-1.5">
          <GraduationCap className="h-8 w-8 mx-auto text-slate-400" />
          <p className="font-['Sora'] text-base font-bold text-slate-900 dark:text-white">
            No institutes found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try searching with another name or select All above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {filtered.map((portal, idx) => {
            const logoFailed = brokenLogos[portal.id];
            const tileBg = PASTEL_TILES[idx % PASTEL_TILES.length];
            const InternalIcon =
              portal.internalTab === 'books'
                ? BookOpen
                : portal.internalTab === 'pw-mirror'
                ? Layers
                : portal.internalTab === 'selection-way-ai' ||
                  portal.internalTab === 'inst-selection-way'
                ? Bot
                : GraduationCap;
            const prefetchUrl = getPrefetchUrlForPortal(portal.internalTab);

            return (
              <div
                key={portal.id}
                onMouseEnter={() => {
                  if (prefetchUrl) prefetchInstituteUrl(prefetchUrl);
                }}
                onTouchStart={() => {
                  if (prefetchUrl) prefetchInstituteUrl(prefetchUrl);
                }}
                className="flex flex-col justify-between gap-3.5 rounded-2xl border border-slate-100 dark:border-white/10 bg-white dark:bg-[var(--card-bg)] p-4 shadow-[0_1px_5px_rgba(15,23,42,0.04)] hover:border-slate-300 dark:hover:border-white/25 transition"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-2xl p-2 ${tileBg}`}
                  >
                    {!logoFailed ? (
                      <img
                        src={portal.logoUrl}
                        alt={portal.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenLogos((prev) => ({ ...prev, [portal.id]: true }))
                        }
                        className="h-full w-full rounded-xl object-contain bg-white/80 p-0.5"
                      />
                    ) : (
                      <span className="font-['Sora'] text-base font-extrabold text-slate-800 dark:text-white">
                        {portal.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex shrink-0 items-center rounded-md bg-[#E0F2FE] dark:bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0284C7] dark:text-sky-300 truncate max-w-[160px]">
                        {portal.category}
                      </span>
                    </div>
                    <h3 className="font-['Sora'] text-[15px] font-bold text-slate-900 dark:text-white truncate">
                      {portal.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                      {portal.tagline}
                    </p>
                  </div>
                </div>

                {portal.internalTab ? (
                  <button
                    type="button"
                    onClick={() => handleOpenInternal(portal.internalTab!)}
                    className="flex w-full items-center justify-between rounded-xl bg-slate-100/90 hover:bg-[#2B2B30] hover:text-white dark:bg-white/8 dark:hover:bg-white dark:hover:text-slate-950 px-3.5 py-2.5 text-[13px] font-semibold text-slate-800 dark:text-slate-100 transition whitespace-nowrap"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <InternalIcon className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {portal.actionLabel || `Open ${portal.shortName}`}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />
                  </button>
                ) : (
                  (() => {
                    const unlockedUrl = getUnlockedPortalUrl(portal.id);
                    return unlockedUrl ? (
                      <a
                        href={unlockedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-between rounded-xl bg-slate-100/90 hover:bg-[#2B2B30] hover:text-white dark:bg-white/8 dark:hover:bg-white dark:hover:text-slate-950 px-3.5 py-2.5 text-[13px] font-semibold text-slate-800 dark:text-slate-100 transition whitespace-nowrap"
                      >
                        <span>Open Portal</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    ) : (
                      <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 dark:bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <Lock className="h-3.5 w-3.5 text-amber-500" />
                        <span>Server Protected</span>
                      </div>
                    );
                  })()
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
