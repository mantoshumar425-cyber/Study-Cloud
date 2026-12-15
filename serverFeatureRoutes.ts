import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawn, ChildProcess } from 'child_process';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  callStudyParchamPw,
  getStudyParchamBatchDetails,
  resolveStudyParchamSubjectId,
  resolveStudyParchamVideoStream,
  applyCachedStudyParchamSig,
  refreshStudyParchamSigForUrl,
} from './serverStudyParcham.ts';
import {
  createRateLimiter,
  isAllowedProxyHost,
  isStudyCloudPortalRef,
  readVaultJson,
  resolveStreamReferer,
  safeProxyFetch,
  writeVaultJson,
} from './serverVault.ts';
import {
  hasValidInstituteMediaAccess,
  signInstituteProxyUrl,
} from './serverInstituteAuth.ts';

export interface FeatureRouteDeps {
  getGeminiClient: () => GoogleGenAI;
  generateContentWithFallback: (params: {
    contents: any;
    config?: Record<string, any>;
    preferredModels?: readonly string[];
    timeoutMs?: number;
  }) => Promise<any>;
  formatGeminiError: (err: any, personaLabel?: string) => { status: number; message: string };
  getCachedBatches: () => Promise<{ batches: any[]; vidyapeeth: any[] }>;
  getUserToken: (req: express.Request) => string;
  fetchPublicPenPencilRaw: (apiPath: string) => Promise<{ ok: boolean; status: number; data: any; errorText: string }>;
  fetchVidcloudApiRaw: (
    apiPath: string,
    userToken?: string
  ) => Promise<{ ok: boolean; status: number; data: any; errorText: string; needsPwLogin?: boolean }>;
  fetchPenPencilWithToken: (
    base: string,
    apiPath: string,
    token: string
  ) => Promise<{ ok: boolean; status: number; data: any; errorText: string }>;
  normalizeAttachment: (att: any) => any;
  normalizeNoteItems: (items: any[]) => any[];
  PENPENCIL_API_BASE: string;
  USER_AGENT: string;
}

const CURATED_KHAZANA_PROGRAMS = [
  {
    programId: '65dc6fbabb55350018d555b7',
    batchId: '65dc6fbabb55350018d555b7',
    title: 'Lakshya JEE Khazana Vault',
    subtitle: 'Class 12 Full JEE Main & Advanced Recorded Archive',
    exam: 'IIT-JEE',
    classLevel: '12',
    batchName: 'Lakshya JEE 2026',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de06beef-a1fb-4056-9323-edd3cf10c518.png',
  },
  {
    programId: '676e4dee1ec923bc192f38c9',
    batchId: '676e4dee1ec923bc192f38c9',
    title: 'Arjuna JEE Khazana Vault',
    subtitle: 'Class 11 JEE Core Physics, Chemistry & Mathematics',
    exam: 'IIT-JEE',
    classLevel: '11',
    batchName: 'Arjuna JEE 2026',
    photo: 'https://d2bps9p1kiy4ka.cloudfront.net/5eb393ee95fab7468a79d189/61e8fafe-0891-4741-a76d-b3f7dedae5b7.png',
  },
  {
    programId: '6994351acb3c3eb967dd60f5',
    batchId: '6994351acb3c3eb967dd60f5',
    title: 'Prayas JEE Dropper Vault',
    subtitle: 'Complete JEE Main & Advanced Dropper Archive',
    exam: 'IIT-JEE',
    classLevel: 'Dropper',
    batchName: 'Prayas JEE 3.0 2027',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/a8e9ff48-f6f1-494e-893f-3f39fc97c100.jpg',
  },
  {
    programId: '65dc6fbaf5bcd500180102cd',
    batchId: '65dc6fbaf5bcd500180102cd',
    title: 'Lakshya NEET Khazana Vault',
    subtitle: 'Class 12 NEET Medical Physics, Chemistry, Botany & Zoology',
    exam: 'NEET',
    classLevel: '12',
    batchName: 'Lakshya NEET 2026',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/aedad935-8809-413b-9bd7-365bea3352cc.png',
  },
  {
    programId: '676e5677418e84037bd6247c',
    batchId: '676e5677418e84037bd6247c',
    title: 'Arjuna NEET Khazana Vault',
    subtitle: 'Class 11 NEET Foundation & NCERT Mastery',
    exam: 'NEET',
    classLevel: '11',
    batchName: 'Arjuna NEET 2026',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/faaf5401-7378-41fc-89bf-14e8cad4d25c.png',
  },
  {
    programId: '67738e4c6e30ac746bcb34d7',
    batchId: '67738e4c6e30ac746bcb34d7',
    title: 'Yakeen NEET Dropper Vault',
    subtitle: 'Complete Dropper NEET Physics, Chemistry & Biology',
    exam: 'NEET',
    classLevel: 'Dropper',
    batchName: 'Yakeen NEET 2026',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/bda01e28-e8dc-4930-a0f9-6a578e1b5afe.png',
  },
  {
    programId: '677b9f1967ac17b383bf24f1',
    batchId: '677b9f1967ac17b383bf24f1',
    title: 'Udaan Class 10 Boards Vault',
    subtitle: 'Class 10 Maths, Science, SST & English Board Prep',
    exam: 'Boards · Foundation',
    classLevel: '10',
    batchName: 'Udaan Class 10 2026',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/414feae9-dd97-409e-b3eb-d4f87c358a74.png',
  },
  {
    programId: '6774ebb37aa1a60276d43e7c',
    batchId: '6774ebb37aa1a60276d43e7c',
    title: 'Neev Class 9 Foundation Vault',
    subtitle: 'Class 9 NCERT Science, Maths, English & Olympiad Prep',
    exam: 'Foundation',
    classLevel: '9',
    batchName: 'NEEV 2026 (Class 9th)',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/0d87949f-d1f8-4483-bcf2-80730b8f5369.png',
  },
  {
    programId: '64d76d08873c2600194d2bf0',
    batchId: '64d76d08873c2600194d2bf0',
    title: 'UPSC Prarambh Vault',
    subtitle: 'UPSC CSE GS Foundation, CSAT & Current Affairs Archive',
    exam: 'UPSC',
    classLevel: 'IAS / GS',
    batchName: 'UPSC Prarambh 2026',
    photo: 'https://d2bps9p1kiy4ka.cloudfront.net/5eb393ee95fab7468a79d189/d2293f37-8588-4803-8197-9d478623dd76.jpeg',
  },
  {
    programId: '69e8bd615efc6d938c01ee8b',
    batchId: '69e8bd615efc6d938c01ee8b',
    title: 'Lakshya JEE Power Khazana',
    subtitle: '2-Year JEE Target 2027 Power Batch Recorded Faculty Vault',
    exam: 'IIT-JEE',
    classLevel: '12',
    batchName: 'Lakshya Power Batch JEE Target 2027',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de06beef-a1fb-4056-9323-edd3cf10c518.png',
  },
  {
    programId: '69e8b8e50afd1f16433310ab',
    batchId: '69e8b8e50afd1f16433310ab',
    title: 'Arjuna NEET Power Khazana',
    subtitle: 'Class 11 NEET Power Batch Recorded Star Faculty Lectures',
    exam: 'NEET',
    classLevel: '11',
    batchName: 'Power Batch : 11th Khazana NEET',
    photo: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/faaf5401-7378-41fc-89bf-14e8cad4d25c.png',
  },
  {
    programId: '6881f5ec021fa11ef316143b',
    batchId: '6881f5ec021fa11ef316143b',
    title: 'SSC CGL Khazana Vault',
    subtitle: 'Complete Maths, Reasoning, English & GK Recorded Archive',
    exam: 'SSC',
    classLevel: 'Graduation',
    batchName: 'SSC CGL Khazana',
    photo: '',
  },
  {
    programId: '68db7d79abf94850cebec98d',
    batchId: '68db7d79abf94850cebec98d',
    title: 'SSC CHSL Khazana Booster',
    subtitle: 'Recorded Tier 1 & Tier 2 Booster Archive with Notes',
    exam: 'SSC',
    classLevel: '12',
    batchName: 'SSC CHSL Khazana Booster',
    photo: '',
  },
  {
    programId: '6970a2f313f87bdb24cd4934',
    batchId: '6970a2f313f87bdb24cd4934',
    title: 'CA Foundation Khazana 2026',
    subtitle: 'Accounting, Business Laws, Quant & Economics Recorded Vault',
    exam: 'CA',
    classLevel: 'Foundation',
    batchName: 'CA Foundation Khazana 2026',
    photo: '',
  },
  {
    programId: '68ec896b807049bc648ac2cc',
    batchId: '68ec896b807049bc648ac2cc',
    title: 'CA Inter Group 1 Khazana',
    subtitle: 'Adv Accounting, Corporate Laws & Taxation Recorded Vault',
    exam: 'CA',
    classLevel: 'Inter',
    batchName: 'CA Inter Sep 2026 Group 1 Khazana',
    photo: '',
  },
];

const PI_CATEGORIES = [
  {
    id: 'iit-jee',
    name: 'IIT JEE',
    tagline: 'Physics, Chemistry & Mathematics Concept Series',
    icon: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de06beef-a1fb-4056-9323-edd3cf10c518.png',
    programId: '65dc6fbabb55350018d555b7',
    subcategories: [
      { id: 'all', name: 'All Concepts', keyword: '' },
      { id: 'physics', name: 'Physics', keyword: 'physics' },
      { id: 'chemistry', name: 'Chemistry', keyword: 'chem' },
      { id: 'maths', name: 'Mathematics', keyword: 'math' },
    ],
  },
  {
    id: 'neet',
    name: 'NEET UG',
    tagline: 'NCERT Line-by-Line Biology, Chemistry & Medical Physics',
    icon: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/aedad935-8809-413b-9bd7-365bea3352cc.png',
    programId: '65dc6fbaf5bcd500180102cd',
    subcategories: [
      { id: 'all', name: 'All Medical', keyword: '' },
      { id: 'botany', name: 'Botany', keyword: 'botany' },
      { id: 'zoology', name: 'Zoology', keyword: 'zoology' },
      { id: 'physics', name: 'Physics', keyword: 'physics' },
      { id: 'chemistry', name: 'Chemistry', keyword: 'chem' },
    ],
  },
  {
    id: 'droppers',
    name: 'Droppers (Prayas & Yakeen)',
    tagline: 'High-Speed Rank Booster Concept Series for Repeaters',
    icon: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/a8e9ff48-f6f1-494e-893f-3f39fc97c100.jpg',
    programId: '6994351acb3c3eb967dd60f5',
    subcategories: [
      { id: 'all', name: 'All Subjects', keyword: '' },
      { id: 'physics', name: 'Physics', keyword: 'physics' },
      { id: 'chemistry', name: 'Chemistry', keyword: 'chem' },
      { id: 'maths', name: 'Maths', keyword: 'math' },
    ],
  },
  {
    id: 'class-12',
    name: 'Class 12',
    tagline: 'Boards + CUET + Competitive Concept Episodes',
    icon: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de06beef-a1fb-4056-9323-edd3cf10c518.png',
    programId: '65dc6fbabb55350018d555b7',
    subcategories: [
      { id: 'all', name: 'All Subjects', keyword: '' },
      { id: 'physics', name: 'Physics', keyword: 'physics' },
      { id: 'chemistry', name: 'Chemistry', keyword: 'chem' },
      { id: 'maths', name: 'Maths', keyword: 'math' },
    ],
  },
  {
    id: 'class-11',
    name: 'Class 11',
    tagline: 'Strong Foundation Mechanics, GOC & Algebra',
    icon: 'https://d2bps9p1kiy4ka.cloudfront.net/5eb393ee95fab7468a79d189/61e8fafe-0891-4741-a76d-b3f7dedae5b7.png',
    programId: '676e4dee1ec923bc192f38c9',
    subcategories: [
      { id: 'all', name: 'All Subjects', keyword: '' },
      { id: 'physics', name: 'Physics', keyword: 'physics' },
      { id: 'chemistry', name: 'Chemistry', keyword: 'chem' },
      { id: 'maths', name: 'Maths', keyword: 'math' },
    ],
  },
  {
    id: 'class-10',
    name: 'Class 10',
    tagline: 'Udaan CBSE & ICSE Board Concept Vault',
    icon: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/414feae9-dd97-409e-b3eb-d4f87c358a74.png',
    programId: '677b9f1967ac17b383bf24f1',
    subcategories: [
      { id: 'all', name: 'All Subjects', keyword: '' },
      { id: 'science', name: 'Science', keyword: 'science' },
      { id: 'maths', name: 'Maths', keyword: 'math' },
      { id: 'sst', name: 'SST', keyword: 'social' },
    ],
  },
  {
    id: 'class-9',
    name: 'Class 9 Foundation',
    tagline: 'Neev NCERT Science, Maths & Olympiad Mastery',
    icon: 'https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/0d87949f-d1f8-4483-bcf2-80730b8f5369.png',
    programId: '6774ebb37aa1a60276d43e7c',
    subcategories: [
      { id: 'all', name: 'All Subjects', keyword: '' },
      { id: 'science', name: 'Science', keyword: 'science' },
      { id: 'maths', name: 'Maths', keyword: 'math' },
      { id: 'english', name: 'English', keyword: 'english' },
    ],
  },
  {
    id: 'upsc',
    name: 'UPSC / GS',
    tagline: 'GS Foundation, Polity, Economy & CSAT Concept Vault',
    icon: 'https://d2bps9p1kiy4ka.cloudfront.net/5eb393ee95fab7468a79d189/d2293f37-8588-4803-8197-9d478623dd76.jpeg',
    programId: '64d76d08873c2600194d2bf0',
    subcategories: [
      { id: 'all', name: 'All GS & CSAT', keyword: '' },
      { id: 'polity', name: 'Polity & IR', keyword: 'polity' },
      { id: 'history', name: 'History', keyword: 'history' },
      { id: 'economy', name: 'Economy', keyword: 'econ' },
    ],
  },
];

const piServerHomeCache = new Map<string, { data: any; savedAt: number }>();
const PI_HOME_CACHE_TTL_MS = 3 * 60 * 1000;
const pwQuizzesServerCache = new Map<string, { data: any; savedAt: number }>();
const pwQuizzesInFlight = new Map<string, Promise<any>>();
const PW_QUIZZES_CACHE_TTL_MS = 3 * 60 * 1000;
const quizPackServerCache = new Map<string, { source: string; questions: any[]; savedAt: number }>();
const quizPackInFlight = new Map<string, Promise<{ source: string; questions: any[] }>>();
const QUIZ_PACK_MEMORY_TTL_MS = 30 * 60 * 1000;
const QUIZ_PACK_VAULT_TTL_MS = 12 * 60 * 60 * 1000;

function stripHtmlAndDecode(raw: string): string {
  if (!raw) return '';
  let str = raw;
  try {
    if (str.includes('%3C') || str.includes('%20')) {
      str = decodeURIComponent(str);
    }
  } catch {
    // ignore malformed URI sequence
  }
  return str
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatDurationLabel(sec: number): string {
  if (!sec || sec <= 0) return 'Recorded';
  const mins = Math.round(sec / 60);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  }
  return `${mins}m`;
}

// Download job store for /api/lecture-download/*
interface ServerDownloadJob {
  id: string;
  fileName: string;
  filePath: string;
  status: 'preparing' | 'downloading' | 'ready' | 'error' | 'cancelled';
  percent: number;
  downloadedBytes: number;
  totalDurationSecs: number;
  processedSecs: number;
  error?: string;
  proc?: ChildProcess;
  createdAt: number;
}

const downloadJobs = new Map<string, ServerDownloadJob>();

// Periodic cleanup of expired /tmp download jobs (> 2 hours old)
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, job] of downloadJobs.entries()) {
    if (job.createdAt < cutoff) {
      try {
        job.proc?.kill('SIGKILL');
      } catch {
        // ignore
      }
      try {
        if (fs.existsSync(job.filePath)) fs.unlinkSync(job.filePath);
      } catch {
        // ignore
      }
      downloadJobs.delete(id);
    }
  }
}, 15 * 60 * 1000);

