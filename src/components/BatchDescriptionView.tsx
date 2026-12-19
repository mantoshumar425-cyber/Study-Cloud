import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  GraduationCap,
  Loader2,
  Play,
  Share2,
  Star,
} from 'lucide-react';
import { BatchFaqItem, BatchItem, BatchSubject } from '../types';
import { fetchBatchDetails } from '../services/batchService';

interface BatchDescriptionViewProps {
  batch: BatchItem | null;
  isStarred: boolean;
  isEnrolled: boolean;
  onBack: () => void;
  onOpenClasses: (batch: BatchItem) => void;
  onToggleStar: (batchId: string) => void;
  onEnroll: (batchId: string) => void;
}

const DEFAULT_FAQS: BatchFaqItem[] = [
  {
    title: 'How can I watch recorded lectures smoothly?',
    description:
      'Open All Classes inside the batch, pick any subject and chapter, and tap a lecture to start adaptive HLS playback with brightness control.',
  },
  {
    title: 'Where do I find DPPs and weekly schedules?',
    description:
      'Use View Weekly Schedule from Study Zone to check planned sessions, or open any chapter inside the batch to access class notes and DPPs.',
  },
  {
    title: 'Can I switch between multiple batches?',
    description:
      'Yes. Tap your batch name at the top of Study Zone anytime to switch or star your favorite batches.',
  },
];

function stripHtml(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export const BatchDescriptionView: React.FC<BatchDescriptionViewProps> = ({
  batch,
  isStarred,
  isEnrolled,
  onBack,
  onOpenClasses,
  onToggleStar,
  onEnroll,
}) => {
  const [subjects, setSubjects] = useState<BatchSubject[]>([]);
  const [faqs, setFaqs] = useState<BatchFaqItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!batch?.batch_id) return;
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const res = await fetchBatchDetails(batch.batch_id);
        if (cancelled) return;
        setSubjects(Array.isArray(res?.subjects) ? res.subjects : []);
        setFaqs(Array.isArray(res?.faqs) ? res.faqs : []);
      } catch {
        if (!cancelled) {
          setSubjects([]);
          setFaqs([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batch?.batch_id]);

  if (!batch) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 text-center space-y-3">
        <p className="text-sm text-[var(--text-secondary)]">No batch selected yet.</p>
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
        >
          Back to Study Zone
        </button>
      </div>
    );
  }

  const displayFaqs = faqs.length > 0 ? faqs : DEFAULT_FAQS;
  const totalLectures = subjects.reduce((sum, s) => sum + (Number(s.lectureCount) || 0), 0);

  const handleShare = async () => {
    const url = `${window.location.origin}/?batch_id=${encodeURIComponent(batch.batch_id)}`;
    const text = `Check out ${batch.name} on Study Cloud: ${url}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: batch.name, text, url });
        return;
      } catch {
        // cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareMsg('Batch link copied!');
      setTimeout(() => setShareMsg(null), 2200);
    } catch {
      setShareMsg('Could not copy link.');
    }
  };

  return (
    <div className="min-h-[82vh] bg-[var(--bg-primary)] pb-24">
      {/* Header */}
      <header className="sticky top-14 sm:top-16 z-20 flex items-center justify-between border-b border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--bg-secondary)] transition"
          >
            <ArrowLeft className="h-5 w-5 text-[var(--text-primary)]" />
          </button>
          <h1 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
            Description
          </h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleStar(batch.batch_id)}
            aria-label={isStarred ? 'Unstar batch' : 'Star batch'}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--bg-secondary)] transition"
          >
            <Star
              className={`h-5 w-5 ${
                isStarred ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-secondary)]'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share batch"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--bg-secondary)] transition"
          >
            <Share2 className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 sm:px-6 pt-5 space-y-6">
        {shareMsg && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {shareMsg}
          </div>
        )}

        {/* Batch Overview Card */}
        <section className="overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)]">
          {batch.photo && (
            <div className="aspect-[16/7] w-full bg-[var(--bg-secondary)] overflow-hidden">
              <img
                src={batch.photo}
                alt={batch.name}
                className="h-full w-full object-cover"
              />
            </div>
          )}
          <div className="p-5 space-y-2.5">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
              {batch.name}
            </h2>
            {batch.byName && (
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">{batch.byName}</p>
            )}
            <div className="flex flex-wrap gap-2 pt-1 text-xs text-[var(--text-secondary)]">
              {batch.exam && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-secondary)] px-2.5 py-1 font-semibold">
                  <GraduationCap className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                  {batch.exam}
                </span>
              )}
              {batch.class && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-secondary)] px-2.5 py-1 font-semibold">
                  <BookOpen className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                  Class {batch.class}
                </span>
              )}
              {batch.language && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-secondary)] px-2.5 py-1 font-semibold">
                  <Globe className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                  {batch.language}
                </span>
              )}
              {batch.start_date && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-secondary)] px-2.5 py-1 font-semibold">
                  <Calendar className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                  {batch.start_date}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* This Batch Includes */}
        <section className="space-y-3">
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
            This Batch Includes
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Subjects', value: loading ? '…' : `${subjects.length || '—'}` },
              {
                label: 'Lectures',
                value: loading ? '…' : totalLectures > 0 ? `${totalLectures}+` : 'All Topics',
              },
              { label: 'Streaming', value: 'Adaptive HLS' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5"
              >
                <div className="text-[11px] font-semibold text-[var(--text-tertiary)]">
                  {stat.label}
                </div>
                <div className="mt-1 font-display text-base font-bold text-[var(--text-primary)]">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Subjects List */}
        <section className="space-y-3">
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
            Subjects Covered
          </h3>
          {loading ? (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--primary-color)]" />
              <span>Loading batch subjects...</span>
            </div>
          ) : subjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-4 text-xs text-[var(--text-secondary)]">
              Tap Open Classes below to browse subjects and lectures in this batch.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {subjects.map((subj) => {
                const initials = (subj.subject || 'S').slice(0, 2).toUpperCase();
                return (
                  <button
                    key={subj._id}
                    type="button"
                    onClick={() => onOpenClasses(batch)}
                    className="flex items-center gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 text-left hover:border-[var(--primary-color)]/50 transition"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {subj.subject}
                      </div>
                      <div className="text-[11px] text-[var(--text-tertiary)]">
                        {subj.lectureCount ? `${subj.lectureCount} lectures` : 'View chapters & notes'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* FAQs */}
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">FAQs</h3>
          <div className="divide-y divide-[var(--card-border)]">
            {displayFaqs.map((faq, idx) => {
              const expanded = openFaq === idx;
              return (
                <div key={faq._id || faq.title} className="py-3 first:pt-1 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(expanded ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-[var(--text-primary)]"
                  >
                    <span>{stripHtml(faq.title)}</span>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                    )}
                  </button>
                  {expanded && (
                    <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                      {stripHtml(faq.description)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-20 border-t border-[var(--card-border)] bg-[var(--card-bg)]/95 backdrop-blur-md px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          {!isEnrolled && (
            <button
              type="button"
              onClick={() => onEnroll(batch.batch_id)}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--primary-color)] text-sm font-bold text-[var(--primary-color)] hover:bg-[var(--primary-color)]/10 transition"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Enroll Free</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenClasses(batch)}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary-color)] text-sm font-bold text-white shadow-sm hover:opacity-92 transition"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Open All Classes</span>
          </button>
        </div>
      </div>
    </div>
  );
};
