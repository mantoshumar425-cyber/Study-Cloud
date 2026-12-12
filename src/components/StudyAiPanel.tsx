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
  History,
  Download,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  CheckCircle2,
  XCircle,
  Keyboard,
  SquarePen,
  ThumbsUp,
  ThumbsDown,
  SlidersHorizontal,
  ArrowLeft,
  Camera,
  HeartHandshake,
  MoreVertical,
  GraduationCap,
} from 'lucide-react';
import {
  AiChatImage,
  AiChatMessage,
  AiFlashcardItem,
  AiInteractiveMcq,
  AiPersonaId,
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
import { getAiPersonaMeta } from '../data/aiPersonas';
import { useAuth } from '../contexts/AuthContext';

interface StudyAiPanelProps {
  variant?: 'page' | 'drawer';
  aiPersona?: AiPersonaId;
  context?: AiStudyContext;
  scopeKey?: string;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onClose?: () => void;
}

const MODE_OPTIONS: Array<{
  id: AiStudyMode;
  label: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'doubt', label: 'Academic', icon: GraduationCap },
  { id: 'emotional', label: 'Emotional Support', badge: 'New', icon: HeartHandshake },
  { id: 'pdf-bank', label: 'PDF Bank', icon: FileText },
  { id: 'quiz', label: 'Interactive Quiz', icon: ListChecks },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'formula', label: 'Formula Sheet', icon: Calculator },
  { id: 'planner', label: 'Study Planner', icon: CalendarClock },
  { id: 'pyq', label: 'PYQ Traps', icon: Target },
];

