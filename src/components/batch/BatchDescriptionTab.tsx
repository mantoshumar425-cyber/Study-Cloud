import React from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Star,
  Users,
} from 'lucide-react';
import { BatchSubject } from '../../types';

interface BatchDescriptionTabProps {
  selectedPlan: 'regular' | 'infinity';
  onSelectPlan: (plan: 'regular' | 'infinity') => void;
  planIncludesOpen: boolean;
  onTogglePlanIncludes: () => void;
  onOpenCompareModal: () => void;
  regularIncludes: string[];
  infinityIncludes: string[];
  startDateLabel: string;
  endDateLabel: string;
  validityLabel: string;
  subjects: BatchSubject[];
  teachersList: string[];
  cleanBatchDescription: string;
  onOpenSubject: (subj: BatchSubject) => void;
}

export const BatchDescriptionTab: React.FC<BatchDescriptionTabProps> = ({
  selectedPlan,
  onSelectPlan,
  planIncludesOpen,
  onTogglePlanIncludes,
  onOpenCompareModal,
  regularIncludes,
  infinityIncludes,
  startDateLabel,
  endDateLabel,
  validityLabel,
  subjects,
  teachersList,
  cleanBatchDescription,
  onOpenSubject,
}) => {
  return (
    <div className="space-y-5">
      {/* Choose a plan */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
            Choose a plan
          </h3>
          <button
            type="button"
            onClick={onOpenCompareModal}
            className="rounded-xl bg-[var(--primary-color)] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:opacity-90 transition whitespace-nowrap shrink-0"
          >
            Compare Plan
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 pb-3">
          {/* Regular Card */}
          <button
            type="button"
            onClick={() => onSelectPlan('regular')}
            className={`relative rounded-2xl border-2 px-4 py-6 text-center transition ${
              selectedPlan === 'regular'
                ? 'border-[var(--primary-color)] bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-blue-500/15 shadow-sm'
                : 'border-[var(--card-border)] bg-[var(--card-bg)] hover:border-indigo-400/50'
            }`}
          >
            <span
              className={`font-['Sora'] text-base sm:text-lg font-extrabold ${
                selectedPlan === 'regular' ? 'text-sky-400' : 'text-[var(--text-primary)]'
              }`}
            >
              Regular
            </span>
            <span
              className={`absolute -bottom-3.5 left-1/2 -translate-x-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 bg-[var(--bg-primary)] ${
                selectedPlan === 'regular'
                  ? 'border-[var(--primary-color)] text-[var(--primary-color)]'
                  : 'border-[var(--card-border)] text-transparent'
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          </button>

          {/* Infinity Pro Card */}
          <button
            type="button"
            onClick={() => onSelectPlan('infinity')}
            className={`relative rounded-2xl border-2 px-4 py-6 text-center transition ${
              selectedPlan === 'infinity'
                ? 'border-emerald-500 bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-green-500/15 shadow-sm'
                : 'border-[var(--card-border)] bg-[var(--card-bg)] hover:border-emerald-400/50'
            }`}
          >
            <span
              className={`inline-flex items-center gap-1.5 font-['Sora'] text-base sm:text-lg font-extrabold ${
                selectedPlan === 'infinity' ? 'text-emerald-400' : 'text-[var(--text-primary)]'
              }`}
            >
              <Crown className="h-4 w-4 text-amber-400" />
              <span>Infinity Pro</span>
            </span>
            <span
              className={`absolute -bottom-3.5 left-1/2 -translate-x-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 bg-[var(--bg-primary)] ${
                selectedPlan === 'infinity'
                  ? 'border-emerald-500 text-emerald-400'
                  : 'border-[var(--card-border)] text-transparent'
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          </button>
        </div>

        {/* Collapsible Plan Includes Card */}
        <div className="overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-sm">
          <button
            type="button"
            onClick={onTogglePlanIncludes}
            className="flex w-full items-center justify-between bg-[var(--bg-secondary)] px-4 py-3 text-left"
          >
            <span className="font-['Sora'] text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
              {selectedPlan === 'regular' ? 'Regular Includes' : 'Infinity Pro Includes'}
            </span>
            {planIncludesOpen ? (
              <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
            )}
          </button>

          {planIncludesOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
              {(selectedPlan === 'regular' ? regularIncludes : infinityIncludes).map((feat, idx) => (
                <div key={idx} className="flex items-start gap-2.5">
                  <Star
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      selectedPlan === 'infinity'
                        ? 'text-emerald-400 fill-emerald-400/20'
                        : 'text-sky-400 fill-sky-400/20'
                    }`}
                  />
                  <span className="text-xs sm:text-sm font-medium text-[var(--text-primary)] leading-snug">
                    {feat}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* This Batch Includes */}
      <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 space-y-4">
        <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
          This Batch Includes
        </h3>

        <div className="space-y-3.5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-amber-400">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Course Duration:
              </div>
              <div className="text-sm font-extrabold text-[var(--text-primary)]">
                {startDateLabel && endDateLabel
                  ? `${startDateLabel} - ${endDateLabel}`
                  : startDateLabel || 'Active Batch Schedule'}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-yellow-500/10 text-yellow-400">
              <Star className="h-5 w-5 fill-yellow-400/30" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[var(--text-secondary)]">Validity:</div>
              <div className="text-sm font-extrabold text-[var(--text-primary)]">
                {validityLabel}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Subjects Covered ({subjects.length}):
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {subjects.map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => onOpenSubject(s)}
                    className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap"
                  >
                    {s.subject}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {teachersList.length > 0 && (
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-400">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[var(--text-secondary)]">Faculties:</div>
                <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-relaxed">
                  {teachersList.join(', ')}
                </div>
              </div>
            </div>
          )}
        </div>

        {cleanBatchDescription && (
          <div className="border-t border-[var(--card-border)] pt-3.5 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {cleanBatchDescription}
          </div>
        )}
      </div>
    </div>
  );
};
