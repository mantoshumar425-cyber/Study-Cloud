import React, { useState } from 'react';
import { Award, ExternalLink, Lock, Target } from 'lucide-react';
import { StudyAiPanel } from './StudyAiPanel';
import { getUnlockedPortalUrl, lockInstitutes } from '../services/instituteLockService';

const SELECTION_WAY_TRACKS = [
  'All Govt Exams',
  'SSC CGL / CHSL / GD',
  'Railway RRB NTPC / ALP',
  'Banking IBPS / SBI',
  'Police & Defence',
  'Static GK & Current Affairs',
] as const;

export const SelectionWayView: React.FC = () => {
  const [activeTrack, setActiveTrack] = useState<string>(SELECTION_WAY_TRACKS[0]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)]">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
            <img
              src="https://i.ibb.co/F4yHhxyF/IMG-4135.png"
              alt="Selection Way"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain rounded-lg"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
              <Award className="h-3.5 w-3.5" />
              <span>Selection Way · Competitive Exam Branch</span>
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold text-[var(--text-primary)]">
              Selection Way AI &amp; Exam Prep
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Dedicated Quant 30-sec tricks, Reasoning patterns, English grammar, Static GK &amp; MCQ drills for SSC, Railway, Banking &amp; State exams.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {getUnlockedPortalUrl('selection-way') && (
            <a
              href={getUnlockedPortalUrl('selection-way')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition whitespace-nowrap"
            >
              <span>Open Selection Bee Portal</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => lockInstitutes()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-xs font-bold text-[var(--text-secondary)] hover:border-amber-500/60 hover:text-amber-500 transition whitespace-nowrap"
            title="Lock institutes"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
        </div>
      </div>

      {/* Exam Focus Track Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] pr-1">
          <Target className="h-3.5 w-3.5 text-[var(--primary-color)]" />
          <span>Focus:</span>
        </span>
        {SELECTION_WAY_TRACKS.map((track) => {
          const active = activeTrack === track;
          return (
            <button
              key={track}
              type="button"
              onClick={() => setActiveTrack(track)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                active
                  ? 'bg-[var(--primary-color)] text-white shadow-sm'
                  : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--primary-color)]/50'
              }`}
            >
              {track}
            </button>
          );
        })}
      </div>

      <StudyAiPanel
        variant="page"
        aiPersona="selection-way"
        scopeKey={`selection-way:${activeTrack.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        context={{
          batchName: 'Selection Way',
          subjectName: activeTrack,
          branch: 'selection-way',
        }}
      />
    </div>
  );
};
