import React, { useRef, useState } from 'react';
import { Heart, Play, BookOpen, GraduationCap } from 'lucide-react';
import { BatchItem } from '../types';
import { prefetchBatch } from '../services/batchService';

interface BatchCardProps {
  batch: BatchItem;
  isFavorite: boolean;
  isEnrolled?: boolean;
  onToggleFavorite: (batchId: string) => void;
  onSelect: (batch: BatchItem) => void;
  onQuickPlay?: (batch: BatchItem) => void;
}

export const BatchCard: React.FC<BatchCardProps> = ({
  batch,
  isFavorite,
  isEnrolled = false,
  onToggleFavorite,
  onSelect,
  onQuickPlay,
}) => {
  const [imgError, setImgError] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);

  const schedulePrefetch = () => {
    if (hoverTimerRef.current) return;
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      prefetchBatch(batch.batch_id);
    }, 120);
  };

  const cancelPrefetch = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleFavorite(batch.batch_id);
  };

  const handlePlayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onQuickPlay) {
      onQuickPlay(batch);
    } else {
      onSelect(batch);
    }
  };

  const kickerText = [
    batch.exam,
    batch.class ? `Class ${batch.class}` : '',
    batch.language,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      onClick={() => onSelect(batch)}
      onMouseEnter={schedulePrefetch}
      onMouseLeave={cancelPrefetch}
      onTouchStart={schedulePrefetch}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[var(--primary-color)]/50 hover:shadow-md cursor-pointer"
    >
      {/* 16:9 Thumbnail Area */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-tertiary)] border-b border-[var(--card-border)]/70">
        {!imgError && batch.photo ? (
          <>
            <img
              src={batch.photo}
              alt={batch.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-slate-950/35 to-transparent" />
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[var(--bg-secondary)] to-[var(--bg-tertiary)] p-4 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-sm mb-2">
              <GraduationCap className="h-5 w-5 text-[var(--primary-color)]" />
            </div>
            <span className="font-display text-xs font-bold text-[var(--text-primary)] line-clamp-2">
              {batch.name}
            </span>
          </div>
        )}

        {/* Favorite Heart Button */}
        <button
          type="button"
          onClick={handleFavoriteClick}
          className={`absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition-all active:scale-90 ${
            isFavorite
              ? 'bg-pink-600 text-white shadow-sm'
              : 'bg-slate-950/60 text-white hover:bg-slate-950/85 hover:text-pink-300'
          }`}
          title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-white' : ''}`} />
        </button>

        {/* Subtle Hover Quick Play Orb */}
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/30 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <button
            type="button"
            onClick={handlePlayClick}
            className="sc-play-orb h-11 w-11"
            title="Start Lectures"
            aria-label="Start Lectures"
          >
            <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4">
        {kickerText && (
          <p className="text-[11px] font-semibold text-[var(--primary-color)] line-clamp-1 mb-1">
            {kickerText}
          </p>
        )}

        <h3 className="font-display text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)] line-clamp-2 min-h-[2.6em] leading-[1.3] group-hover:text-[var(--primary-color)] transition-colors">
          {batch.name}
        </h3>

        {batch.byName && (
          <p className="mt-1.5 text-xs font-medium text-[var(--text-secondary)] line-clamp-1 flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
            <span className="truncate">{batch.byName}</span>
          </p>
        )}

        <div className="mt-auto pt-3.5 border-t border-[var(--card-border)]/70 space-y-2.5">
          {!isEnrolled && (
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-base font-bold text-[var(--primary-color)] tabular-nums">
                  FREE
                </span>
                {batch.amount !== undefined && batch.amount > 0 && (
                  <span className="font-mono text-xs font-medium text-[var(--text-tertiary)] line-through tabular-nums">
                    ₹{batch.amount}
                  </span>
                )}
              </div>
              {batch.amount !== undefined && batch.amount > 0 && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  100% off
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(batch);
            }}
            className={`w-full rounded-xl py-2.5 px-4 text-center text-xs sm:text-[13px] font-semibold transition active:scale-[0.98] whitespace-nowrap ${
              isEnrolled
                ? 'border border-[var(--primary-color)]/60 bg-[var(--primary-color)]/10 text-[var(--primary-color)] hover:bg-[var(--primary-color)] hover:text-white'
                : 'sc-card-cta shadow-sm'
            }`}
          >
            {isEnrolled ? 'Open Classes' : batch.isVidyapeeth ? 'Explore Center' : 'Enroll Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
