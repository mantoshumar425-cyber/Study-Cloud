import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Bot, ExternalLink, GraduationCap, Layers, Lock, Search } from 'lucide-react';
import { INSTITUTE_PORTALS } from '../data/institutePortals';
import {
  prefetchInstituteUrl,
  warmupAllInstitutesClient,
} from '../services/instituteFastCache';
import { getUnlockedPortalUrl, isInstituteUnlocked, lockInstitutes } from '../services/instituteLockService';
import { NavTab } from '../types';

interface InstitutesHubViewProps {
  onOpenBooks: () => void;
  onOpenNextToppers?: () => void;
  onOpenPwMirror?: () => void;
  onOpenSelectionWay?: () => void;
  onSelectTab?: (tab: NavTab) => void;
}

function getPrefetchUrlForPortal(internalTab?: NavTab): string {
  if (!internalTab || !isInstituteUnlocked()) return '';
  if (internalTab === 'next-toppers') return '/api/platform/next-toppers/batches';
  if (internalTab === 'pw-mirror') return '/api/platform/pw-mirror/batches?page=1&limit=24&search=&category=All';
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
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    warmupAllInstitutesClient();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INSTITUTE_PORTALS;
    return INSTITUTE_PORTALS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
    );
  }, [query]);

  const handleOpenInternal = (tab: NavTab) => {
    if (tab === 'books') onOpenBooks();
    else if (tab === 'next-toppers' && onOpenNextToppers) onOpenNextToppers();
    else if (tab === 'pw-mirror' && onOpenPwMirror) onOpenPwMirror();
    else if (tab === 'selection-way-ai' && onOpenSelectionWay) onOpenSelectionWay();
    else onSelectTab?.(tab);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 sm:p-6 shadow-[var(--card-shadow)]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-color)]">
            <GraduationCap className="h-4 w-4" />
            <span>Multi-Institute Learning Hub</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            Coaching Portals &amp; Study Hubs
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Browse batches, watch lectures &amp; read PDFs inside Study Cloud across RWA, Selection Bee, Mission Jeet, Science &amp; Fun, Master Sahab, Vibrant &amp; more.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search institute or exam..."
              className="h-10 w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] pl-10 pr-4 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => lockInstitutes()}
            title="Lock all coaching institutes"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-amber-500/60 hover:text-amber-500 px-3.5 text-xs font-semibold text-[var(--text-primary)] transition whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
        {filtered.map((portal) => {
          const logoFailed = brokenLogos[portal.id];
          const InternalIcon =
            portal.internalTab === 'books'
              ? BookOpen
              : portal.internalTab === 'pw-mirror'
              ? Layers
              : portal.internalTab === 'selection-way-ai' || portal.internalTab === 'inst-selection-way'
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
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/50 transition"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                  {!logoFailed ? (
                    <img
                      src={portal.logoUrl}
                      alt={portal.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenLogos((prev) => ({ ...prev, [portal.id]: true }))
                      }
                      className="h-full w-full object-contain rounded-lg"
                    />
                  ) : (
                    <span className="font-display text-sm font-bold text-[var(--primary-color)]">
                      {portal.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--primary-color)] truncate">
                    {portal.category}
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                    {portal.name}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-snug">
                    {portal.tagline}
                  </p>
                </div>
              </div>

              {portal.internalTab ? (
                <button
                  type="button"
                  onClick={() => handleOpenInternal(portal.internalTab!)}
                  className="sc-card-cta flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold shadow-sm transition whitespace-nowrap"
                >
                  <InternalIcon className="h-3.5 w-3.5" />
                  <span>{portal.actionLabel || `Open ${portal.shortName}`}</span>
                </button>
              ) : (
                (() => {
                  const unlockedUrl = getUnlockedPortalUrl(portal.id);
                  return unlockedUrl ? (
                    <a
                      href={unlockedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition whitespace-nowrap"
                    >
                      <span>Open Portal</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]">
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
    </div>
  );
};
