import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Square,
  ImagePlus,
  X,
  Trash2,
  Copy,
  Check,
  Loader2,
  BookOpen,
  Calculator,
  HelpCircle,
  ListChecks,
  FileText,
  AlertCircle,
  Sparkles,
  Brain,
  Zap,
  Globe,
  Mic,
  Volume2,
  VolumeX,
  Layers,
  CalendarClock,
  Target,
  Plus,
  History,
  Download,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  AiChatImage,
  AiChatMessage,
  AiFlashcardItem,
  AiInteractiveMcq,
  AiSavedThread,
  AiStudyContext,
  AiStudyLanguage,
  AiStudyMode,
  AiThinkingDepth,
} from '../types';
import {
  clearStoredAiHistory,
  deleteSavedAiThread,
  exportAiConversationMarkdown,
  fileToOptimizedAiImage,
  generateInteractivePractice,
  getSavedAiThreads,
  getStoredAiDepth,
  getStoredAiHistory,
  getStoredAiLanguage,
  saveStoredAiHistory,
  saveThreadToArchive,
  setStoredAiDepth,
  setStoredAiLanguage,
  streamStudyAi,
  synthesizeAiSpeech,
  transcribeVoiceDoubt,
} from '../services/aiService';
import { STUDY_CLOUD_LOGO } from './Sidebar';

interface StudyAiPanelProps {
  variant?: 'page' | 'drawer';
  context?: AiStudyContext;
  scopeKey?: string;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onClose?: () => void;
}

const MODE_OPTIONS: Array<{
  id: AiStudyMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'doubt', label: 'Doubt Solver', icon: HelpCircle },
  { id: 'formula', label: 'Formula Sheet', icon: Calculator },
  { id: 'quiz', label: 'Interactive Quiz', icon: ListChecks },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'summary', label: 'Quick Revision', icon: FileText },
  { id: 'planner', label: 'Study Planner', icon: CalendarClock },
  { id: 'pyq', label: 'PYQ Traps', icon: Target },
];

const DEPTH_OPTIONS: Array<{
  id: AiThinkingDepth;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'fast', label: 'Fast', hint: 'Instant concise solution', icon: Zap },
  { id: 'balanced', label: 'Smart', hint: 'Balanced step-by-step', icon: Sparkles },
  { id: 'deep', label: 'Deep', hint: 'Max JEE/NEET reasoning', icon: Brain },
];

const LANG_OPTIONS: Array<{ id: AiStudyLanguage; label: string }> = [
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'english', label: 'English' },
];

function renderInlineFormatted(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[var(--text-primary)]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[var(--bg-tertiary)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--primary-color)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{tok}</React.Fragment>;
  });
}

