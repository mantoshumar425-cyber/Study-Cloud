import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Copyright,
  ExternalLink,
  FileCheck2,
  Scale,
  ShieldCheck,
} from 'lucide-react';

export type LegalDocKey = 'privacy-policy' | 'disclaimer' | 'terms-conditions' | 'copyright';

interface LegalPoliciesViewProps {
  initialDoc?: LegalDocKey;
  onSelectDoc?: (doc: LegalDocKey) => void;
  onBack?: () => void;
}

const DOC_TABS: Array<{
  id: LegalDocKey;
  label: string;
  filePath: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'privacy-policy',
    label: 'Privacy Policy',
    filePath: '/privacy-policy.html',
    icon: ShieldCheck,
  },
  {
    id: 'disclaimer',
    label: 'Disclaimer & DMCA',
    filePath: '/disclaimer.html',
    icon: Scale,
  },
  {
    id: 'terms-conditions',
    label: 'Terms & Conditions',
    filePath: '/terms-and-conditions.html',
    icon: FileCheck2,
  },
  {
    id: 'copyright',
    label: 'Copyright © 2026',
    filePath: '/copyright.html',
    icon: Copyright,
  },
];

export const LegalPoliciesView: React.FC<LegalPoliciesViewProps> = ({
  initialDoc = 'privacy-policy',
  onSelectDoc,
  onBack,
}) => {
  const [activeDoc, setActiveDoc] = useState<LegalDocKey>(initialDoc);

  useEffect(() => {
    setActiveDoc(initialDoc);
  }, [initialDoc]);

  const currentTabMeta = DOC_TABS.find((t) => t.id === activeDoc) || DOC_TABS[0];

  const handleSelect = (doc: LegalDocKey) => {
    setActiveDoc(doc);
    onSelectDoc?.(doc);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
              aria-label="Back to batches"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="font-['Sora'] text-lg sm:text-xl font-extrabold text-[var(--text-primary)] truncate">
              Study Cloud Legal &amp; Policies
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Effective 2026 · Copyright &copy; 2026 Study Cloud. All rights reserved.
            </p>
          </div>
        </div>

        <a
          href={currentTabMeta.filePath}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition whitespace-nowrap shrink-0"
        >
          <span>Open Standalone File</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Policy Document Selector */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {DOC_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeDoc === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelect(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition whitespace-nowrap ${
                active
                  ? 'bg-[var(--primary-color)] text-white shadow-sm'
                  : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Document Content */}
      <article className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 sm:p-8 shadow-sm space-y-6">
        {activeDoc === 'privacy-policy' && (
          <>
            <header className="space-y-1.5 border-b border-[var(--card-border)] pb-4">
              <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                Privacy Policy
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Effective Date: January 1, 2026 · Last Updated: December 12, 2026
              </p>
            </header>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Welcome to <strong className="text-[var(--text-primary)]">Study Cloud</strong>. Your privacy and study focus are central to our platform. This Privacy Policy explains how account credentials, study activity, and offline downloads are handled across Study Cloud.
            </p>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                01. Account &amp; Authentication Information
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                When you sign in via Mobile OTP, Email, or Google Sign-In, we process your mobile number, email address, display name, and authentication tokens strictly to verify your student session and sync your personal profile.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                02. Local Offline Vault &amp; Browser Preferences
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Downloaded lectures and PDFs saved through Download Junction or NT Offline Vault are stored locally inside your browser&apos;s <code className="font-mono text-xs">IndexedDB</code> storage and device downloads. Study preferences, watch history, XP streaks, and theme choices stay in local storage unless synced to your signed-in account.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                03. Zero Data Selling Promise
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Study Cloud never sells, rents, or distributes student mobile numbers, OTP verification codes, or personal study histories to advertisers or third-party data brokers.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                04. AI Tutor Prompts &amp; Third-Party Links
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Questions submitted to Study Cloud AI tools are processed solely to return educational explanations, quizzes, and study plans. External coaching websites or media streams follow their own privacy policies. For privacy or data removal inquiries, email{' '}
                <a
                  href="mailto:mantoshumar425@gmail.com"
                  className="font-semibold text-[var(--primary-color)] hover:underline"
                >
                  mantoshumar425@gmail.com
                </a>.
              </p>
            </section>
          </>
        )}

        {activeDoc === 'disclaimer' && (
          <>
            <header className="space-y-1.5 border-b border-[var(--card-border)] pb-4">
              <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                Disclaimer &amp; DMCA Notice
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Effective Date: January 1, 2026 · Last Updated: December 12, 2026
              </p>
            </header>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              All resources, viewers, and academic tools available inside <strong className="text-[var(--text-primary)]">Study Cloud</strong> are provided strictly for personal educational study and revision.
            </p>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                01. Independent Platform — No Official Affiliation
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Study Cloud is an independent student learning interface. All third-party institute names, trademarks, batch titles, and educator names referenced across linked catalogs belong exclusively to their respective owners and institutions. Listing or linking does not imply endorsement or partnership.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                02. External Media &amp; Dynamic Routing
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Study Cloud does not claim ownership over third-party video streams, PDFs, or externally hosted courses and does not permanently host copyrighted coaching video files on its servers.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                03. AI Explanations Accuracy
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                AI-generated doubt answers, flashcards, and practice quizzes are study aids only. Always verify important board or competitive exam details against official NCERT textbooks and exam authorities.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                04. DMCA &amp; Copyright Removal Contact
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                We honor valid intellectual property requests. Rights holders seeking removal or modification of any linked reference may write directly to{' '}
                <a
                  href="mailto:mantoshumar425@gmail.com"
                  className="font-semibold text-[var(--primary-color)] hover:underline"
                >
                  mantoshumar425@gmail.com
                </a>.
              </p>
            </section>
          </>
        )}

        {activeDoc === 'terms-conditions' && (
          <>
            <header className="space-y-1.5 border-b border-[var(--card-border)] pb-4">
              <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                Terms &amp; Conditions
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Effective Date: January 1, 2026 · Last Updated: December 12, 2026
              </p>
            </header>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              By using <strong className="text-[var(--text-primary)]">Study Cloud</strong>, you agree to comply with these Terms &amp; Conditions, our Privacy Policy, and Disclaimer.
            </p>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                01. Permitted Personal Educational Use
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Access is granted exclusively for personal, non-commercial study, lecture playback, PDF revision, and mock testing. Commercial resale, public re-broadcasting, or unauthorized redistribution of streams or notes is strictly prohibited.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                02. Account &amp; OTP Responsibility
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Keep your login details and mobile OTP codes private. You are responsible for activities performed under your verified account, and sessions engaged in automated scraping or abuse may be restricted.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                03. Community Conduct &amp; Service Availability
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Respect fellow learners across Community chats and Doubt forums. Features and external streams are provided &ldquo;as-is&rdquo; and may be updated or paused at any time for maintenance.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                04. Governing Law &amp; Support
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                These Terms &amp; Conditions are governed under the laws of India. Support inquiries can be emailed to{' '}
                <a
                  href="mailto:mantoshumar425@gmail.com"
                  className="font-semibold text-[var(--primary-color)] hover:underline"
                >
                  mantoshumar425@gmail.com
                </a>.
              </p>
            </section>
          </>
        )}

        {activeDoc === 'copyright' && (
          <>
            <header className="space-y-1.5 border-b border-[var(--card-border)] pb-4">
              <h2 className="font-['Sora'] text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                Copyright &copy; 2026 Study Cloud
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                All Rights Reserved · Updated December 2026
              </p>
            </header>

            <p className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
              Copyright &copy; 2026 Study Cloud. All rights reserved.
            </p>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                01. Protected Platform Assets
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                All original web application code, interface architecture, custom themes, Download Junction logic, Offline Vault integration, XP progression mechanics, and Study Cloud brand assets are protected under Copyright &copy; 2026 Study Cloud.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                02. Third-Party Libraries &amp; Trademarks
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Open-source modules (including PDF.js, Lucide Icons, and media libraries) remain governed by their respective licenses. External coaching brand names and faculty references remain trademarks of their rightful owners.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-['Sora'] text-base font-bold text-[var(--text-primary)]">
                03. Permissions &amp; Licensing Contact
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                For copyright permissions or licensing inquiries, reach out to{' '}
                <a
                  href="mailto:mantoshumar425@gmail.com"
                  className="font-semibold text-[var(--primary-color)] hover:underline"
                >
                  mantoshumar425@gmail.com
                </a>.
              </p>
            </section>
          </>
        )}

        <footer className="border-t border-[var(--card-border)] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>Copyright &copy; 2026 Study Cloud. All rights reserved.</span>
          <div className="flex flex-wrap items-center gap-3">
            {DOC_TABS.map((t) => (
              <a
                key={`link-${t.id}`}
                href={t.filePath}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--primary-color)] hover:underline"
              >
                {t.filePath}
              </a>
            ))}
          </div>
        </footer>
      </article>
    </div>
  );
};