function unwrapLocalProxyUrl(raw: string, req: express.Request): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/hls-proxy') || trimmed.startsWith('/api/pdf-proxy')) {
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      const target = parsed.searchParams.get('url') || '';
      const sig = parsed.searchParams.get('sig') || '';
      if (target) {
        const u = new URL(target);
        if (sig && !u.searchParams.has('Signature')) {
          new URLSearchParams(sig).forEach((v, k) => {
            if (!u.searchParams.has(k)) u.searchParams.set(k, v);
          });
        }
        return u.toString();
      }
    } catch {
      // fall through
    }
  }
  if (trimmed.startsWith('/')) {
    const proto = req.protocol || 'http';
    const host = req.get('host') || 'localhost:3000';
    return `${proto}://${host}${trimmed}`;
  }
  return trimmed;
}

function deriveSuggestedTitleFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const segs = parsed.pathname.split('/').filter(Boolean);
    const last = decodeURIComponent(segs[segs.length - 1] || '');
    const stripped = last
      .replace(/\.(m3u8|mp4|m4a|mp3|pdf|webm|mkv)(\?.*)?$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    if (stripped && !/^(index|master|main|playlist|manifest)$/i.test(stripped)) {
      return stripped.slice(0, 90);
    }
    const prev = decodeURIComponent(segs[segs.length - 2] || '');
    if (prev && prev.length > 2) {
      return prev.replace(/[_-]+/g, ' ').trim().slice(0, 90);
    }
  } catch {
    // ignore
  }
  return 'Study Resource';
}

