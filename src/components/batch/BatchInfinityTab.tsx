import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Layers,
  Sparkles,
} from 'lucide-react';
import { AdventureState, BatchItem, BatchSubject } from '../../types';
import { openPdfViewer } from '../../services/batchService';
import { KhazanaExplorer } from '../KhazanaExplorer';
import { PlayLecturePayload } from '../BatchDetailsModal';
import { InfinitySubView } from './batchHelpers';

export interface StudyMaterialCardItem {
  id: string;
  title: string;
  subtitle: string;
  image?: string;
  pdfUrl?: string;
  subject?: BatchSubject;
}

interface BatchInfinityTabProps {
  batch: BatchItem;
  khazanaProgramId?: string;
  adventureState: AdventureState;
  infinitySubView: InfinitySubView;
  onChangeSubView: (view: InfinitySubView) => void;
  mahapackBatches: any[];
  studyMaterialsCards: StudyMaterialCardItem[];
  onOpenTestsTab: () => void;
  onOpenSubject: (subj: BatchSubject) => void;
  onSelectSubBatch?: (batch: BatchItem) => void;
  onToggleLectureComplete: (params: {
    batchId: string;
    subjectId: string;
    topicId: string;
    videoId: string;
    title: string;
  }) => void;
  onPlayLecture: (lecture: PlayLecturePayload) => void;
}

export const BatchInfinityTab: React.FC<BatchInfinityTabProps> = ({
  batch,
  khazanaProgramId,
  adventureState,
  infinitySubView,
  onChangeSubView,
  mahapackBatches,
  studyMaterialsCards,
  onOpenTestsTab,
  onOpenSubject,
  onSelectSubBatch,
  onToggleLectureComplete,
  onPlayLecture,
}) => {
  if (infinitySubView === 'khazana') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onChangeSubView('menu')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Infinity Learning</span>
        </button>
        <KhazanaExplorer
          programId={khazanaProgramId}
          batchId={batch.batch_id}
          batchName={batch.name}
          adventureState={adventureState}
          onToggleLectureComplete={onToggleLectureComplete}
          onPlayLecture={onPlayLecture}
        />
      </div>
    );
  }

  if (infinitySubView === 'complimentary') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onChangeSubView('menu')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Infinity Learning</span>
        </button>
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 space-y-3">
          <h3 className="font-['Sora'] text-base font-extrabold text-[var(--text-primary)]">
            Complimentary &amp; Included Batches
          </h3>
          {mahapackBatches.length === 0 ? (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Is batch ke saath sabhi subjects, weekly schedules aur Khazana revision lectures already unlocked hain.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {mahapackBatches.map((mb: any, idx: number) => (
                <button
                  key={`${mb._id || mb.batchId || 'mb'}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (onSelectSubBatch) {
                      onSelectSubBatch({
                        batch_id: mb._id || mb.batchId,
                        name: mb.name,
                        byName: mb.byName,
                        photo: mb.previewImage?.baseUrl
                          ? `${mb.previewImage.baseUrl}${mb.previewImage.key}`
                          : batch.photo,
                        language: mb.language,
                        exam: mb.exam?.[0] || batch.exam,
                      });
                    }
                  }}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-4 text-left hover:border-[var(--primary-color)] transition"
                >
                  <div className="min-w-0">
                    <div className="font-['Sora'] text-sm font-bold text-[var(--text-primary)] truncate">
                      {mb.name}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Tap to open complimentary batch
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-[var(--primary-color)]" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 3 Stacked Feature Rows (Khazana, Complimentary Batches, Test Pass) */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => onChangeSubView('khazana')}
          className="group flex w-full items-center gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left shadow-sm transition hover:border-[var(--primary-color)]/60"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-400">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] group-hover:text-[var(--primary-color)] transition">
              Khazana
            </h4>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-1">
              Access to multiple lectures of PW faculty in recorded form
            </p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-secondary)] group-hover:translate-x-0.5 transition" />
        </button>

        <button
          type="button"
          onClick={() => onChangeSubView('complimentary')}
          className="group flex w-full items-center gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left shadow-sm transition hover:border-[var(--primary-color)]/60"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/10 text-indigo-400">
            <Layers className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] group-hover:text-[var(--primary-color)] transition">
              Complimentary Batches
            </h4>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-1">
              {mahapackBatches.length > 0
                ? `${mahapackBatches.length} included batches unlocked`
                : 'Complimentary Batches & Revision Packs'}
            </p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-secondary)] group-hover:translate-x-0.5 transition" />
        </button>

        <button
          type="button"
          onClick={onOpenTestsTab}
          className="group flex w-full items-center gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-left shadow-sm transition hover:border-[var(--primary-color)]/60"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
            <ClipboardList className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] group-hover:text-[var(--primary-color)] transition">
              Test Pass
            </h4>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-1">
              Practice official tests, chapter quizzes &amp; timed CBT mocks
            </p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-secondary)] group-hover:translate-x-0.5 transition" />
        </button>
      </div>

      {/* Books and Study Materials Carousel */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <h3 className="font-['Sora'] text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
            Books and Study Materials
          </h3>
          <span className="text-[11px] font-extrabold text-amber-400">New</span>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
          {studyMaterialsCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                if (card.pdfUrl) {
                  openPdfViewer(card.pdfUrl, card.title);
                } else if (card.subject) {
                  onOpenSubject(card.subject);
                }
              }}
              className="group relative flex w-44 sm:w-48 shrink-0 flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] text-left shadow-sm transition hover:border-[var(--primary-color)]/60"
            >
              <div className="relative h-32 w-full overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
                {card.image ? (
                  <img
                    src={card.image}
                    alt={card.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center">
                    <BookOpen className="h-8 w-8 text-emerald-400 mb-1" />
                    <span className="text-[11px] font-bold text-slate-300 line-clamp-2">
                      {card.title}
                    </span>
                  </div>
                )}
                <span className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary-color)] text-white shadow-md">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
              <div className="p-3 space-y-0.5">
                <div className="font-['Sora'] text-xs font-extrabold text-[var(--text-primary)] line-clamp-1">
                  {card.title}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] line-clamp-1">
                  {card.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
