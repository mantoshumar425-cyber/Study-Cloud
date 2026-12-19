import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronDown,
  FileText,
  FolderOpen,
  LibraryBig,
  ScrollText,
  X,
} from 'lucide-react';
import { NavTab } from '../types';

interface PdfBankViewProps {
  onBack: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onExploreExam: (examCategory: string) => void;
}

const EXAM_OPTIONS = [
  { id: 'foundation', code: 'FO', label: 'Foundation', category: 'Foundation', bg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  { id: 'jee', code: 'JE', label: 'IIT JEE', category: 'IIT-JEE', bg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400' },
  { id: 'neet', code: 'NE', label: 'NEET', category: 'NEET', bg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  { id: 'cuet', code: 'CU', label: 'CUET', category: 'CUET', bg: 'bg-purple-500/15 text-purple-600 dark:text-purple-400' },
  { id: 'defence', code: 'DE', label: 'Defence', category: 'NDA', bg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  { id: 'state', code: 'ST', label: 'State Boards', category: 'School Prep', bg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
  { id: 'upsc', code: 'UP', label: 'UPSC', category: 'UPSC', bg: 'bg-teal-500/15 text-teal-600 dark:text-teal-400' },
];

export const PdfBankView: React.FC<PdfBankViewProps> = ({
  onBack,
  onNavigateTab,
  onExploreExam,
}) => {
  const [selectedExamId, setSelectedExamId] = useState('foundation');
  const [isExamSheetOpen, setIsExamSheetOpen] = useState(false);

  const selectedExam = EXAM_OPTIONS.find((e) => e.id === selectedExamId) || EXAM_OPTIONS[0];

  const tiles = [
    {
      id: 'notes',
      label: 'Class Notes',
      icon: FileText,
      tone: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
      onClick: () => onExploreExam(selectedExam.category),
    },
    {
      id: 'ncert',
      label: 'NCERT',
      icon: BookOpen,
      tone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
      onClick: () => onNavigateTab('books'),
    },
    {
      id: 'syllabus',
      label: 'Syllabus',
      icon: ScrollText,
      tone: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
      onClick: () => onExploreExam(selectedExam.category),
    },
    {
      id: 'dpp',
      label: 'Daily DPP',
      icon: BookOpenCheck,
      tone: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
      onClick: () => onNavigateTab('dpp'),
    },
    {
      id: 'pyqs',
      label: 'PYQs',
      icon: FolderOpen,
      tone: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
      onClick: () => onNavigateTab('dpp'),
    },
    {
      id: 'books',
      label: 'Free Books',
      icon: LibraryBig,
      tone: 'bg-purple-500/12 text-purple-600 dark:text-purple-400',
      onClick: () => onNavigateTab('books'),
    },
  ];

  return (
    <div className="min-h-[82vh] bg-[var(--bg-primary)] pb-12">
      {/* Dark Navy Top Exam Selector Bar */}
      <header className="bg-[#0d0a24] text-white">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10 transition"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsExamSheetOpen(true)}
            className="min-w-0 flex-1 text-left focus:outline-none"
          >
            <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-indigo-200/75">
              Your Exam
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-lg font-bold tracking-tight truncate">
                {selectedExam.label}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-indigo-200" />
            </div>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-6 space-y-5">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
            PDF Bank
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Access NCERT books, class notes, DPPs, and exam materials for {selectedExam.label}.
          </p>
        </div>

        {/* 3-Column Resource Grid */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={tile.onClick}
                className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-5 sm:py-6 text-center shadow-[0_1px_4px_rgba(0,0,0,0.03)] hover:border-[var(--primary-color)]/50 hover:shadow-md transition active:scale-[0.98]"
              >
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tile.tone}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <span className="text-[12px] sm:text-sm font-semibold text-[var(--text-primary)] leading-tight">
                  {tile.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Select your Exam Bottom Sheet */}
      {isExamSheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div
            onClick={() => setIsExamSheetOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10 mx-auto w-full max-w-lg rounded-t-[26px] border-t border-[var(--card-border)] bg-[var(--card-bg)] px-4 pt-4 pb-6 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--card-border)]" />
            <div className="flex items-center justify-between pb-3 border-b border-[var(--card-border)]">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Select your Exam
              </h2>
              <button
                type="button"
                onClick={() => setIsExamSheetOpen(false)}
                aria-label="Close exam selector"
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--bg-secondary)]"
              >
                <X className="h-4 w-4 text-[var(--text-secondary)]" />
              </button>
            </div>

            <div className="mt-3 max-h-[60vh] overflow-y-auto space-y-1.5">
              {EXAM_OPTIONS.map((exam) => {
                const isSelected = exam.id === selectedExamId;
                return (
                  <button
                    key={exam.id}
                    type="button"
                    onClick={() => {
                      setSelectedExamId(exam.id);
                      setIsExamSheetOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      isSelected
                        ? 'bg-[var(--primary-color)]/10 ring-1 ring-[var(--primary-color)]/35'
                        : 'hover:bg-[var(--bg-secondary)]'
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${exam.bg}`}
                    >
                      {exam.code}
                    </span>
                    <span className="flex-1 text-sm font-bold text-[var(--text-primary)]">
                      {exam.label}
                    </span>
                    {isSelected && <Check className="h-4 w-4 text-[var(--primary-color)]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
