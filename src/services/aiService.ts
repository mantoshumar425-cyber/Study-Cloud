import {
  AiChatImage,
  AiChatMessage,
  AiFlashcardItem,
  AiGroundingSource,
  AiInteractiveMcq,
  AiPersonaId,
  AiSavedThread,
  AiStudyContext,
  AiStudyLanguage,
  AiStudyMode,
  AiThinkingDepth,
} from '../types';
import { getAiPersonaMeta } from '../data/aiPersonas';
import {
  clearInstituteLockState,
  getInstituteAuthHeaders,
} from './instituteLockService';

const AI_HISTORY_KEY = 'vidcloud_study_ai_history_v1';
const AI_THREADS_KEY = 'studycloud_ai_threads_v2';
const AI_LANG_KEY = 'vidcloud_study_ai_lang_v1';
const AI_DEPTH_KEY = 'studycloud_ai_depth_v1';

export function getStoredAiLanguage(): AiStudyLanguage {
  try {
    const val = localStorage.getItem(AI_LANG_KEY);
    if (val === 'hindi' || val === 'english' || val === 'hinglish') return val;
    return 'hinglish';
  } catch {
    return 'hinglish';
  }
}

export function setStoredAiLanguage(lang: AiStudyLanguage): void {
  try {
    localStorage.setItem(AI_LANG_KEY, lang);
  } catch {
    // ignore
  }
}

export function getStoredAiDepth(): AiThinkingDepth {
  try {
    const val = localStorage.getItem(AI_DEPTH_KEY);
    if (val === 'fast' || val === 'balanced' || val === 'deep') return val;
    return 'balanced';
  } catch {
    return 'balanced';
  }
}

export function setStoredAiDepth(depth: AiThinkingDepth): void {
  try {
    localStorage.setItem(AI_DEPTH_KEY, depth);
  } catch {
    // ignore
  }
}

function sanitizeMessagesForStorage(messages: AiChatMessage[]): AiChatMessage[] {
  return messages.slice(-24).map((m) => ({
    id: m.id,
    role: m.role,
    text: m.text,
    createdAt: m.createdAt,
    mode: m.mode,
    thinkingDepth: m.thinkingDepth,
    sources: m.sources,
    interactiveQuiz: m.interactiveQuiz,
    flashcards: m.flashcards,
    followUps: m.followUps,
  }));
}

