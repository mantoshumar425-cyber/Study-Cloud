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
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary-color)]/60 hover:shadow-lg cursor-pointer"
    >
      {/* Thumbnail Area */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg-tertiary)]">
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
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100 p-3 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-slate-900/80 bg-white shadow-sm mb-1.5">
              <GraduationCap className="h-5 w-5 text-slate-900" />
            </div>
            <span className="font-['Sora'] text-[11px] font-extrabold text-slate-800 line-clamp-2">
              {batch.name}
            </span>
          </div>
        )}

        {/* Favorite Heart Button */}
        <button
          type="button"
          onClick={handleFavoriteClick}
          className={`absolute top-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md transition-all active:scale-90 ${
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
      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        {kickerText && (
          <p className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-rose-600 line-clamp-1 mb-1">
            {kickerText}
          </p>
        )}

        <h3 className="font-['Sora'] text-[13.5px] sm:text-[15px] font-extrabold tracking-[-0.015em] text-[var(--text-primary)] line-clamp-2 leading-[1.32] group-hover:text-[var(--primary-color)] transition-colors">
          {batch.name}
        </h3>

        {batch.byName && (
          <p className="mt-1 text-[11px] font-medium text-[var(--text-secondary)] line-clamp-1 flex items-center gap-1">
            <BookOpen className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
            <span className="truncate">{batch.byName}</span>
          </p>
        )}

        <div className="mt-auto pt-2.5 space-y-2.5">
          {!isEnrolled && (
            <div className="flex items-baseline gap-2">
              <span className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] tabular-nums">
                FREE
              </span>
              {batch.amount !== undefined && batch.amount > 0 && (
                <span className="font-mono text-xs font-semibold text-[var(--text-tertiary)] line-through tabular-nums">
                  ₹{batch.amount}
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
            className="sc-card-cta w-full rounded-xl py-2 px-3 text-center text-xs font-extrabold shadow-sm transition active:scale-[0.98] whitespace-nowrap"
          >
            {isEnrolled ? 'Open Classes' : batch.isVidyapeeth ? 'Explore Center' : 'Enroll Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