function FormattedAiMessage({ text }: { text: string }) {
  const blocks = text.split(/```([\s\S]*?)```/g);

  return (
    <div className="space-y-2 text-xs sm:text-[13px] leading-relaxed text-[var(--text-primary)]">
      {blocks.map((block, bIdx) => {
        if (bIdx % 2 === 1) {
          const code = block.replace(/^[a-zA-Z]+\n/, '');
          return (
            <pre
              key={bIdx}
              className="overflow-x-auto rounded-xl border border-[var(--card-border)] bg-[var(--bg-primary)] p-3 font-mono text-[11px] text-emerald-700 dark:text-emerald-300"
            >
              <code>{code.trim()}</code>
            </pre>
          );
        }

        const lines = block.split('\n');
        const nodes: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const rawLine = lines[i];
          const trimmed = rawLine.trim();

          // Detect Markdown Table block
          if (trimmed.startsWith('|') && trimmed.includes('|', 1)) {
            const tableLines: string[] = [];
            while (i < lines.length && lines[i].trim().startsWith('|')) {
              tableLines.push(lines[i].trim());
              i++;
            }
            const parsedRows = tableLines
              .filter((r) => !/^\|[\s:-]+\|$/.test(r.replace(/[^|\s:-]/g, '')))
              .map((r) =>
                r
                  .replace(/^\|/, '')
                  .replace(/\|$/, '')
                  .split('|')
                  .map((c) => c.trim())
              );

            if (parsedRows.length > 0) {
              const header = parsedRows[0];
              const body = parsedRows.slice(1);
              nodes.push(
                <div
                  key={`tbl-${i}`}
                  className="overflow-x-auto rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] my-1.5"
                >
                  <table className="w-full text-left text-[11px] sm:text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--card-border)] bg-[var(--bg-tertiary)]/70">
                        {header.map((cell, cIdx) => (
                          <th key={cIdx} className="px-2.5 py-2 font-bold text-[var(--text-primary)]">
                            {renderInlineFormatted(cell)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--card-border)]">
                      {body.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-2.5 py-1.5 text-[var(--text-secondary)]">
                              {renderInlineFormatted(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
              continue;
            }
          }

          if (!trimmed) {
            nodes.push(<div key={`sp-${i}`} className="h-1" />);
          } else if (/^#{1,4}\s+/.test(trimmed)) {
            const heading = trimmed.replace(/^#{1,4}\s+/, '');
            nodes.push(
              <h4 key={`h-${i}`} className="pt-1 text-xs sm:text-sm font-extrabold text-[var(--primary-color)]">
                {renderInlineFormatted(heading)}
              </h4>
            );
          } else if (/^[-*•]\s+/.test(trimmed)) {
            const body = trimmed.replace(/^[-*•]\s+/, '');
            nodes.push(
              <div key={`ul-${i}`} className="flex items-start gap-2 pl-1">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary-color)]" />
                <div className="flex-1">{renderInlineFormatted(body)}</div>
              </div>
            );
          } else if (/^\d+[.)]\s+/.test(trimmed)) {
            const match = trimmed.match(/^(\d+[.)])\s+(.*)$/);
            if (match) {
              nodes.push(
                <div key={`ol-${i}`} className="flex items-start gap-2 pl-1">
                  <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--primary-color)]">
                    {match[1]}
                  </span>
                  <div className="flex-1">{renderInlineFormatted(match[2])}</div>
                </div>
              );
            }
          } else {
            nodes.push(<p key={`p-${i}`}>{renderInlineFormatted(rawLine.trimEnd())}</p>);
          }
          i++;
        }

        return (
          <div key={bIdx} className="space-y-1.5">
            {nodes}
          </div>
        );
      })}
    </div>
  );
}