export function getStoredAiHistory(scopeKey = 'global'): AiChatMessage[] {
  try {
    const raw = localStorage.getItem(`${AI_HISTORY_KEY}:${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredAiHistory(messages: AiChatMessage[], scopeKey = 'global'): void {
  try {
    const lean = sanitizeMessagesForStorage(messages);
    localStorage.setItem(`${AI_HISTORY_KEY}:${scopeKey}`, JSON.stringify(lean));
  } catch {
    // ignore quota errors
  }
}

export function clearStoredAiHistory(scopeKey = 'global'): void {
  try {
    localStorage.removeItem(`${AI_HISTORY_KEY}:${scopeKey}`);
  } catch {
    // ignore
  }
}

export function getSavedAiThreads(scopeKey = 'global'): AiSavedThread[] {
  try {
    const raw = localStorage.getItem(`${AI_THREADS_KEY}:${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveThreadToArchive(messages: AiChatMessage[], scopeKey = 'global'): AiSavedThread[] {
  if (!messages || messages.length === 0) return getSavedAiThreads(scopeKey);
  const firstUser = messages.find((m) => m.role === 'user');
  const title = (firstUser?.text || 'Study Session').slice(0, 56);
  const thread: AiSavedThread = {
    id: `thr-${firstUser?.createdAt || Date.now()}`,
    title,
    updatedAt: Date.now(),
    messages: sanitizeMessagesForStorage(messages),
  };
  const existing = getSavedAiThreads(scopeKey).filter((t) => t.id !== thread.id);
  const next = [thread, ...existing].slice(0, 12);
  try {
    localStorage.setItem(`${AI_THREADS_KEY}:${scopeKey}`, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function deleteSavedAiThread(threadId: string, scopeKey = 'global'): AiSavedThread[] {
  const next = getSavedAiThreads(scopeKey).filter((t) => t.id !== threadId);
  try {
    localStorage.setItem(`${AI_THREADS_KEY}:${scopeKey}`, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function fileToOptimizedAiImage(file: File): Promise<AiChatImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick an image under 15 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const base64 = dataUrl.split(',')[1] || '';
          resolve({ mimeType: file.type || 'image/jpeg', data: base64, previewUrl: dataUrl });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const outUrl = canvas.toDataURL(outMime, 0.85);
        const base64 = outUrl.split(',')[1] || '';
        resolve({
          mimeType: outMime,
          data: base64,
          previewUrl: outUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function serializeMessagesForApi(messages: AiChatMessage[]) {
  return messages.map((m) => ({
    role: m.role,
    text: m.text,
    ...(m.image?.mimeType && m.image?.data
      ? { image: { mimeType: m.image.mimeType, data: m.image.data } }
      : {}),
  }));
}

export async function askStudyAi(params: {
  messages: AiChatMessage[];
  context?: AiStudyContext;
  persona?: AiPersonaId;
  mode?: AiStudyMode;
  language?: AiStudyLanguage;
  thinkingDepth?: AiThinkingDepth;
  useWebSearch?: boolean;
  signal?: AbortSignal;
}): Promise<{ reply: string; sources: AiGroundingSource[] }> {
  const persona = params.persona || 'study-cloud';
  const personaName = getAiPersonaMeta(persona).title;

  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    signal: params.signal,
    headers: {
      'Content-Type': 'application/json',
      ...getInstituteAuthHeaders(),
    },
    body: JSON.stringify({
      messages: serializeMessagesForApi(params.messages),
      context: params.context || {},
      persona,
      mode: params.mode || 'doubt',
      language: params.language || 'hinglish',
      thinkingDepth: params.thinkingDepth || 'balanced',
      useWebSearch: Boolean(params.useWebSearch),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data?.code === 'INSTITUTE_LOCKED') {
    clearInstituteLockState();
  }
  if (!res.ok || !data?.success || !data?.reply) {
    throw new Error(data?.message || `${personaName} returned error (${res.status}).`);
  }
  return {
    reply: String(data.reply),
    sources: Array.isArray(data.sources) ? data.sources : [],
  };
}

export async function streamStudyAi(params: {
  messages: AiChatMessage[];
  context?: AiStudyContext;
  persona?: AiPersonaId;
  mode?: AiStudyMode;
  language?: AiStudyLanguage;
  thinkingDepth?: AiThinkingDepth;
  useWebSearch?: boolean;
  signal?: AbortSignal;
  onDelta: (accumulatedText: string) => void;
}): Promise<{ reply: string; sources: AiGroundingSource[] }> {
  const persona = params.persona || 'study-cloud';
  const personaName = getAiPersonaMeta(persona).title;

  const res = await fetch('/api/ai/stream', {
    method: 'POST',
    signal: params.signal,
    headers: {
      'Content-Type': 'application/json',
      ...getInstituteAuthHeaders(),
    },
    body: JSON.stringify({
      messages: serializeMessagesForApi(params.messages),
      context: params.context || {},
      persona,
      mode: params.mode || 'doubt',
      language: params.language || 'hinglish',
      thinkingDepth: params.thinkingDepth || 'balanced',
      useWebSearch: Boolean(params.useWebSearch),
    }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !res.body || !contentType.includes('text/event-stream')) {
    if (!contentType.includes('text/event-stream') && res.ok) {
      return askStudyAi(params);
    }
    const errJson = await res.json().catch(() => ({}));
    if (res.status === 401 && errJson?.code === 'INSTITUTE_LOCKED') {
      clearInstituteLockState();
    }
    throw new Error(errJson?.message || `${personaName} returned error (${res.status}).`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let sources: AiGroundingSource[] = [];

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr) continue;
      let evt: any = null;
      try {
        evt = JSON.parse(payloadStr);
      } catch {
        continue;
      }
      if (evt.type === 'delta' && typeof evt.text === 'string') {
        fullText += evt.text;
        params.onDelta(fullText);
      } else if (evt.type === 'done') {
        sources = Array.isArray(evt.sources) ? evt.sources : [];
      } else if (evt.type === 'error') {
        throw new Error(evt.message || `${personaName} stream failed.`);
      }
    }
  }

  if (!fullText.trim()) {
    return askStudyAi(params);
  }

  return { reply: fullText.trim(), sources };
}

export async function generateInteractivePractice(params: {
  topic: string;
  kind: 'quiz' | 'flashcards';
  language: AiStudyLanguage;
  context?: AiStudyContext;
  persona?: AiPersonaId;
  image?: AiChatImage | null;
  signal?: AbortSignal;
}): Promise<{
  questions?: AiInteractiveMcq[];
  flashcards?: AiFlashcardItem[];
}> {
  const res = await fetch('/api/ai/structured-practice', {
    method: 'POST',
    signal: params.signal,
    headers: {
      'Content-Type': 'application/json',
      ...getInstituteAuthHeaders(),
    },
    body: JSON.stringify({
      topic: params.topic,
      kind: params.kind,
      language: params.language,
      context: params.context || {},
      persona: params.persona || 'study-cloud',
      ...(params.image?.mimeType && params.image?.data
        ? { image: { mimeType: params.image.mimeType, data: params.image.data } }
        : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data?.code === 'INSTITUTE_LOCKED') {
    clearInstituteLockState();
  }
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Could not generate interactive practice.');
  }
  return {
    questions: Array.isArray(data.questions) ? data.questions : undefined,
    flashcards: Array.isArray(data.flashcards) ? data.flashcards : undefined,
  };
}

export async function transcribeVoiceDoubt(blob: Blob): Promise<string> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read audio recording.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      resolve(dataUrl.split(',')[1] || '');
    };
    reader.readAsDataURL(blob);
  });

  const mimeType = (blob.type || 'audio/webm').split(';')[0];
  const res = await fetch('/api/ai/transcribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getInstituteAuthHeaders(),
    },
    body: JSON.stringify({ mimeType, data: base64 }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data?.text) {
    throw new Error(data?.message || 'Voice transcription failed.');
  }
  return String(data.text);
}

export async function synthesizeAiSpeech(text: string, language: AiStudyLanguage): Promise<string> {
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getInstituteAuthHeaders(),
    },
    body: JSON.stringify({ text, language }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data?.audioBase64) {
    throw new Error(data?.message || 'Audio playback failed.');
  }
  return `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
}

export function exportAiConversationMarkdown(
  messages: AiChatMessage[],
  title?: string,
  persona: AiPersonaId = 'study-cloud'
) {
  const personaCfg = getAiPersonaMeta(persona);
  const personaLabel = personaCfg.title;
  const filePrefix = personaCfg.filePrefix;
  const finalTitle = title || `${personaLabel} Notes`;

  const lines = [
    `# ${finalTitle}`,
    `Generated on ${new Date().toLocaleString()}`,
    '',
    ...messages.map((m) => {
      const who = m.role === 'user' ? 'Student' : personaLabel;
      return `## ${who}\n\n${m.text}\n`;
    }),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filePrefix}-${Date.now()}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
