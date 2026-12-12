import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Flag,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { BatchDppQuizItem } from '../../types';
import { startPwQuiz } from '../../services/batchService';
import { recordStudyActivity } from '../../services/adventureService';

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic?: string;
}

interface ActiveQuizPack {
  id: string;
  title: string;
  durationMinutes: number;
  questions: QuizQuestion[];
}

interface ChapterDppQuizPanelProps {
  batchName: string;
  examName?: string;
  subjectName: string;
  topicName: string;
  quizzes: BatchDppQuizItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onActivityUpdate?: () => void;
}

export const ChapterDppQuizPanel: React.FC<ChapterDppQuizPanelProps> = ({
  batchName,
  examName,
  subjectName,
  topicName,
  quizzes,
  loading,
  error,
  onRetry,
  onActivityUpdate,
}) => {
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [activePack, setActivePack] = useState<ActiveQuizPack | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [marked, setMarked] = useState<Record<number, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setActivePack(null);
    setLaunchError(null);
    setSubmitted(false);
  }, [batchName, subjectName, topicName]);

  useEffect(() => {
    if (!activePack || submitted) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activePack, submitted]);

  const startPack = (pack: ActiveQuizPack) => {
    setActivePack(pack);
    setCurrentIdx(0);
    setAnswers({});
    setMarked({});
    setSecondsLeft(Math.max(60, pack.durationMinutes * 60));
    setSubmitted(false);
  };

  const handleSubmit = () => {
    if (!activePack || submitted) return;
    setSubmitted(true);
    recordStudyActivity();
    onActivityUpdate?.();

    let correct = 0;
    let incorrect = 0;
    activePack.questions.forEach((q, idx) => {
      const chosen = answers[idx];
      if (chosen === undefined) return;
      if (chosen === q.correctIndex) correct++;
      else incorrect++;
    });
    const score = correct * 4 - incorrect;
    const maxScore = activePack.questions.length * 4;
    const attempted = correct + incorrect;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;

    try {
      const raw = localStorage.getItem('studycloud_test_attempts_v1');
      const prev = raw ? JSON.parse(raw) : [];
      const next = [
        { title: `${batchName} · ${activePack.title}`, score, maxScore, accuracy, date: Date.now() },
        ...(Array.isArray(prev) ? prev.slice(0, 9) : []),
      ];
      localStorage.setItem('studycloud_test_attempts_v1', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (activePack && !submitted && secondsLeft === 0) {
      handleSubmit();
    }
  }, [activePack, submitted, secondsLeft]);

  const summary = useMemo(() => {
    if (!activePack) return null;
    let correct = 0;
    let incorrect = 0;
    let skipped = 0;
    activePack.questions.forEach((q, idx) => {
      const chosen = answers[idx];
      if (chosen === undefined) skipped++;
      else if (chosen === q.correctIndex) correct++;
      else incorrect++;
    });
    const score = correct * 4 - incorrect;
    const maxScore = activePack.questions.length * 4;
    const attempted = correct + incorrect;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    return { correct, incorrect, skipped, score, maxScore, accuracy };
  }, [activePack, answers]);

  const launchQuiz = async (quiz: BatchDppQuizItem) => {
    if (launchingId) return;
    const targetId = quiz.exerciseId || quiz._id;
    setLaunchingId(targetId);
    setLaunchError(null);
    try {
      const res = await startPwQuiz({
        exerciseId: targetId,
        batchName: examName || batchName,
        subjectName,
        topicName,
        title: quiz.title,
        count: Math.min(12, Math.max(6, quiz.totalQuestions || 10)),
      });
      startPack({
        id: `dpp-quiz-${targetId}-${Date.now()}`,
        title: quiz.title,
        durationMinutes: Math.max(10, quiz.maxDuration || res.questions.length * 2),
        questions: res.questions,
      });
    } catch (err: any) {
      setLaunchError(err?.message || 'Unable to start DPP Quiz right now.');
    } finally {
      setLaunchingId(null);
    }
  };

  const launchInstantChapterQuiz = async () => {
    if (launchingId) return;
    setLaunchingId('instant-chapter-dpp');
    setLaunchError(null);
    try {
      const quizTitle = `${topicName} — Daily DPP Quiz`;
      const res = await startPwQuiz({
        batchName: examName || batchName,
        subjectName,
        topicName,
        title: quizTitle,
        count: 10,
      });
      startPack({
        id: `dpp-instant-${Date.now()}`,
        title: quizTitle,
        durationMinutes: 20,
        questions: res.questions,
      });
    } catch (err: any) {
      setLaunchError(err?.message || 'Unable to start DPP Quiz right now.');
    } finally {
      setLaunchingId(null);
    }
  };

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (activePack && submitted && summary) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--primary-color)]">
              {subjectName} · {topicName} · +4 / -1 Marking
            </div>
            <h4 className="font-['Sora'] text-base font-extrabold text-[var(--text-primary)] truncate mt-0.5">
              {activePack.title} — Result Analysis
            </h4>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => startPack(activePack)}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retake</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePack(null)}
              className="rounded-xl bg-[var(--primary-color)] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 transition"
            >
              Back to DPP Quizzes
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Score', value: `${summary.score} / ${summary.maxScore}`, cls: 'text-[var(--primary-color)]' },
            { label: 'Accuracy', value: `${summary.accuracy}%`, cls: 'text-emerald-500' },
            { label: 'Correct', value: `${summary.correct}`, cls: 'text-emerald-500' },
            { label: 'Wrong / Skipped', value: `${summary.incorrect} / ${summary.skipped}`, cls: 'text-amber-500' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5"
            >
              <div className="text-[11px] text-[var(--text-secondary)]">{stat.label}</div>
              <div className={`mt-0.5 font-mono tabular-nums text-lg font-extrabold ${stat.cls}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3">
          {activePack.questions.map((q, idx) => {
            const chosen = answers[idx];
            const isCorrect = chosen === q.correctIndex;
            const isSkipped = chosen === undefined;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-[var(--text-secondary)]">Q{idx + 1}</span>
                  <span
                    className={`flex items-center gap-1 font-bold ${
                      isSkipped
                        ? 'text-slate-500'
                        : isCorrect
                        ? 'text-emerald-500'
                        : 'text-red-500'
                    }`}
                  >
                    {isSkipped ? (
                      'Skipped (0)'
                    ) : isCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Correct (+4)</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Incorrect (-1)</span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
                  {q.question}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => {
                    const isAnswerKey = oIdx === q.correctIndex;
                    const isUserPick = chosen === oIdx;
                    return (
                      <div
                        key={oIdx}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          isAnswerKey
                            ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 font-semibold'
                            : isUserPick
                            ? 'border-red-500/60 bg-red-500/10 text-red-600 dark:text-red-300'
                            : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span className="font-mono font-bold mr-1.5">
                          {String.fromCharCode(65 + oIdx)}.
                        </span>
                        {opt}
                      </div>
                    );
                  })}
                </div>
                <div className="rounded-xl bg-[var(--bg-secondary)] p-3 text-xs text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Solution: </strong>
                  {q.explanation}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activePack && !submitted) {
    const q = activePack.questions[currentIdx];
    const selectedOpt = answers[currentIdx];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3">
          <div className="min-w-0">
            <div className="text-xs text-[var(--text-secondary)]">
              {subjectName} · {topicName} · +4 / -1 Marking
            </div>
            <h4 className="font-['Sora'] text-sm sm:text-base font-extrabold text-[var(--text-primary)] truncate">
              {activePack.title}
            </h4>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 font-mono tabular-nums text-xs sm:text-sm font-extrabold text-amber-500">
              <Clock className="h-4 w-4" />
              <span>{formatClock(secondsLeft)}</span>
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs sm:text-sm font-bold text-white hover:bg-emerald-500 transition"
            >
              Submit Quiz
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--card-border)] pb-2 text-xs">
              <span className="font-mono font-bold text-[var(--primary-color)]">
                Question {currentIdx + 1} of {activePack.questions.length}
              </span>
              {q.topic && <span className="text-[var(--text-secondary)]">{q.topic}</span>}
            </div>
            <p className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
              {q.question}
            </p>
            <div className="space-y-2">
              {q.options.map((opt, idx) => {
                const active = selectedOpt === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [currentIdx]: idx }))}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left text-xs sm:text-sm transition ${
                      active
                        ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/15 text-[var(--text-primary)] font-semibold'
                        : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)]/50'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                        active
                          ? 'bg-[var(--primary-color)] text-white'
                          : 'bg-[var(--card-bg)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="flex-1">{opt}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--card-border)] pt-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => {
                      const next = { ...prev };
                      delete next[currentIdx];
                      return next;
                    })
                  }
                  className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setMarked((prev) => ({ ...prev, [currentIdx]: !prev[currentIdx] }))}
                  className={`flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    marked[currentIdx]
                      ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                      : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>{marked[currentIdx] ? 'Marked' : 'Review'}</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={currentIdx === activePack.questions.length - 1}
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(activePack.questions.length - 1, i + 1))
                  }
                  className="flex items-center gap-1 rounded-xl bg-[var(--primary-color)] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h5 className="font-['Sora'] text-sm font-extrabold text-[var(--text-primary)]">
                Question Palette
              </h5>
              <button
                type="button"
                onClick={() => setActivePack(null)}
                className="text-xs font-bold text-[var(--text-secondary)] hover:text-red-400"
              >
                Exit Quiz
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {activePack.questions.map((_, idx) => {
                const isAns = answers[idx] !== undefined;
                const isMarked = Boolean(marked[idx]);
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-8 rounded-lg font-mono text-xs font-bold transition border ${
                      isCurrent
                        ? 'ring-2 ring-[var(--primary-color)] border-[var(--primary-color)]'
                        : 'border-[var(--card-border)]'
                    } ${
                      isMarked
                        ? 'bg-amber-500/20 text-amber-500'
                        : isAns
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-10 gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--primary-color)]" />
        <span>Loading chapter DPP Quizzes...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center">
        <AlertCircle className="h-7 w-7 text-red-400" />
        <p className="text-xs sm:text-sm text-red-400 max-w-md">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {launchError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-500">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{launchError}</span>
        </div>
      )}

      {quizzes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center space-y-3">
          <ClipboardCheck className="h-8 w-8 mx-auto text-[var(--primary-color)] opacity-80" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[var(--text-primary)]">
              No pre-uploaded DPP Quiz found in this chapter
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Start an instant 10-question CBT practice quiz aligned to {topicName}.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(launchingId)}
            onClick={() => void launchInstantChapterQuiz()}
            className="sc-play-btn mx-auto px-4 py-2 text-xs"
          >
            <span className="sc-play-btn-badge h-5 w-5">
              {launchingId === 'instant-chapter-dpp' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3 fill-current ml-0.5" />
              )}
            </span>
            <span>
              {launchingId === 'instant-chapter-dpp'
                ? 'Preparing Quiz...'
                : 'Start Chapter DPP Quiz'}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {quizzes.map((quiz, idx) => {
            const qId = quiz.exerciseId || quiz._id || String(idx);
            const isBusy = launchingId === qId;
            return (
              <div
                key={`${qId}-${idx}`}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 hover:border-[var(--primary-color)]/60 transition shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    <span className="rounded bg-[var(--primary-color)]/15 px-2 py-0.5 font-bold text-[var(--primary-color)]">
                      {quiz.isDha ? 'DPP QUIZ' : 'EXERCISE'}
                    </span>
                    <span className="font-mono tabular-nums">{quiz.totalQuestions || 10} Qs</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{quiz.totalMarks || 40} Marks</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{quiz.maxDuration || 15}m</span>
                  </div>
                  <h4 className="font-['Sora'] text-sm font-extrabold text-[var(--text-primary)] line-clamp-2">
                    {quiz.title}
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {subjectName} · {topicName}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--card-border)] pt-2.5">
                  <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-amber-500" />
                    +4 / -1 CBT Mode
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(launchingId)}
                    onClick={() => void launchQuiz(quiz)}
                    className="sc-play-btn px-3.5 py-1.5 text-xs"
                  >
                    <span className="sc-play-btn-badge h-5 w-5">
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3 fill-current ml-0.5" />
                      )}
                    </span>
                    <span>{isBusy ? 'Starting...' : 'Attempt Quiz'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
