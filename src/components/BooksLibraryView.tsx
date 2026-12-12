import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { StudyBookItem } from '../types';
import { instituteFetch } from '../services/instituteLockService';

const BOOK_CATEGORIES = [
  { id: 'all', label: 'All Books', match: '' },
  { id: 'class10', label: 'Class 10', match: '10' },
  { id: 'class12', label: 'Class 12', match: '12' },
  { id: 'jee_neet', label: 'JEE & NEET', match: 'jee|neet|physics|chem|bio|math|hc verma|irodov|ms chouhan' },
  { id: 'pyq', label: 'PYQ & Notes', match: 'pyq|notes|module|formula|question|bank|mock|sample' },
] as const;

export const BooksLibraryView: React.FC = () => {
  const [books, setBooks] = useState<StudyBookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState(40);

  const loadBooks = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await instituteFetch('/api/platform/books');
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Could not load study books.');
      }
      setBooks(Array.isArray(data.books) ? data.books : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load books catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBooks();
  }, []);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const catCfg = BOOK_CATEGORIES.find((c) => c.id === category);
    const catRegex = catCfg?.match ? new RegExp(catCfg.match, 'i') : null;

    return books.filter((b) => {
      if (catRegex && !catRegex.test(b.bookName)) return false;
      if (q && !b.bookName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [books, search, category]);

  const displayed = filteredBooks.slice(0, visibleCount);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Header Band */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--primary-color)]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Study Cloud Digital Library</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
            Free Books, Modules &amp; PYQ Vault
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            <span className="font-mono font-bold text-[var(--primary-color)] tabular-nums">
              {books.length.toLocaleString()}
            </span>{' '}
            free NCERT, reference books, formula sheets &amp; question banks ready to access.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleCount(40);
            }}
            placeholder="Search books, PYQs, NCERT, chemistry..."
            className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-xs sm:text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-[var(--primary-color)] focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {BOOK_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                setVisibleCount(40);
              }}
              className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition whitespace-nowrap ${
                active
                  ? 'bg-[var(--primary-color)] text-white shadow-sm'
                  : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--primary-color)]/50'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
        <span className="ml-auto shrink-0 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
          Showing {displayed.length} of {filteredBooks.length.toLocaleString()}
        </span>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-16 gap-3 text-xs sm:text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--primary-color)]" />
          <span>Syncing Free Books Library...</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
          <p className="text-xs sm:text-sm font-semibold text-red-500">{error}</p>
          <button
            type="button"
            onClick={() => void loadBooks()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : displayed.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-10 text-center space-y-2">
          <BookOpen className="h-9 w-9 mx-auto text-[var(--text-tertiary)]" />
          <p className="text-sm font-bold text-[var(--text-primary)]">No matching books found</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Try searching a different book name, class, or subject keyword.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {displayed.map((book) => (
              <div
                key={book.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/60 transition"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <span className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--text-secondary)] tabular-nums shrink-0">
                      {book.size}
                    </span>
                  </div>
                  <h3
                    title={book.bookName}
                    className="text-sm font-extrabold text-[var(--text-primary)] line-clamp-2 leading-snug"
                  >
                    {book.bookName}
                  </h3>
                </div>

                <a
                  href={book.botLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sc-card-cta flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm transition whitespace-nowrap"
                >
                  <span>Get Free Book</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>

          {displayed.length < filteredBooks.length && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 40)}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 py-2.5 text-xs sm:text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[var(--primary-color)]" />
                <span>
                  Load More Books ({(filteredBooks.length - displayed.length).toLocaleString()} more)
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
