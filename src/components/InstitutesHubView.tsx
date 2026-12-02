import React, { useMemo, useState } from 'react';
import { BookOpen, ExternalLink, GraduationCap, Search } from 'lucide-react';

interface InstitutePortalItem {
  id: string;
  name: string;
  category: string;
  tagline: string;
  url: string;
  logoUrl: string;
  internalBooks?: boolean;
  internalNextToppers?: boolean;
}

const INSTITUTE_PORTALS: InstitutePortalItem[] = [
  {
    id: 'bee-books',
    name: 'Free Books & Modules',
    category: 'E-Books',
    tagline: '4,760+ NCERT, PW Modules, PYQs & Formula PDFs inside Study Cloud',
    url: 'https://books.studybeepro.site/',
    logoUrl: 'https://i.ibb.co/S4NNmf24/IMG-4274.png',
    internalBooks: true,
  },
  {
    id: 'next-toppers',
    name: 'Next Toppers',
    category: 'Class 9-12',
    tagline: 'Watch all Aarambh, Abhay, Nirbhay & Prarambh lectures & PDFs inside Study Cloud',
    url: 'https://nt.studybeepro.site',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
    internalNextToppers: true,
  },
  {
    id: 'rwa',
    name: 'Rojgar With Ankit',
    category: 'Govt & SSC',
    tagline: 'SSC, Police, Defence, Teaching & State Exams batches',
    url: 'https://studybeepro.site/rwax',
    logoUrl: 'https://i.ibb.co/rPSSc1D/IMG-4132.png',
  },
  {
    id: 'selection-way',
    name: 'Selection Bee',
    category: 'Competitive',
    tagline: 'Structured competitive exam preparation batches',
    url: 'https://selectionway.studybeepro.site/',
    logoUrl: 'https://i.ibb.co/F4yHhxyF/IMG-4135.png',
  },
  {
    id: 'mission-jeet',
    name: 'Mission Jeet',
    category: 'JEE / Boards',
    tagline: 'Focused JEE, Science & Board revision courses',
    url: 'https://missionjeet.studybeepro.site/',
    logoUrl: 'https://i.ibb.co/R4gdNrGJ/IMG-4136.png',
  },
  {
    id: 'yes-officer',
    name: 'Yes Officer',
    category: 'Banking',
    tagline: 'Banking, PO, Clerk & Quant-Reasoning preparation',
    url: 'https://studybeepro.site/yesoff',
    logoUrl: 'https://i.ibb.co/8gVcx0RF/IMG-5939.webp',
  },
  {
    id: 'study-fun',
    name: 'Science & Fun',
    category: 'Boards 9-12',
    tagline: 'Concept experiments, Science & Board prep batches',
    url: 'https://sf.studybeepro.site/',
    logoUrl: 'https://i.ibb.co/Hf3Q02xR/IMG-5991.jpg',
  },
  {
    id: 'futurekul',
    name: 'Futurekul',
    category: 'Govt Exams',
    tagline: 'General Studies, Science & State PCS batches',
    url: 'https://studybeepro.site/futurekul/',
    logoUrl: 'https://i.ibb.co/676BfqX6/IMG-4571.jpg',
  },
  {
    id: 'master-sahab',
    name: 'Master Sahab',
    category: 'Boards',
    tagline: 'Sanskrit, Hindi & Board Class 10 full courses',
    url: 'https://studybeepro.site/mastersahab',
    logoUrl: 'https://i.ibb.co/JRNh3xd3/IMG-4611.webp',
  },
  {
    id: 'unacademy-offline',
    name: 'Unacademy Offline',
    category: 'JEE / NEET',
    tagline: 'Classroom recorded JEE & NEET Kota lectures',
    url: 'https://studybeepro.site/of-unc',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
  },
  {
    id: 'unacademy-online',
    name: 'Unacademy Plus',
    category: 'Multi Exam',
    tagline: 'JEE, NEET, UPSC & SSC educator playlists',
    url: 'https://unc-bee.pages.dev/',
    logoUrl: 'https://i.ibb.co/yF4mhNPB/f493d534-fbf8-4b31-b741-83b343f8a9e1.jpg',
  },
  {
    id: 'vibrant',
    name: 'Vibrant Academy',
    category: 'IIT-JEE',
    tagline: 'Kota JEE Main & Advanced archive batches',
    url: 'https://studybeepro.site/vibrante',
    logoUrl: 'https://i.ibb.co/LdRFR4WG/IMG-4218.png',
  },
  {
    id: 'pw-mirror',
    name: 'PW Mirror Portal',
    category: 'PW Backup',
    tagline: 'Backup StudyBeePro Physics Wallah web mirror',
    url: 'https://physicswallah.studybeepro.in',
    logoUrl: 'https://i.ibb.co/h1YdY795/IMG-4134.png',
  },
  {
    id: 'sachin-academy',
    name: 'Sachin Academy',
    category: 'CTET / TET',
    tagline: 'CTET, UPTET, KVS & Teaching exam batches',
    url: 'https://studybeepro.site/sachinacademy',
    logoUrl: 'https://i.ibb.co/Lzkbgnhz/IMG-4138.png',
  },
];

interface InstitutesHubViewProps {
  onOpenBooks: () => void;
  onOpenNextToppers?: () => void;
}

export const InstitutesHubView: React.FC<InstitutesHubViewProps> = ({
  onOpenBooks,
  onOpenNextToppers,
}) => {
  const [query, setQuery] = useState('');
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INSTITUTE_PORTALS;
    return INSTITUTE_PORTALS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
            <GraduationCap className="h-4 w-4" />
            <span>Multi-Institute Learning Hub</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
            More Coaching Portals &amp; Study Hubs
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Access Next Toppers, RWA, Selection Bee, Unacademy, Vibrant &amp; Free Books directly from Study Cloud.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search institute or exam..."
            className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((portal) => {
          const logoFailed = brokenLogos[portal.id];
          return (
            <div
              key={portal.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/60 transition"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1">
                  {!logoFailed ? (
                    <img
                      src={portal.logoUrl}
                      alt={portal.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenLogos((prev) => ({ ...prev, [portal.id]: true }))
                      }
                      className="h-full w-full object-contain rounded-lg"
                    />
                  ) : (
                    <span className="text-sm font-extrabold text-[var(--primary-color)]">
                      {portal.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
                    {portal.category}
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] truncate">
                    {portal.name}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-snug">
                    {portal.tagline}
                  </p>
                </div>
              </div>

              {portal.internalBooks ? (
                <button
                  type="button"
                  onClick={onOpenBooks}
                  className="sc-card-cta flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm transition whitespace-nowrap"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Open Books Library</span>
                </button>
              ) : portal.internalNextToppers && onOpenNextToppers ? (
                <button
                  type="button"
                  onClick={onOpenNextToppers}
                  className="sc-card-cta flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm transition whitespace-nowrap"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Open Next Toppers</span>
                </button>
              ) : (
                <a
                  href={portal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-primary)] transition whitespace-nowrap"
                >
                  <span>Open Portal</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