function InteractiveQuizWidget({ questions }: { questions: AiInteractiveMcq[] }) {
  const [selected, setSelected] = useState<Record<number, number>>({});
  const attempted = Object.keys(selected).length;
  const correctCount = questions.reduce(
    (acc, q, idx) => (selected[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );

  return (
    <div className="mt-2 space-y-3">
      <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold">
        <span className="text-emerald-700 dark:text-emerald-300">
          Interactive Practice Quiz ({questions.length} Qs)
        </span>
        <span className="font-mono text-emerald-700 dark:text-emerald-400">
          Score: {correctCount} / {attempted} attempted
        </span>
      </div>

      {questions.map((q, qIdx) => {
        const chosen = selected[qIdx];
        const isAnswered = chosen !== undefined;
        return (
          <div
            key={qIdx}
            className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[var(--text-secondary)]">
              <span className="font-mono text-[var(--primary-color)]">Q{qIdx + 1}</span>
              {q.topic && <span className="truncate">{q.topic}</span>}
            </div>
            <p className="text-xs font-bold text-[var(--text-primary)] leading-snug">{q.question}</p>
            <div className="space-y-1.5">
              {q.options.map((opt, oIdx) => {
                const isThisPick = chosen === oIdx;
                const isAnswerKey = oIdx === q.correctIndex;
                let style =
                  'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)]/60';
                if (isAnswered) {
                  if (isAnswerKey) {
                    style =
                      'border-emerald-500/70 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                  } else if (isThisPick) {
                    style =
                      'border-red-500/70 bg-red-500/15 text-red-800 dark:text-red-200';
                  } else {
                    style =
                      'border-[var(--card-border)] bg-[var(--bg-secondary)]/50 text-[var(--text-secondary)] opacity-75';
                  }
                }
                return (
                  <button
                    key={oIdx}
                    type="button"
                    disabled={isAnswered}
                    onClick={() => setSelected((prev) => ({ ...prev, [qIdx]: oIdx }))}
                    className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${style}`}
                  >
                    <span className="font-mono font-bold shrink-0">
                      {String.fromCharCode(65 + oIdx)}.
                    </span>
                    <span className="flex-1">{opt}</span>
                    {isAnswered && isAnswerKey && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {isAnswered && isThisPick && !isAnswerKey && (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                    )}
                  </button>
                );
              })}
            </div>
            {isAnswered && q.explanation && (
              <div className="rounded-lg bg-[var(--bg-secondary)] px-2.5 py-2 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">Solution: </strong>
                {q.explanation}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FlashcardDeckWidget({ cards }: { cards: AiFlashcardItem[] }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = cards[index];
  if (!card) return null;

  return (
    <div className="mt-2 space-y-2.5">
      <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5 text-[var(--primary-color)]">
          <Layers className="h-3.5 w-3.5" />
          <span>Active-Recall Flashcards</span>
        </span>
        <span className="font-mono">
          {index + 1} / {cards.length}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className="w-full min-h-[120px] rounded-2xl border border-[var(--primary-color)]/35 bg-gradient-to-br from-[var(--card-bg)] to-[var(--primary-color)]/10 p-4 text-left shadow-sm transition hover:border-[var(--primary-color)]"
      >
        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[var(--primary-color)] mb-1.5">
          <span>{flipped ? 'Answer / Key Concept' : 'Question / Concept'}</span>
          <span className="flex items-center gap-1 text-[var(--text-secondary)]">
            <RotateCw className="h-3 w-3" />
            <span>Tap to flip</span>
          </span>
        </div>
        <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-relaxed">
          {flipped ? card.back : card.front}
        </p>
        {flipped && card.formula && (
          <div className="mt-2 rounded-lg border border-[var(--card-border)] bg-[var(--bg-primary)] px-2.5 py-1.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
            {card.formula}
          </div>
        )}
      </button>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setIndex((i) => (i - 1 + cards.length) % cards.length);
            setFlipped(false);
          }}
          className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Prev</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setIndex((i) => (i + 1) % cards.length);
            setFlipped(false);
          }}
          className="flex items-center gap-1 rounded-xl bg-[var(--primary-color)] px-3.5 py-1.5 text-[11px] font-bold text-white hover:opacity-90 transition"
        >
          <span>Next Card</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export const StudyAiPanel: React.FC<StudyAiPanelProps> = ({
  variant = 'page',
  context,
  scopeKey = 'global',
  initialPrompt,
  onConsumeInitialPrompt,
  onClose,
}) => {
  const [messages, setMessages] = useState<AiChatMessage[]>(() => getStoredAiHistory(scopeKey));
  const [savedThreads, setSavedThreads] = useState<AiSavedThread[]>(() => getSavedAiThreads(scopeKey));
  const [showThreadsMenu, setShowThreadsMenu] = useState(false);

  const [input, setInput] = useState('');
  const [mode, setMode] = useState<AiStudyMode>('doubt');
  const [language, setLanguage] = useState<AiStudyLanguage>(() => getStoredAiLanguage());
  const [thinkingDepth, setThinkingDepth] = useState<AiThinkingDepth>(() => getStoredAiDepth());
  const [useWebSearch, setUseWebSearch] = useState(false);

  const [pendingImage, setPendingImage] = useState<AiChatImage | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Voice recording (gemini-3.5-transcribe)
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  // Audio playback (gemini-3.8-flash-lite-tts)
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(getStoredAiHistory(scopeKey));
    setSavedThreads(getSavedAiThreads(scopeKey));
    setErrorMsg(null);
  }, [scopeKey]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim() && !isSending) {
      setInput(initialPrompt.trim());
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt, isSending, onConsumeInitialPrompt]);

  useEffect(() => {
    saveStoredAiHistory(messages, scopeKey);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, scopeKey]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleLanguageChange = (nextLang: AiStudyLanguage) => {
    setLanguage(nextLang);
    setStoredAiLanguage(nextLang);
  };

  const handleDepthChange = (nextDepth: AiThinkingDepth) => {
    setThinkingDepth(nextDepth);
    setStoredAiDepth(nextDepth);
  };

  const quickPrompts = (() => {
    const topicTarget =
      context?.lectureTitle ||
      context?.topicName ||
      context?.subjectName ||
      'Electrostatics / Rotational Motion';
    return [
      {
        label: 'Deep Concept + Example',
        mode: 'doubt' as AiStudyMode,
        text: `${topicTarget} ka core concept crystal-clear samjhao with 1 solved JEE/NEET numerical.`,
      },
      {
        label: 'Formula & Shortcuts',
        mode: 'formula' as AiStudyMode,
        text: `${topicTarget} ke sabhi important formulas, SI units aur shortcut tricks table me do.`,
      },
      {
        label: 'Interactive 5-Q Quiz',
        mode: 'quiz' as AiStudyMode,
        text: topicTarget,
      },
      {
        label: 'Flip Flashcards',
        mode: 'flashcards' as AiStudyMode,
        text: topicTarget,
      },
      {
        label: '7-Day Study Planner',
        mode: 'planner' as AiStudyMode,
        text: `${topicTarget} complete + revise karne ke liye 7-day smart study & PYQ roadmap banao.`,
      },
      {
        label: 'PYQ Traps Analyzer',
        mode: 'pyq' as AiStudyMode,
        text: `${topicTarget} ke most repeated PYQ concepts aur silly mistake traps batao.`,
      },
    ];
  })();

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const img = await fileToOptimizedAiImage(file);
      setPendingImage(img);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process image.');
    }
  };

  const handleToggleVoiceInput = async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Voice recording is not supported in this browser.');
      return;
    }

    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);
        setRecordSecs(0);
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const text = await transcribeVoiceDoubt(blob);
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
        } catch (err: any) {
          setErrorMsg(err?.message || 'Voice transcription failed.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordSecs(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSecs((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Microphone permission denied.');
    }
  };

  const handleListenMessage = async (msg: AiChatMessage) => {
    if (playingMsgId === msg.id) {
      audioRef.current?.pause();
      audioRef.current = null;
      setPlayingMsgId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingMsgId(null);
    }

    const spokenText =
      msg.text ||
      (msg.interactiveQuiz ? `Here is a ${msg.interactiveQuiz.length} question practice quiz.` : '') ||
      (msg.flashcards ? `Here are ${msg.flashcards.length} revision flashcards.` : '');
    if (!spokenText.trim()) return;

    setLoadingTtsId(msg.id);
    setErrorMsg(null);
    try {
      const dataUrl = await synthesizeAiSpeech(spokenText, language);
      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      setPlayingMsgId(msg.id);
      audio.onended = () => {
        setPlayingMsgId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setPlayingMsgId(null);
        audioRef.current = null;
      };
      await audio.play();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Audio playback failed.');
      setPlayingMsgId(null);
    } finally {
      setLoadingTtsId(null);
    }
  };

  const buildFollowUpSuggestions = (activeMode: AiStudyMode): string[] => {
    if (activeMode === 'quiz' || activeMode === 'flashcards') {
      return [
        'Is topic ke hard PYQs dikhao',
        'Iska short formula cheat-sheet do',
        'Ek step-by-step numerical solve karo',
      ];
    }
    return [
      'Aur simple example se samjhao',
      'Is concept par 5 Interactive MCQs do',
      'Common exam traps & shortcuts batao',
    ];
  };

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
  };

  const handleSend = async (overrideText?: string, overrideMode?: AiStudyMode) => {
    const rawText = (overrideText ?? input).trim();
    const activeMode = overrideMode ?? mode;
    const activeImage = pendingImage;
    if ((!rawText && !activeImage) || isSending) return;

    setErrorMsg(null);
    const displayPrompt =
      rawText ||
      (activeMode === 'quiz'
        ? 'Generate Interactive Quiz from this uploaded image'
        : activeMode === 'flashcards'
        ? 'Generate Flashcards from this uploaded image'
        : 'Is uploaded question ka step-by-step solution batao.');

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: displayPrompt,
      createdAt: Date.now(),
      image: activeImage || undefined,
      mode: activeMode,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setInput('');
    setPendingImage(null);
    if (overrideMode) setMode(overrideMode);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsSending(true);
    setStreamingText('');

    try {
      if (activeMode === 'quiz' || activeMode === 'flashcards') {
        const res = await generateInteractivePractice({
          topic: rawText,
          kind: activeMode,
          language,
          context,
          image: activeImage,
          signal: controller.signal,
        });

        const aiMsg: AiChatMessage = {
          id: `m-${Date.now()}`,
          role: 'model',
          text:
            activeMode === 'quiz'
              ? `Yahan aapka **${rawText || 'Topic'}** par interactive MCQ drill hai. Har option par tap karke instant check karein:`
              : `**${rawText || 'Topic'}** ke high-retention flashcards ready hain. Card par tap karke flip karein:`,
          createdAt: Date.now(),
          mode: activeMode,
          interactiveQuiz: res.questions,
          flashcards: res.flashcards,
          followUps: buildFollowUpSuggestions(activeMode),
        };
        setMessages((prev) => [...prev, aiMsg]);
      } else {
        const result = await streamStudyAi({
          messages: nextHistory,
          context,
          mode: activeMode,
          language,
          thinkingDepth,
          useWebSearch,
          signal: controller.signal,
          onDelta: (acc) => setStreamingText(acc),
        });

        const aiMsg: AiChatMessage = {
          id: `m-${Date.now()}`,
          role: 'model',
          text: result.reply,
          createdAt: Date.now(),
          mode: activeMode,
          thinkingDepth,
          sources: result.sources,
          followUps: buildFollowUpSuggestions(activeMode),
        };
        setMessages((prev) => [...prev, aiMsg]);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        if (streamingText.trim()) {
          setMessages((prev) => [
            ...prev,
            {
              id: `m-${Date.now()}`,
              role: 'model',
              text: `${streamingText.trim()}\n\n*(Stopped by student)*`,
              createdAt: Date.now(),
              mode: activeMode,
            },
          ]);
        }
      } else {
        setErrorMsg(err?.message || 'Study Cloud AI se response nahi aa paya. Dobara try karein.');
      }
    } finally {
      setIsSending(false);
      setStreamingText('');
      abortControllerRef.current = null;
    }
  };

  const handleNewChat = () => {
    if (messages.length > 0) {
      const updated = saveThreadToArchive(messages, scopeKey);
      setSavedThreads(updated);
    }
    setMessages([]);
    setErrorMsg(null);
    clearStoredAiHistory(scopeKey);
    setShowThreadsMenu(false);
  };

  const handleLoadThread = (thread: AiSavedThread) => {
    if (messages.length > 0) {
      saveThreadToArchive(messages, scopeKey);
    }
    setMessages(thread.messages);
    setSavedThreads(getSavedAiThreads(scopeKey));
    setShowThreadsMenu(false);
    setErrorMsg(null);
  };

  const handleDeleteThread = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSavedThreads(deleteSavedAiThread(id, scopeKey));
  };

  const handleClear = () => {
    setMessages([]);
    setErrorMsg(null);
    clearStoredAiHistory(scopeKey);
  };

  const handleCopy = (id: string, text: string) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const hasContext = Boolean(
    context?.batchName || context?.subjectName || context?.topicName || context?.lectureTitle
  );
  const lastModelIdx = (() => {
    for (let idx = messages.length - 1; idx >= 0; idx--) {
      if (messages[idx].role === 'model') return idx;
    }
    return -1;
  })();

  return (
    <div
      className={
        variant === 'page'
          ? 'mx-auto flex h-[calc(100dvh-9rem)] sm:h-[calc(100dvh-6.5rem)] max-w-5xl flex-col overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-sm'
          : 'flex h-full w-full flex-col overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]'
      }
    >
      {/* Header Bar */}
      <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl ring-1 ring-slate-200 dark:ring-white/15 shadow-sm bg-blue-600">
            <img
              src={STUDY_CLOUD_LOGO}
              alt="Study Cloud AI"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] truncate">
                Study Cloud AI
              </h2>
              <span className="rounded-md bg-[var(--primary-color)]/15 px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--primary-color)]">
                PRO
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {hasContext
                ? [context?.subjectName, context?.topicName, context?.lectureTitle]
                    .filter(Boolean)
                    .join(' · ') || context?.batchName
                : 'Adaptive Reasoning · Voice · Web Search · Quizzes'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Language Switcher */}
          <div className="flex items-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] p-0.5 text-[10px] sm:text-[11px] font-bold">
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleLanguageChange(opt.id)}
                className={`rounded-lg px-2 py-1 transition ${
                  language === opt.id
                    ? 'bg-[var(--primary-color)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* New Doubt Session */}
          <button
            type="button"
            onClick={handleNewChat}
            className="flex h-8 items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-2 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
            title="Start New Doubt Session"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--primary-color)]" />
            <span className="hidden sm:inline">New</span>
          </button>

          {/* Saved Sessions History */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowThreadsMenu((s) => !s)}
              className={`flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                showThreadsMenu
                  ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/15 text-[var(--primary-color)]'
                  : 'border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Saved AI Doubt Sessions"
            >
              <History className="h-3.5 w-3.5" />
            </button>

            {showThreadsMenu && (
              <div className="absolute right-0 top-10 z-50 w-72 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-2.5 shadow-2xl space-y-1.5">
                <div className="flex items-center justify-between px-1.5 pb-1 border-b border-[var(--card-border)]">
                  <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
                    Recent Doubt Sessions
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowThreadsMenu(false)}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {savedThreads.length === 0 ? (
                  <p className="px-2 py-3 text-center text-[11px] text-[var(--text-secondary)]">
                    Tap + New anytime to save current chat &amp; start fresh.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    {savedThreads.map((thr) => (
                      <div
                        key={thr.id}
                        onClick={() => handleLoadThread(thr)}
                        className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-[var(--bg-secondary)] transition"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {thr.title}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            {thr.messages.length} msgs · {new Date(thr.updatedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteThread(e, thr.id)}
                          className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {messages.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  exportAiConversationMarkdown(
                    messages,
                    context?.topicName || context?.subjectName || 'Study Cloud AI Notes'
                  )
                }
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] transition"
                title="Download Notes (.md)"
              >
                <Download className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 transition"
                title="Clear Chat"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--text-primary)] hover:border-[var(--primary-color)] transition"
              title="Close Study Cloud AI"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Selector + Thinking Depth + Web Search Controls */}
      <div className="shrink-0 border-b border-[var(--card-border)] bg-[var(--bg-primary)]/60 px-3 sm:px-4 py-2 space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {MODE_OPTIONS.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                  active
                    ? 'bg-[var(--primary-color)] text-white shadow-sm'
                    : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Thinking Depth Selector */}
          <div className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-0.5 text-[10px] font-bold">
            {DEPTH_OPTIONS.map((d) => {
              const DIcon = d.icon;
              const active = thinkingDepth === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleDepthChange(d.id)}
                  title={d.hint}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 transition ${
                    active
                      ? 'bg-[var(--primary-color)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <DIcon className="h-3 w-3" />
                  <span>{d.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {hasContext && context?.batchName && (
              <div className="hidden md:flex items-center gap-1 text-[11px] text-[var(--text-secondary)] truncate max-w-[210px]">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)]" />
                <span className="font-semibold text-[var(--text-primary)] truncate">
                  {context.batchName}
                </span>
              </div>
            )}

            {/* Live Web Grounding Toggle */}
            <button
              type="button"
              onClick={() => setUseWebSearch((w) => !w)}
              title="Enable live Google Web Search for latest syllabus, NTA dates & facts"
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[10px] font-bold transition ${
                useWebSearch
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>Web Grounding {useWebSearch ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center py-4 px-2">
            <div className="mb-3 h-14 w-14 overflow-hidden rounded-2xl ring-2 ring-[var(--primary-color)]/70 shadow-lg bg-blue-600">
              <img
                src={STUDY_CLOUD_LOGO}
                alt="Study Cloud AI"
                className="h-full w-full object-cover"
              />
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
              Study Cloud AI — Advanced Exam Mentor
            </h3>
            <p className="mt-1 max-w-lg text-xs text-[var(--text-secondary)] leading-relaxed">
              Type karein, microphone se bolein, ya question photo upload karein. Real-time streaming answers, Deep JEE/NEET reasoning, live Web Search, Interactive MCQ drills &amp; Flashcards yahin milenge.
            </p>

            {/* Quick Start Prompts */}
            <div className="mt-4 grid w-full max-w-2xl grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-left">
              {quickPrompts.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => handleSend(qp.text, qp.mode)}
                  className="group rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-3 transition hover:border-[var(--primary-color)] hover:bg-[var(--bg-tertiary)]"
                >
                  <div className="text-xs font-extrabold text-[var(--primary-color)]">{qp.label}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)] line-clamp-2">
                    {qp.text}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, mIdx) => {
            const isUser = msg.role === 'user';
            const isLatestModel = !isUser && mIdx === lastModelIdx && !isSending;
            const isSpeaking = playingMsgId === msg.id;
            const isLoadingAudio = loadingTtsId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[94%] sm:max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                    isUser
                      ? 'bg-[var(--primary-color)] text-white shadow-sm'
                      : 'border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                  }`}
                >
                  {msg.image?.previewUrl && (
                    <img
                      src={msg.image.previewUrl}
                      alt="Uploaded question"
                      className="mb-2 max-h-48 rounded-xl border border-white/15 object-contain"
                    />
                  )}

                  {isUser ? (
                    <p className="text-xs sm:text-[13px] whitespace-pre-wrap leading-relaxed">
                      {msg.text}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {msg.text && <FormattedAiMessage text={msg.text} />}

                      {msg.interactiveQuiz && msg.interactiveQuiz.length > 0 && (
                        <InteractiveQuizWidget questions={msg.interactiveQuiz} />
                      )}

                      {msg.flashcards && msg.flashcards.length > 0 && (
                        <FlashcardDeckWidget cards={msg.flashcards} />
                      )}

                      {/* Verified Web Grounding Sources */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="border-t border-[var(--card-border)]/70 pt-2 space-y-1.5">
                          <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            <Globe className="h-3 w-3" />
                            <span>Verified Web Sources</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map((src, sIdx) => (
                              <a
                                key={sIdx}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1 text-[10px] font-bold text-[var(--primary-color)] hover:border-[var(--primary-color)] transition"
                              >
                                <span className="truncate max-w-[160px]">{src.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Actions Footer: TTS Listen + Copy */}
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--card-border)]/70 pt-1.5">
                        <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                          {msg.thinkingDepth === 'deep'
                            ? 'Deep Reasoning'
                            : msg.thinkingDepth === 'fast'
                            ? 'Fast Mode'
                            : 'Smart Mode'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleListenMessage(msg)}
                            disabled={isLoadingAudio}
                            className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                              isSpeaking
                                ? 'bg-[var(--primary-color)] text-white'
                                : 'text-[var(--text-secondary)] hover:text-[var(--primary-color)]'
                            }`}
                            title="Listen to AI Audio Explanation"
                          >
                            {isLoadingAudio ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : isSpeaking ? (
                              <VolumeX className="h-3 w-3" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                            <span>{isSpeaking ? 'Stop Audio' : 'Listen'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Smart Follow-up Chips */}
                {isLatestModel && msg.followUps && msg.followUps.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {msg.followUps.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() =>
                          handleSend(
                            prompt,
                            prompt.includes('MCQs') ? 'quiz' : 'doubt'
                          )
                        }
                        className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 py-1 text-[11px] font-bold text-[var(--primary-color)] hover:border-[var(--primary-color)] hover:bg-[var(--primary-color)]/10 transition"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Live Streaming Bubble */}
        {isSending && (
          <div className="flex justify-start">
            <div className="max-w-[94%] sm:max-w-[85%] rounded-2xl border border-[var(--primary-color)]/35 bg-[var(--bg-secondary)] px-3.5 py-2.5 text-[var(--text-primary)] space-y-2">
              {streamingText ? (
                <>
                  <FormattedAiMessage text={streamingText} />
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--primary-color)]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Streaming response...</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--primary-color)]" />
                  <span>
                    {mode === 'quiz'
                      ? 'Interactive Quiz generate ho raha hai...'
                      : mode === 'flashcards'
                      ? 'Active-Recall Flashcards ban rahe hain...'
                      : thinkingDepth === 'deep'
                      ? 'Deep Reasoning mode me solve kar raha hai...'
                      : 'Study Cloud AI soch raha hai...'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Composer */}
      <div className="shrink-0 border-t border-[var(--card-border)] bg-[var(--bg-secondary)] p-3">
        {pendingImage && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] p-2">
            <img
              src={pendingImage.previewUrl}
              alt="Question preview"
              className="h-12 w-12 rounded-lg object-cover"
            />
            <span className="flex-1 text-xs font-semibold text-[var(--text-primary)] truncate">
              Question image attached
            </span>
            <button
              type="button"
              onClick={() => setPendingImage(null)}
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400"
              title="Remove image"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {(isRecording || isTranscribing) && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-[var(--primary-color)]/40 bg-[var(--primary-color)]/10 px-3 py-1.5 text-xs font-bold text-[var(--primary-color)]">
            <span className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${isRecording ? 'bg-red-500 animate-ping' : 'bg-[var(--primary-color)] animate-pulse'}`} />
              <span>
                {isTranscribing
                  ? 'Transcribing voice doubt...'
                  : `Recording voice doubt... (${recordSecs}s)`}
              </span>
            </span>
            {isRecording && (
              <button
                type="button"
                onClick={handleToggleVoiceInput}
                className="rounded-lg bg-red-600 px-2.5 py-0.5 text-[10px] font-bold text-white"
              >
                Done
              </button>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickImage}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isSending}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] disabled:opacity-50 transition"
            title="Upload Question Photo"
          >
            <ImagePlus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleToggleVoiceInput}
            disabled={isSending || isTranscribing}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition disabled:opacity-50 ${
              isRecording
                ? 'border-red-500 bg-red-600 text-white animate-pulse'
                : 'border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:border-[var(--primary-color)] hover:text-[var(--primary-color)]'
            }`}
            title={isRecording ? 'Stop Recording' : 'Speak Your Doubt (Voice Input)'}
          >
            {isTranscribing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={1}
            placeholder={
              mode === 'quiz'
                ? 'Topic likho (e.g. Electrostatics Gauss Law) for 5 Interactive MCQs...'
                : mode === 'flashcards'
                ? 'Topic likho for Active-Recall Flip Flashcards...'
                : 'Apna doubt likho ya mic/photo use karo...'
            }
            className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-[var(--card-border)] bg-[var(--bg-primary)] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:border-[var(--primary-color)] focus:outline-none"
          />

          {isSending ? (
            <button
              type="button"
              onClick={handleStopGenerating}
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-red-500 transition"
              title="Stop Generating"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() && !pendingImage}
              className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-4 text-xs font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50 transition active:scale-95"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
};

