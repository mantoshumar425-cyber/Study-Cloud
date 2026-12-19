import React, { useMemo, useState, useEffect } from 'react';
import { Search, Star, X } from 'lucide-react';
import { BatchItem } from '../types';

interface BatchSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
  allBatches: BatchItem[];
  enrolledIds: string[];
  starredIds: string[];
  activeBatchId: string | null;
  onToggleStar: (batchId: string) => void;
  onConfirmBatch: (batch: BatchItem) => void;
}

export const BatchSwitcherSheet: React.FC<BatchSwitcherSheetProps> = ({
  open,
  onClose,
  allBatches,
  enrolledIds,
  starredIds,
  activeBatchId,
  onToggleStar,
  onConfirmBatch,
}) => {
  const [query, setQuery] = useState('');
  const [draftSelectedId, setDraftSelectedId] = useState<string | null>(activeBatchId);

  useEffect(() => {
    if (open) {
      setDraftSelectedId(activeBatchId);
      setQuery('');
    }
  }, [open, activeBatchId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const { starredList, enrolledList, discoverList } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (b: BatchItem) =>
      !q ||
      b.name.toLowerCase().includes(q) ||
      (b.exam || '').toLowerCase().includes(q) ||
      (b.class || '').toLowerCase().includes(q) ||
      (b.language || '').toLowerCase().includes(q);

    const starredSet = new Set(starredIds);
    const enrolledSet = new Set(enrolledIds);

    const starred: BatchItem[] = [];
    const enrolled: BatchItem[] = [];
    const discover: BatchItem[] = [];
    const seen = new Set<string>();

    for (const b of allBatches) {
      if (!b || !b.batch_id || seen.has(b.batch_id)) continue;
      seen.add(b.batch_id);
      if (!matches(b)) continue;

      if (starredSet.has(b.batch_id)) {
        starred.push(b);
      } else if (enrolledSet.has(b.batch_id)) {
        enrolled.push(b);
      } else if (discover.length < (q ? 40 : 18)) {
        discover.push(b);
      }
    }

    return {
      starredList: starred,
      enrolledList: enrolled,
      discoverList: discover,
    };
  }, [allBatches, enrolledIds, starredIds, query]);

  if (!open) return null;

  const selectedBatchObj = allBatches.find((b) => b.batch_id === draftSelectedId) || null;
  const starredSet = new Set(starredIds);

  const renderRow = (batch: BatchItem) => {
    const isSelected = draftSelectedId === batch.batch_id;
    const isStarred = starredSet.has(batch.batch_id);
    return (
      <div
        key={batch.batch_id}
        role="button"
        tabIndex={0}
        onClick={() => setDraftSelectedId(batch.batch_id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setDraftSelectedId(batch.batch_id);
          }
        }}
        className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 transition cursor-pointer ${
          isSelected
            ? 'border-[#5B5CE6] bg-[#5B5CE6]/6'
            : 'border-[var(--card-border)] bg-[var(--card-bg)] hover:border-[var(--primary-color)]/40'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleStar(batch.batch_id);
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-amber-500/10 transition"
          aria-label={isStarred ? 'Remove star' : 'Star batch'}
          title={isStarred ? 'Unstar batch' : 'Star batch'}
        >
          <Star
            className={`h-4.5 w-4.5 ${
              isStarred ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-tertiary)]'
            }`}
          />
        </button>

        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
            {batch.name}
          </div>
          {(batch.exam || batch.class || batch.language) && (
            <div className="text-[11px] text-[var(--text-tertiary)] truncate">
              {[batch.exam, batch.class ? `Class ${batch.class}` : '', batch.language]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>

        {/* Radio ring matching screenshot */}
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
            isSelected ? 'border-[#5B5CE6]' : 'border-[var(--text-tertiary)]/50'
          }`}
          aria-hidden="true"
        >
          {isSelected && <span className="h-2.5 w-2.5 rounded-full bg-[#5B5CE6]" />}
        </span>
      </div>
    );
  };

  const hasAnyResults =
    starredList.length > 0 || enrolledList.length > 0 || discoverList.length > 0;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
        aria-hidden="true"
      />

      {/* Bottom Sheet (Mobile) / Modal (Desktop) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Switch or Enroll Batch"
        className="relative z-10 flex max-h-[86dvh] w-full sm:max-w-lg flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-2xl border border-[var(--card-border)] overflow-hidden"
      >
        {/* Top Handle Bar */}
        <div className="flex items-center justify-center pt-3 pb-1 shrink-0 sm:hidden">
          <div className="h-1 w-11 rounded-full bg-[var(--text-tertiary)]/40" />
        </div>

        {/* Search Header */}
        <div className="flex items-center gap-2 px-4 pt-2 sm:pt-4 pb-3 shrink-0">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for your batches"
              autoFocus
              className="h-11 w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] pl-10 pr-9 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[#5B5CE6] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Sections */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-5">
          {!hasAnyResults && (
            <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
              No batches found matching &quot;{query}&quot;
            </div>
          )}

          {starredList.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Starred Batches ({starredList.length})
              </h3>
              <div className="space-y-2">{starredList.map(renderRow)}</div>
            </section>
          )}

          {enrolledList.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Enrolled Batches ({enrolledList.length})
              </h3>
              <div className="space-y-2">{enrolledList.map(renderRow)}</div>
            </section>
          )}

          {discoverList.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Free Batches ({discoverList.length}{query ? '' : '+'})
              </h3>
              <div className="space-y-2">{discoverList.map(renderRow)}</div>
            </section>
          )}
        </div>

        {/* Sticky Bottom Confirm Button */}
        <div className="shrink-0 border-t border-[var(--card-border)] bg-[var(--bg-primary)] px-4 py-3 pb-safe">
          <button
            type="button"
            disabled={!selectedBatchObj}
            onClick={() => {
              if (selectedBatchObj) {
                onConfirmBatch(selectedBatchObj);
                onClose();
              }
            }}
            className="h-12 w-full rounded-xl bg-neutral-900 dark:bg-[#5B5CE6] text-sm font-bold text-white shadow-sm hover:opacity-92 disabled:opacity-40 transition active:scale-[0.99]"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};
