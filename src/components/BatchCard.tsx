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
      className="group relative flex flex-col overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary-color)]/50 hover:shadow-[0_12px_28px_-8px_rgba(var(--primary-color-rgb),0.18)] cursor-pointer"
    >
      {/* Thumbnail Area */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--bg-tertiary)] border-b border-[var(--card-border)]/70">
        {!imgError && batch.photo ? (
          <img
            src={batch.photo}
            alt={batch.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F4F3FF] via-[#EDE9FE] to-[#E0E7FF] p-3 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#5A4BDA]/25 bg-white shadow-sm mb-1.5">
              <GraduationCap className="h-5 w-5 text-[#5A4BDA]" />
            </div>
            <span className="font-['Sora'] text-[11px] font-extrabold text-slate-900 line-clamp-2">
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
              ? 'bg-pink-600 text-white shadow-md shadow-pink-600/30'
              : 'bg-slate-900/55 text-white hover:bg-slate-900/80 hover:text-pink-300'
          }`}
          title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-white' : ''}`} />
        </button>

        {/* Hover Signature Quick Play Orb */}
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <button
            type="button"
            onClick={handlePlayClick}
            className="sc-play-orb h-11 w-11"
            title="Start Lectures"
            aria-label="Start Lectures"
          >
            <Play className="h-5 w-5 fill-current ml-0.5" />
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        {kickerText && (
          <p className="text-[11px] font-bold text-[var(--primary-color)] line-clamp-1 mb-1">
            {kickerText}
          </p>
        )}

        <h3 className="font-['Sora'] text-sm sm:text-[15.5px] font-extrabold tracking-[-0.015em] text-[var(--text-primary)] line-clamp-2 leading-[1.34] group-hover:text-[var(--primary-color)] transition-colors">
          {batch.name}
        </h3>

        {batch.byName && (
          <p className="mt-1.5 text-[11.5px] font-medium text-[var(--text-secondary)] line-clamp-1 flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
            <span className="truncate">{batch.byName}</span>
          </p>
        )}

        <div className="mt-auto pt-3 border-t border-[var(--card-border)]/70 space-y-2.5">
          {!isEnrolled && (
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--primary-color)] tabular-nums">
                  FREE
                </span>
                {batch.amount !== undefined && batch.amount > 0 && (
                  <span className="font-mono text-xs font-semibold text-[var(--text-tertiary)] line-through tabular-nums">
                    ₹{batch.amount}
                  </span>
                )}
              </div>
              {batch.amount !== undefined && batch.amount > 0 && (
                <span className="text-[11px] font-bold text-emerald-600 tabular-nums">
                  100% OFF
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
            className={`w-full rounded-lg py-2.5 px-4 text-center text-xs sm:text-[13px] font-bold transition active:scale-[0.98] whitespace-nowrap ${
              isEnrolled
                ? 'border border-[var(--primary-color)] bg-[var(--primary-color)]/8 text-[var(--primary-color)] hover:bg-[var(--primary-color)] hover:text-white'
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