const AI_GURU_DOODLE_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220" fill="none" stroke="#CBD5E1" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" opacity="0.45">
    <path d="M22 36h26v20H22z M35 36v20 M22 42h26"/>
    <circle cx="96" cy="40" r="14"/>
    <path d="M84 34c8 6 16 6 24 0 M96 26v28 M82 40h28"/>
    <path d="M164 24l18 10-18 10-18-10z M152 37v10c6 5 18 5 24 0V37"/>
    <rect x="26" y="102" width="22" height="28" rx="3"/>
    <path d="M31 109h12 M31 116h12 M31 123h8"/>
    <circle cx="108" cy="118" r="13"/>
    <path d="M108 100c3-4 8-5 11-2 M104 114c2-2 6-2 8 0"/>
    <path d="M172 104l22 8-12 20-4-11-6-17z"/>
    <path d="M28 176l18-18 8 8-18 18-10 2z"/>
    <path d="M98 170h26l-26 26v-26z M104 180v10h10"/>
    <circle cx="176" cy="176" r="14"/>
    <path d="M166 168l20 16 M186 168l-20 16"/>
  </svg>`
);

const AI_GURU_WALLPAPER = `url("data:image/svg+xml,${AI_GURU_DOODLE_SVG}")`;

const DEPTH_OPTIONS: Array<{
  id: AiThinkingDepth;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'fast', label: 'Fast', hint: 'Instant concise solution', icon: Zap },
  { id: 'balanced', label: 'Smart', hint: 'Balanced step-by-step', icon: Sparkles },
  { id: 'deep', label: 'Deep', hint: 'Maximum step-by-step reasoning', icon: Brain },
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
  aiPersona = 'study-cloud',
  context,
  scopeKey = 'global',
  initialPrompt,
  onConsumeInitialPrompt,
  onClose,
}) => {
  const { profile } = useAuth();
  const personaMeta = getAiPersonaMeta(aiPersona);
  const isAiGuruHome = aiPersona === 'study-cloud';

  const studentFirstName = (() => {
    const raw =
      profile?.displayName?.trim() ||
      (typeof window !== 'undefined' ? localStorage.getItem('studycloud_player_name_v1')?.trim() : '') ||
      'Scholar';
    return raw.split(/\s+/)[0] || 'Scholar';
  })();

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
  const autoSendVoiceRef = useRef(false);

  // Audio playback (gemini-3.8-flash-lite-tts)
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Drawer & AI Guru UI states
  const [composerExpanded, setComposerExpanded] = useState(variant === 'page' || isAiGuruHome);
  const [showToolsTray, setShowToolsTray] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'up' | 'down'>>({});
  const [openBubbleMenuId, setOpenBubbleMenuId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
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
      personaMeta.defaultTopic;
    return personaMeta.buildQuickPrompts(topicTarget);
  })();

  const aiGuruStarterCards = [
    {
      id: 'starter-rapid',
      dateLabel: 'Rapid Fire',
      timeLabel: '11:48 PM',
      text: `Hi ${studentFirstName}, Main ek rapid-fire round start karun? Tum bas subject btao - Physics, Chem, Bio ya Maths!`,
      prompt: `Start a fast rapid-fire question round for me! Ask me one Physics/Chemistry/Maths/Bio question at a time and check my answer.`,
      mode: 'doubt' as AiStudyMode,
    },
    {
      id: 'starter-challenge',
      dateLabel: 'Challenge',
      timeLabel: '06:28 PM',
      text: `Hi ${studentFirstName}, Challenge time! Ek aisi question doon jo 90% log galat karte hain?`,
      prompt: `Give me 1 super tricky high-yield conceptual question that 90% students get wrong, wait for my thinking or explain the hidden trap clearly.`,
      mode: 'doubt' as AiStudyMode,
    },
    {
      id: 'starter-speed',
      dateLabel: 'Speed Test',
      timeLabel: '09:04 PM',
      text: `Hi ${studentFirstName}, Want to do a 60-second speed test? Just say a subject and I'll throw questions!`,
      prompt: context?.topicName || context?.subjectName || 'High-Yield Speed Test Mixed Science & Maths',
      mode: 'quiz' as AiStudyMode,
    },
    {
      id: 'starter-battle',
      dateLabel: 'Today',
      timeLabel: '10:51 PM',
      text: `Hi ${studentFirstName}, Ready for a quiz battle? Let's see if you can get all 3 correct in a row.`,
      prompt: context?.topicName || context?.subjectName || '3-Question Streak Quiz Battle',
      mode: 'quiz' as AiStudyMode,
    },
  ];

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

  const handleToggleVoiceInput = async (autoSend = false) => {
    if (isRecording) {
      recorderRef.current?.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Voice recording is not supported in this browser.');
      return;
    }

    autoSendVoiceRef.current = autoSend;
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
          const cleaned = text.trim();
          if (cleaned) {
            if (autoSendVoiceRef.current) {
              void handleSend(cleaned);
            } else {
              setInput((prev) => (prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned));
            }
          }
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
          persona: aiPersona,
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
          persona: aiPersona,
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
        setErrorMsg(err?.message || `${personaMeta.title} se response nahi aa paya. Dobara try karein.`);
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

  const toggleFeedback = (id: string, value: 'up' | 'down') => {
    setFeedbackMap((prev) => {
      if (prev[id] === value) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: value };
    });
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

  const greetingText = personaMeta.greeting;
  const drawerHeaderTitle = personaMeta.drawerHeaderTitle;

  const formatDateDivider = (ts?: number) => {
    const d = ts ? new Date(ts) : new Date();
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    return d.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
  };

  const formatMsgTime = (ts?: number) => {
    const d = ts ? new Date(ts) : new Date();
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleListenText = async (itemId: string, spokenText: string) => {
    if (playingMsgId === itemId) {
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
    if (!spokenText.trim()) return;
    setLoadingTtsId(itemId);
    setErrorMsg(null);
    try {
      const dataUrl = await synthesizeAiSpeech(spokenText, language);
      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      setPlayingMsgId(itemId);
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

  const renderMentorAvatar = () => (
    <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-[#DCE4FF] ring-1 ring-[#C7D2FE] shadow-sm">
      <img
        src={
          isAiGuruHome
            ? '/assets/aistudio/Screenshot_2026_1126_234908_5c427dc1.png'
            : personaMeta.logoUrl
        }
        alt={personaMeta.title}
        referrerPolicy="no-referrer"
        className={
          isAiGuruHome
            ? 'h-full w-full rounded-full object-cover scale-[2.02] -translate-x-[1.5%]'
            : 'h-full w-full rounded-full object-cover'
        }
      />
    </div>
  );

  // Isolate crisp light-paper typography tokens inside the white + lavender Ask AI workspace
  const lightCanvasVars = {
    '--text-primary': '#181A22',
    '--text-secondary': '#4B5563',
    '--bg-primary': '#FFFFFF',
    '--bg-secondary': '#ECEFFB',
    '--bg-tertiary': '#F3F5FC',
    '--card-bg': '#FFFFFF',
    '--card-border': '#E2E6F3',
  } as React.CSSProperties;

  return (
    <div
      style={lightCanvasVars}
      onClick={() => {
        if (openBubbleMenuId) setOpenBubbleMenuId(null);
      }}
      className={
        variant === 'page'
          ? 'mx-auto flex h-[calc(100dvh-8.5rem)] sm:h-[calc(100dvh-6.2rem)] max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-[#181A22] shadow-sm'
          : 'flex h-full w-full flex-col overflow-hidden bg-white text-[#181A22]'
      }
    >
      {/* Top Bar: Clean White Header for AI Guru Home; Dark Institute-Branded Header for Institute Lecture AI */}
      <div
        className={`relative flex shrink-0 items-center justify-between gap-2 px-4 py-3 ${
          isAiGuruHome
            ? 'border-b border-slate-100 bg-white text-[#181A22]'
            : 'bg-[#0B0C10] text-white'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isAiGuruHome && onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#181A22] hover:bg-slate-100 transition"
              title="Back"
              aria-label="Back"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full bg-[#C7D2FE] ring-1 ring-white/20">
              <img
                src={personaMeta.logoUrl}
                alt={personaMeta.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                className={`font-['Sora'] truncate font-extrabold ${
                  isAiGuruHome
                    ? 'text-base sm:text-lg tracking-tight text-[#181A22]'
                    : 'text-sm sm:text-[15px] tracking-wide text-white'
                }`}
              >
                {isAiGuruHome ? personaMeta.title : drawerHeaderTitle}
              </h2>
              {!isAiGuruHome && (
                <span className="shrink-0 rounded-md bg-[#4F46E5] px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  {personaMeta.badge}
                </span>
              )}
            </div>
            {(variant === 'page' || !isAiGuruHome) && hasContext && (
              <p
                className={`text-[11px] truncate ${
                  isAiGuruHome ? 'text-slate-500' : 'text-neutral-400'
                }`}
              >
                {[context?.subjectName, context?.topicName, context?.lectureTitle]
                  .filter(Boolean)
                  .join(' · ') || context?.batchName}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleNewChat}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                isAiGuruHome
                  ? 'text-slate-600 hover:bg-slate-100 hover:text-[#4F46E5]'
                  : 'text-neutral-300 hover:bg-white/10 hover:text-white'
              }`}
              title="New Chat"
            >
              <SquarePen className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowToolsTray((prev) => !prev)}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
              showToolsTray
                ? 'bg-[#4F46E5] text-white'
                : isAiGuruHome
                ? 'text-slate-600 hover:bg-slate-100 hover:text-[#181A22]'
                : 'text-neutral-300 hover:bg-white/10 hover:text-white'
            }`}
            title="Study Language, Depth, Web Search & History"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          {onClose && !isAiGuruHome && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-300 hover:bg-white/10 hover:text-white transition"
              title={`Close ${personaMeta.title}`}
              aria-label="Close Ask AI"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          )}
        </div>

        {showThreadsMenu && (
          <div className="absolute right-3 top-13 z-50 w-72 rounded-2xl border border-slate-200 bg-white p-2.5 text-[#181A22] shadow-2xl space-y-1.5">
            <div className="flex items-center justify-between px-1.5 pb-1 border-b border-slate-100">
              <span className="text-[11px] font-extrabold text-[#181A22]">
                Recent Doubt Sessions
              </span>
              <button
                type="button"
                onClick={() => setShowThreadsMenu(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {savedThreads.length === 0 ? (
              <p className="px-2 py-3 text-center text-[11px] text-slate-500">
                Tap New Chat anytime to save current chat &amp; start fresh.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1">
                {savedThreads.map((thr) => (
                  <div
                    key={thr.id}
                    onClick={() => handleLoadThread(thr)}
                    className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-[#ECEFFB] transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#181A22] truncate">
                        {thr.title}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {thr.messages.length} msgs · {new Date(thr.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteThread(e, thr.id)}
                      className="rounded-lg p-1 text-slate-400 hover:text-red-600"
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

      {/* Expandable Study Settings / Language / Depth / History Tray */}
      {showToolsTray && (
        <div className="shrink-0 border-b border-slate-200/80 bg-[#F8F9FD] px-3 py-2 space-y-2">
          {!isAiGuruHome && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {MODE_OPTIONS.map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap ${
                      active
                        ? 'bg-[#4F46E5] text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-[10px] font-bold">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleLanguageChange(opt.id)}
                  className={`rounded-md px-2 py-0.5 transition ${
                    language === opt.id
                      ? 'bg-[#4F46E5] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 text-[10px] font-bold">
              {DEPTH_OPTIONS.map((d) => {
                const DIcon = d.icon;
                const active = thinkingDepth === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleDepthChange(d.id)}
                    title={d.hint}
                    className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                      active
                        ? 'bg-[#4F46E5] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <DIcon className="h-3 w-3" />
                    <span>{d.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setUseWebSearch((w) => !w)}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                  useWebSearch
                    ? 'border-emerald-500/50 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="h-3 w-3" />
                <span>Web {useWebSearch ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowThreadsMenu((s) => !s)}
                className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#4F46E5]"
                title="Saved Doubt Sessions"
              >
                <History className="h-3.5 w-3.5" />
              </button>

              {messages.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      exportAiConversationMarkdown(
                        messages,
                        context?.topicName || context?.subjectName || `${personaMeta.title} Notes`,
                        aiPersona
                      )
                    }
                    className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#4F46E5]"
                    title="Download Notes (.md)"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-red-600"
                    title="Clear Chat"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Conversation Canvas: AI Guru Faint Educational Doodle Backdrop or Crisp Dotted Paper */}
      <div
        className={`flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-4 ${
          isAiGuruHome ? 'bg-[#F7F8FC]' : 'bg-white'
        }`}
        style={
          isAiGuruHome
            ? {
                backgroundImage: AI_GURU_WALLPAPER,
                backgroundRepeat: 'repeat',
                backgroundSize: '220px 220px',
              }
            : {
                backgroundImage: 'radial-gradient(#EEF1FA 2.2px, transparent 2.2px)',
                backgroundSize: '26px 26px',
              }
        }
      >
        {messages.length === 0 ? (
          isAiGuruHome ? (
            /* AI GURU HOME FEED MATCHING REFERENCE SCREENSHOT */
            <div className="space-y-4">
              <div className="flex justify-center">
                <span className="rounded-full bg-[#DCE1EC]/85 px-3.5 py-1 text-[11px] font-semibold text-[#5B6478]">
                  Today
                </span>
              </div>

              {aiGuruStarterCards.map((card) => {
                const fb = feedbackMap[card.id];
                const isMenuOpen = openBubbleMenuId === card.id;
                const isSpeaking = playingMsgId === card.id;
                const isLoadingAudio = loadingTtsId === card.id;
                return (
                  <div key={card.id} className="space-y-1.5">
                    <div className="flex items-start gap-2.5">
                      {renderMentorAvatar()}
                      <div className="relative flex flex-1 items-start gap-2 min-w-0 max-w-[88%]">
                        <button
                          type="button"
                          onClick={() => void handleSend(card.prompt, card.mode)}
                          className="flex-1 rounded-2xl rounded-tl-sm border border-slate-200/70 bg-white px-4 py-3 text-left text-[13px] sm:text-sm font-medium leading-relaxed text-[#181A22] shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:border-[#4F46E5]/50 hover:shadow-md transition"
                        >
                          {card.text}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenBubbleMenuId((prev) => (prev === card.id ? null : card.id));
                          }}
                          className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm hover:text-[#4F46E5] transition"
                          aria-label="Message actions"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>

                        {isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-xs font-semibold text-[#181A22] shadow-xl"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setOpenBubbleMenuId(null);
                                void handleSend(card.prompt, card.mode);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#EEF2FF] text-[#4F46E5]"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Start This Round</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenBubbleMenuId(null);
                                void handleListenText(card.id, card.text);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100"
                            >
                              {isLoadingAudio ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isSpeaking ? (
                                <VolumeX className="h-3.5 w-3.5" />
                              ) : (
                                <Volume2 className="h-3.5 w-3.5" />
                              )}
                              <span>{isSpeaking ? 'Stop Audio' : 'Listen'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleCopy(card.id, card.text);
                                setOpenBubbleMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Text</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-10 pr-9 text-[11px] text-slate-500">
                      <span>{card.timeLabel}</span>
                      <div className="flex items-center gap-2">
                        <span>Was this helpful?</span>
                        <button
                          type="button"
                          onClick={() => toggleFeedback(card.id, 'up')}
                          className={`transition ${
                            fb === 'up' ? 'text-[#4F46E5]' : 'text-slate-600 hover:text-[#181A22]'
                          }`}
                          aria-label="Helpful"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFeedback(card.id, 'down')}
                          className={`transition ${
                            fb === 'down' ? 'text-red-500' : 'text-slate-500 hover:text-[#181A22]'
                          }`}
                          aria-label="Not helpful"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* INSTITUTE LECTURE AI WELCOME + LECTURE-SPECIFIC CHIPS */
            <div className="space-y-4">
              <div className="flex items-start gap-2.5">
                {renderMentorAvatar()}
                <div className="space-y-2 max-w-[85%]">
                  <div className="flex items-start gap-2.5 rounded-2xl rounded-tl-sm bg-[#ECEFFB] px-3.5 py-2.5 text-[13px] sm:text-sm font-medium leading-snug text-[#181A22]">
                    <span className="flex-1">{greetingText}</span>
                    <button
                      type="button"
                      onClick={() => void handleListenText('greeting', greetingText)}
                      disabled={loadingTtsId === 'greeting'}
                      className="mt-0.5 shrink-0 text-[#4F46E5] hover:opacity-80 transition"
                      title={playingMsgId === 'greeting' ? 'Stop Audio' : 'Listen'}
                      aria-label="Listen to greeting"
                    >
                      {loadingTtsId === 'greeting' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : playingMsgId === 'greeting' ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-3 pl-1 text-slate-400">
                    <button
                      type="button"
                      onClick={() => toggleFeedback('greeting', 'up')}
                      className={`transition ${
                        feedbackMap.greeting === 'up' ? 'text-[#4F46E5]' : 'hover:text-slate-600'
                      }`}
                      title="Helpful"
                    >
                      <ThumbsUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFeedback('greeting', 'down')}
                      className={`transition ${
                        feedbackMap.greeting === 'down' ? 'text-red-500' : 'hover:text-slate-600'
                      }`}
                      title="Needs improvement"
                    >
                      <ThumbsDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-1 pl-10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => handleSend(qp.text, qp.mode)}
                    className="group rounded-xl border border-slate-200 bg-white/95 p-3 transition hover:border-[#4F46E5] hover:bg-[#F5F7FE]"
                  >
                    <div className="text-xs font-extrabold text-[#4F46E5]">{qp.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">{qp.text}</div>
                  </button>
                ))}
              </div>
            </div>
          )
        ) : (
          messages.map((msg, mIdx) => {
            const isUser = msg.role === 'user';
            const isLatestModel = !isUser && mIdx === lastModelIdx && !isSending;
            const isSpeaking = playingMsgId === msg.id;
            const isLoadingAudio = loadingTtsId === msg.id;
            const fb = feedbackMap[msg.id];
            const prevDivider = mIdx > 0 ? formatDateDivider(messages[mIdx - 1].createdAt) : '';
            const curDivider = formatDateDivider(msg.createdAt);
            const showDateDivider = mIdx === 0 || curDivider !== prevDivider;
            const isMenuOpen = openBubbleMenuId === msg.id;

            if (isUser) {
              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center">
                      <span className="rounded-full bg-[#DCE1EC]/85 px-3.5 py-1 text-[11px] font-semibold text-[#5B6478]">
                        {curDivider}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-col items-end gap-1">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#4F46E5] px-3.5 py-2.5 text-white shadow-sm">
                      {msg.image?.previewUrl && (
                        <img
                          src={msg.image.previewUrl}
                          alt="Uploaded question"
                          className="mb-2 max-h-44 rounded-xl border border-white/20 object-contain"
                        />
                      )}
                      <p className="text-xs sm:text-[13px] whitespace-pre-wrap leading-relaxed">
                        {msg.text}
                      </p>
                    </div>
                    <span className="pr-1 text-[10px] text-slate-500">{formatMsgTime(msg.createdAt)}</span>
                  </div>
                </React.Fragment>
              );
            }

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex justify-center">
                    <span className="rounded-full bg-[#DCE1EC]/85 px-3.5 py-1 text-[11px] font-semibold text-[#5B6478]">
                      {curDivider}
                    </span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="flex items-start gap-2.5">
                    {renderMentorAvatar()}
                    <div className="relative min-w-0 flex-1 max-w-[90%] space-y-1.5">
                      <div className="flex items-start gap-2">
                        <div
                          className={`flex-1 min-w-0 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-[#181A22] ${
                            isAiGuruHome
                              ? 'border border-slate-200/70 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)]'
                              : 'bg-[#ECEFFB]'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1 space-y-2">
                              {msg.text && <FormattedAiMessage text={msg.text} />}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleListenMessage(msg)}
                              disabled={isLoadingAudio}
                              className="mt-0.5 shrink-0 text-[#4F46E5] hover:opacity-80 transition"
                              title={isSpeaking ? 'Stop Audio' : 'Listen to explanation'}
                            >
                              {isLoadingAudio ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : isSpeaking ? (
                                <VolumeX className="h-4 w-4" />
                              ) : (
                                <Volume2 className="h-4 w-4" />
                              )}
                            </button>
                          </div>

                          {msg.interactiveQuiz && msg.interactiveQuiz.length > 0 && (
                            <InteractiveQuizWidget questions={msg.interactiveQuiz} />
                          )}

                          {msg.flashcards && msg.flashcards.length > 0 && (
                            <FlashcardDeckWidget cards={msg.flashcards} />
                          )}

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-2 border-t border-slate-200/80 pt-2 space-y-1">
                              <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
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
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-[#4F46E5] hover:border-[#4F46E5] transition"
                                  >
                                    <span className="truncate max-w-[150px]">{src.title}</span>
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenBubbleMenuId((prev) => (prev === msg.id ? null : msg.id));
                          }}
                          className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white text-slate-600 shadow-sm hover:text-[#4F46E5] transition"
                          aria-label="Message menu"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>

                        {isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-xs font-semibold text-[#181A22] shadow-xl"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                handleCopy(msg.id, msg.text);
                                setOpenBubbleMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>{copiedId === msg.id ? 'Copied!' : 'Copy Answer'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenBubbleMenuId(null);
                                void handleListenMessage(msg);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                              <span>{isSpeaking ? 'Stop Audio' : 'Listen (TTS)'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenBubbleMenuId(null);
                                void handleSend('Isse aur simple Hinglish aur short points me samjhao.', 'doubt');
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-[#4F46E5]" />
                              <span>Explain Simpler</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenBubbleMenuId(null);
                                void handleSend(
                                  msg.text.slice(0, 120),
                                  'quiz'
                                );
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100"
                            >
                              <ListChecks className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Quiz Me On This</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Timestamp + Was this helpful? + Thumbs + Copy */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pl-1 pr-9 text-[11px] text-slate-500">
                        <div className="flex items-center gap-2.5">
                          <span>{formatMsgTime(msg.createdAt)}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 font-semibold hover:text-[#181A22] transition"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span className="text-emerald-600">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span>Was this helpful?</span>
                          <button
                            type="button"
                            onClick={() => toggleFeedback(msg.id, 'up')}
                            className={`transition ${fb === 'up' ? 'text-[#4F46E5]' : 'text-slate-600 hover:text-[#181A22]'}`}
                            title="Helpful"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFeedback(msg.id, 'down')}
                            className={`transition ${fb === 'down' ? 'text-red-500' : 'text-slate-500 hover:text-[#181A22]'}`}
                            title="Needs improvement"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Smart Follow-up Prompts */}
                      {isLatestModel && msg.followUps && msg.followUps.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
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
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F46E5] hover:border-[#4F46E5] hover:bg-[#ECEFFB]/60 transition"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}

        {/* Live Streaming Bubble */}
        {isSending && (
          <div className="flex items-start gap-2.5">
            {renderMentorAvatar()}
            <div
              className={`max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-[#181A22] space-y-2 ${
                isAiGuruHome
                  ? 'border border-slate-200/70 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)]'
                  : 'bg-[#ECEFFB]'
              }`}
            >
              {streamingText ? (
                <>
                  <FormattedAiMessage text={streamingText} />
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#4F46E5]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Streaming response...</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-[#4F46E5]" />
                  <span>
                    {mode === 'quiz'
                      ? 'Interactive Quiz generate ho raha hai...'
                      : mode === 'flashcards'
                      ? 'Active-Recall Flashcards ban rahe hain...'
                      : mode === 'emotional'
                      ? 'AI Guru is listening with care...'
                      : mode === 'pdf-bank'
                      ? 'PDF Formula & Revision Bank tayyar ho raha hai...'
                      : thinkingDepth === 'deep'
                      ? 'Deep Reasoning mode me solve kar raha hai...'
                      : `${personaMeta.title} soch raha hai...`}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Hidden Photo Upload Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePickImage}
        className="hidden"
      />

      {/* Horizontal Mode Pill Strip above composer (Academic | Emotional Support [New] | PDF Bank | Quiz...) */}
      {(isAiGuruHome || variant === 'page') && (
        <div
          className={`shrink-0 px-3.5 pt-2 pb-1.5 ${
            isAiGuruHome ? 'bg-[#F7F8FC]/95 border-t border-slate-200/60' : 'bg-white border-t border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {MODE_OPTIONS.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition whitespace-nowrap ${
                    active
                      ? 'bg-[#4F46E5] text-white shadow-sm'
                      : 'border border-slate-200/90 bg-white text-[#181A22] hover:border-[#4F46E5]/50'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active
                        ? 'text-white'
                        : m.id === 'emotional'
                        ? 'text-rose-500'
                        : 'text-[#4F46E5]'
                    }`}
                  />
                  <span>{m.label}</span>
                  {m.badge && (
                    <span className="rounded-full bg-[#EC4899] px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white">
                      {m.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Dock: Rounded White Composer Pill for AI Guru, or Voice-First / Keyboard Composer for Lecture Drawer */}
      <div
        className={`shrink-0 px-3.5 py-2.5 ${
          isAiGuruHome
            ? 'bg-[#F7F8FC] pb-3'
            : 'border-t border-slate-100 bg-white'
        }`}
      >
        {pendingImage && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
            <img
              src={pendingImage.previewUrl}
              alt="Question preview"
              className="h-11 w-11 rounded-lg object-cover"
            />
            <span className="flex-1 text-xs font-semibold text-[#181A22] truncate">
              Question image attached
            </span>
            <button
              type="button"
              onClick={() => setPendingImage(null)}
              className="rounded-lg p-1 text-slate-400 hover:text-red-600"
              title="Remove image"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {(isRecording || isTranscribing) && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-[#4F46E5]/30 bg-[#ECEFFB] px-3 py-1.5 text-xs font-bold text-[#4F46E5]">
            <span className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  isRecording ? 'bg-red-500 animate-ping' : 'bg-[#4F46E5] animate-pulse'
                }`}
              />
              <span>
                {isTranscribing
                  ? 'Understanding your voice doubt...'
                  : `Listening... (${recordSecs}s) — Tap mic to send`}
              </span>
            </span>
            {isRecording && (
              <button
                type="button"
                onClick={() => void handleToggleVoiceInput(autoSendVoiceRef.current)}
                className="rounded-lg bg-red-600 px-2.5 py-0.5 text-[10px] font-bold text-white"
              >
                Send
              </button>
            )}
          </div>
        )}

        {isAiGuruHome ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-center gap-2 rounded-2xl border border-slate-200/90 bg-white px-3 py-1.5 shadow-[0_4px_16px_rgba(15,23,42,0.06)] focus-within:border-[#4F46E5]"
          >
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              rows={1}
              placeholder={
                mode === 'quiz'
                  ? personaMeta.quizPlaceholder
                  : mode === 'emotional'
                  ? 'Share your study stress, focus issue or feelings freely...'
                  : mode === 'pdf-bank'
                  ? 'Topic likho for downloadable PDF Notes & Formula Bank...'
                  : mode === 'flashcards'
                  ? 'Topic likho for Active-Recall Flip Flashcards...'
                  : 'Try "Practice Questions"'
              }
              className="max-h-24 min-h-[38px] flex-1 resize-none bg-transparent px-1 py-2 text-xs sm:text-sm text-[#181A22] placeholder-slate-400 focus:outline-none"
            />

            <button
              type="button"
              onClick={() => void handleToggleVoiceInput(false)}
              disabled={isSending || isTranscribing}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                isRecording
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#4F46E5]'
              }`}
              title={isRecording ? 'Stop Recording' : 'Speak Your Doubt'}
              aria-label="Speak your doubt"
            >
              {isTranscribing ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <Mic className="h-4.5 w-4.5" />}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSending}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#4F46E5] hover:bg-[#EEF2FF] disabled:opacity-50 transition"
              title="Upload Question Photo"
              aria-label="Upload question image"
            >
              <Camera className="h-5 w-5" />
            </button>

            {isSending ? (
              <button
                type="button"
                onClick={handleStopGenerating}
                className="flex h-9 shrink-0 items-center justify-center rounded-xl bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-500 transition"
                title="Stop Generating"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (input.trim() || pendingImage) ? (
              <button
                type="submit"
                className="flex h-9 shrink-0 items-center justify-center rounded-xl bg-[#4F46E5] px-3 text-xs font-bold text-white hover:bg-[#4338CA] transition active:scale-95"
                title="Send"
              >
                <Send className="h-4 w-4" />
              </button>
            ) : null}
          </form>
        ) : composerExpanded ? (
          <div className="space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="flex items-end gap-1.5"
            >
              {variant === 'drawer' && (
                <button
                  type="button"
                  onClick={() => setComposerExpanded(false)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#F5F7FE] text-[#4F46E5] hover:bg-[#ECEFFB] transition"
                  title="Switch to Voice Dock"
                >
                  <Mic className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSending}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#F5F7FE] text-slate-600 hover:border-[#4F46E5] hover:text-[#4F46E5] disabled:opacity-50 transition"
                title="Upload Question Photo"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                rows={1}
                placeholder={
                  mode === 'quiz'
                    ? personaMeta.quizPlaceholder
                    : mode === 'flashcards'
                    ? 'Topic likho for Active-Recall Flip Flashcards...'
                    : personaMeta.doubtPlaceholder
                }
                className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-200 bg-[#F8F9FD] px-3 py-2.5 text-xs sm:text-sm text-[#181A22] placeholder-slate-400 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />

              {isSending ? (
                <button
                  type="button"
                  onClick={handleStopGenerating}
                  className="flex h-10 shrink-0 items-center justify-center gap-1 rounded-xl bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-500 transition"
                  title="Stop Generating"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() && !pendingImage}
                  className="flex h-10 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#4F46E5] px-3.5 text-xs font-bold text-white hover:bg-[#4338CA] disabled:opacity-50 transition active:scale-95"
                  title="Ask AI"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </form>
          </div>
        ) : (
          /* Signature 3-Button Voice Dock for Institute Lecture Drawer */
          <div className="flex items-center justify-between px-4 sm:px-6">
            <button
              type="button"
              onClick={() => {
                setComposerExpanded(true);
                window.setTimeout(() => textareaRef.current?.focus(), 60);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#4E5970] hover:bg-[#ECEFFB] hover:text-[#4F46E5] transition active:scale-95"
              title="Type your question"
              aria-label="Open Keyboard Input"
            >
              <Keyboard className="h-6 w-6" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isSending) {
                  handleStopGenerating();
                } else {
                  void handleToggleVoiceInput(true);
                }
              }}
              disabled={isTranscribing}
              className={`flex h-14 w-14 items-center justify-center rounded-full text-white transition active:scale-95 ${
                isRecording
                  ? 'bg-gradient-to-b from-red-500 to-red-600 shadow-[0_8px_24px_rgba(239,68,68,0.45)] animate-pulse'
                  : 'bg-gradient-to-b from-[#6B7CFF] to-[#4856E8] shadow-[0_8px_22px_rgba(72,86,232,0.4)] hover:brightness-105'
              }`}
              title={
                isSending
                  ? 'Stop Response'
                  : isRecording
                  ? 'Tap to stop & ask AI'
                  : 'Tap to speak your doubt'
              }
              aria-label="Speak your doubt"
            >
              {isTranscribing ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : isSending ? (
                <Square className="h-5 w-5 fill-current" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (messages.length > 0) {
                  handleNewChat();
                } else {
                  setComposerExpanded(true);
                  window.setTimeout(() => textareaRef.current?.focus(), 60);
                }
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#4E5970] hover:bg-[#ECEFFB] hover:text-[#4F46E5] transition active:scale-95"
              title={messages.length > 0 ? 'Start New Chat' : 'Write Doubt'}
              aria-label="New Chat or Compose"
            >
              <SquarePen className="h-6 w-6" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

