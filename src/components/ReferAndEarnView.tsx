import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Gift,
  MessageCircle,
  Send,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface ReferAndEarnViewProps {
  onBack: () => void;
  batchName?: string;
}

const FAQS = [
  {
    q: 'How do I invite my classmates?',
    a: 'Copy your invite link below or tap Share Now to send it via WhatsApp, Telegram, or any messaging app directly from your device.',
  },
  {
    q: 'Do my friends need to pay anything?',
    a: 'No. Study Cloud gives free access to lectures, notes, DPPs, and weekly schedules for students who join via your invite link.',
  },
  {
    q: 'How does study XP work when learning together?',
    a: 'Completing lectures, quizzes, and maintaining daily study streaks builds your XP and updates your rank on the Study Cloud Leaderboard.',
  },
];

export const ReferAndEarnView: React.FC<ReferAndEarnViewProps> = ({ onBack, batchName }) => {
  const { user, profile } = useAuth();
  const [copied, setCopied] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const shareUrl = useMemo(() => {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    const refTag = user?.uid ? `?ref=${user.uid.slice(0, 8)}` : '';
    return `${base}/${refTag}`;
  }, [user?.uid]);

  const shareText = useMemo(() => {
    const sender = profile?.displayName || user?.displayName || 'Your friend';
    const batchLine = batchName ? ` Currently studying in ${batchName}.` : '';
    return `${sender} invited you to Study Cloud for free live & recorded lectures, DPPs, and notes.${batchLine} Join here: ${shareUrl}`;
  }, [batchName, profile?.displayName, shareUrl, user?.displayName]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setStatusMsg('Invite link copied!');
      setTimeout(() => {
        setCopied(false);
        setStatusMsg(null);
      }, 2200);
    } catch {
      setStatusMsg('Copy failed — long press the link to copy manually.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Join Study Cloud',
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    await handleCopy();
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;

  return (
    <div className="min-h-[82vh] bg-[var(--bg-primary)] pb-12">
      {/* Top Bar */}
      <header className="sticky top-14 sm:top-16 z-20 flex items-center gap-3 border-b border-white/10 bg-[#1c4ed8] px-4 py-3 text-white">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Study Zone"
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15 transition"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-base sm:text-lg font-bold">Refer &amp; Share</h1>
      </header>

      {/* Blue Gradient Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#4f46e5] px-5 pt-7 pb-10 text-white">
        <div className="mx-auto max-w-2xl text-center space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm shadow-lg">
            <Gift className="h-8 w-8 text-amber-300" />
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Invite Friends &amp; Study Together
          </h2>
          <p className="mx-auto max-w-md text-sm text-blue-100 leading-relaxed">
            Share Study Cloud with your classmates so everyone gets free lectures, notes, weekly schedules, and leaderboard challenges in one place.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-2xl px-4 -mt-5 space-y-5">
        {/* Share Link Card */}
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-md space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--primary-color)]">
              Your Invite Link
            </span>
            {statusMsg && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {statusMsg}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-2 pl-3">
            <span className="min-w-0 flex-1 truncate font-mono text-xs sm:text-sm text-[var(--text-primary)]">
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--primary-color)] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 transition"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleNativeShare}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-color)]/50 transition"
            >
              <Share2 className="h-4 w-4 text-[var(--primary-color)]" />
              <span>Share</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-3 text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500/50 transition"
            >
              <MessageCircle className="h-4 w-4 text-emerald-500" />
              <span>WhatsApp</span>
            </a>
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-3 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500/50 transition"
            >
              <Send className="h-4 w-4 text-sky-500" />
              <span>Telegram</span>
            </a>
          </div>
        </div>

        {/* How it works */}
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
            How it works
          </h3>
          <div className="space-y-3.5">
            {[
              {
                step: '1',
                icon: Share2,
                title: 'Share your invite link',
                desc: 'Send your Study Cloud link to friends preparing for the same exam.',
              },
              {
                step: '2',
                icon: Users,
                title: 'Friends join your batch',
                desc: 'They open Study Cloud directly in their browser and enroll in batches.',
              },
              {
                step: '3',
                icon: Sparkles,
                title: 'Compete on the Leaderboard',
                desc: 'Complete lectures, maintain streaks, and climb XP rankings together.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/12 text-blue-600 dark:text-blue-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[var(--text-primary)]">{item.title}</div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* FAQs */}
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
            Frequently Asked Questions
          </h3>
          <div className="divide-y divide-[var(--card-border)]">
            {FAQS.map((faq, idx) => {
              const expanded = openFaq === idx;
              return (
                <div key={faq.q} className="py-3 first:pt-1 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(expanded ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-[var(--text-primary)]"
                  >
                    <span>{faq.q}</span>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                    )}
                  </button>
                  {expanded && (
                    <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                      {faq.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Sticky-like CTA row */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="h-11 rounded-xl border border-[#2563eb] text-sm font-bold text-[#2563eb] hover:bg-blue-500/8 transition"
          >
            {copied ? 'Link Copied!' : 'Copy Invite Link'}
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="h-11 rounded-xl bg-[#2563eb] text-sm font-bold text-white shadow-sm hover:bg-[#1d4ed8] transition"
          >
            Invite Friends
          </button>
        </div>
      </div>
    </div>
  );
};