export function registerFeatureRoutes(app: express.Express, deps: FeatureRouteDeps): void {
  const {
    generateContentWithFallback,
    formatGeminiError,
    getCachedBatches,
    getUserToken,
    fetchPublicPenPencilRaw,
    fetchVidcloudApiRaw,
    fetchPenPencilWithToken,
    normalizeAttachment,
    normalizeNoteItems,
    PENPENCIL_API_BASE,
    USER_AGENT,
  } = deps;

  async function generateMcqQuestionsViaGemini(opts: {
    subject: string;
    exam: string;
    topic: string;
    count: number;
  }) {
    const safeCount = Math.min(20, Math.max(3, Number(opts.count) || 5));
    const prompt = [
      `Create ${safeCount} crisp, exam-accurate MCQs for ${opts.exam || 'IIT-JEE / NEET'} (${opts.subject || 'Science'}).`,
      `Topic: ${opts.topic || 'Core Concepts'}.`,
      'Keep question stems concise, provide 4 distinct options, exact correctIndex (0..3), 1-sentence explanation, and short topic tag.',
    ].join('\n');

    const response = await generateContentWithFallback({
      contents: prompt,
      preferredModels: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
      timeoutMs: 12000,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
              topic: { type: Type.STRING },
            },
            required: ['question', 'options', 'correctIndex', 'explanation'],
          },
        },
      },
    });

    const rawText = String(response.text || '[]').trim();
    const fenceMatch = rawText.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    const parsed = JSON.parse(fenceMatch ? fenceMatch[1].trim() : rawText);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('AI returned an empty question set.');
    }
    return parsed.map((q: any) => ({
      question: String(q.question || '').trim(),
      options: Array.isArray(q.options) && q.options.length >= 2 ? q.options.map(String).slice(0, 4) : ['A', 'B', 'C', 'D'],
      correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
      explanation: String(q.explanation || 'Review core concepts for this step.'),
      topic: q.topic ? String(q.topic) : opts.topic,
    }));
  }

  function makeQuizCacheKey(opts: {
    exerciseId?: string;
    subject: string;
    exam: string;
    topic: string;
    count: number;
  }): string {
    const raw = [
      String(opts.exerciseId || '').trim(),
      opts.exam.trim().toLowerCase(),
      opts.subject.trim().toLowerCase(),
      opts.topic.trim().toLowerCase(),
      String(Math.min(20, Math.max(3, Number(opts.count) || 5))),
    ].join('|');
    return `quiz_pack:${crypto.createHash('sha1').update(raw).digest('hex')}`;
  }

  async function getOrGenerateQuizPack(opts: {
    exerciseId?: string;
    subject: string;
    exam: string;
    topic: string;
    count: number;
    skipCache?: boolean;
  }): Promise<{ source: string; questions: any[] }> {
    const cacheKey = makeQuizCacheKey(opts);
    if (!opts.skipCache) {
      const mem = quizPackServerCache.get(cacheKey);
      if (mem && Date.now() - mem.savedAt < QUIZ_PACK_MEMORY_TTL_MS && mem.questions.length > 0) {
        return { source: mem.source, questions: mem.questions };
      }
      const vault = readVaultJson<{ source: string; questions: any[] }>(cacheKey, QUIZ_PACK_VAULT_TTL_MS);
      if (vault?.data?.questions && Array.isArray(vault.data.questions) && vault.data.questions.length > 0) {
        quizPackServerCache.set(cacheKey, {
          source: vault.data.source || 'ai-aligned',
          questions: vault.data.questions,
          savedAt: Date.now(),
        });
        return { source: vault.data.source || 'ai-aligned', questions: vault.data.questions };
      }
    }

    const existing = !opts.skipCache ? quizPackInFlight.get(cacheKey) : undefined;
    if (existing) return existing;

    const work = (async () => {
      const questions = await generateMcqQuestionsViaGemini({
        subject: opts.subject,
        exam: opts.exam,
        topic: opts.topic,
        count: opts.count,
      });
      const pack = { source: 'ai-aligned', questions };
      quizPackServerCache.set(cacheKey, { ...pack, savedAt: Date.now() });
      writeVaultJson(cacheKey, pack);
      return pack;
    })().finally(() => {
      quizPackInFlight.delete(cacheKey);
    });

    if (!opts.skipCache) {
      quizPackInFlight.set(cacheKey, work);
    }
    return work;
  }

  // 1. AI Mock Test Generator
  app.post('/api/ai/generate-test', async (req, res) => {
    try {
      const { subject = 'Physics', exam = 'IIT-JEE', topic = 'General Concepts', count = 5, fresh = false } = req.body || {};
      const pack = await getOrGenerateQuizPack({
        subject: String(subject),
        exam: String(exam),
        topic: String(topic),
        count: Number(count) || 5,
        skipCache: Boolean(fresh),
      });
      return res.json({ success: true, questions: pack.questions });
    } catch (err: any) {
      const formatted = formatGeminiError(err, 'AI Practice Test');
      return res.status(formatted.status).json({
        success: false,
        message: formatted.message,
      });
    }
  });

  // 2. PW Community Feed (Announcements + Forum/Teacher Channels from StudyParcham & PenPencil)
  app.get('/api/pw/community', async (req, res) => {
    try {
      const rawIds = String(req.query.batchIds || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const batchIds = Array.from(
        new Set(
          rawIds.length > 0
            ? rawIds.slice(0, 5)
            : ['65d862392b1da90018ad8f3b', '65d75d320531c20018ade9bb', '676e4dee1ec923bc192f38c9']
        )
      );

      const userToken = getUserToken(req);
      const channels: any[] = [];
      const posts: any[] = [];
      const seenPostIds = new Set<string>();

      await Promise.all(
        batchIds.map(async (bId) => {
          const [details, notifsRes, chnlRes] = await Promise.all([
            getStudyParchamBatchDetails(bId).then(async (d) => {
              if (d) return d;
              const pub = await fetchPublicPenPencilRaw(`/v3/batches/${encodeURIComponent(bId)}/details?type=EXPLORE_LEAD`);
              return pub.ok ? pub.data?.data : null;
            }),
            callStudyParchamPw('pw_notifs', { batchId: bId, page: 1, limit: 12 }).then(async (r) => {
              if (r.ok && Array.isArray(r.data)) return r.data;
              const raw = await fetchVidcloudApiRaw(`/v1/batches/${encodeURIComponent(bId)}/announcement?page=1`, userToken);
              return raw.ok && Array.isArray(raw.data?.data) ? raw.data.data : [];
            }),
            callStudyParchamPw('pw_com_chnl', { batchId: bId }),
          ]);

          const batchName = details?.name || `Batch ${bId.slice(-6)}`;
          channels.push({ batchId: bId, batchName });

          // Official batch announcements -> posts
          for (const ann of notifsRes || []) {
            const text = stripHtmlAndDecode(String(ann?.announcement || ann?.title || ann?.description || ''));
            if (!text) continue;
            const postId = ann?._id ? `${bId}:ann:${String(ann._id)}` : `ann-${bId}-${posts.length}`;
            if (seenPostIds.has(postId)) continue;
            seenPostIds.add(postId);
            const att = ann?.attachment ? normalizeAttachment(ann.attachment) : null;
            posts.push({
              id: postId,
              batchId: bId,
              batchName,
              type: String(ann?.type || 'Batch Notice'),
              announcement: text,
              createdAt: ann?.createdAt || ann?.date || '',
              attachmentUrl: att?.resolvedUrl || undefined,
              attachmentName: att?.name || (att?.resolvedUrl ? 'Notice Attachment.pdf' : undefined),
            });
          }

          // Teacher feed / community channel posts
          const chList: any[] = chnlRes.ok && Array.isArray(chnlRes.data) ? chnlRes.data : [];
          const feedCh = chList.find((c) => c?.type === 'feed') || chList[0];
          if (feedCh?._id) {
            const pRes = await callStudyParchamPw('pw_com_posts', { channelId: feedCh._id, page: 1 });
            const feedPosts: any[] = Array.isArray(pRes.data?.posts) ? pRes.data.posts : [];
            for (const fp of feedPosts.slice(0, 8)) {
              const cleanText = stripHtmlAndDecode(String(fp?.description || fp?.text || fp?.title || ''));
              if (!cleanText) continue;
              const postId = fp?._id ? `${bId}:fp:${String(fp._id)}` : `fp-${bId}-${posts.length}`;
              if (seenPostIds.has(postId)) continue;
              seenPostIds.add(postId);
              const att = fp?.attachment ? normalizeAttachment(fp.attachment) : null;
              posts.push({
                id: postId,
                batchId: bId,
                batchName,
                type: feedCh?.name?.trim() || 'Community Feed',
                announcement: cleanText,
                createdAt: fp?.createdAt || '',
                attachmentUrl: att?.resolvedUrl || undefined,
                attachmentName: att?.name || undefined,
              });
            }
          }
        })
      );

      posts.sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
      return res.json({ success: true, channels, posts });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to load community feed' });
    }
  });

  // 3. PW Batch Tests & DPP/DHA Quizzes (via StudyParcham + PenPencil, cached)
  app.get('/api/pw/quizzes', async (req, res) => {
    const batchId = String(req.query.batchId || '').trim();
    const requestedSubjectSlug = String(req.query.subjectSlug || '').trim();
    const requestedTopicId = String(req.query.topicId || '').trim();
    if (!batchId) {
      return res.status(400).json({ success: false, message: 'batchId is required' });
    }

    const cacheKey = `${batchId}:${requestedSubjectSlug}:${requestedTopicId}`;
    const memHit = pwQuizzesServerCache.get(cacheKey);
    if (memHit && Date.now() - memHit.savedAt < PW_QUIZZES_CACHE_TTL_MS) {
      res.setHeader('X-Quiz-Cache', 'HIT');
      return res.json(memHit.data);
    }

    const existingFlight = pwQuizzesInFlight.get(cacheKey);
    if (existingFlight) {
      try {
        const data = await existingFlight;
        return res.json(data);
      } catch (err: any) {
        return res.status(500).json({ success: false, message: err?.message || 'Failed to load batch quizzes' });
      }
    }

    const work = (async () => {
      const [details, testsRes] = await Promise.all([
        getStudyParchamBatchDetails(batchId).then(async (d) => {
          if (d) return d;
          const pub = await fetchPublicPenPencilRaw(`/v3/batches/${encodeURIComponent(batchId)}/details?type=EXPLORE_LEAD`);
          return pub.ok ? pub.data?.data : null;
        }),
        callStudyParchamPw('pw_test_lst', { batchId, limit: 100 }, 'GET', null, 5500),
      ]);

      const rawSubjects: any[] = Array.isArray(details?.subjects) ? details.subjects : [];
      const seenSubjects = new Set<string>();
      const subjects = rawSubjects
        .filter((s) => {
          if (!s?._id || /notice|guidance|orientation|planner/i.test(String(s.subject || ''))) return false;
          const sid = String(s._id);
          if (seenSubjects.has(sid)) return false;
          seenSubjects.add(sid);
          return true;
        })
        .map((s) => ({
          _id: String(s._id),
          subject: String(s.subject || s.name || 'Subject'),
          slug: String(s.slug || s._id),
        }));

      const activeSubject =
        subjects.find((s) => s.slug === requestedSubjectSlug || s._id === requestedSubjectSlug) ||
        subjects[0] ||
        null;

      // Official Batch Tests from pw_test_lst
      const rawTests: any[] = testsRes.ok && Array.isArray(testsRes.data) ? testsRes.data : [];
      const seenTestIds = new Set<string>();
      const officialTests = rawTests
        .filter((t: any) => {
          if (!t?._id) return false;
          const tid = String(t._id);
          if (seenTestIds.has(tid)) return false;
          seenTestIds.add(tid);
          return true;
        })
        .map((t: any) => {
          const pdfAtt = t?.questionFileId ? normalizeAttachment(t.questionFileId) : null;
          return {
            id: String(t._id),
            exerciseId: String(t.exerciseId || t._id),
            title: String(t.name || t.title || 'Batch Test'),
            category: String(t.currentType || t.type || 'Official Test'),
            batchId,
            batchName: details?.name || 'PW Batch',
            subjectName: t?.subjectId?.name || 'Full Syllabus',
            syllabus: stripHtmlAndDecode(String(t.description || t.syllabus || '')).slice(0, 220),
            totalQuestions: Number(t.totalQuestions || 30),
            totalMarks: Number(t.totalMarks || 120),
            maxDuration: Number(t.maxDuration || 60),
            startTime: t.startTime || '',
            status: String(t.tag1 || t.testActivityStatus || 'Available'),
            pdfUrl: pdfAtt?.resolvedUrl || undefined,
            pdfName: pdfAtt?.name || undefined,
            isOfficial: true,
          };
        });

      let topics: Array<{ _id: string; name: string; exercises: number }> = [];
      const quizzes: any[] = [];
      const seenQuizIds = new Set<string>();

      if (activeSubject) {
        const topicsRes = await callStudyParchamPw(
          'pw_sub_topics',
          {
            batchId,
            subjectId: activeSubject._id,
            page: 1,
            tagType: 'UNITS',
            limit: 50,
          },
          'GET',
          null,
          4500
        );
        const rawTopics: any[] = topicsRes.ok && Array.isArray(topicsRes.data) ? topicsRes.data : [];
        const seenTopics = new Set<string>();
        topics = rawTopics
          .filter((t) => {
            if (!t?._id) return false;
            const tid = String(t._id);
            if (seenTopics.has(tid)) return false;
            seenTopics.add(tid);
            return true;
          })
          .map((t) => ({
            _id: String(t._id),
            name: String(t.name || 'Chapter'),
            exercises: Number(t.exercises || 0),
          }));

        const targetTopics = requestedTopicId
          ? topics.filter((t) => t._id === requestedTopicId)
          : topics.filter((t) => t.exercises > 0).slice(0, 8);

        await Promise.all(
          targetTopics.map(async (topic) => {
            const dppRes = await callStudyParchamPw(
              'pw_dpp_lst',
              {
                page: 1,
                batchId,
                subjectId: activeSubject._id,
                chapterId: topic._id,
                limit: 20,
              },
              'GET',
              null,
              3500
            );
            const dppList: any[] = dppRes.ok && Array.isArray(dppRes.data) ? dppRes.data : [];
            for (const item of dppList) {
              const testObj = item?.dppQuizDetails?.test || item?.exerciseDetails || item;
              const qId = String(testObj?._id || item?._id || '');
              if (!qId || qId === '0') continue;
              const compositeId = `${topic._id}-${qId}`;
              if (seenQuizIds.has(compositeId)) continue;
              seenQuizIds.add(compositeId);
              quizzes.push({
                id: compositeId,
                exerciseId: qId,
                title: String(testObj?.name || testObj?.title || item?.topic || `${topic.name} DPP Quiz`),
                batchId,
                batchName: details?.name || 'PW Batch',
                subjectName: activeSubject.subject,
                topicId: topic._id,
                topicName: topic.name,
                totalQuestions: Number(testObj?.totalQuestions || 10),
                totalMarks: Number(testObj?.totalMarks || 40),
                isDha: Boolean(item?.type === 'DPP_QUIZ' || /dha|dpp/i.test(String(testObj?.name || ''))),
              });
            }
          })
        );
      }

      const payload = {
        success: true,
        subjects,
        activeSubjectSlug: activeSubject?.slug || '',
        topics,
        quizzes,
        officialTests,
      };
      pwQuizzesServerCache.set(cacheKey, { data: payload, savedAt: Date.now() });
      return payload;
    })().finally(() => {
      pwQuizzesInFlight.delete(cacheKey);
    });

    pwQuizzesInFlight.set(cacheKey, work);
    try {
      const payload = await work;
      return res.json(payload);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to load batch quizzes' });
    }
  });

  app.post('/api/pw/quiz-start', async (req, res) => {
    try {
      const {
        exerciseId,
        batchName = 'PW Batch',
        subjectName = 'Physics',
        topicName = 'Practice Questions',
        title = 'Chapter Test',
        count = 8,
      } = req.body || {};

      const safeCount = Math.min(12, Math.max(5, Number(count) || 8));
      const userToken = getUserToken(req);

      // 1. Try real PenPencil exercise questions if userToken is available & exerciseId exists (capped at 2.2s)
      if (exerciseId && userToken) {
        const exRes = await Promise.race([
          fetchPenPencilWithToken(
            PENPENCIL_API_BASE,
            `/v1/exercises/${encodeURIComponent(String(exerciseId))}/start`,
            userToken
          ),
          new Promise<any>((resolve) => setTimeout(() => resolve({ ok: false }), 2200)),
        ]);
        const rawQs: any[] = Array.isArray(exRes?.data?.data?.questions)
          ? exRes.data.data.questions
          : Array.isArray(exRes?.data?.questions)
          ? exRes.data.questions
          : [];
        if (exRes?.ok && rawQs.length > 0) {
          const normalized = rawQs.slice(0, 25).map((q: any) => {
            const qText = stripHtmlAndDecode(String(q?.texts?.en || q?.question || q?.title || 'Question'));
            const opts: string[] = Array.isArray(q?.options)
              ? q.options.map((o: any) => stripHtmlAndDecode(String(o?.texts?.en || o?.text || o || ''))).slice(0, 4)
              : ['Option A', 'Option B', 'Option C', 'Option D'];
            const solIds = new Set(Array.isArray(q?.solutions) ? q.solutions.map(String) : []);
            let correctIdx = Array.isArray(q?.options)
              ? q.options.findIndex((o: any) => o?.isCorrect || solIds.has(String(o?._id)))
              : 0;
            if (correctIdx < 0) correctIdx = 0;
            return {
              question: qText,
              options: opts.length >= 2 ? opts : ['Option A', 'Option B', 'Option C', 'Option D'],
              correctIndex: correctIdx,
              explanation: stripHtmlAndDecode(String(q?.solutionDescription?.en || q?.explanation || 'Official PW exercise question.')),
              topic: topicName,
            };
          });
          return res.json({ success: true, source: 'penpencil', questions: normalized });
        }
      }

      // 2. Fast cached/in-memory/vault exam-aligned CBT questions (with ThinkingLevel.LOW cold fallback)
      const pack = await getOrGenerateQuizPack({
        exerciseId: exerciseId ? String(exerciseId) : undefined,
        subject: String(subjectName),
        exam: String(batchName),
        topic: `${title} — ${topicName}`,
        count: safeCount,
      });
      return res.json({ success: true, source: pack.source, questions: pack.questions });
    } catch (err: any) {
      const formatted = formatGeminiError(err, 'DPP Quiz Engine');
      return res.status(formatted.status).json({
        success: false,
        message: formatted.message,
      });
    }
  });

  // 4. Khazana Explorer Routes (PenPencil /v1/programs/* + StudyParcham batch fallback)
  async function getKhazanaFallbackDetails(programId: string) {
    const match = CURATED_KHAZANA_PROGRAMS.find((p) => p.programId === programId || p.batchId === programId);
    const batchId = match?.batchId || programId;
    let details = await getStudyParchamBatchDetails(batchId);
    if (!details) {
      const { batches, vidyapeeth } = await getCachedBatches().catch(() => ({ batches: [], vidyapeeth: [] }));
      const catMatch = [...(batches || []), ...(vidyapeeth || [])].find(
        (b: any) => String(b?.batch_id || b?._id || '') === batchId || String(b?.batch_id || b?._id || '') === programId
      );
      if (catMatch || match) {
        details = {
          _id: batchId,
          name: String(catMatch?.name || match?.batchName || match?.title || 'Khazana Vault'),
          subjects: [],
        };
      }
    }
    return { match, batchId, details };
  }

  app.get('/api/khazana/programs', async (req, res) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    const tokens = query ? query.split(/\s+/).filter(Boolean) : [];
    const seen = new Set<string>();
    const results: any[] = [];

    const addProgram = (item: any) => {
      const id = String(item?.programId || item?.batchId || '').trim();
      if (!id || seen.has(id)) return;
      seen.add(id);
      results.push(item);
    };

    try {
      const { batches, vidyapeeth } = await getCachedBatches().catch(() => ({ batches: [], vidyapeeth: [] }));
      const allBatches = [...(batches || []), ...(vidyapeeth || [])];
      const photoById = new Map<string, string>();
      for (const b of allBatches) {
        const id = String(b?.batch_id || b?._id || '').trim();
        if (id && b?.photo) photoById.set(id, String(b.photo));
      }

      for (const prog of CURATED_KHAZANA_PROGRAMS) {
        const hydrated = {
          ...prog,
          photo: prog.photo || photoById.get(prog.batchId) || '',
        };
        if (tokens.length > 0) {
          const hay = `${hydrated.title} ${hydrated.subtitle} ${hydrated.exam} ${hydrated.classLevel} ${hydrated.batchName}`.toLowerCase();
          if (!tokens.every((t) => hay.includes(t))) continue;
        }
        addProgram(hydrated);
      }

      if (tokens.length > 0) {
        for (const b of allBatches) {
          if (results.length >= 60) break;
          const id = String(b?.batch_id || b?._id || '').trim();
          if (!id || seen.has(id)) continue;
          const hay = `${b?.name || ''} ${b?.byName || ''} ${b?.exam || ''} ${b?.class || ''}`.toLowerCase();
          if (!tokens.every((t) => hay.includes(t))) continue;
          addProgram({
            programId: id,
            batchId: id,
            title: String(b?.name || 'StudyStark Khazana'),
            subtitle: String(b?.byName || 'StudyStark Recorded Faculty & Subject Archive'),
            exam: String(b?.exam || 'PW'),
            classLevel: String(b?.class || 'All'),
            batchName: String(b?.name || 'Batch Archive'),
            photo: String(b?.photo || ''),
          });
        }
      } else {
        for (const b of allBatches) {
          if (results.length >= 36) break;
          const id = String(b?.batch_id || b?._id || '').trim();
          if (!id || seen.has(id)) continue;
          const name = String(b?.name || '');
          if (!/khazana|lakshya|arjuna|prayas|yakeen|parishram|manzil|udaan|neev|sankalp/i.test(name)) continue;
          addProgram({
            programId: id,
            batchId: id,
            title: name,
            subtitle: String(b?.byName || 'StudyStark Recorded Faculty & Subject Archive'),
            exam: String(b?.exam || 'PW'),
            classLevel: String(b?.class || 'All'),
            batchName: name,
            photo: String(b?.photo || ''),
          });
        }
      }
    } catch {
      for (const prog of CURATED_KHAZANA_PROGRAMS) {
        addProgram(prog);
      }
    }

    return res.json({ success: true, programs: results });
  });

  app.get('/api/khazana/overview', async (req, res) => {
    const programId = String(req.query.programId || '').trim();
    if (!programId) return res.status(400).json({ success: false, message: 'programId is required' });
    const userToken = getUserToken(req);

    try {
      // Try PenPencil Khazana endpoints first if user token or shared token works
      if (userToken) {
        const [subjRes, teachRes] = await Promise.all([
          fetchPenPencilWithToken(PENPENCIL_API_BASE, `/v1/programs/${encodeURIComponent(programId)}/subjects`, userToken),
          fetchPenPencilWithToken(PENPENCIL_API_BASE, `/v1/programs/${encodeURIComponent(programId)}/teachers?page=1&limit=24`, userToken),
        ]);
        if (subjRes.ok && Array.isArray(subjRes.data?.data) && subjRes.data.data.length > 0) {
          const subjects = subjRes.data.data;
          const teachers = teachRes.ok && Array.isArray(teachRes.data?.data) ? teachRes.data.data : [];
          return res.json({
            success: true,
            name: CURATED_KHAZANA_PROGRAMS.find((p) => p.programId === programId)?.title || 'Khazana Vault',
            subjects,
            subjectPreviews: {},
            teachers,
            paginate: teachRes.data?.paginate || null,
          });
        }
      }

      // StudyParcham batch-backed Khazana Vault fallback (always 200 OK without login)
      const { match, batchId, details } = await getKhazanaFallbackDetails(programId);
      if (!details) {
        return res.status(404).json({ success: false, message: 'Khazana program details not found.' });
      }

      const rawSubjects: any[] = Array.isArray(details.subjects) ? details.subjects : [];
      const filteredRawSubjects = rawSubjects.filter(
        (s) =>
          s?._id &&
          !/notice|guidance|orientation|telegram|webinar|planner|schedule|batch\s*info/i.test(
            String(s.subject || '')
          )
      );
      const effectiveSubjects = filteredRawSubjects.length > 0 ? filteredRawSubjects : rawSubjects.filter((s) => s?._id);

      const subjects = effectiveSubjects.map((s, i) => ({
        _id: String(s._id),
        name: String(s.subject || s.name || 'Subject'),
        value: String(s.slug || s._id),
        displayOrder: i + 1,
      }));

      const teacherMap = new Map<string, any>();
      const subjectPreviews: Record<string, any[]> = {};

      for (const s of effectiveSubjects) {
        if (!s?._id) continue;
        const tList: any[] = Array.isArray(s.teacherIds) ? s.teacherIds : [];
        const chaptersForSubj: any[] = [];
        for (const t of tList) {
          const fullName = [t.firstName, t.lastName].filter(Boolean).join(' ').trim() || 'PW Faculty';
          if (t._id && !teacherMap.has(String(t._id))) {
            teacherMap.set(String(t._id), {
              _id: String(t._id),
              name: fullName,
              firstName: t.firstName,
              lastName: t.lastName,
              subject: s.subject || 'Subject',
              experience: t.experience || 'Senior PW Faculty',
              featuredLine: `${s.subject} · ${details.name}`,
              imageId: t.imageId,
            });
          }
          chaptersForSubj.push({
            _id: `${batchId}:${s._id}:${t._id || 'faculty'}`,
            name: `${s.subject} by ${fullName}`,
            description: `Complete recorded ${s.subject} chapters from ${details.name}`,
            subjectId: { _id: String(s._id), name: String(s.subject) },
            programId,
            teacherName: fullName,
            teacher: { ...t, name: fullName },
            imageId: t.imageId || s.imageId || null,
          });
        }
        if (chaptersForSubj.length === 0) {
          chaptersForSubj.push({
            _id: `${batchId}:${s._id}:all`,
            name: `${s.subject} Full Course`,
            description: `All chapters and lectures for ${s.subject}`,
            subjectId: { _id: String(s._id), name: String(s.subject) },
            programId,
            imageId: s.imageId || null,
          });
        }
        subjectPreviews[String(s._id)] = chaptersForSubj;
      }

      return res.json({
        success: true,
        name: match?.title || details.name || 'Khazana Vault',
        subjects,
        subjectPreviews,
        teachers: Array.from(teacherMap.values()),
        paginate: { totalCount: teacherMap.size },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to load Khazana overview' });
    }
  });

  app.get('/api/khazana/teachers', async (req, res) => {
    const programId = String(req.query.programId || '').trim();
    const { details } = await getKhazanaFallbackDetails(programId);
    const teacherMap = new Map<string, any>();
    for (const s of details?.subjects || []) {
      for (const t of s?.teacherIds || []) {
        if (!t?._id || teacherMap.has(String(t._id))) continue;
        const fullName = [t.firstName, t.lastName].filter(Boolean).join(' ').trim() || 'PW Faculty';
        teacherMap.set(String(t._id), {
          _id: String(t._id),
          name: fullName,
          firstName: t.firstName,
          lastName: t.lastName,
          subject: s.subject,
          experience: t.experience || 'Senior Faculty',
          imageId: t.imageId,
        });
      }
    }
    const teachers = Array.from(teacherMap.values());
    return res.json({ success: true, teachers, paginate: { totalCount: teachers.length } });
  });

  app.get('/api/khazana/subject-chapters', async (req, res) => {
    const programId = String(req.query.programId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const { batchId, details } = await getKhazanaFallbackDetails(programId);
    const subj = (details?.subjects || []).find((s: any) => String(s._id) === subjectId || s.slug === subjectId);
    if (!subj) return res.json({ success: true, chapters: [], paginate: { totalCount: 0 } });

    const tList: any[] = Array.isArray(subj.teacherIds) ? subj.teacherIds : [];
    const chapters =
      tList.length > 0
        ? tList.map((t: any) => {
            const fullName = [t.firstName, t.lastName].filter(Boolean).join(' ').trim() || 'PW Faculty';
            return {
              _id: `${batchId}:${subj._id}:${t._id}`,
              name: `${subj.subject} by ${fullName}`,
              description: `Complete recorded lectures & notes for ${subj.subject}`,
              subjectId: { _id: String(subj._id), name: String(subj.subject) },
              programId,
              teacherName: fullName,
              teacher: { ...t, name: fullName },
              imageId: t.imageId || subj.imageId || null,
            };
          })
        : [
            {
              _id: `${batchId}:${subj._id}:all`,
              name: `${subj.subject} Complete Archive`,
              description: `All chapters & study material for ${subj.subject}`,
              subjectId: { _id: String(subj._id), name: String(subj.subject) },
              programId,
              imageId: subj.imageId || null,
            },
          ];

    return res.json({ success: true, chapters, paginate: { totalCount: chapters.length } });
  });

  app.get('/api/khazana/teacher-chapters', async (req, res) => {
    const programId = String(req.query.programId || '').trim();
    const teacherId = String(req.query.teacherId || '').trim();
    const { batchId, details } = await getKhazanaFallbackDetails(programId);
    const chapters: any[] = [];
    for (const subj of details?.subjects || []) {
      const t = (subj.teacherIds || []).find((x: any) => String(x._id) === teacherId);
      if (!t) continue;
      const fullName = [t.firstName, t.lastName].filter(Boolean).join(' ').trim() || 'PW Faculty';
      chapters.push({
        _id: `${batchId}:${subj._id}:${t._id}`,
        name: `${subj.subject} (${details?.name || 'Archive'})`,
        description: `Taught by ${fullName}`,
        subjectId: { _id: String(subj._id), name: String(subj.subject) },
        programId,
        teacherName: fullName,
        teacher: { ...t, name: fullName },
        imageId: t.imageId || subj.imageId || null,
      });
    }
    return res.json({ success: true, chapters, paginate: { totalCount: chapters.length } });
  });

  app.get('/api/khazana/topics', async (req, res) => {
    const programId = String(req.query.programId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const chapterId = String(req.query.chapterId || '').trim();
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);

    const { batchId } = await getKhazanaFallbackDetails(programId);
    const resolvedSubjId = await resolveStudyParchamSubjectId(batchId, subjectId);
    const tRes = await callStudyParchamPw('pw_sub_topics', {
      batchId,
      subjectId: resolvedSubjId,
      page,
      tagType: 'UNITS',
      limit,
    });
    const rawList: any[] = tRes.ok && Array.isArray(tRes.data) ? tRes.data : [];
    const seenTopicIds = new Set<string>();
    const deduped = rawList
      .filter((t: any) => {
        if (!t?._id) return false;
        const id = String(t._id);
        if (seenTopicIds.has(id)) return false;
        seenTopicIds.add(id);
        return true;
      })
      .map((t: any) => ({
        _id: String(t._id),
        name: String(t.name || 'Chapter'),
        slug: t.slug,
        videos: Number(t.videos || 0),
        notes: Number(t.notes || 0),
        exercises: Number(t.exercises || 0),
      }));

    // Keep video-containing chapters ahead of PDF-only utility chapters (e.g. Mind Maps || Only PDF)
    const videoFirst = [
      ...deduped.filter((t) => t.videos > 0),
      ...deduped.filter((t) => t.videos === 0 && (t.notes > 0 || t.exercises > 0)),
      ...deduped.filter((t) => t.videos === 0 && t.notes === 0 && t.exercises === 0),
    ];

    const topics = videoFirst.map((t, idx) => ({
      ...t,
      chapter: `CH - ${String((page - 1) * limit + idx + 1).padStart(2, '0')}`,
      displayOrder: idx + 1,
      programId,
      subjectId: resolvedSubjId,
      chapterId,
    }));
    return res.json({ success: true, topics, paginate: tRes.raw?.paginate || { totalCount: topics.length } });
  });

  app.get('/api/khazana/sub-topics', async (req, res) => {
    const programId = String(req.query.programId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const chapterId = String(req.query.chapterId || '').trim();
    const topicId = String(req.query.topicId || '').trim();
    return res.json({
      success: true,
      subTopics: [
        { _id: 'videos', name: 'Lectures', displayOrder: 1, programId, subjectId, chapterId, topicId },
        { _id: 'notes', name: 'Class Notes PDF', displayOrder: 2, programId, subjectId, chapterId, topicId },
        { _id: 'DppNotes', name: 'DPP PDF', displayOrder: 3, programId, subjectId, chapterId, topicId },
        { _id: 'DppVideos', name: 'DPP Solutions', displayOrder: 4, programId, subjectId, chapterId, topicId },
      ],
    });
  });

  app.get('/api/khazana/contents', async (req, res) => {
    const programId = String(req.query.programId || '').trim();
    const subjectId = String(req.query.subjectId || '').trim();
    const chapterId = String(req.query.chapterId || '').trim();
    const topicId = String(req.query.topicId || '').trim();
    const subTopicId = String(req.query.subTopicId || 'videos').trim();
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);

    const { batchId } = await getKhazanaFallbackDetails(programId);
    const resolvedSubjId = await resolveStudyParchamSubjectId(batchId, subjectId);
    const contentType = ['videos', 'notes', 'DppNotes', 'DppVideos'].includes(subTopicId) ? subTopicId : 'videos';

    const cRes = await callStudyParchamPw('pw_v2_list', {
      batchId,
      subjectId: resolvedSubjId,
      tagId: topicId,
      contentType,
      page,
      limit,
    });
    const rawItems: any[] = cRes.ok && Array.isArray(cRes.data) ? cRes.data : [];
    const isNotes = contentType === 'notes' || contentType === 'DppNotes';

    const items: any[] = [];
    const seenItemIds = new Set<string>();
    if (isNotes) {
      const normalized = normalizeNoteItems(rawItems);
      for (const note of normalized) {
        const hws: any[] = Array.isArray(note.homeworkIds) ? note.homeworkIds : [];
        for (const hw of hws) {
          for (const att of hw.attachmentIds || []) {
            const uniqueId = `${String(note._id || 'note')}-${String(hw._id || 'hw')}-${String(att._id || items.length)}`;
            if (seenItemIds.has(uniqueId)) continue;
            seenItemIds.add(uniqueId);
            items.push({
              type: 'NOTES',
              data: {
                _id: uniqueId,
                title: hw.topic || note.topic || att.name || 'Notes PDF',
                name: att.name || hw.topic || 'Notes PDF',
                createdAt: note.date || note.startTime,
                programId,
                subjectId: resolvedSubjId,
                chapterId,
                topicId,
                subTopicId,
                fileId: att,
              },
            });
          }
        }
      }
    } else {
      for (const vid of rawItems) {
        const vidId = String(vid._id || `vid-${items.length}`);
        if (seenItemIds.has(vidId)) continue;
        seenItemIds.add(vidId);
        items.push({
          type: 'LECTURE',
          data: {
            _id: vidId,
            title: vid.topic || vid.videoDetails?.name || 'Lecture',
            name: vid.topic || vid.videoDetails?.name || 'Lecture',
            videoType: vid.urlType || 'penpencilvdo',
            videoUrl: vid.url || vid.videoDetails?.videoUrl || vid.videoDetails?.embedCode || '',
            typeId: vid.typeId,
            createdAt: vid.startTime || vid.date,
            programId,
            subjectId: resolvedSubjId,
            chapterId,
            topicId,
            subTopicId,
            videoDetails: vid.videoDetails
              ? {
                  ...vid.videoDetails,
                  _id: vid.videoDetails._id || vid.videoDetails.id || vid._id,
                  id: vid.videoDetails.id || vid.videoDetails._id || vid._id,
                  findKey: vid.videoDetails.findKey || vid.findKey,
                }
              : {
                  _id: vid._id,
                  id: vid._id,
                  findKey: vid.findKey,
                  name: vid.topic,
                  videoUrl: vid.url || '',
                },
          },
        });
      }
    }

    return res.json({ success: true, items, paginate: cRes.raw?.paginate || { totalCount: items.length } });
  });

  // 5. PW Pi Pro OTT Routes (fast curated + pw.studyparcham.in + batch catalog)
  app.get('/api/pi/categories', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=600');
    return res.json({ success: true, categories: PI_CATEGORIES });
  });

  app.get('/api/pi/home', async (req, res) => {
    const goalId = String(req.query.goalId || 'iit-jee');
    const subId = String(req.query.subId || 'all').toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const cacheKey = `${goalId}:${subId}:${q}`;

    const cachedPi = piServerHomeCache.get(cacheKey);
    if (cachedPi && Date.now() - cachedPi.savedAt < PI_HOME_CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');
      return res.json(cachedPi.data);
    }

    try {
      const cat = PI_CATEGORIES.find((c) => c.id === goalId || c.programId === goalId) || PI_CATEGORIES[0];
      const [{ batches }, details] = await Promise.all([
        getCachedBatches(),
        getStudyParchamBatchDetails(cat.programId).catch(() => null),
      ]);

      const examRe =
        cat.id === 'iit-jee'
          ? /jee/i
          : cat.id === 'neet'
          ? /neet|yakeen|arjuna neet|lakshya neet/i
          : cat.id === 'droppers'
          ? /dropper|prayas|yakeen/i
          : cat.id === 'class-12'
          ? /12|lakshya/i
          : cat.id === 'class-11'
          ? /11|arjuna/i
          : cat.id === 'class-9'
          ? /\b9\b|class 9|neev/i
          : cat.id === 'upsc'
          ? /upsc|ias|sankalp|prarambh/i
          : /10|udaan/i;

      const nowMs = Date.now();
      const activeWindowMs = nowMs + 14 * 24 * 60 * 60 * 1000;
      let matchingBatches = batches.filter((b: any) =>
        examRe.test(`${b.name || ''} ${b.exam || ''} ${b.class || ''}`)
      );
      if (q) {
        matchingBatches = matchingBatches.filter((b: any) =>
          `${b.name || ''} ${b.exam || ''} ${b.byName || ''}`.toLowerCase().includes(q)
        );
      }

      const seenBatchIds = new Set<string>();
      matchingBatches = matchingBatches
        .filter((b: any) => {
          const bid = String(b?.batch_id || '');
          if (!bid || seenBatchIds.has(bid)) return false;
          seenBatchIds.add(bid);
          return true;
        })
        .sort((a: any, b: any) => {
          const ta = a?.start_date ? Date.parse(a.start_date) : 0;
          const tb = b?.start_date ? Date.parse(b.start_date) : 0;
          const aStarted = Number.isFinite(ta) && ta > 0 && ta <= activeWindowMs ? 1 : 0;
          const bStarted = Number.isFinite(tb) && tb > 0 && tb <= activeWindowMs ? 1 : 0;
          if (aStarted !== bStarted) return bStarted - aStarted;

          const aFutureShell = /\b202[789]\b/.test(String(a?.name || '')) && !aStarted ? 1 : 0;
          const bFutureShell = /\b202[789]\b/.test(String(b?.name || '')) && !bStarted ? 1 : 0;
          if (aFutureShell !== bFutureShell) return aFutureShell - bFutureShell;

          const aPhoto = a?.photo ? 1 : 0;
          const bPhoto = b?.photo ? 1 : 0;
          if (aPhoto !== bPhoto) return bPhoto - aPhoto;
          return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
        });

      const teachers: any[] = [];
      const teacherSeen = new Set<string>();
      const conceptPlaylists: any[] = [];
      const playlistSeen = new Set<string>();

      for (const s of details?.subjects || []) {
        const sName = String(s.subject || 'Subject');
        if (/notice|guidance|orientation/i.test(sName)) continue;
        if (subId !== 'all' && !sName.toLowerCase().includes(subId)) continue;
        if (q && !sName.toLowerCase().includes(q) && !String(details?.name || '').toLowerCase().includes(q)) continue;

        const firstTeacher = (s.teacherIds || [])[0];
        const tName = firstTeacher
          ? [firstTeacher.firstName, firstTeacher.lastName].filter(Boolean).join(' ').trim()
          : 'PW Faculty';
        const poster =
          (s.imageId?.baseUrl && s.imageId?.key ? `${s.imageId.baseUrl}${s.imageId.key}` : '') || cat.icon;

        const plId = `${cat.programId}:${s._id}`;
        if (!playlistSeen.has(plId)) {
          playlistSeen.add(plId);
          conceptPlaylists.push({
            id: plId,
            type: 'batch' as const,
            programId: cat.programId,
            subjectId: String(s._id),
            batchId: cat.programId,
            subjectName: sName,
            title: `${sName} — ${details?.name || cat.name}`,
            subtitle: `Complete Chapterwise Concept Series (${s.lectureCount || s.tagCount || 'HD'} Videos)`,
            teacherName: tName,
            teacherId: firstTeacher?._id ? String(firstTeacher._id) : undefined,
            poster,
            backdrop: poster,
            tag: 'CONCEPT SERIES',
            year: '2026',
          });
        }

        for (const t of s.teacherIds || []) {
          if (!t?._id || teacherSeen.has(String(t._id))) continue;
          teacherSeen.add(String(t._id));
          const fullName = [t.firstName, t.lastName].filter(Boolean).join(' ').trim() || 'PW Faculty';
          const img = t.imageId?.baseUrl && t.imageId?.key ? `${t.imageId.baseUrl}${t.imageId.key}` : cat.icon;
          teachers.push({
            id: String(t._id),
            name: fullName,
            subject: sName,
            experience: t.experience || 'Star Faculty',
            featuredLine: `${sName} · ${details?.name || cat.name}`,
            image: img,
            programId: cat.programId,
          });
        }
      }

      const toSeries = (b: any, tag: string) => ({
        id: String(b.batch_id),
        type: 'batch' as const,
        programId: String(b.batch_id),
        batchId: String(b.batch_id),
        subjectName: b.exam || cat.name,
        title: String(b.name || 'Batch Series'),
        subtitle: String(b.byName || cat.tagline),
        teacherName: b.language || 'Hinglish',
        poster: b.photo || cat.icon,
        backdrop: b.photo || cat.icon,
        tag,
        year: b.start_date ? String(b.start_date).slice(0, 4) : '2026',
      });

      const curatedMatches = CURATED_KHAZANA_PROGRAMS.filter(
        (kp) =>
          kp.programId === cat.programId ||
          examRe.test(`${kp.title} ${kp.exam} ${kp.classLevel} ${kp.batchName}`)
      )
        .filter((kp) =>
          !q || `${kp.title} ${kp.subtitle} ${kp.batchName}`.toLowerCase().includes(q)
        )
        .map((kp, i) => ({
          id: kp.programId,
          type: 'batch' as const,
          programId: kp.programId,
          batchId: kp.batchId,
          subjectName: kp.exam || cat.name,
          title: kp.batchName,
          subtitle: kp.subtitle,
          teacherName: 'Star PW Faculty',
          poster: kp.photo || cat.icon,
          backdrop: kp.photo || cat.icon,
          tag: i === 0 ? '#1 TRENDING' : 'VERIFIED VAULT',
          year: '2026',
        }));

      const curatedIds = new Set(curatedMatches.map((m) => m.programId));
      const extraActiveSeries = matchingBatches
        .filter((b: any) => !curatedIds.has(String(b.batch_id)))
        .map((b: any, i: number) => toSeries(b, `#${curatedMatches.length + i + 1} TRENDING`));

      const top10Series = [...curatedMatches, ...extraActiveSeries].slice(0, 10);
      const latestSeries = [
        ...matchingBatches.slice(0, 10).map((b: any) => toSeries(b, 'LATEST')),
        ...curatedMatches,
      ]
        .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
        .slice(0, 12);
      const heroSlides = (conceptPlaylists.length > 0 ? conceptPlaylists : top10Series).slice(0, 5);

      // Fetch up to 8 1-tap playable Quick Concept Shots across top 2 matching concept playlists
      let quickShots: any[] = [];
      const leadPlaylists = conceptPlaylists.filter((pl) => pl.subjectId).slice(0, 2);
      if (leadPlaylists.length > 0 && !q) {
        quickShots = await Promise.race([
          (async () => {
            try {
              const perPlaylist = await Promise.all(
                leadPlaylists.map(async (pl) => {
                  try {
                    const tRes = await callStudyParchamPw(
                      'pw_sub_topics',
                      {
                        batchId: cat.programId,
                        subjectId: pl.subjectId,
                        page: 1,
                        tagType: 'UNITS',
                        limit: 12,
                      },
                      'GET',
                      null,
                      1700
                    );
                    const tList: any[] = tRes.ok && Array.isArray(tRes.data) ? tRes.data : [];
                    const activeTopic = tList.find((t) => (t?.videos || 0) > 0) || tList[0];
                    if (!activeTopic?._id) return [];
                    const vRes = await callStudyParchamPw(
                      'pw_v2_list',
                      {
                        batchId: cat.programId,
                        subjectId: pl.subjectId,
                        tagId: String(activeTopic._id),
                        contentType: 'videos',
                        page: 1,
                        limit: 4,
                      },
                      'GET',
                      null,
                      1700
                    );
                    const out: any[] = [];
                    for (const vid of vRes.ok && Array.isArray(vRes.data) ? vRes.data.slice(0, 4) : []) {
                      if (!vid?._id) continue;
                      out.push({
                        id: String(vid._id),
                        title: vid.topic || vid.videoDetails?.name || 'Concept Episode',
                        duration: vid.videoDetails?.duration || '',
                        thumb: vid.videoDetails?.image || pl.poster || '',
                        programId: cat.programId,
                        batchId: cat.programId,
                        subjectId: pl.subjectId,
                        topicId: String(activeTopic._id),
                        topicName: `${pl.subjectName} · ${activeTopic.name || 'Concept'}`,
                        findKey: vid.videoDetails?.findKey,
                        videoDetailsId: vid.videoDetails?._id || vid.videoDetails?.id,
                        videoType: vid.urlType || 'new',
                        rawVideoUrl: vid.url || vid.videoDetails?.videoUrl || vid.videoDetails?.embedCode || '',
                      });
                    }
                    return out;
                  } catch {
                    return [];
                  }
                })
              );
              const merged = perPlaylist.flat();
              const seenShot = new Set<string>();
              const dedupedShots = merged.filter((s) => {
                if (!s?.id || seenShot.has(s.id)) return false;
                seenShot.add(s.id);
                return true;
              });
              if (dedupedShots[0]) {
                void resolveStudyParchamVideoStream({
                  batchId: cat.programId,
                  subjectId: dedupedShots[0].subjectId,
                  videoId: dedupedShots[0].id,
                  findKey: dedupedShots[0].findKey,
                  videoDetailsId: dedupedShots[0].videoDetailsId,
                }).catch(() => {});
              }
              return dedupedShots.slice(0, 8);
            } catch {
              return [];
            }
          })(),
          new Promise<any[]>((resolve) => setTimeout(() => resolve([]), 2200)),
        ]);
      }

      const quizCards = (cat.subcategories || [])
        .filter((sc) => sc.id !== 'all')
        .map((sc, i) => ({
          id: `pi-q-${cat.id}-${sc.id}`,
          title: `${cat.name} ${sc.name} High-Yield Sprint`,
          subject: sc.name,
          questionsCount: 8,
          durationMinutes: 12,
          badge: i === 0 ? 'HOT' : 'CBT',
          batchId: cat.programId,
        }));

      const payload = {
        success: true,
        category: cat,
        subcategories: cat.subcategories,
        activeSubId: subId,
        heroSlides,
        top10Series,
        teachers: teachers.slice(0, 14),
        latestSeries,
        conceptPlaylists,
        quickShots,
        quizCards,
      };
      piServerHomeCache.set(cacheKey, { data: payload, savedAt: Date.now() });

      // Silently pre-warm top Quiz of the Day pack in background so clicking Attempt is instant
      if (quizCards[0] && process.env.GEMINI_API_KEY) {
        const leadCard = quizCards[0];
        void getOrGenerateQuizPack({
          subject: leadCard.subject,
          exam: cat.name || 'PW Pi Pro',
          topic: `${leadCard.title} — ${leadCard.title}`,
          count: leadCard.questionsCount || 8,
        }).catch(() => {});
      }

      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');
      return res.json(payload);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to load Pi OTT home' });
    }
  });

  app.get('/api/pi/series', async (req, res) => {
    const rawSeriesId = String(req.query.seriesId || '').trim();
    const programId = String(req.query.programId || rawSeriesId.split(':')[0] || '').trim();
    const requestedSubjectId = String(req.query.subjectId || rawSeriesId.split(':')[1] || '').trim();
    const requestedTopicId = String(req.query.topicId || '').trim();
    const userToken = getUserToken(req);

    if (!programId) return res.status(400).json({ success: false, message: 'seriesId is required' });

    try {
      let details = await getStudyParchamBatchDetails(programId);
      if ((!details || !Array.isArray(details?.subjects) || details.subjects.length === 0) && userToken) {
        const ppDet = await fetchPenPencilWithToken(
          PENPENCIL_API_BASE,
          `/v3/batches/${encodeURIComponent(programId)}/details`,
          userToken
        ).catch(() => null);
        if (ppDet?.ok && ppDet.data?.data) {
          details = ppDet.data.data;
        }
      }

      const rawSubjects: any[] = Array.isArray(details?.subjects) ? details.subjects : [];
      const seenPiSubjects = new Set<string>();
      const subjects = rawSubjects
        .filter((s) => {
          if (!s?._id || /notice|guidance|orientation/i.test(String(s.subject || ''))) return false;
          const sid = String(s._id);
          if (seenPiSubjects.has(sid)) return false;
          seenPiSubjects.add(sid);
          return true;
        })
        .map((s) => ({
          id: String(s._id),
          slug: String(s.slug || s._id),
          name: String(s.subject || 'Subject'),
        }));

      const activeSubj =
        subjects.find((s) => s.id === requestedSubjectId || s.slug === requestedSubjectId) || subjects[0] || null;

      let topics: Array<{ id: string; name: string; videos?: number }> = [];
      let activeTopicId = requestedTopicId;
      const episodes: any[] = [];
      const dppEpisodes: any[] = [];
      let notes: any[] = [];

      if (activeSubj) {
        let tList: any[] = [];
        const tRes = await callStudyParchamPw('pw_sub_topics', {
          batchId: programId,
          subjectId: activeSubj.id,
          page: 1,
          tagType: 'UNITS',
          limit: 50,
        });
        if (tRes.ok && Array.isArray(tRes.data) && tRes.data.length > 0) {
          tList = tRes.data;
        } else {
          const tResAlt = await callStudyParchamPw('pw_sub_topics', {
            batchId: programId,
            subjectId: activeSubj.id,
            page: 1,
            limit: 50,
          });
          if (tResAlt.ok && Array.isArray(tResAlt.data) && tResAlt.data.length > 0) {
            tList = tResAlt.data;
          }
        }

        if (tList.length === 0) {
          const ppTopics = await fetchVidcloudApiRaw(
            `/v2/batches/${encodeURIComponent(programId)}/subject/${encodeURIComponent(activeSubj.slug || activeSubj.id)}/topics?page=1`,
            userToken
          ).catch(() => null);
          if (ppTopics?.ok && Array.isArray(ppTopics.data?.data)) {
            tList = ppTopics.data.data;
          }
        }

        const seenPiTopics = new Set<string>();
        topics = tList
          .filter((t) => {
            if (!t?._id) return false;
            const tid = String(t._id);
            if (seenPiTopics.has(tid)) return false;
            seenPiTopics.add(tid);
            return true;
          })
          .map((t) => ({
            id: String(t._id),
            name: String(t.name || 'Chapter'),
            videos: Number(t.videos || 0),
          }));

        const chosenTopic =
          topics.find((t) => t.id === requestedTopicId) ||
          topics.find((t) => (t.videos || 0) > 0) ||
          topics[0];
        activeTopicId = chosenTopic?.id || '';

        if (activeTopicId) {
          const [vRes, dppRes, nRes] = await Promise.all([
            callStudyParchamPw('pw_v2_list', {
              batchId: programId,
              subjectId: activeSubj.id,
              tagId: activeTopicId,
              contentType: 'videos',
              page: 1,
              limit: 30,
            }),
            callStudyParchamPw('pw_v2_list', {
              batchId: programId,
              subjectId: activeSubj.id,
              tagId: activeTopicId,
              contentType: 'DppVideos',
              page: 1,
              limit: 20,
            }),
            callStudyParchamPw('pw_v2_list', {
              batchId: programId,
              subjectId: activeSubj.id,
              tagId: activeTopicId,
              contentType: 'notes',
              page: 1,
              limit: 20,
            }),
          ]);

          let rawVideos: any[] = vRes.ok && Array.isArray(vRes.data) ? vRes.data : [];
          if (rawVideos.length === 0) {
            const ppVids = await fetchVidcloudApiRaw(
              `/v2/batches/${encodeURIComponent(programId)}/subject/${encodeURIComponent(
                activeSubj.slug || activeSubj.id
              )}/contents?tag=${encodeURIComponent(activeTopicId)}&contentType=videos&page=1`,
              userToken
            ).catch(() => null);
            if (ppVids?.ok && Array.isArray(ppVids.data?.data)) {
              rawVideos = ppVids.data.data;
            }
          }

          const seenEpisodes = new Set<string>();
          for (const vid of rawVideos) {
            const epId = String(vid._id || `ep-${episodes.length}`);
            if (seenEpisodes.has(epId)) continue;
            seenEpisodes.add(epId);
            episodes.push({
              id: epId,
              title: vid.topic || vid.videoDetails?.name || 'Concept Episode',
              duration: vid.videoDetails?.duration || '',
              thumb: vid.videoDetails?.image || '',
              programId,
              batchId: programId,
              subjectId: activeSubj.id,
              topicId: activeTopicId,
              topicName: chosenTopic?.name || activeSubj.name,
              findKey: vid.videoDetails?.findKey,
              videoDetailsId: vid.videoDetails?._id || vid.videoDetails?.id,
              videoType: vid.urlType || 'new',
              rawVideoUrl: vid.url || vid.videoDetails?.videoUrl || vid.videoDetails?.embedCode || '',
            });
          }

          const seenDpp = new Set<string>();
          for (const vid of dppRes.ok && Array.isArray(dppRes.data) ? dppRes.data : []) {
            const dId = String(vid._id || `dpp-${dppEpisodes.length}`);
            if (seenDpp.has(dId)) continue;
            seenDpp.add(dId);
            dppEpisodes.push({
              id: dId,
              title: vid.topic || vid.videoDetails?.name || 'DPP Solution Video',
              duration: vid.videoDetails?.duration || '',
              thumb: vid.videoDetails?.image || '',
              programId,
              batchId: programId,
              subjectId: activeSubj.id,
              topicId: activeTopicId,
              topicName: `${chosenTopic?.name || activeSubj.name} · DPP`,
              findKey: vid.videoDetails?.findKey,
              videoDetailsId: vid.videoDetails?._id || vid.videoDetails?.id,
              videoType: vid.urlType || 'new',
              rawVideoUrl: vid.url || vid.videoDetails?.videoUrl || vid.videoDetails?.embedCode || '',
            });
          }

          notes = nRes.ok && Array.isArray(nRes.data) ? normalizeNoteItems(nRes.data) : [];
        }
      }

      // Fire-and-forget pre-warm Episode 1 stream URL so clicking Play in Pi is instant
      if (episodes[0] && String(episodes[0].videoType || '').toLowerCase() !== 'youtube') {
        void resolveStudyParchamVideoStream({
          batchId: programId,
          subjectId: episodes[0].subjectId,
          videoId: episodes[0].id,
          findKey: episodes[0].findKey,
          videoDetailsId: episodes[0].videoDetailsId,
        }).catch(() => {});
      }

      res.setHeader('Cache-Control', 'public, max-age=45, s-maxage=90, stale-while-revalidate=180');
      return res.json({
        success: true,
        type: 'batch',
        seriesId: rawSeriesId,
        title: details?.name || 'PW Pi Series',
        programId,
        subjectId: activeSubj?.id,
        subjects: subjects.map(({ id, name }) => ({ id, name })),
        activeSubjectId: activeSubj?.id,
        topics,
        activeTopicId,
        episodes,
        dppEpisodes,
        notes,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to load Pi series' });
    }
  });

  app.get('/api/pi/teacher', async (req, res) => {
    const teacherId = String(req.query.teacherId || '').trim();
    const programId = String(req.query.programId || '65d862392b1da90018ad8f3b').trim();

    try {
      const [details, tchRes] = await Promise.all([
        getStudyParchamBatchDetails(programId),
        teacherId ? callStudyParchamPw('pw_tch_prof', { teacherId }) : Promise.resolve(null),
      ]);

      const series: any[] = [];
      const seenSeriesIds = new Set<string>();
      let teacherMeta: any = null;

      for (const s of details?.subjects || []) {
        for (const t of s.teacherIds || []) {
          if (String(t._id) === teacherId || (!teacherMeta && !teacherId)) {
            const fullName = [t.firstName, t.lastName].filter(Boolean).join(' ').trim() || 'PW Faculty';
            const img = t.imageId?.baseUrl && t.imageId?.key ? `${t.imageId.baseUrl}${t.imageId.key}` : '';
            teacherMeta = {
              id: String(t._id || teacherId),
              name: fullName,
              subject: s.subject,
              experience: t.experience || tchRes?.data?.experience || 'Star PW Faculty',
              featuredLine: `${s.subject} · ${details?.name || 'PW Batch'}`,
              image: img,
              programId,
            };
            const poster =
              (s.imageId?.baseUrl && s.imageId?.key ? `${s.imageId.baseUrl}${s.imageId.key}` : '') || img;
            const sId = `${programId}:${s._id}`;
            if (!seenSeriesIds.has(sId)) {
              seenSeriesIds.add(sId);
              series.push({
                id: sId,
                type: 'batch' as const,
                programId,
                subjectId: String(s._id),
                batchId: programId,
                subjectName: s.subject,
                title: `${s.subject} — ${details?.name || 'Series'}`,
                subtitle: `By ${fullName}`,
                teacherName: fullName,
                teacherId: String(t._id),
                poster,
                backdrop: poster,
                tag: 'FACULTY SERIES',
                year: '2025',
              });
            }
          }
        }
      }

      if (!teacherMeta) {
        const d = tchRes?.data;
        teacherMeta = {
          id: teacherId,
          name: d?.teacher_name || 'PW Faculty',
          subject: d?.subject || 'Concept Expert',
          experience: d?.experience || 'Senior Faculty',
          featuredLine: 'PW Pi Pro Mentor',
          image: d?.teacher_profile || '',
          programId,
        };
      }

      // Fetch sample episodes from the teacher's first series
      const playlistVideos: any[] = [];
      const seenPlaylistVideoIds = new Set<string>();
      if (series[0]?.subjectId) {
        const tRes = await callStudyParchamPw('pw_sub_topics', {
          batchId: programId,
          subjectId: series[0].subjectId,
          page: 1,
          tagType: 'UNITS',
          limit: 10,
        });
        const firstTopic = (tRes.data || []).find((t: any) => (t.videos || 0) > 0) || (tRes.data || [])[0];
        if (firstTopic?._id) {
          const vRes = await callStudyParchamPw('pw_v2_list', {
            batchId: programId,
            subjectId: series[0].subjectId,
            tagId: firstTopic._id,
            contentType: 'videos',
            page: 1,
            limit: 8,
          });
          for (const vid of vRes.data || []) {
            const vidId = String(vid._id || `pv-${playlistVideos.length}`);
            if (seenPlaylistVideoIds.has(vidId)) continue;
            seenPlaylistVideoIds.add(vidId);
            playlistVideos.push({
              id: vidId,
              title: vid.topic || vid.videoDetails?.name || 'Lecture',
              duration: vid.videoDetails?.duration || '',
              thumb: vid.videoDetails?.image || '',
              programId,
              batchId: programId,
              subjectId: series[0].subjectId,
              topicId: firstTopic._id,
              topicName: firstTopic.name,
              findKey: vid.videoDetails?.findKey,
              videoDetailsId: vid.videoDetails?._id || vid.videoDetails?.id,
              videoType: vid.urlType || 'new',
              rawVideoUrl: vid.url || vid.videoDetails?.videoUrl || '',
            });
          }
        }
      }

      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=240');
      return res.json({
        success: true,
        teacher: { ...teacherMeta, seriesCount: series.length },
        series,
        playlistVideos,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to load teacher profile' });
    }
  });

  app.post('/api/pi/ask', async (req, res) => {
    try {
      const { query = '', subject = 'Science', mode = 'concept' } = req.body || {};
      if (!String(query).trim()) {
        return res.status(400).json({ success: false, message: 'Please enter a concept or question.' });
      }
      const response = await generateContentWithFallback({
        contents: String(query).trim(),
        config: {
          systemInstruction: `You are PW Pi Concept Solver for ${subject} (mode: ${mode}). Give crisp, accurate explanations, key formulas, units, and a quick exam tip in clean Hinglish/English.`,
        },
      });
      return res.json({ success: true, answer: (response.text || '').trim() });
    } catch (err: any) {
      const formatted = formatGeminiError(err, 'PW Pi Solver');
      return res.status(formatted.status).json({ success: false, message: formatted.message });
    }
  });

  // 6. Offline Lecture Downloader & Quality Inspector (Download Junction unified inspector)
  async function inspectDownloadUrl(params: {
    rawUrl: string;
    refTag: string;
    forceDirectMp4: boolean;
    req: express.Request;
  }): Promise<{ status: number; body: Record<string, any> }> {
    const { rawUrl, refTag, forceDirectMp4, req } = params;
    if (!rawUrl) {
      return { status: 400, body: { success: false, message: 'Video or file URL missing' } };
    }

    const ytMatch = rawUrl.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
    );
    if (ytMatch?.[1]) {
      return {
        status: 200,
        body: {
          success: true,
          mediaType: 'youtube',
          isYoutube: true,
          youtubeUrl: `https://www.youtube.com/watch?v=${ytMatch[1]}`,
          suggestedTitle: 'YouTube Video Lecture',
          durationSecs: 0,
          options: [],
        },
      };
    }

    const unwrapped = unwrapLocalProxyUrl(rawUrl, req);
    let resolvedUrl = applyCachedStudyParchamSig(unwrapped);
    if (!isAllowedProxyHost(resolvedUrl)) {
      return {
        status: 400,
        body: { success: false, message: 'Invalid or disallowed download URL host.' },
      };
    }

    const isNtStream = isStudyCloudPortalRef(refTag, resolvedUrl) || rawUrl.includes('ref=');
    if (isNtStream && !hasValidInstituteMediaAccess(req, refTag)) {
      return {
        status: 401,
        body: {
          success: false,
          code: 'INSTITUTE_LOCKED',
          message: 'Institutes locked hain. Access karne ke liye password enter karein.',
        },
      };
    }
    const streamReferer = isNtStream
      ? resolveStreamReferer(refTag, resolvedUrl)
      : 'https://pw.studyparcham.in/';

    const suggestedTitle = deriveSuggestedTitleFromUrl(resolvedUrl);

    if (
      rawUrl.startsWith('/api/pdf-proxy') ||
      /\.pdf(\?|$)/i.test(resolvedUrl)
    ) {
      let estMb: number | undefined;
      try {
        const probe = await safeProxyFetch(
          resolvedUrl,
          { 'User-Agent': USER_AGENT, Referer: streamReferer, Range: 'bytes=0-0' },
          8000
        );
        const cr = probe.response.headers.get('content-range') || '';
        const cl = probe.response.headers.get('content-length') || '';
        const totalMatch = cr.match(/\/(\d+)$/);
        const totalBytes = totalMatch ? Number(totalMatch[1]) : Number(cl || 0);
        if (totalBytes > 0) {
          estMb = Math.max(0.2, Number((totalBytes / (1024 * 1024)).toFixed(1)));
        }
        await probe.response.body?.cancel().catch(() => {});
      } catch {
        // optional size probe
      }
      return {
        status: 200,
        body: {
          success: true,
          mediaType: 'pdf',
          suggestedTitle,
          durationSecs: 0,
          options: [
            {
              id: 'pdf-doc',
              label: 'PDF Notes / Document',
              subLabel: estMb ? `Offline Vault + Device (${estMb} MB)` : 'Save PDF to Offline Vault & Device',
              qualityTag: 'PDF',
              format: 'pdf',
              url: resolvedUrl,
              estimatedMb: estMb,
              isPdf: true,
            },
          ],
        },
      };
    }

    if (forceDirectMp4 || /\.(mp4|m4a|mp3|webm)(\?|$)/i.test(resolvedUrl)) {
      let estMb: number | undefined;
      const isAudioOnly = /\.(m4a|mp3)(\?|$)/i.test(resolvedUrl);
      try {
        const probe = await safeProxyFetch(
          resolvedUrl,
          { 'User-Agent': USER_AGENT, Referer: streamReferer, Range: 'bytes=0-0' },
          8000
        );
        const cr = probe.response.headers.get('content-range') || '';
        const cl = probe.response.headers.get('content-length') || '';
        const totalMatch = cr.match(/\/(\d+)$/);
        const totalBytes = totalMatch ? Number(totalMatch[1]) : Number(cl || 0);
        if (totalBytes > 0) {
          estMb = Math.max(1, Math.round(totalBytes / (1024 * 1024)));
        }
        await probe.response.body?.cancel().catch(() => {});
      } catch {
        // optional probe
      }

      return {
        status: 200,
        body: {
          success: true,
          mediaType: isAudioOnly ? 'audio' : 'mp4',
          suggestedTitle,
          durationSecs: 0,
          options: isAudioOnly
            ? [
                {
                  id: 'm4a-audio',
                  label: 'Audio Only (M4A)',
                  subLabel: estMb ? `Direct Audio (${estMb} MB)` : 'Direct Audio File',
                  qualityTag: 'Audio',
                  format: 'm4a',
                  url: resolvedUrl,
                  estimatedMb: estMb,
                  isDirectMp4: true,
                },
              ]
            : [
                {
                  id: 'mp4-hd',
                  label: 'HD MP4 Video',
                  subLabel: estMb ? `Original MP4 (${estMb} MB)` : 'Original MP4 Stream',
                  qualityTag: 'HD',
                  format: 'mp4',
                  url: resolvedUrl,
                  estimatedMb: estMb,
                  isDirectMp4: true,
                },
                {
                  id: 'm4a-audio',
                  label: 'Audio Only (M4A)',
                  subLabel: 'Data Saver Revision Audio',
                  qualityTag: 'Audio',
                  format: 'm4a',
                  url: resolvedUrl,
                  isDirectMp4: true,
                },
              ],
        },
      };
    }

    let { response: masterRes, finalUrl } = await safeProxyFetch(
      resolvedUrl,
      { 'User-Agent': USER_AGENT, Referer: streamReferer },
      15000
    );
    resolvedUrl = finalUrl;

    if (masterRes.status === 403 && !isNtStream) {
      const refreshed = await refreshStudyParchamSigForUrl(resolvedUrl);
      if (refreshed && isAllowedProxyHost(refreshed)) {
        resolvedUrl = refreshed;
        const retried = await safeProxyFetch(
          resolvedUrl,
          { 'User-Agent': USER_AGENT, Referer: streamReferer },
          15000
        );
        masterRes = retried.response;
        resolvedUrl = retried.finalUrl;
      }
    }

    if (!masterRes.ok) {
      return {
        status: masterRes.status,
        body: {
          success: false,
          message: `Stream playlist unavailable (${masterRes.status})`,
        },
      };
    }

    const ct = (masterRes.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('application/pdf')) {
      const cl = Number(masterRes.headers.get('content-length') || 0);
      const estMb = cl > 0 ? Math.max(0.2, Number((cl / (1024 * 1024)).toFixed(1))) : undefined;
      await masterRes.body?.cancel().catch(() => {});
      return {
        status: 200,
        body: {
          success: true,
          mediaType: 'pdf',
          suggestedTitle,
          durationSecs: 0,
          options: [
            {
              id: 'pdf-doc',
              label: 'PDF Notes / Document',
              subLabel: estMb ? `Offline Vault + Device (${estMb} MB)` : 'Save PDF to Offline Vault & Device',
              qualityTag: 'PDF',
              format: 'pdf',
              url: resolvedUrl,
              estimatedMb: estMb,
              isPdf: true,
            },
          ],
        },
      };
    }

    if (ct.includes('video/mp4') || ct.includes('audio/')) {
      const cl = Number(masterRes.headers.get('content-length') || 0);
      const estMb = cl > 0 ? Math.max(1, Math.round(cl / (1024 * 1024))) : undefined;
      await masterRes.body?.cancel().catch(() => {});
      return {
        status: 200,
        body: {
          success: true,
          mediaType: 'mp4',
          suggestedTitle,
          durationSecs: 0,
          options: [
            {
              id: 'mp4-hd',
              label: 'HD MP4 Video',
              subLabel: estMb ? `Direct Stream (${estMb} MB)` : 'Direct Video Stream',
              qualityTag: 'HD',
              format: 'mp4',
              url: resolvedUrl,
              estimatedMb: estMb,
              isDirectMp4: true,
            },
            {
              id: 'm4a-audio',
              label: 'Audio Only (M4A)',
              subLabel: 'Data Saver Revision Audio',
              qualityTag: 'Audio',
              format: 'm4a',
              url: resolvedUrl,
              isDirectMp4: true,
            },
          ],
        },
      };
    }

    const text = await masterRes.text();
    const baseParsed = new URL(resolvedUrl);
    const baseDir = `${baseParsed.origin}${baseParsed.pathname.replace(/[^/]+$/, '')}`;
    const sigParams = baseParsed.search ? baseParsed.search.slice(1) : '';

    const attachSig = (u: string) => {
      const abs = u.startsWith('http') ? u : new URL(u, baseDir).toString();
      if (!sigParams) return abs;
      const parsed = new URL(abs);
      if (!parsed.searchParams.has('Signature')) {
        new URLSearchParams(sigParams).forEach((v, k) => {
          if (!parsed.searchParams.has(k)) parsed.searchParams.set(k, v);
        });
      }
      return parsed.toString();
    };

    const lines = text.split(/\r?\n/);
    const variants: Array<{ height: number; bandwidth: number; url: string }> = [];
    let totalDurationSecs = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('#EXTINF:')) {
        const sec = parseFloat(line.slice(8).split(',')[0]);
        if (Number.isFinite(sec)) totalDurationSecs += sec;
      }
      if (line.startsWith('#EXT-X-STREAM-INF:')) {
        const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
        const nameMatch = line.match(/NAME="?(\d{3,4})p"?/i);
        const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
        const height = resMatch
          ? Number(resMatch[1])
          : nameMatch
          ? Number(nameMatch[1])
          : 480;
        const bandwidth = bwMatch ? Number(bwMatch[1]) : 800000;
        const nextLine = (lines[i + 1] || '').trim();
        if (nextLine && !nextLine.startsWith('#')) {
          variants.push({ height, bandwidth, url: attachSig(nextLine) });
        }
      }
    }

    // If duration wasn't in master playlist, sample first variant for accurate ETA/progress
    if (totalDurationSecs === 0 && variants.length > 0 && isAllowedProxyHost(variants[0].url)) {
      try {
        const { response: vRes } = await safeProxyFetch(
          variants[0].url,
          { 'User-Agent': USER_AGENT, Referer: streamReferer },
          10000
        );
        if (vRes.ok) {
          const vTxt = await vRes.text();
          for (const vl of vTxt.split(/\r?\n/)) {
            if (vl.startsWith('#EXTINF:')) {
              const sec = parseFloat(vl.slice(8).split(',')[0]);
              if (Number.isFinite(sec)) totalDurationSecs += sec;
            }
          }
        }
      } catch {
        // optional duration estimate
      }
    }

    variants.sort((a, b) => a.height - b.height);
    const seenH = new Set<number>();
    const options: any[] = [];
    for (const v of variants) {
      if (seenH.has(v.height)) continue;
      seenH.add(v.height);
      const estMb =
        totalDurationSecs > 0
          ? Math.max(5, Math.round((v.bandwidth * totalDurationSecs) / (8 * 1024 * 1024)))
          : undefined;
      options.push({
        id: `mp4-${v.height}p`,
        label: `${v.height}p MP4`,
        subLabel: estMb
          ? `Video + Audio (${formatDurationLabel(totalDurationSecs)} · ~${estMb} MB)`
          : `Video + Audio (${formatDurationLabel(totalDurationSecs)})`,
        qualityTag: `${v.height}p`,
        format: 'mp4',
        url: v.url,
        estimatedMb: estMb,
      });
    }

    if (options.length === 0) {
      options.push({
        id: 'mp4-auto',
        label: 'Standard MP4',
        subLabel: totalDurationSecs > 0 ? `Video + Audio (${formatDurationLabel(totalDurationSecs)})` : 'Video + Audio',
        qualityTag: 'Auto',
        format: 'mp4',
        url: resolvedUrl,
      });
    }

    const audioSrc = variants[0]?.url || resolvedUrl;
    const audioEstMb =
      totalDurationSecs > 0
        ? Math.max(2, Math.round((96000 * totalDurationSecs) / (8 * 1024 * 1024)))
        : undefined;
    options.push({
      id: 'm4a-audio',
      label: 'Audio Only (M4A)',
      subLabel: audioEstMb
        ? `Lightweight Revision Audio (~${audioEstMb} MB)`
        : 'Lightweight Audio Revision',
      qualityTag: 'Audio',
      format: 'm4a',
      url: audioSrc,
      estimatedMb: audioEstMb,
    });

    return {
      status: 200,
      body: {
        success: true,
        mediaType: 'hls',
        suggestedTitle,
        durationSecs: Math.round(totalDurationSecs),
        options,
      },
    };
  }

  app.get('/api/lecture-download/inspect', async (req, res) => {
    try {
      const result = await inspectDownloadUrl({
        rawUrl: String(req.query.hls_url || '').trim(),
        refTag: String(req.query.ref || '').trim(),
        forceDirectMp4: String(req.query.is_direct_mp4 || '') === '1',
        req,
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Inspect failed' });
    }
  });

  app.post('/api/lecture-download/inspect-url', async (req, res) => {
    try {
      const result = await inspectDownloadUrl({
        rawUrl: String(req.body?.url || req.body?.hls_url || '').trim(),
        refTag: String(req.body?.ref || '').trim(),
        forceDirectMp4: Boolean(req.body?.isDirectMp4),
        req,
      });
      return res.status(result.status).json(result.body);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Inspect failed' });
    }
  });

  app.post('/api/lecture-download/start', async (req, res) => {
    try {
      const {
        url = '',
        title = 'Lecture',
        qualityLabel = '720p',
        format = 'mp4',
        durationSecs = 0,
        isDirectMp4 = false,
        ref = '',
      } = req.body || {};
      const resolvedUrl = applyCachedStudyParchamSig(unwrapLocalProxyUrl(String(url), req));
      if (!resolvedUrl || !isAllowedProxyHost(resolvedUrl)) {
        return res.status(400).json({ success: false, message: 'Valid download URL is required' });
      }
      const cleanRefTag = String(ref || '').trim();
      const isNtStream =
        isStudyCloudPortalRef(cleanRefTag, resolvedUrl) || String(url).includes('ref=');
      if (isNtStream && !hasValidInstituteMediaAccess(req, cleanRefTag)) {
        return res.status(401).json({
          success: false,
          code: 'INSTITUTE_LOCKED',
          message: 'Institutes locked hain. Access karne ke liye password enter karein.',
        });
      }

      const jobId = crypto.randomBytes(8).toString('hex');
      const safeTitle =
        String(title)
          .replace(/[/\\?%*:|"<>]/g, '_')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80) || (isNtStream ? 'Institute_Lecture' : 'Study_Lecture');
      const ext = format === 'm4a' ? 'm4a' : 'mp4';
      const fileName = `${safeTitle} (${qualityLabel}).${ext}`;
      const filePath = path.join(os.tmpdir(), `sc_dl_${jobId}.${ext}`);

      const job: ServerDownloadJob = {
        id: jobId,
        fileName,
        filePath,
        status: 'downloading',
        percent: 1,
        downloadedBytes: 0,
        totalDurationSecs: Number(durationSecs) || 0,
        processedSecs: 0,
        createdAt: Date.now(),
      };
      downloadJobs.set(jobId, job);

      const isMp4Input = Boolean(isDirectMp4) || /\.mp4(\?|$)/i.test(resolvedUrl);
      const localPort = Number(process.env.PORT) || req.socket?.localPort || 3000;
      let ffmpegInput = resolvedUrl;
      if (!isMp4Input) {
        try {
          const parsed = new URL(resolvedUrl);
          const rawQ = parsed.search ? parsed.search.slice(1) : '';
          const sigQ = /(Signature=|Policy=|Key-Pair-Id=|Expires=)/i.test(rawQ) ? rawQ : '';
          const effectiveRef = cleanRefTag || (isNtStream ? 'nt' : '');
          const rawProxyUrl = `http://127.0.0.1:${localPort}/api/hls-proxy?url=${encodeURIComponent(
            resolvedUrl
          )}${sigQ ? `&sig=${encodeURIComponent(sigQ)}` : ''}${
            effectiveRef ? `&ref=${encodeURIComponent(effectiveRef)}` : ''
          }`;
          ffmpegInput = isNtStream
            ? signInstituteProxyUrl(rawProxyUrl, effectiveRef, resolvedUrl)
            : rawProxyUrl;
        } catch {
          ffmpegInput = resolvedUrl;
        }
      }

      const ffArgs: string[] = ['-y', '-loglevel', 'error', '-progress', 'pipe:1'];
      if (!isMp4Input) {
        ffArgs.push(
          '-allowed_extensions',
          'ALL',
          '-protocol_whitelist',
          'file,http,https,tcp,tls,crypto'
        );
      }
      ffArgs.push('-i', ffmpegInput);

      if (ext === 'm4a') {
        ffArgs.push('-vn', '-c:a', 'copy');
        if (!isMp4Input) ffArgs.push('-bsf:a', 'aac_adtstoasc');
      } else {
        ffArgs.push('-c', 'copy');
        if (!isMp4Input) ffArgs.push('-bsf:a', 'aac_adtstoasc');
      }
      ffArgs.push('-movflags', '+faststart', filePath);

      const proc = spawn('ffmpeg', ffArgs);
      job.proc = proc;

      let errOut = '';
      proc.stderr.on('data', (d) => {
        errOut += d.toString();
        if (errOut.length > 4000) errOut = errOut.slice(-2000);
      });
      proc.stdout.on('data', (chunk) => {
        const str = chunk.toString();
        const tMatch = str.match(/out_time_us=(\d+)/);
        if (tMatch) {
          const secs = Math.floor(Number(tMatch[1]) / 1_000_000);
          job.processedSecs = secs;
          if (job.totalDurationSecs > 0) {
            job.percent = Math.min(94, Math.max(2, Math.round((secs / job.totalDurationSecs) * 94)));
          } else {
            job.percent = Math.min(90, job.percent + 1);
          }
        }
        try {
          if (fs.existsSync(filePath)) {
            job.downloadedBytes = fs.statSync(filePath).size;
          }
        } catch {
          // ignore
        }
      });

      proc.on('close', (code) => {
        if (job.status === 'cancelled') return;
        try {
          if (fs.existsSync(filePath)) {
            job.downloadedBytes = fs.statSync(filePath).size;
          }
        } catch {
          // ignore
        }
        if (code === 0 && job.downloadedBytes > 0) {
          job.status = 'ready';
          job.percent = 100;
        } else {
          job.status = 'error';
          job.error =
            errOut.trim().slice(-240) ||
            (code === -2
              ? 'Server ffmpeg unavailable — please refresh the app to use the browser downloader.'
              : `ffmpeg exited with code ${code}`);
        }
      });

      proc.on('error', (err: any) => {
        if (job.status === 'cancelled') return;
        job.status = 'error';
        job.error =
          err?.code === 'ENOENT'
            ? 'Server ffmpeg unavailable — please refresh the app to use the browser downloader.'
            : err?.message || 'Failed to launch downloader';
      });

      return res.json({ success: true, jobId, fileName });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to start download' });
    }
  });

  app.get('/api/lecture-download/status/:jobId', (req, res) => {
    const job = downloadJobs.get(req.params.jobId);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Download job not found' });
    }
    return res.json({
      status: job.status,
      percent: job.percent,
      downloadedBytes: job.downloadedBytes,
      totalDurationSecs: job.totalDurationSecs,
      processedSecs: job.processedSecs,
      fileName: job.fileName,
      error: job.error || null,
    });
  });

  app.get('/api/lecture-download/chunk/:jobId', (req, res) => {
    const job = downloadJobs.get(req.params.jobId);
    if (!job || !fs.existsSync(job.filePath)) {
      return res.status(404).send('File not found');
    }
    const stat = fs.statSync(job.filePath);
    const total = stat.size;
    const offset = Math.max(0, Number(req.query.offset || 0));
    const reqLen = Math.min(8 * 1024 * 1024, Math.max(1, Number(req.query.length || 6 * 1024 * 1024)));
    const len = Math.max(0, Math.min(reqLen, total - offset));

    res.setHeader('X-Total-Bytes', String(total));
    res.setHeader('Content-Type', 'application/octet-stream');
    if (len === 0) {
      return res.send(Buffer.alloc(0));
    }
    const buf = Buffer.alloc(len);
    const fd = fs.openSync(job.filePath, 'r');
    try {
      fs.readSync(fd, buf, 0, len, offset);
    } finally {
      fs.closeSync(fd);
    }
    return res.send(buf);
  });

  app.delete('/api/lecture-download/:jobId', (req, res) => {
    const job = downloadJobs.get(req.params.jobId);
    if (job) {
      job.status = 'cancelled';
      try {
        job.proc?.kill('SIGKILL');
      } catch {
        // ignore
      }
      try {
        if (fs.existsSync(job.filePath)) fs.unlinkSync(job.filePath);
      } catch {
        // ignore
      }
      downloadJobs.delete(req.params.jobId);
    }
    return res.json({ success: true });
  });

  // 11. Real Persistent Total XP Leaderboard
  const LEADERBOARD_VAULT_KEY = 'studycloud_xp_leaderboard_v1';

  interface StoredLeaderboardEntry {
    playerId: string;
    name: string;
    exam: string;
    xp: number;
    level: number;
    rank: string;
    completedCount: number;
    currentStreak: number;
    updatedAt: number;
  }

  function readLeaderboardList(): StoredLeaderboardEntry[] {
    const cached = readVaultJson<StoredLeaderboardEntry[]>(LEADERBOARD_VAULT_KEY);
    if (!cached || !Array.isArray(cached.data)) return [];
    return cached.data.filter((item) => item && typeof item.playerId === 'string' && item.playerId.trim().length > 0);
  }

  function sortLeaderboard(list: StoredLeaderboardEntry[]): StoredLeaderboardEntry[] {
    return [...list].sort((a, b) => {
      if (b.xp !== a.xp) return b.xp - a.xp;
      if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
      if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
      return b.updatedAt - a.updatedAt;
    });
  }

  app.get('/api/leaderboard', (req, res) => {
    const examFilter = String(req.query.exam || 'all').trim().toLowerCase();
    const sortedAll = sortLeaderboard(readLeaderboardList());
    const filtered =
      examFilter && examFilter !== 'all'
        ? sortedAll.filter((e) => e.exam.toLowerCase() === examFilter)
        : sortedAll;
    return res.json({
      success: true,
      entries: filtered.slice(0, 100),
      totalStudents: sortedAll.length,
    });
  });

  app.post('/api/leaderboard/sync', (req, res) => {
    try {
      const body = req.body || {};
      const playerId = String(body.playerId || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64);
      if (!playerId) {
        return res.status(400).json({ success: false, message: 'playerId is required' });
      }

      const rawName = String(body.name || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 32);
      const name = rawName || `Scholar ${playerId.slice(-4).toUpperCase()}`;

      const rawExam = String(body.exam || 'All Exams')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 24);
      const exam = rawExam || 'All Exams';

      const xp = Math.max(0, Math.min(500000, Math.floor(Number(body.xp) || 0)));
      const level = Math.max(1, Math.min(999, Math.floor(Number(body.level) || Math.floor(xp / 200) + 1)));
      const completedCount = Math.max(0, Math.min(20000, Math.floor(Number(body.completedCount) || 0)));
      const currentStreak = Math.max(0, Math.min(3650, Math.floor(Number(body.currentStreak) || 0)));
      const rank =
        String(body.rank || 'Beginner Explorer')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 32) || 'Beginner Explorer';

      const current = readLeaderboardList();
      const idx = current.findIndex((item) => item.playerId === playerId);
      const updatedEntry: StoredLeaderboardEntry = {
        playerId,
        name,
        exam,
        xp,
        level,
        rank,
        completedCount,
        currentStreak,
        updatedAt: Date.now(),
      };

      if (idx >= 0) {
        current[idx] = updatedEntry;
      } else {
        current.push(updatedEntry);
      }

      const sorted = sortLeaderboard(current).slice(0, 500);
      writeVaultJson(LEADERBOARD_VAULT_KEY, sorted);

      const myPosition = sorted.findIndex((item) => item.playerId === playerId) + 1;
      return res.json({
        success: true,
        myPosition,
        totalStudents: sorted.length,
        entries: sorted.slice(0, 100),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to sync leaderboard' });
    }
  });

  // ---------------------------------------------------------------------------
  // Mobile OTP Authentication Gateway ("from StudyClouds")
  // ---------------------------------------------------------------------------
  const OTP_HMAC_SECRET =
    process.env.STUDYCLOUD_OTP_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
  const OTP_TTL_MS = 5 * 60 * 1000;
  const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
  const OTP_HOURLY_WINDOW_MS = 60 * 60 * 1000;
  const OTP_MAX_HOURLY_SENDS = 5;
  const OTP_MAX_VERIFY_ATTEMPTS = 5;

  type SmsProvider = 'twilio' | 'fast2sms' | 'msg91';

  interface StoredOtpChallenge {
    e164: string;
    salt: string;
    otpHashHex: string;
    createdAt: number;
    expiresAt: number;
    lastSentAt: number;
    hourlyWindowStart: number;
    hourlyCount: number;
    attempts: number;
    pendingName?: string;
    pendingTargetClass?: string;
    pendingTargetExam?: string;
  }

  interface StoredOtpUser {
    uid: string;
    mobile: string;
    displayName: string;
    targetClass: string;
    targetExam: string;
    xp: number;
    level: number;
    rankTitle: string;
    currentStreak: number;
    completedCount: number;
    createdAt: string;
    updatedAt: string;
  }

  const disabledSmsProviders = new Map<SmsProvider, string>();
  let msg91DiagnosticCache: {
    checkedAt: number;
    validKey: boolean;
    otpCredits: number | null;
    txCredits: number | null;
    warning: string | null;
  } | null = null;

  const looksLikePlaceholder = (val: string): boolean =>
    /placeholder|your_|example|dummy|changeme|replace_?me|test_?key|^xxx+$/i.test(val.trim());

  const probeMsg91Status = async (forceRefresh = false) => {
    const authkey = process.env.MSG91_AUTH_KEY?.trim() || '';
    const templateId = process.env.MSG91_TEMPLATE_ID?.trim() || '';
    if (!authkey || !templateId || looksLikePlaceholder(authkey) || looksLikePlaceholder(templateId)) {
      return {
        validKey: false,
        otpCredits: null,
        txCredits: null,
        warning: 'MSG91 authkey or template_id not configured.',
      };
    }
    if (!forceRefresh && msg91DiagnosticCache && Date.now() - msg91DiagnosticCache.checkedAt < 60_000) {
      return msg91DiagnosticCache;
    }

    let validKey = false;
    let otpCredits: number | null = null;
    let txCredits: number | null = null;
    let warning: string | null = null;

    try {
      const validateRes = await fetch(
        `https://control.msg91.com/api/validate.php?authkey=${encodeURIComponent(authkey)}`,
        { signal: AbortSignal.timeout(7000) }
      );
      const validateText = (await validateRes.text().catch(() => '')).trim();
      validKey =
        validateRes.ok &&
        validateText !== '201' &&
        validateText !== '0' &&
        !/invalid|error|false/i.test(validateText);

      if (!validKey) {
        warning = `MSG91 Auth Key rejected (${validateText || validateRes.status}).`;
      } else {
        const [bal4Res, bal1Res] = await Promise.all([
          fetch(
            `https://control.msg91.com/api/balance.php?authkey=${encodeURIComponent(authkey)}&type=4`,
            { signal: AbortSignal.timeout(7000) }
          ).catch(() => null),
          fetch(
            `https://control.msg91.com/api/balance.php?authkey=${encodeURIComponent(authkey)}&type=1`,
            { signal: AbortSignal.timeout(7000) }
          ).catch(() => null),
        ]);

        const parseBal = async (resp: Response | null): Promise<{ credits: number | null; err: string | null }> => {
          if (!resp) return { credits: null, err: null };
          const raw = (await resp.text().catch(() => '')).trim();
          if (!raw) return { credits: null, err: null };
          if (raw.startsWith('{')) {
            try {
              const j = JSON.parse(raw);
              if (j?.msgType === 'error' || j?.type === 'error') {
                return { credits: null, err: String(j?.msg || j?.message || 'MSG91 balance error') };
              }
              if (typeof j?.balance !== 'undefined') {
                const n = Number.parseFloat(String(j.balance));
                return { credits: Number.isFinite(n) ? n : null, err: null };
              }
            } catch {
              // ignore non-JSON
            }
          }
          if (/^-?\d+(\.\d+)?$/.test(raw)) {
            return { credits: Number.parseFloat(raw), err: null };
          }
          if (/invalid|error|blocked|expired/i.test(raw)) {
            return { credits: null, err: raw.slice(0, 120) };
          }
          return { credits: null, err: null };
        };

        const b4 = await parseBal(bal4Res);
        const b1 = await parseBal(bal1Res);
        otpCredits = b4.credits;
        txCredits = b1.credits;

        if (otpCredits !== null && otpCredits <= 0 && (txCredits === null || txCredits <= 0)) {
          warning = 'MSG91 OTP SMS balance is 0 credits — recharge MSG91 OTP route or enable Firebase Phone Sign-In so real SMS can deliver.';
          disabledSmsProviders.set('msg91', warning);
        } else if (b4.err) {
          warning = `MSG91 account check: ${b4.err}`;
        }
      }
    } catch (err: any) {
      warning = `MSG91 connectivity check failed: ${String(err?.message || 'timeout')}`;
    }

    msg91DiagnosticCache = {
      checkedAt: Date.now(),
      validKey,
      otpCredits,
      txCredits,
      warning,
    };
    return msg91DiagnosticCache;
  };

  const detectSmsProvider = (): SmsProvider | null => {
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
    const token = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
    const from = process.env.TWILIO_PHONE_NUMBER?.trim() || '';
    if (
      !disabledSmsProviders.has('twilio') &&
      /^AC[a-f0-9]{32}$/i.test(sid) &&
      token.length >= 20 &&
      /^\+?[1-9]\d{6,14}$/.test(from) &&
      !looksLikePlaceholder(sid) &&
      !looksLikePlaceholder(token) &&
      !looksLikePlaceholder(from)
    ) {
      return 'twilio';
    }

    const f2sKey = process.env.FAST2SMS_API_KEY?.trim() || '';
    if (
      !disabledSmsProviders.has('fast2sms') &&
      f2sKey.length >= 16 &&
      !looksLikePlaceholder(f2sKey)
    ) {
      return 'fast2sms';
    }

    const msgKey = process.env.MSG91_AUTH_KEY?.trim() || '';
    const msgTemplate = process.env.MSG91_TEMPLATE_ID?.trim() || '';
    if (
      !disabledSmsProviders.has('msg91') &&
      msgKey.length >= 16 &&
      msgTemplate.length >= 10 &&
      !looksLikePlaceholder(msgKey) &&
      !looksLikePlaceholder(msgTemplate)
    ) {
      return 'msg91';
    }
    return null;
  };

  const normalizeOtpPhone = (raw: string): string | null => {
    const cleaned = String(raw || '').replace(/[\s\-().]/g, '').trim();
    if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
      return cleaned;
    }
    if (/^0[1-9]\d{9}$/.test(cleaned)) {
      return `+91${cleaned.slice(1)}`;
    }
    if (/^[1-9]\d{9}$/.test(cleaned)) {
      return `+91${cleaned}`;
    }
    if (/^91[1-9]\d{9}$/.test(cleaned)) {
      return `+${cleaned}`;
    }
    return null;
  };

  const maskOtpPhone = (e164: string): string => {
    if (e164.length <= 7) return e164;
    const prefix = e164.slice(0, 3);
    const tail = e164.slice(-4);
    const stars = '•'.repeat(Math.max(4, e164.length - 7));
    return `${prefix} ${stars}${tail}`;
  };

  const otpPhoneHash = (e164: string): string =>
    crypto.createHash('sha256').update(e164).digest('hex');

  const signOtpToken = (
    uid: string,
    phone: string,
    meta?: { displayName?: string; targetClass?: string; targetExam?: string }
  ): string => {
    const payload = {
      uid,
      phone,
      ...(meta?.displayName ? { displayName: meta.displayName.slice(0, 80) } : {}),
      ...(meta?.targetClass ? { targetClass: meta.targetClass.slice(0, 32) } : {}),
      ...(meta?.targetExam ? { targetExam: meta.targetExam.slice(0, 40) } : {}),
      iat: Date.now(),
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', OTP_HMAC_SECRET).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  };

  const signOtpChallengeToken = (chal: StoredOtpChallenge): string => {
    const payload = {
      e164: chal.e164,
      salt: chal.salt,
      otpHashHex: chal.otpHashHex,
      exp: chal.expiresAt,
      ...(chal.pendingName ? { pendingName: chal.pendingName } : {}),
      ...(chal.pendingTargetClass ? { pendingTargetClass: chal.pendingTargetClass } : {}),
      ...(chal.pendingTargetExam ? { pendingTargetExam: chal.pendingTargetExam } : {}),
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', OTP_HMAC_SECRET).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  };

  const verifyOtpChallengeToken = (token: string, expectedE164: string): StoredOtpChallenge | null => {
    if (!token || !token.includes('.')) return null;
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', OTP_HMAC_SECRET)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const p = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      const now = Date.now();
      if (
        p?.e164 !== expectedE164 ||
        !p?.salt ||
        !p?.otpHashHex ||
        Number(p?.exp || 0) < now
      ) {
        return null;
      }
      return {
        e164: String(p.e164),
        salt: String(p.salt),
        otpHashHex: String(p.otpHashHex),
        createdAt: now,
        expiresAt: Number(p.exp),
        lastSentAt: now,
        hourlyWindowStart: now,
        hourlyCount: 1,
        attempts: 0,
        pendingName: p.pendingName ? String(p.pendingName) : undefined,
        pendingTargetClass: p.pendingTargetClass ? String(p.pendingTargetClass) : undefined,
        pendingTargetExam: p.pendingTargetExam ? String(p.pendingTargetExam) : undefined,
      };
    } catch {
      return null;
    }
  };

  const verifyOtpTokenFromReq = (
    req: express.Request
  ): {
    uid: string;
    phone: string;
    displayName?: string;
    targetClass?: string;
    targetExam?: string;
  } | null => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !token.includes('.')) return null;
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', OTP_HMAC_SECRET)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      if (!parsed?.uid || !parsed?.phone || Number(parsed?.exp || 0) < Date.now()) {
        return null;
      }
      return {
        uid: String(parsed.uid),
        phone: String(parsed.phone),
        displayName: parsed.displayName ? String(parsed.displayName) : undefined,
        targetClass: parsed.targetClass ? String(parsed.targetClass) : undefined,
        targetExam: parsed.targetExam ? String(parsed.targetExam) : undefined,
      };
    } catch {
      return null;
    }
  };

  const sendSmsViaProvider = async (
    provider: SmsProvider,
    e164: string,
    otp: string
  ): Promise<void> => {
    const smsText = `Your StudyClouds verification OTP is ${otp}. Valid for 5 minutes. Do not share this code with anyone. - StudyClouds`;

    if (provider === 'twilio') {
      const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
      const token = process.env.TWILIO_AUTH_TOKEN!.trim();
      const from = process.env.TWILIO_PHONE_NUMBER!.trim();
      const body = new URLSearchParams({ To: e164, From: from, Body: smsText });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(12000),
      });
      if (!resp.ok) {
        const errPayload = await resp.text().catch(() => '');
        throw new Error(`Twilio SMS failed (${resp.status}): ${errPayload.slice(0, 180)}`);
      }
      return;
    }

    if (provider === 'fast2sms') {
      const apiKey = process.env.FAST2SMS_API_KEY!.trim();
      const localNumber = e164.startsWith('+91') ? e164.slice(3) : e164.replace(/^\+/, '');
      const route = process.env.FAST2SMS_ROUTE?.trim().toLowerCase() || 'q';
      const fast2smsBody =
        route === 'otp'
          ? {
              route: 'otp',
              variables_values: otp,
              flash: 0,
              numbers: localNumber,
            }
          : {
              route,
              message: smsText,
              language: 'english',
              flash: 0,
              numbers: localNumber,
            };
      const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(fast2smsBody),
        signal: AbortSignal.timeout(12000),
      });
      const json: any = await resp.json().catch(() => ({}));
      if (!resp.ok || json?.return === false) {
        const msgText = Array.isArray(json?.message)
          ? String(json.message[0] || '')
          : typeof json?.message === 'string'
          ? json.message
          : '';
        throw new Error(msgText || `Fast2SMS failed (${resp.status})`);
      }
      return;
    }

    if (provider === 'msg91') {
      const authkey = process.env.MSG91_AUTH_KEY!.trim();
      const diag = await probeMsg91Status(true);
      if (!diag.validKey) {
        throw new Error(diag.warning || 'MSG91 invalid authkey');
      }
      if (diag.otpCredits !== null && diag.otpCredits <= 0 && (diag.txCredits === null || diag.txCredits <= 0)) {
        throw new Error(
          diag.warning || 'MSG91 OTP SMS balance is 0 credits — unauthorized/unfunded SMS send.'
        );
      }

      const mobileDigits = e164.replace(/^\+/, '');
      const templateId = process.env.MSG91_TEMPLATE_ID!.trim();
      const senderId = process.env.MSG91_SENDER_ID?.trim();
      const url = new URL('https://control.msg91.com/api/v5/otp');
      url.searchParams.set('mobile', mobileDigits);
      url.searchParams.set('otp', otp);
      url.searchParams.set('otp_expiry', '5');
      url.searchParams.set('template_id', templateId);
      url.searchParams.set('realTimeResponse', '1');
      if (senderId) url.searchParams.set('sender', senderId);

      const resp = await fetch(url.toString(), {
        method: 'POST',
        headers: {
          authkey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ OTP: otp, var1: otp, brand: 'StudyClouds' }),
        signal: AbortSignal.timeout(12000),
      });
      const json: any = await resp.json().catch(() => ({}));
      if (
        !resp.ok ||
        json?.type === 'error' ||
        json?.hasError ||
        (json?.status && /error|fail|reject/i.test(String(json.status)))
      ) {
        const msgText =
          (typeof json?.message === 'string' && json.message) ||
          (typeof json?.errors === 'string' && json.errors) ||
          (Array.isArray(json?.errors) && json.errors[0]) ||
          '';
        throw new Error(String(msgText || `MSG91 SMS failed (${resp.status})`));
      }
    }
  };

  const otpSendIpLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 12,
    message: 'Too many OTP requests from this IP. Please try again in a few minutes.',
  });

  const otpVerifyIpLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 15,
    message: 'Too many OTP verification attempts. Please pause before retrying.',
  });

  app.get('/api/auth/otp/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    let provider = detectSmsProvider();
    let gatewayWarning: string | null = null;
    let otpCredits: number | null = null;
    const otpSecretConfigured = Boolean(process.env.STUDYCLOUD_OTP_SECRET?.trim());

    if (provider === 'msg91') {
      const diag = await probeMsg91Status();
      otpCredits = diag.otpCredits;
      gatewayWarning = diag.warning;
      provider = detectSmsProvider();
    } else if (!provider && disabledSmsProviders.size > 0) {
      gatewayWarning = Array.from(disabledSmsProviders.values())[0] || null;
    }

    if (provider && !otpSecretConfigured && process.env.VERCEL) {
      gatewayWarning =
        (gatewayWarning ? `${gatewayWarning} ` : '') +
        'Set STUDYCLOUD_OTP_SECRET in Vercel Environment Variables so SMS OTP sessions verify consistently across serverless instances.';
    }

    return res.json({
      success: true,
      smsGatewayConfigured: Boolean(provider),
      otpSecretConfigured,
      provider: provider || 'firebase-phone',
      brand: 'StudyClouds',
      otpCredits,
      gatewayWarning,
    });
  });

  app.post('/api/auth/otp/send', otpSendIpLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    try {
      const initialProvider = detectSmsProvider();
      if (!initialProvider) {
        return res.status(501).json({
          success: false,
          providerNotConfigured: true,
          fallbackToFirebase: true,
          message:
            Array.from(disabledSmsProviders.values())[0] ||
            'Branded server SMS gateway keys (TWILIO / FAST2SMS / MSG91) are not configured on this server. Using Firebase Phone SMS fallback.',
        });
      }

      const body = req.body || {};
      const e164 = normalizeOtpPhone(String(body.phone || body.mobile || ''));
      if (!e164) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid 10-digit Indian or E.164 mobile number.',
        });
      }

      const key = `sc_otp_chal_${otpPhoneHash(e164)}`;
      const existing = readVaultJson<StoredOtpChallenge>(key)?.data;
      const now = Date.now();

      if (existing && now - existing.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSecs = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
        return res.status(429).json({
          success: false,
          message: `Please wait ${waitSecs}s before requesting another OTP.`,
        });
      }

      const inSameHour = existing && now - existing.hourlyWindowStart < OTP_HOURLY_WINDOW_MS;
      const hourlyWindowStart = inSameHour ? existing!.hourlyWindowStart : now;
      const hourlyCount = inSameHour ? existing!.hourlyCount : 0;

      if (hourlyCount >= OTP_MAX_HOURLY_SENDS) {
        return res.status(429).json({
          success: false,
          message: 'Maximum hourly OTP limit reached for this number. Please try again later.',
        });
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(16).toString('hex');
      const otpHashHex = crypto.scryptSync(otp, salt, 32).toString('hex');

      let sentProvider: SmsProvider | null = null;
      let lastNonCredError = '';
      for (let attempt = 0; attempt < 3; attempt++) {
        const candProvider = detectSmsProvider();
        if (!candProvider) break;
        try {
          await sendSmsViaProvider(candProvider, e164, otp);
          sentProvider = candProvider;
          break;
        } catch (provErr: any) {
          const msg = String(provErr?.message || '');
          const isCredErr =
            /\b(401|403|412)\b|20003|21212|authentication|authorization|invalid\s*(username|key|auth|token|sid|credentials)|unauthorized|missing/i.test(
              msg
            );
          if (isCredErr) {
            disabledSmsProviders.set(candProvider, msg);
            continue;
          }
          lastNonCredError = msg;
          break;
        }
      }

      if (!sentProvider) {
        if (lastNonCredError) {
          return res.status(502).json({
            success: false,
            message: lastNonCredError,
          });
        }
        return res.status(501).json({
          success: false,
          providerNotConfigured: true,
          fallbackToFirebase: true,
          message:
            'Server SMS gateway credentials need setup — switching to Firebase Phone verification.',
        });
      }

      const challenge: StoredOtpChallenge = {
        e164,
        salt,
        otpHashHex,
        createdAt: now,
        expiresAt: now + OTP_TTL_MS,
        lastSentAt: now,
        hourlyWindowStart,
        hourlyCount: hourlyCount + 1,
        attempts: 0,
        pendingName: String(body.name || '').trim().slice(0, 80) || undefined,
        pendingTargetClass: String(body.targetClass || '').trim().slice(0, 32) || undefined,
        pendingTargetExam: String(body.targetExam || '').trim().slice(0, 40) || undefined,
      };
      writeVaultJson(key, challenge);
      const challengeToken = signOtpChallengeToken(challenge);

      return res.json({
        success: true,
        provider: sentProvider,
        brand: 'StudyClouds',
        maskedPhone: maskOtpPhone(e164),
        expiresInSecs: Math.floor(OTP_TTL_MS / 1000),
        challengeToken,
      });
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        message: String(err?.message || 'Failed to dispatch SMS OTP from StudyClouds.'),
      });
    }
  });

  app.post('/api/auth/otp/verify', otpVerifyIpLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    try {
      const body = req.body || {};
      const e164 = normalizeOtpPhone(String(body.phone || body.mobile || ''));
      const otpInput = String(body.otp || '').replace(/\D/g, '');
      const challengeTokenInput = String(body.challengeToken || '').trim();
      if (!e164 || otpInput.length !== 6) {
        return res.status(400).json({
          success: false,
          message: 'Valid mobile number and 6-digit OTP code are required.',
        });
      }

      const chalKey = `sc_otp_chal_${otpPhoneHash(e164)}`;
      const entry = readVaultJson<StoredOtpChallenge>(chalKey);
      const localChallenge = entry?.data;
      const challenge =
        localChallenge ||
        (challengeTokenInput ? verifyOtpChallengeToken(challengeTokenInput, e164) : null);

      if (!challenge || !challenge.otpHashHex || challenge.expiresAt < Date.now()) {
        return res.status(400).json({
          success: false,
          message: 'OTP has expired or was not requested. Please tap Resend OTP.',
        });
      }

      if (challenge.attempts >= OTP_MAX_VERIFY_ATTEMPTS) {
        return res.status(429).json({
          success: false,
          message: 'Too many incorrect OTP guesses. Please request a fresh OTP.',
        });
      }

      const computed = crypto.scryptSync(otpInput, challenge.salt, 32);
      const stored = Buffer.from(challenge.otpHashHex, 'hex');
      const matched = computed.length === stored.length && crypto.timingSafeEqual(computed, stored);

      if (!matched) {
        const nextAttempts = challenge.attempts + 1;
        if (nextAttempts >= OTP_MAX_VERIFY_ATTEMPTS) {
          // Invalidate challenge immediately
          writeVaultJson(chalKey, { ...challenge, expiresAt: 0, attempts: nextAttempts });
          return res.status(400).json({
            success: false,
            message: 'Too many wrong attempts. Challenge locked — please request a new OTP.',
          });
        }
        writeVaultJson(chalKey, { ...challenge, attempts: nextAttempts });
        return res.status(400).json({
          success: false,
          message: `Incorrect OTP (${OTP_MAX_VERIFY_ATTEMPTS - nextAttempts} attempts left).`,
        });
      }

      // Consume challenge so it cannot be replayed
      writeVaultJson(chalKey, { ...challenge, expiresAt: 0, attempts: OTP_MAX_VERIFY_ATTEMPTS });

      const userKey = `sc_otp_user_${otpPhoneHash(e164)}`;
      const existingUser = readVaultJson<StoredOtpUser>(userKey)?.data;
      const nowIso = new Date().toISOString();
      const uid = existingUser?.uid || `otp_${otpPhoneHash(e164).slice(0, 24)}`;

      const requestedName = String(body.name || challenge.pendingName || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      const requestedClass = String(body.targetClass || challenge.pendingTargetClass || '')
        .trim()
        .slice(0, 32);
      const requestedExam = String(body.targetExam || challenge.pendingTargetExam || '')
        .trim()
        .slice(0, 40);

      const profile: StoredOtpUser = {
        uid,
        mobile: e164,
        displayName:
          requestedName || existingUser?.displayName || `Scholar ${e164.slice(-4)}`,
        targetClass: requestedClass || existingUser?.targetClass || 'Class 12',
        targetExam: requestedExam || existingUser?.targetExam || 'IIT-JEE',
        xp: existingUser?.xp || 0,
        level: existingUser?.level || 1,
        rankTitle: existingUser?.rankTitle || 'Beginner Explorer',
        currentStreak: existingUser?.currentStreak || 0,
        completedCount: existingUser?.completedCount || 0,
        createdAt: existingUser?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      writeVaultJson(userKey, profile);

      const token = signOtpToken(uid, e164, {
        displayName: profile.displayName,
        targetClass: profile.targetClass,
        targetExam: profile.targetExam,
      });
      return res.json({
        success: true,
        token,
        profile,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'OTP verification failed.',
      });
    }
  });

  app.get('/api/auth/otp/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const verified = verifyOtpTokenFromReq(req);
    if (!verified) {
      return res.status(401).json({ success: false, message: 'Invalid or expired OTP session.' });
    }
    const userKey = `sc_otp_user_${otpPhoneHash(verified.phone)}`;
    let profile = readVaultJson<StoredOtpUser>(userKey)?.data;
    if (!profile) {
      const nowIso = new Date().toISOString();
      profile = {
        uid: verified.uid,
        mobile: verified.phone,
        displayName: verified.displayName || `Scholar ${verified.phone.slice(-4)}`,
        targetClass: verified.targetClass || 'Class 12',
        targetExam: verified.targetExam || 'IIT-JEE',
        xp: 0,
        level: 1,
        rankTitle: 'Beginner Explorer',
        currentStreak: 0,
        completedCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      writeVaultJson(userKey, profile);
    }
    return res.json({ success: true, profile });
  });

  app.post('/api/auth/otp/profile', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const verified = verifyOtpTokenFromReq(req);
    if (!verified) {
      return res.status(401).json({ success: false, message: 'Invalid or expired OTP session.' });
    }
    const userKey = `sc_otp_user_${otpPhoneHash(verified.phone)}`;
    const existing = readVaultJson<StoredOtpUser>(userKey)?.data || {
      uid: verified.uid,
      mobile: verified.phone,
      displayName: verified.displayName || `Scholar ${verified.phone.slice(-4)}`,
      targetClass: verified.targetClass || 'Class 12',
      targetExam: verified.targetExam || 'IIT-JEE',
      xp: 0,
      level: 1,
      rankTitle: 'Beginner Explorer',
      currentStreak: 0,
      completedCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const body = req.body || {};
    const updated: StoredOtpUser = {
      ...existing,
      displayName:
        String(body.displayName ?? existing.displayName).trim().slice(0, 80) || existing.displayName,
      targetClass:
        String(body.targetClass ?? existing.targetClass).trim().slice(0, 32) || existing.targetClass,
      targetExam:
        String(body.targetExam ?? existing.targetExam).trim().slice(0, 40) || existing.targetExam,
      updatedAt: new Date().toISOString(),
    };
    writeVaultJson(userKey, updated);
    return res.json({ success: true, profile: updated });
  });
}
