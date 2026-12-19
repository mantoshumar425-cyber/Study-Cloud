import React, { useState, useEffect, useRef, useCallback } from 'react';
import Hls from 'hls.js';
import {
  ArrowLeft,
  Headphones,
  Maximize2,
  Minimize2,
  Moon,
  RotateCcw,
  RotateCw,
  FileText,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Loader2,
  AlertTriangle,
  PictureInPicture2,
  Download,
  X,
  CheckCircle2,
  Smartphone,
  Expand,
  Lock,
  Unlock,
  MoreVertical,
  Settings,
  List,
  Eye,
  ExternalLink,
  KeyRound,
  Sun,
} from 'lucide-react';
import { AiPersonaId, ResolvedStream } from '../types';
import {
  buildPdfProxyUrl,
  downloadPdfFile,
  openPdfViewer,
  resolveAttachmentUrl,
  resolveVideoStream,
  saveWatchHistory,
} from '../services/batchService';
import {
  isLectureCompleted,
  markLectureCompleted,
  recordLectureWatchSeconds,
  recordStudyActivity,
  toggleLectureCompleted,
} from '../services/adventureService';
import { StudyAiPanel } from './StudyAiPanel';
import { getAiPersonaMeta, resolveAiPersonaFromLecture } from '../data/aiPersonas';
import { PwLoginModal } from './PwLoginModal';
import { getOfflineLectureRecord } from '../services/offlineLectureDb';
import { openLectureDownloadModal } from '../services/lectureDownloadManager';
import {
  instituteFetch,
  signInstituteProxyUrlClient,
} from '../services/instituteLockService';

export interface ActiveLectureInput {
  batchId: string;
  batchName?: string;
  programId?: string;
  subjectId: string;
  subjectName?: string;
  topicId: string;
  topicName?: string;
  videoId: string;
  findKey?: string;
  videoDetailsId?: string;
  typeId?: string;
  title: string;
  videoImg?: string;
  videoType?: string;
  playType?: string;
  rawVideoUrl?: string;
  resumeSeconds?: number;
  offlineId?: string;
  offlineFormat?: 'mp4' | 'm4a';
  aiPersona?: AiPersonaId;
}

interface VideoPlayerViewProps {
  lecture: ActiveLectureInput;
  onBack: () => void;
  onAdventureUpdate?: () => void;
}

export const VideoPlayerView: React.FC<VideoPlayerViewProps> = ({
  lecture,
  onBack,
  onAdventureUpdate,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const seekFeedbackTimerRef = useRef<number | null>(null);
  const xpToastTimerRef = useRef<number | null>(null);
  const pendingWatchSecsRef = useRef<number>(0);
  const offlineBlobUrlRef = useRef<string | null>(null);
  const scrubBarRef = useRef<HTMLDivElement>(null);
  const resumeOverrideRef = useRef<number | null>(null);
  const stallRecoveryAttemptRef = useRef<number>(0);
  const bufferingTimerRef = useRef<number | null>(null);
  const lastMouseRevealRef = useRef<number>(0);
  const brightnessSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startBrightness: number;
    active: boolean;
  } | null>(null);
  const didSwipeRef = useRef<boolean>(false);
  const brightnessHudTimerRef = useRef<number | null>(null);

  // Stream resolution state
  const [resolving, setResolving] = useState(true);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveNeedsPwLogin, setResolveNeedsPwLogin] = useState(false);
  const [showPwLoginModal, setShowPwLoginModal] = useState(false);
  const [streamData, setStreamData] = useState<ResolvedStream | null>(null);

  // Video playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPercent, setBufferedPercent] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isAudioOnly, setIsAudioOnly] = useState(false);
  const [seekToast, setSeekToast] = useState<string | null>(null);
  const [xpToast, setXpToast] = useState<string | null>(null);
  const [hoverTime, setHoverTime] = useState<{ ratio: number; time: number } | null>(null);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockRevealHint, setLockRevealHint] = useState(false);
  const lastTapRef = useRef<{ time: number; x: number } | null>(null);
  const lockHintTimerRef = useRef<number | null>(null);

  // Fullscreen, Landscape & Scaling state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [forceCssLandscape, setForceCssLandscape] = useState(false);
  const [isPortraitViewport, setIsPortraitViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [fillMode, setFillMode] = useState<'contain' | 'cover'>('contain');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [brightness, setBrightness] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('studycloud_video_brightness_v1'));
      if (Number.isFinite(saved) && saved >= 25 && saved <= 150) return Math.round(saved);
    } catch {
      // ignore
    }
    return 100;
  });
  const [showBrightnessHud, setShowBrightnessHud] = useState(false);

  const updateBrightness = useCallback((nextVal: number, flashHud = false) => {
    const clamped = Math.max(25, Math.min(150, Math.round(nextVal)));
    setBrightness(clamped);
    try {
      localStorage.setItem('studycloud_video_brightness_v1', String(clamped));
    } catch {
      // ignore
    }
    if (flashHud) {
      setShowBrightnessHud(true);
      if (brightnessHudTimerRef.current) {
        window.clearTimeout(brightnessHudTimerRef.current);
      }
      brightnessHudTimerRef.current = window.setTimeout(() => {
        setShowBrightnessHud(false);
        brightnessHudTimerRef.current = null;
      }, 900);
    }
  }, []);

  // Quality levels
  const [qualityLevels, setQualityLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [autoLevelLabel, setAutoLevelLabel] = useState<string>('');

  // Captions & Subtitles
  const [subtitleTracks, setSubtitleTracks] = useState<Array<{ id: number; name: string; lang?: string }>>([]);
  const [activeSubtitleTrack, setActiveSubtitleTrack] = useState<number>(-1);
  const [captionsEnabled, setCaptionsEnabled] = useState<boolean>(false);
  const [customSubtitleUrl, setCustomSubtitleUrl] = useState<string | null>(null);
  const [customSubtitleName, setCustomSubtitleName] = useState<string>('');
  const customSubtitleRef = useRef<string | null>(null);
  const subtitleFileInputRef = useRef<HTMLInputElement>(null);

  // Popups & Drawers
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [showAiDrawer, setShowAiDrawer] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null);
  const [downloadingAttIdx, setDownloadingAttIdx] = useState<number | null>(null);
  const [downloadedAttIdx, setDownloadedAttIdx] = useState<number | null>(null);
  const [completed, setCompleted] = useState<boolean>(() =>
    isLectureCompleted(lecture.batchId, lecture.videoId)
  );

  const speedOptions = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

  // Auto-detect viewport portrait/landscape so CSS rotate never double-rotates
  useEffect(() => {
    const updateOrientation = () => {
      setIsPortraitViewport(window.innerHeight > window.innerWidth);
    };
    const onFsChange = () => {
      const nativeFs = Boolean(
        document.fullscreenElement || (document as any).webkitFullscreenElement
      );
      if (!nativeFs) {
        setIsFullscreen((prev) => (forceCssLandscape ? prev : false));
        try {
          (screen.orientation as any)?.unlock?.();
        } catch {
          // ignore
        }
      } else {
        setIsFullscreen(true);
      }
      updateOrientation();
    };
    window.addEventListener('resize', updateOrientation);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [forceCssLandscape]);

  // Clean up orientation lock & offline blob URLs on unmount
  useEffect(() => {
    return () => {
      if (offlineBlobUrlRef.current) {
        URL.revokeObjectURL(offlineBlobUrlRef.current);
        offlineBlobUrlRef.current = null;
      }
      if (customSubtitleRef.current) {
        URL.revokeObjectURL(customSubtitleRef.current);
        customSubtitleRef.current = null;
      }
      if (seekFeedbackTimerRef.current) {
        window.clearTimeout(seekFeedbackTimerRef.current);
      }
      if (xpToastTimerRef.current) {
        window.clearTimeout(xpToastTimerRef.current);
      }
      if (lockHintTimerRef.current) {
        window.clearTimeout(lockHintTimerRef.current);
      }
      if (bufferingTimerRef.current) {
        window.clearTimeout(bufferingTimerRef.current);
        bufferingTimerRef.current = null;
      }
      if (brightnessHudTimerRef.current) {
        window.clearTimeout(brightnessHudTimerRef.current);
        brightnessHudTimerRef.current = null;
      }
      try {
        (screen.orientation as any)?.unlock?.();
      } catch {
        // ignore
      }
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, []);

  const isCssRotatedLandscape = (isFullscreen || forceCssLandscape) && isPortraitViewport;
  const isImmersiveFullscreen = isFullscreen || forceCssLandscape;

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (
      !isPlaying ||
      resolving ||
      Boolean(resolveError) ||
      showSettingsMenu ||
      showMoreMenu ||
      showNotesDrawer ||
      showAiDrawer
    ) {
      setControlsVisible(true);
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3400);
  }, [isPlaying, resolving, resolveError, showSettingsMenu, showMoreMenu, showNotesDrawer, showAiDrawer]);

  useEffect(() => {
    scheduleAutoHide();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [scheduleAutoHide]);

  const revealControls = useCallback(() => {
    setControlsVisible((prev) => {
      if (!prev) {
        lastMouseRevealRef.current = Date.now();
      }
      return true;
    });
    scheduleAutoHide();
  }, [scheduleAutoHide]);

  // 1. Resolve real stream (or load offline saved Blob) on mount or recovery refresh
  const loadStream = useCallback(async (forceRefresh = false, resumeAtSeconds?: number) => {
    if (resumeAtSeconds && resumeAtSeconds > 3) {
      resumeOverrideRef.current = resumeAtSeconds;
    } else if (!forceRefresh) {
      resumeOverrideRef.current = null;
      stallRecoveryAttemptRef.current = 0;
    }

    setResolving(true);
    setResolveError(null);
    setResolveNeedsPwLogin(false);
    if (bufferingTimerRef.current) {
      window.clearTimeout(bufferingTimerRef.current);
      bufferingTimerRef.current = null;
    }
    setIsBuffering(false);
    setIsPlaying(false);
    if (!forceRefresh) {
      setCurrentTime(0);
      setDuration(0);
      setBufferedPercent(0);
    }
    try {
      if (lecture.offlineId) {
        const rec = await getOfflineLectureRecord(lecture.offlineId);
        if (!rec || !rec.blob) {
          throw new Error('Offline lecture file was not found in your device vault.');
        }
        if (offlineBlobUrlRef.current) {
          URL.revokeObjectURL(offlineBlobUrlRef.current);
        }
        const objUrl = URL.createObjectURL(rec.blob);
        offlineBlobUrlRef.current = objUrl;
        setStreamData({
          success: true,
          isYoutube: false,
          isDirectMp4: true,
          streamUrl: objUrl,
          attachments: [],
        });
        return;
      }

      if (lecture.batchId.startsWith('inst_')) {
        const rest = lecture.batchId.slice(5);
        const sepIdx = rest.indexOf('_');
        const instituteId = sepIdx > 0 ? rest.slice(0, sepIdx) : rest;
        const courseId = sepIdx > 0 ? rest.slice(sepIdx + 1) : '';
        let rawUrl = forceRefresh ? '' : (lecture.rawVideoUrl || '').trim();
        let ytEmbed: string | undefined;
        let isDirectMp4 = false;
        let attachments: any[] = [];

        let signedProxyUrl = '';

        if (instituteId && courseId && lecture.videoId) {
          const instRes = await instituteFetch(
            `/api/platform/institute/${encodeURIComponent(
              instituteId
            )}/resolve?courseId=${encodeURIComponent(courseId)}&contentId=${encodeURIComponent(
              lecture.videoId
            )}${forceRefresh ? '&refresh=1' : ''}`
          );
          const instData = await instRes.json().catch(() => ({}));
          if (instRes.ok && instData?.success && instData?.fileUrl) {
            rawUrl = instData.fileUrl;
            if (typeof instData.hlsProxyUrl === 'string' && instData.hlsProxyUrl) {
              signedProxyUrl = instData.hlsProxyUrl;
            }
            if (instData.isYoutube && instData.youtubeEmbedUrl) {
              ytEmbed = instData.youtubeEmbedUrl;
            }
            isDirectMp4 = Boolean(instData.isDirectMp4);
            if (Array.isArray(instData.attachments)) {
              attachments = instData.attachments;
            }
          } else if (!rawUrl) {
            throw new Error(instData?.message || 'Unable to load institute lecture.');
          }
        }

        if (rawUrl && !ytEmbed) {
          const trimmedRaw = rawUrl.trim();
          const ytIdOnly = /^[a-zA-Z0-9_-]{11}$/.test(trimmedRaw) ? trimmedRaw : null;
          const ytMatch = trimmedRaw.match(
            /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
          );
          const resolvedYtId = ytIdOnly || ytMatch?.[1];
          if (resolvedYtId) {
            ytEmbed = `https://www.youtube.com/embed/${resolvedYtId}?autoplay=1&rel=0&modestbranding=1`;
            rawUrl = `https://www.youtube.com/watch?v=${resolvedYtId}`;
          }
          isDirectMp4 = isDirectMp4 || /\.(mp4|webm)(\?|$)/i.test(rawUrl);
        }

        if (!rawUrl) {
          throw new Error('Institute video URL not found.');
        }

        const finalInstStreamUrl = ytEmbed
          ? rawUrl
          : signedProxyUrl ||
            (await signInstituteProxyUrlClient(
              `/api/hls-proxy?ref=${encodeURIComponent(instituteId)}&url=${encodeURIComponent(
                rawUrl
              )}`,
              instituteId
            ));

        setStreamData({
          success: true,
          isYoutube: Boolean(ytEmbed),
          youtubeEmbedUrl: ytEmbed,
          isDirectMp4,
          streamUrl: finalInstStreamUrl,
          hlsUrl: rawUrl,
          rawUrl,
          attachments,
        });
        return;
      }

      if (lecture.batchId.startsWith('nt_')) {
        const courseId = lecture.batchId.replace(/^nt_/, '');
        let rawUrl = forceRefresh ? '' : (lecture.rawVideoUrl || '').trim();
        let ytEmbed: string | undefined;
        let isDirectMp4 = false;
        let signedProxyUrl = '';

        if (!rawUrl && courseId && lecture.videoId) {
          const ntRes = await instituteFetch(
            `/api/platform/next-toppers/resolve?courseId=${encodeURIComponent(
              courseId
            )}&contentId=${encodeURIComponent(lecture.videoId)}${forceRefresh ? '&refresh=1' : ''}`
          );
          const ntRawText = await ntRes.text().catch(() => '');
          let ntData: any = {};
          if (ntRawText.trim().startsWith('<')) {
            throw new Error('Next Toppers server temporarily returned HTML. Please tap Retry.');
          }
          try {
            ntData = ntRawText ? JSON.parse(ntRawText) : {};
          } catch {
            ntData = {};
          }
          if (!ntRes.ok || !ntData?.success || !ntData?.fileUrl) {
            throw new Error(ntData?.message || 'Unable to load Next Toppers lecture.');
          }
          rawUrl = ntData.fileUrl;
          if (typeof ntData.hlsProxyUrl === 'string' && ntData.hlsProxyUrl) {
            signedProxyUrl = ntData.hlsProxyUrl;
          }
          if (ntData.isYoutube && ntData.youtubeEmbedUrl) {
            ytEmbed = ntData.youtubeEmbedUrl;
          }
          isDirectMp4 = Boolean(ntData.isDirectMp4);
        } else if (rawUrl) {
          const trimmedRaw = rawUrl.trim();
          const ytIdOnly = /^[a-zA-Z0-9_-]{11}$/.test(trimmedRaw) ? trimmedRaw : null;
          const ytMatch = trimmedRaw.match(
            /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,20})/
          );
          const resolvedYtId = ytIdOnly || ytMatch?.[1];
          if (resolvedYtId) {
            ytEmbed = `https://www.youtube.com/embed/${resolvedYtId}?autoplay=1&rel=0&modestbranding=1`;
            rawUrl = `https://www.youtube.com/watch?v=${resolvedYtId}`;
          }
          isDirectMp4 = /\.mp4(\?|$)/i.test(rawUrl);
        }

        if (!rawUrl) {
          throw new Error('Next Toppers video URL not found.');
        }

        const finalNtStreamUrl = ytEmbed
          ? rawUrl
          : signedProxyUrl ||
            (await signInstituteProxyUrlClient(
              `/api/hls-proxy?ref=nt&url=${encodeURIComponent(rawUrl)}`,
              'nt'
            ));

        setStreamData({
          success: true,
          isYoutube: Boolean(ytEmbed),
          youtubeEmbedUrl: ytEmbed,
          isDirectMp4,
          streamUrl: finalNtStreamUrl,
          hlsUrl: rawUrl,
          rawUrl,
          attachments: [],
        });
        return;
      }

      const data = await resolveVideoStream({
        batchId: lecture.batchId,
        programId: lecture.programId,
        subjectId: lecture.subjectId,
        topicId: lecture.topicId,
        videoId: lecture.videoId,
        findKey: lecture.findKey,
        videoDetailsId: lecture.videoDetailsId,
        typeId: lecture.typeId,
        videoName: lecture.title,
        videoImg: lecture.videoImg,
        videoType: lecture.videoType || 'new',
        playType: lecture.playType || 'Lecture',
        videoUrl: lecture.rawVideoUrl,
        forceRefresh,
      });
      setStreamData(data);
    } catch (err: any) {
      setResolveError(err?.message || 'Unable to load video stream.');
      setResolveNeedsPwLogin(Boolean(err?.needsPwLogin || err?.status === 401));
    } finally {
      setResolving(false);
    }
  }, [lecture]);

  useEffect(() => {
    stallRecoveryAttemptRef.current = 0;
    recordStudyActivity();
    setCompleted(isLectureCompleted(lecture.batchId, lecture.videoId));
    onAdventureUpdate?.();
    void loadStream(false);
  }, [lecture.batchId, lecture.programId, lecture.subjectId, lecture.topicId, lecture.videoId, lecture.offlineId]);

  // 2. Attach HLS.js or native <video> source
  useEffect(() => {
    if (!streamData || streamData.isYoutube || !streamData.streamUrl) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const src = streamData.streamUrl;
    const targetResume = resumeOverrideRef.current ?? lecture.resumeSeconds ?? 0;

    const safeAttemptPlay = () => {
      videoEl
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsBuffering(false);
        })
        .catch(() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setControlsVisible(true);
        });
    };

    if (streamData.isDirectMp4) {
      videoEl.src = src;
      if (targetResume > 3) {
        const onMeta = () => {
          if (videoEl.duration && targetResume < videoEl.duration - 4) {
            videoEl.currentTime = targetResume;
          }
          resumeOverrideRef.current = null;
          videoEl.removeEventListener('loadedmetadata', onMeta);
        };
        videoEl.addEventListener('loadedmetadata', onMeta);
      }
      safeAttemptPlay();
      return;
    }

    if (Hls.isSupported()) {
      let networkRetries = 0;
      let mediaRetries = 0;
      let consecutiveFragFails = 0;

      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: -1,
        capLevelToPlayerSize: true,
        startFragPrefetch: true,
        abrEwmaDefaultEstimate: 450000,
        abrBandWidthFactor: 0.8,
        abrBandWidthUpFactor: 0.65,
        abrEwmaSlowVoD: 9,
        backBufferLength: 60,
        maxBufferLength: 90,
        maxMaxBufferLength: 180,
        maxBufferSize: 100 * 1000 * 1000,
        maxBufferHole: 0.5,
        highBufferWatchdogPeriod: 2,
        maxFragLookUpTolerance: 0.25,
        manifestLoadingTimeOut: 20000,
        manifestLoadingMaxRetry: 5,
        manifestLoadingRetryDelay: 600,
        levelLoadingTimeOut: 20000,
        levelLoadingMaxRetry: 5,
        levelLoadingRetryDelay: 600,
        fragLoadingTimeOut: 25000,
        fragLoadingMaxRetry: 8,
        fragLoadingRetryDelay: 700,
        fragLoadingMaxRetryTimeout: 12000,
        nudgeOffset: 0.1,
        nudgeMaxRetry: 6,
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(videoEl);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        networkRetries = 0;
        mediaRetries = 0;
        consecutiveFragFails = 0;
        const levels = (data.levels || []).map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `Level ${idx + 1}`,
        }));
        setQualityLevels(levels);
        setCurrentLevel(-1);
        setAutoLevelLabel('');
        const hlsSubs = (hls.subtitleTracks || []).map((t: any, idx: number) => ({
          id: idx,
          name: t.name || t.lang || `Subtitle ${idx + 1}`,
          lang: t.lang,
        }));
        setSubtitleTracks(hlsSubs);
        if (targetResume > 3) {
          videoEl.currentTime = targetResume;
          resumeOverrideRef.current = null;
        }
        safeAttemptPlay();
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const lvl = hls.levels?.[data.level];
        if (lvl?.height) {
          setAutoLevelLabel(`${lvl.height}p`);
        }
      });

      hls.on(Hls.Events.FRAG_LOADED, () => {
        consecutiveFragFails = 0;
        networkRetries = 0;
      });

      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
        const list = (data.subtitleTracks || []).map((t: any, idx: number) => ({
          id: idx,
          name: t.name || t.lang || `Subtitle ${idx + 1}`,
          lang: t.lang,
        }));
        setSubtitleTracks(list);
      });

      const hasBufferedAhead = (el: HTMLVideoElement, minGap = 0.25) => {
        if (!el.buffered || el.buffered.length === 0) return false;
        const cur = el.currentTime;
        for (let i = 0; i < el.buffered.length; i++) {
          if (el.buffered.end(i) > cur + minGap) {
            return el.buffered.start(i) > cur + 0.05 || el.buffered.end(i) > cur + minGap;
          }
        }
        return false;
      };

      hls.on(Hls.Events.ERROR, (_event, data) => {
        // Recover gently on transient stalls without flushing the in-flight buffer
        if (!data.fatal) {
          if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) {
            if (
              videoEl &&
              !videoEl.paused &&
              videoEl.readyState < 3 &&
              videoEl.currentTime > 0.5 &&
              hasBufferedAhead(videoEl, 0.35)
            ) {
              try {
                // Only nudge past an actual small gap inside already-buffered data
                const cur = videoEl.currentTime;
                for (let i = 0; i < videoEl.buffered.length; i++) {
                  const start = videoEl.buffered.start(i);
                  if (start > cur && start - cur < 2) {
                    videoEl.currentTime = start + 0.05;
                    break;
                  }
                }
              } catch {
                // ignore seek error
              }
            }
            hls.startLoad();
          } else if (
            data.details === Hls.ErrorDetails.FRAG_LOAD_ERROR ||
            data.details === Hls.ErrorDetails.FRAG_LOAD_TIMEOUT
          ) {
            consecutiveFragFails += 1;
            const code = Number((data as any)?.response?.code || 0);
            if ((code === 403 || consecutiveFragFails >= 6) && stallRecoveryAttemptRef.current < 2) {
              stallRecoveryAttemptRef.current += 1;
              const curPos = videoEl?.currentTime || 0;
              void loadStream(true, curPos);
            } else if (consecutiveFragFails >= 3) {
              hls.startLoad();
            }
          }
          return;
        }

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 4) {
          networkRetries++;
          setTimeout(() => {
            if (hlsRef.current === hls) hls.startLoad();
          }, 500 * networkRetries);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 2) {
          mediaRetries++;
          hls.recoverMediaError();
        } else if (stallRecoveryAttemptRef.current < 2) {
          stallRecoveryAttemptRef.current += 1;
          const curPos = videoEl?.currentTime || 0;
          void loadStream(true, curPos);
        } else {
          setIsBuffering(false);
          setResolveError('Stream connection failed or expired. Tap Retry Stream to reload.');
        }
      });
    } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = src;
      const onLoaded = () => {
        if (targetResume > 3) {
          videoEl.currentTime = targetResume;
          resumeOverrideRef.current = null;
        }
        safeAttemptPlay();
        videoEl.removeEventListener('loadedmetadata', onLoaded);
      };
      videoEl.addEventListener('loadedmetadata', onLoaded);
    } else {
      setResolveError('HLS video playback is not supported in this browser.');
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [streamData, lecture.resumeSeconds, loadStream]);

  // 2b. Mid-lecture stall watchdog: gently kick loading after 10s, refresh expired stream after 25s
  useEffect(() => {
    if (!isBuffering || !isPlaying || resolving || resolveError || streamData?.isYoutube || streamData?.isDirectMp4) {
      return;
    }

    const nudgeTimer = window.setTimeout(() => {
      const vid = videoRef.current;
      if (hlsRef.current) {
        hlsRef.current.startLoad();
      }
      if (vid && !vid.paused && vid.readyState < 3 && vid.currentTime > 0.5) {
        const cur = vid.currentTime;
        let hasAhead = false;
        for (let i = 0; i < vid.buffered.length; i++) {
          if (vid.buffered.end(i) > cur + 0.5) {
            hasAhead = true;
            break;
          }
        }
        if (hasAhead) {
          try {
            vid.currentTime = cur + 0.05;
          } catch {
            // ignore
          }
        }
        vid.play().catch(() => {});
      }
    }, 10000);

    const recoverTimer = window.setTimeout(() => {
      const vid = videoRef.current;
      if (vid && !vid.paused && vid.readyState < 3 && stallRecoveryAttemptRef.current < 2) {
        stallRecoveryAttemptRef.current += 1;
        void loadStream(true, vid.currentTime);
      }
    }, 25000);

    return () => {
      window.clearTimeout(nudgeTimer);
      window.clearTimeout(recoverTimer);
    };
  }, [isBuffering, isPlaying, resolving, resolveError, streamData, loadStream]);

  // 3. Persist watch history periodically
  useEffect(() => {
    const historyId = `${lecture.batchId}-${lecture.videoId}`;
    const saveNow = () => {
      const vid = videoRef.current;
      const cur = vid ? Math.floor(vid.currentTime) : Math.floor(currentTime);
      const dur = vid && vid.duration ? Math.floor(vid.duration) : Math.floor(duration) || 3600;
      saveWatchHistory({
        id: historyId,
        batchId: lecture.batchId,
        batchName: lecture.batchName,
        subjectId: lecture.subjectId,
        topicId: lecture.topicId,
        videoId: lecture.videoId,
        videoType: lecture.videoType,
        playType: lecture.playType,
        title: lecture.title,
        videoUrl: lecture.rawVideoUrl,
        duration: dur,
        progressSeconds: cur,
        progressPercent: dur > 0 ? Math.round((cur / dur) * 100) : 0,
      });
    };

    saveNow();
    const timer = setInterval(saveNow, 5000);
    return () => {
      clearInterval(timer);
      saveNow();
    };
  }, [lecture, duration]);

  // 3b. Real active-playback watch-time XP tracker (10 XP per 1 full minute watched; seeking gives 0 XP)
  const flushWatchSeconds = useCallback(() => {
    const secs = Math.floor(pendingWatchSecsRef.current);
    if (secs <= 0) return;
    pendingWatchSecsRef.current = 0;
    const result = recordLectureWatchSeconds(lecture.batchId, secs);
    onAdventureUpdate?.();
    if (result.earnedXpDelta > 0) {
      const mins = Math.max(1, Math.round(result.earnedXpDelta / 10));
      setXpToast(`+${result.earnedXpDelta} XP · ${mins} min watched`);
      if (xpToastTimerRef.current) window.clearTimeout(xpToastTimerRef.current);
      xpToastTimerRef.current = window.setTimeout(() => setXpToast(null), 2600);
    }
  }, [lecture.batchId, onAdventureUpdate]);

  useEffect(() => {
    pendingWatchSecsRef.current = 0;
    if (resolving || resolveError || !streamData) return;

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      if (streamData.isYoutube) {
        pendingWatchSecsRef.current += 1;
      } else {
        const vid = videoRef.current;
        if (!vid || vid.paused || vid.ended || vid.readyState < 2) {
          return;
        }
        pendingWatchSecsRef.current += 1;
      }
      if (pendingWatchSecsRef.current >= 5) {
        flushWatchSeconds();
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
      flushWatchSeconds();
    };
  }, [resolving, resolveError, streamData, flushWatchSeconds]);

  // 4. Sleep timer
  useEffect(() => {
    if (sleepTimerMinutes === null) return;
    const timer = setTimeout(() => {
      videoRef.current?.pause();
      setSleepTimerMinutes(null);
    }, sleepTimerMinutes * 60 * 1000);
    return () => clearTimeout(timer);
  }, [sleepTimerMinutes]);

  // Sync speed & mute
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Sync captions/subtitles across HLS & native <video> textTracks
  useEffect(() => {
    if (hlsRef.current) {
      hlsRef.current.subtitleTrack = captionsEnabled ? Math.max(0, activeSubtitleTrack) : -1;
      hlsRef.current.subtitleDisplay = captionsEnabled;
    }
    const vid = videoRef.current;
    if (vid && vid.textTracks) {
      for (let i = 0; i < vid.textTracks.length; i++) {
        const tr = vid.textTracks[i];
        tr.mode = captionsEnabled ? 'showing' : 'hidden';
      }
    }
  }, [captionsEnabled, activeSubtitleTrack, customSubtitleUrl]);

  const handleLoadSubtitleFile = async (file: File) => {
    try {
      let text = await file.text();
      if (file.name.toLowerCase().endsWith('.srt') && !text.trimStart().startsWith('WEBVTT')) {
        text =
          'WEBVTT\n\n' +
          text
            .replace(/\r+/g, '')
            .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
      }
      const blob = new Blob([text], { type: 'text/vtt' });
      const url = URL.createObjectURL(blob);
      if (customSubtitleRef.current) {
        URL.revokeObjectURL(customSubtitleRef.current);
      }
      customSubtitleRef.current = url;
      setCustomSubtitleUrl(url);
      setCustomSubtitleName(file.name);
      setCaptionsEnabled(true);
      setShowSettingsMenu(false);
    } catch {
      // ignore invalid subtitle file
    }
  };

  const togglePlayPause = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setControlsVisible(true);
        });
    } else {
      vid.pause();
      setIsPlaying(false);
    }
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const vid = videoRef.current;
      if (!vid) return;
      const next = Math.max(0, Math.min(vid.duration || 0, vid.currentTime + delta));
      vid.currentTime = next;
      setCurrentTime(next);
      setSeekToast(delta > 0 ? `+${delta}s` : `${delta}s`);
      if (seekFeedbackTimerRef.current) window.clearTimeout(seekFeedbackTimerRef.current);
      seekFeedbackTimerRef.current = window.setTimeout(() => setSeekToast(null), 650);
      revealControls();
    },
    [revealControls]
  );

  const cycleSpeed = () => {
    const idx = speedOptions.indexOf(playbackSpeed);
    const next = speedOptions[(idx + 1) % speedOptions.length];
    setPlaybackSpeed(next);
    revealControls();
  };

  const handleQualityChange = (lvlIndex: number) => {
    setCurrentLevel(lvlIndex);
    if (hlsRef.current) {
      if (lvlIndex === -1) {
        hlsRef.current.currentLevel = -1;
      } else {
        // Switch at the next segment boundary so playback does not flash a loading spinner
        hlsRef.current.nextLevel = lvlIndex;
      }
    }
    setShowSettingsMenu(false);
    revealControls();
  };

  const togglePiP = async () => {
    const vid = videoRef.current;
    if (!vid) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await vid.requestPictureInPicture();
      }
    } catch {
      // ignore if unsupported
    }
  };

  const enterLandscapeFullscreen = async () => {
    setIsFullscreen(true);
    setForceCssLandscape(true);
    setControlsVisible(true);
    const el: any = containerRef.current;
    try {
      if (el?.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el?.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // CSS landscape fallback works automatically
    }
    try {
      await (screen.orientation as any)?.lock?.('landscape');
    } catch {
      // CSS rotate handles portrait viewports
    }
  };

  const exitLandscapeFullscreen = async () => {
    setIsFullscreen(false);
    setForceCssLandscape(false);
    setFillMode('contain');
    setControlsVisible(true);
    try {
      (screen.orientation as any)?.unlock?.();
    } catch {
      // ignore
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if ((document as any).webkitFullscreenElement) {
        await (document as any).webkitExitFullscreen?.();
      }
    } catch {
      // ignore
    }
  };

  const toggleFullscreen = useCallback(() => {
    if (isImmersiveFullscreen) {
      exitLandscapeFullscreen();
    } else {
      enterLandscapeFullscreen();
    }
  }, [isImmersiveFullscreen]);

  const toggleLandscapeRotate = async () => {
    if (forceCssLandscape) {
      setForceCssLandscape(false);
      setIsFullscreen(Boolean(document.fullscreenElement));
      try {
        (screen.orientation as any)?.unlock?.();
      } catch {
        // ignore
      }
    } else {
      await enterLandscapeFullscreen();
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLocked) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMuted((prev) => !prev);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, togglePlayPause, seekBy, toggleFullscreen]);

  const formatTime = (secs: number) => {
    if (!secs || !isFinite(secs)) return '0:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const attachments = streamData?.attachments || [];
  const effectiveTime = scrubTime !== null ? scrubTime : currentTime;
  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (effectiveTime / duration) * 100)) : 0;
  const isHudVisible =
    !isLocked && (controlsVisible || !isPlaying || showSettingsMenu || showMoreMenu || isScrubbing);

  const getScrubRatio = useCallback(
    (clientX: number, clientY: number) => {
      const bar = scrubBarRef.current;
      if (!bar) return 0;
      const rect = bar.getBoundingClientRect();
      if (isCssRotatedLandscape) {
        if (!rect.height) return 0;
        return Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      }
      if (!rect.width) return 0;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    },
    [isCssRotatedLandscape]
  );

  const handleScrubPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!duration) return;
      e.preventDefault();
      e.stopPropagation();

      const updateAtPointer = (clientX: number, clientY: number, commit: boolean) => {
        const ratio = getScrubRatio(clientX, clientY);
        const targetTime = ratio * duration;
        setScrubTime(targetTime);
        setHoverTime({ ratio, time: targetTime });
        if (commit && videoRef.current) {
          videoRef.current.currentTime = targetTime;
          setCurrentTime(targetTime);
        }
        return targetTime;
      };

      setIsScrubbing(true);
      updateAtPointer(e.clientX, e.clientY, true);
      revealControls();

      const onMove = (ev: PointerEvent) => {
        updateAtPointer(ev.clientX, ev.clientY, true);
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        updateAtPointer(ev.clientX, ev.clientY, true);
        setIsScrubbing(false);
        setScrubTime(null);
        setHoverTime(null);
        revealControls();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [duration, getScrubRatio, revealControls]
  );

  return (
    <div
      ref={containerRef}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') {
          revealControls();
        }
      }}
      style={
        isCssRotatedLandscape
          ? {
              width: '100dvh',
              height: '100dvw',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%) rotate(90deg)',
            }
          : undefined
      }
      className={`fixed z-[75] flex flex-col bg-black text-white overflow-hidden select-none ${
        isCssRotatedLandscape ? 'origin-center' : 'inset-0 h-[100dvh] w-full'
      }`}
    >
      {/* Split-View Workspace: Video Viewport + Side ASK AI Panel */}
      <div
        className={`flex flex-1 min-h-0 overflow-hidden bg-black ${
          isCssRotatedLandscape ? 'flex-row' : 'flex-col sm:flex-row'
        }`}
      >
        {/* Full-Bleed Black Viewport */}
        <div
          onPointerDown={(e) => {
            if (streamData?.isYoutube || resolving || resolveError || isLocked || isAudioOnly) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relLeft = isCssRotatedLandscape
              ? rect.height > 0
                ? (e.clientY - rect.top) / rect.height
                : 0.5
              : rect.width > 0
                ? (e.clientX - rect.left) / rect.width
                : 0.5;
            // Left 35% supports smooth vertical swipe for brightness
            if (relLeft <= 0.35) {
              brightnessSwipeRef.current = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                startBrightness: brightness,
                active: false,
              };
            }
          }}
          onPointerMove={(e) => {
            const drag = brightnessSwipeRef.current;
            if (!drag || drag.pointerId !== e.pointerId) return;
            const dx = isCssRotatedLandscape ? e.clientY - drag.startY : e.clientX - drag.startX;
            const dy = isCssRotatedLandscape ? e.clientX - drag.startX : drag.startY - e.clientY; // up = brighter
            if (!drag.active) {
              if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.2) {
                drag.active = true;
                didSwipeRef.current = true;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              } else {
                return;
              }
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const axisSize = isCssRotatedLandscape ? rect.width : rect.height;
            const scale = axisSize > 0 ? 140 / axisSize : 0.45;
            updateBrightness(drag.startBrightness + dy * scale, true);
          }}
          onPointerUp={(e) => {
            const drag = brightnessSwipeRef.current;
            if (drag && drag.pointerId === e.pointerId) {
              brightnessSwipeRef.current = null;
              if (drag.active) {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }
            }
          }}
          onPointerCancel={(e) => {
            const drag = brightnessSwipeRef.current;
            if (drag && drag.pointerId === e.pointerId) {
              brightnessSwipeRef.current = null;
            }
          }}
          onClick={(e) => {
            if (didSwipeRef.current) {
              didSwipeRef.current = false;
              return;
            }
            const hadMenuOpen = showSettingsMenu || showMoreMenu;
            setShowSettingsMenu(false);
            setShowMoreMenu(false);
            if (streamData?.isYoutube || resolving || resolveError) return;
            if (isLocked) {
              setLockRevealHint(true);
              if (lockHintTimerRef.current) window.clearTimeout(lockHintTimerRef.current);
              lockHintTimerRef.current = window.setTimeout(() => setLockRevealHint(false), 2200);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
            const now = Date.now();
            const prevTap = lastTapRef.current;
            if (prevTap && now - prevTap.time < 280) {
              lastTapRef.current = null;
              if (relX < 0.35) {
                seekBy(-10);
                return;
              }
              if (relX > 0.65) {
                seekBy(10);
                return;
              }
              togglePlayPause();
              return;
            }
            lastTapRef.current = { time: now, x: relX };
            // If a menu was open, just close it and keep controls visible
            if (hadMenuOpen) {
              setControlsVisible(true);
              scheduleAutoHide();
              return;
            }
            // If a mouse move just revealed controls within the same click (<300ms), keep them visible
            if (!controlsVisible || now - lastMouseRevealRef.current < 300) {
              setControlsVisible(true);
              scheduleAutoHide();
            } else {
              setControlsVisible(false);
              if (hideTimerRef.current) {
                window.clearTimeout(hideTimerRef.current);
                hideTimerRef.current = null;
              }
            }
          }}
          className="relative flex flex-1 min-w-0 min-h-0 items-center justify-center bg-black overflow-hidden touch-none"
        >
          {/* Top Minimal Header Bar (Back + Title + Download + 3-dots menu) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute top-0 left-0 right-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-2.5 px-3 sm:px-5 bg-gradient-to-b from-black/90 via-black/45 to-transparent transition-all duration-200 ${
              isHudVisible || resolving || resolveError || streamData?.isYoutube
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 -translate-y-4 pointer-events-none'
            }`}
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                onClick={() => {
                  if (isImmersiveFullscreen) {
                    exitLandscapeFullscreen();
                  } else {
                    onBack();
                  }
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10 active:scale-95 transition"
                title={isImmersiveFullscreen ? 'Exit Fullscreen' : 'Back'}
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h2 className="font-['Sora'] text-sm sm:text-base font-semibold tracking-tight text-white truncate">
                {lecture.title}
              </h2>
            </div>

            {/* Right Top Utility Actions: Direct Download + 3-Dots Overflow Menu */}
            <div className="flex items-center gap-1 shrink-0">
              {!lecture.offlineId && !streamData?.isYoutube && (
                <button
                  type="button"
                  onClick={() => {
                    const isNt =
                      lecture.batchId.startsWith('nt_') || lecture.videoType === 'nexttoppers';
                    const isInst =
                      lecture.batchId.startsWith('inst_') || lecture.videoType === 'institute';
                    const instId = isInst
                      ? lecture.batchId.slice(5).split('_')[0]
                      : undefined;
                    setShowMoreMenu(false);
                    openLectureDownloadModal({
                      batchId: lecture.batchId,
                      batchName: lecture.batchName,
                      programId: lecture.programId,
                      subjectId: lecture.subjectId,
                      subjectName: lecture.subjectName,
                      topicId: lecture.topicId,
                      videoId: lecture.videoId,
                      findKey: lecture.findKey,
                      videoDetailsId: lecture.videoDetailsId,
                      typeId: lecture.typeId,
                      title: lecture.title,
                      videoImg: lecture.videoImg,
                      videoType: lecture.videoType || 'new',
                      playType: lecture.playType || 'Lecture',
                      rawVideoUrl: lecture.rawVideoUrl,
                      branch: isNt ? 'next-toppers' : 'pw',
                      ref: isNt ? 'nt' : instId,
                      resolvedStream: streamData,
                    });
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 active:scale-95 transition"
                  title="Download Lecture (MP4/Audio)"
                  aria-label="Download Lecture"
                >
                  <Download className="h-5 w-5" />
                </button>
              )}

              <div className="relative">
                <button
                  onClick={() => {
                    setShowMoreMenu((prev) => !prev);
                    setShowSettingsMenu(false);
                    revealControls();
                  }}
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
                    showMoreMenu
                      ? 'bg-[#5B5CE6] text-white'
                      : 'text-white hover:bg-white/10'
                  }`}
                  title="More options"
                >
                  <MoreVertical className="h-5 w-5" />
                </button>

            {showMoreMenu && (
              <div className="absolute right-0 top-12 z-50 w-56 rounded-xl border border-white/15 bg-neutral-950/95 p-1.5 shadow-2xl backdrop-blur-xl text-xs">
                {!lecture.offlineId && !streamData?.isYoutube && (
                  <button
                    onClick={() => {
                      const isNt =
                        lecture.batchId.startsWith('nt_') || lecture.videoType === 'nexttoppers';
                      const isInst =
                        lecture.batchId.startsWith('inst_') || lecture.videoType === 'institute';
                      const instId = isInst
                        ? lecture.batchId.slice(5).split('_')[0]
                        : undefined;
                      setShowMoreMenu(false);
                      openLectureDownloadModal({
                        batchId: lecture.batchId,
                        batchName: lecture.batchName,
                        programId: lecture.programId,
                        subjectId: lecture.subjectId,
                        subjectName: lecture.subjectName,
                        topicId: lecture.topicId,
                        videoId: lecture.videoId,
                        findKey: lecture.findKey,
                        videoDetailsId: lecture.videoDetailsId,
                        typeId: lecture.typeId,
                        title: lecture.title,
                        videoImg: lecture.videoImg,
                        videoType: lecture.videoType || 'new',
                        playType: lecture.playType || 'Lecture',
                        rawVideoUrl: lecture.rawVideoUrl,
                        branch: isNt ? 'next-toppers' : 'pw',
                        ref: isNt ? 'nt' : instId,
                        resolvedStream: streamData,
                      });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left font-semibold text-white hover:bg-[#5B5CE6]/20"
                  >
                    <Download className="h-4 w-4 text-[#818CF8]" />
                    <span>Download Lecture (MP4/Audio)</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    const nextState = toggleLectureCompleted({
                      batchId: lecture.batchId,
                      subjectId: lecture.subjectId,
                      topicId: lecture.topicId,
                      videoId: lecture.videoId,
                      title: lecture.title,
                    });
                    setCompleted(isLectureCompleted(lecture.batchId, lecture.videoId, nextState));
                    onAdventureUpdate?.();
                    setShowMoreMenu(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left font-semibold text-white hover:bg-[#5B5CE6]/20"
                >
                  <CheckCircle2
                    className={`h-4 w-4 ${completed ? 'text-emerald-400' : 'text-[#818CF8]'}`}
                  />
                  <span>{completed ? 'Lecture Completed' : 'Mark Lecture Complete'}</span>
                </button>

                <button
                  onClick={() => {
                    setFillMode((prev) => (prev === 'contain' ? 'cover' : 'contain'));
                    setShowMoreMenu(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left font-semibold text-white hover:bg-[#5B5CE6]/20"
                >
                  <Expand className="h-4 w-4 text-[#818CF8]" />
                  <span>Screen Scaling: {fillMode === 'cover' ? 'Fill' : 'Fit'}</span>
                </button>

                <button
                  onClick={() => {
                    setShowMoreMenu(false);
                    toggleLandscapeRotate();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left font-semibold text-white hover:bg-[#5B5CE6]/20"
                >
                  <Smartphone className="h-4 w-4 -rotate-90 text-[#818CF8]" />
                  <span>{forceCssLandscape ? 'Exit Landscape Rotate' : 'Rotate to Landscape'}</span>
                </button>

                <div className="my-1 border-t border-white/10" />
                <div className="px-3 py-1.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-neutral-300">
                    <span className="flex items-center gap-1.5">
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      <span>Brightness</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => updateBrightness(100, true)}
                      className="font-mono text-[10px] font-bold text-[#818CF8] hover:underline"
                      title="Reset brightness to 100%"
                    >
                      {brightness}%
                    </button>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={150}
                    step={5}
                    value={brightness}
                    onChange={(e) => updateBrightness(Number(e.target.value), true)}
                    className="w-full h-1.5 accent-[#5B5CE6] cursor-pointer"
                    aria-label="Video Brightness"
                  />
                </div>

                <div className="my-1 border-t border-white/10" />
                <div className="px-3 py-1 text-[11px] font-bold text-neutral-400 flex items-center gap-1.5">
                  <Moon className="h-3.5 w-3.5 text-[#818CF8]" />
                  <span>Sleep Timer {sleepTimerMinutes ? `(${sleepTimerMinutes}m)` : ''}</span>
                </div>
                <div className="grid grid-cols-4 gap-1 px-2 pb-1">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => {
                        setSleepTimerMinutes(sleepTimerMinutes === mins ? null : mins);
                        setShowMoreMenu(false);
                      }}
                      className={`rounded-md py-1.5 font-mono text-[11px] font-bold transition ${
                        sleepTimerMinutes === mins
                          ? 'bg-[#5B5CE6] text-white'
                          : 'bg-white/10 text-neutral-200 hover:bg-[#5B5CE6]/30'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>
            )}
              </div>
            </div>
          </div>

        {/* Left Middle Screen Lock / Unlock Button (Exact frosted circular ring) */}
        {!streamData?.isYoutube && !resolving && !resolveError && (isHudVisible || isLocked) && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsLocked((prev) => !prev);
              revealControls();
            }}
            className={`absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 ${
              isLocked
                ? 'border-[#5B5CE6] bg-[#5B5CE6] text-white shadow-[0_0_20px_rgba(91,92,230,0.6)]'
                : 'border-white/25 bg-white/[0.06] text-white hover:border-white/50 hover:bg-white/15'
            }`}
            title={isLocked ? 'Unlock Player Controls' : 'Lock Screen Controls'}
          >
            {isLocked ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
          </button>
        )}

        {/* Watch-Time XP Earned Toast */}
        {xpToast && (
          <div className="pointer-events-none absolute top-20 right-4 z-30 rounded-full border border-emerald-400/40 bg-emerald-600/95 px-3.5 py-1.5 font-mono text-xs font-bold text-white shadow-xl backdrop-blur-md">
            {xpToast}
          </div>
        )}

        {/* Loading State (Indigo arc spinner + "Loading..." matching screenshot) */}
        {resolving ? (
          <div className="flex flex-col items-center gap-3 text-center p-6">
            <div className="h-11 w-11 rounded-full border-[3.5px] border-white/10 border-t-[#5B5CE6] border-r-[#5B5CE6] animate-spin" />
            <p className="text-xs sm:text-sm font-medium text-neutral-300 tracking-wide">
              Loading...
            </p>
          </div>
        ) : resolveError ? (
          <div className="flex flex-col items-center gap-3.5 text-center p-6 max-w-md">
            <AlertTriangle className="h-12 w-12 text-[#5B5CE6]" />
            <h3 className="font-['Sora'] text-lg font-bold text-white">
              Could Not Play Video
            </h3>
            <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">{resolveError}</p>
            <div className="flex flex-wrap justify-center gap-2.5 mt-2">
              {resolveNeedsPwLogin && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowPwLoginModal(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-white hover:bg-amber-600 transition shadow-lg shadow-amber-500/30"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Login with PW OTP</span>
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void loadStream(true, currentTime);
                }}
                className="rounded-lg bg-[#5B5CE6] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#4F46E5] transition shadow-lg shadow-[#5B5CE6]/30"
              >
                Retry Stream
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onBack();
                }}
                className="rounded-lg border border-white/20 bg-white/10 px-6 py-2.5 text-sm font-bold text-white hover:bg-white/20 transition"
              >
                Go Back
              </button>
            </div>
          </div>
        ) : streamData?.isYoutube ? (
          <iframe
            src={streamData.youtubeEmbedUrl}
            title={lecture.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="h-full w-full border-none pt-14"
          />
        ) : (
          <>
            {/* Real HTML5 Video Element (brightness filter applies only to video, not HUD) */}
            <video
              ref={videoRef}
              playsInline
              preload="auto"
              style={{ filter: brightness !== 100 ? `brightness(${brightness / 100})` : undefined }}
              onPlay={() => {
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                  bufferingTimerRef.current = null;
                }
                setIsPlaying(true);
                setIsBuffering(false);
              }}
              onPause={() => {
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                  bufferingTimerRef.current = null;
                }
                setIsPlaying(false);
                setIsBuffering(false);
                flushWatchSeconds();
              }}
              onEnded={() => {
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                  bufferingTimerRef.current = null;
                }
                setIsPlaying(false);
                flushWatchSeconds();
              }}
              onWaiting={() => {
                const vid = videoRef.current;
                if (vid && vid.paused) return;
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                }
                bufferingTimerRef.current = window.setTimeout(() => {
                  bufferingTimerRef.current = null;
                  const curVid = videoRef.current;
                  if (curVid && !curVid.paused && curVid.readyState < 3) {
                    setIsBuffering(true);
                  }
                }, 320);
              }}
              onPlaying={() => {
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                  bufferingTimerRef.current = null;
                }
                setIsPlaying(true);
                setIsBuffering(false);
              }}
              onCanPlay={() => {
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                  bufferingTimerRef.current = null;
                }
                setIsBuffering(false);
              }}
              onCanPlayThrough={() => {
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                  bufferingTimerRef.current = null;
                }
                setIsBuffering(false);
              }}
              onSeeked={() => {
                if (bufferingTimerRef.current) {
                  window.clearTimeout(bufferingTimerRef.current);
                  bufferingTimerRef.current = null;
                }
                setIsBuffering(false);
              }}
              onError={() => {
                if (streamData?.isDirectMp4) {
                  setResolveError('Offline or direct video file could not be played.');
                }
              }}
              onProgress={(e) => {
                const vid = e.currentTarget;
                if (vid.duration && vid.buffered.length > 0) {
                  const end = vid.buffered.end(vid.buffered.length - 1);
                  setBufferedPercent(Math.min(100, (end / vid.duration) * 100));
                }
              }}
              onTimeUpdate={(e) => {
                const vid = e.currentTarget;
                if (isBuffering && !vid.paused && vid.readyState >= 3) {
                  if (bufferingTimerRef.current) {
                    window.clearTimeout(bufferingTimerRef.current);
                    bufferingTimerRef.current = null;
                  }
                  setIsBuffering(false);
                }
                const cur = vid.currentTime;
                const dur = vid.duration || 0;
                setCurrentTime(cur);
                if (dur > 0 && vid.buffered.length > 0) {
                  const end = vid.buffered.end(vid.buffered.length - 1);
                  setBufferedPercent(Math.min(100, (end / dur) * 100));
                }
                if (dur > 0 && cur / dur >= 0.8 && !completed) {
                  markLectureCompleted({
                    batchId: lecture.batchId,
                    subjectId: lecture.subjectId,
                    topicId: lecture.topicId,
                    videoId: lecture.videoId,
                    title: lecture.title,
                  });
                  setCompleted(true);
                  onAdventureUpdate?.();
                }
              }}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              className={`h-full w-full cursor-pointer ${
                fillMode === 'cover' ? 'object-cover' : 'object-contain'
              } ${isAudioOnly ? 'opacity-0 pointer-events-none absolute inset-0' : ''}`}
            >
              {customSubtitleUrl && (
                <track
                  kind="subtitles"
                  src={customSubtitleUrl}
                  srcLang="en"
                  label={customSubtitleName || 'Custom Captions'}
                  default={captionsEnabled}
                />
              )}
            </video>

            {/* Transparent Gesture Surface over <video> so taps never get swallowed by mobile WebViews */}
            {!isAudioOnly && (
              <div
                aria-hidden="true"
                className="absolute inset-0 z-[5] cursor-pointer touch-none"
              />
            )}

            {/* Lock feedback toast when locked screen is tapped */}
            {isLocked && lockRevealHint && (
              <div className="pointer-events-none absolute top-20 z-30 rounded-full border border-white/20 bg-black/80 px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
                Controls locked · Tap Unlock icon
              </div>
            )}

            {/* Center Play Overlay when paused & not buffering */}
            {!isLocked && !isPlaying && !isBuffering && !isAudioOnly && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlayPause();
                }}
                className="pointer-events-auto absolute z-10 flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-[#5B5CE6]/90 text-white shadow-[0_0_32px_rgba(91,92,230,0.6)] hover:bg-[#5B5CE6] hover:scale-105 active:scale-95 transition"
                title="Play Lecture"
              >
                <Play className="h-8 w-8 sm:h-9 sm:w-9 fill-current ml-1" />
              </button>
            )}

            {/* Quick Seek Toast */}
            {seekToast && (
              <div className="pointer-events-none absolute top-20 z-20 rounded-full bg-[#5B5CE6] px-4 py-1.5 font-mono text-xs sm:text-sm font-bold text-white shadow-xl">
                {seekToast}
              </div>
            )}

            {/* Vertical Brightness HUD Indicator */}
            {showBrightnessHud && !isAudioOnly && (
              <div className="pointer-events-none absolute left-4 sm:left-6 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-black/80 px-2.5 py-3 shadow-2xl backdrop-blur-md">
                <Sun className="h-4.5 w-4.5 text-amber-400" />
                <div className="relative h-24 w-1.5 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="absolute inset-x-0 bottom-0 rounded-full bg-amber-400 transition-all duration-75"
                    style={{ height: `${((brightness - 25) / 125) * 100}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-bold tabular-nums text-white">
                  {brightness}%
                </span>
              </div>
            )}

            {/* Buffering Spinner ("Loading...") matching screenshot */}
            {isBuffering && !isAudioOnly && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/35">
                <div className="h-11 w-11 rounded-full border-[3.5px] border-white/10 border-t-[#5B5CE6] border-r-[#5B5CE6] animate-spin" />
                <span className="text-xs sm:text-sm font-medium text-neutral-300 tracking-wide">
                  Loading...
                </span>
              </div>
            )}

            {/* Audio-Only Overlay */}
            {isAudioOnly && (
              <div className="flex flex-col items-center justify-center p-6 text-center z-10">
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#5B5CE6]/20 border border-[#5B5CE6] shadow-2xl">
                  <Headphones className="h-12 w-12 text-[#818CF8] animate-pulse" />
                </div>
                <h3 className="mt-5 font-['Sora'] text-lg sm:text-xl font-bold text-white max-w-md">
                  {lecture.title}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-neutral-300 font-medium">
                  Audio-Only Mode Active • Saving Battery &amp; Data
                </p>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsAudioOnly(false);
                  }}
                  className="mt-5 rounded-lg bg-[#5B5CE6] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#4F46E5] transition"
                >
                  Turn Video Back On
                </button>
              </div>
            )}

            {/* Bottom Controls Scrim (Same-to-same exact screenshot layout) */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-3 sm:px-6 pb-3 sm:pb-4 pt-8 transition-all duration-200 ${
                isHudVisible
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 translate-y-4 pointer-events-none'
              }`}
            >
              {/* Time & Speed Row above Seek Bar */}
              <div className="flex items-center justify-between mb-2 px-0.5">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs sm:text-sm font-medium tabular-nums text-white">
                    {formatTime(effectiveTime)}
                  </span>
                  <button
                    onClick={cycleSpeed}
                    className="rounded-[5px] bg-[#5B5CE6] hover:bg-[#4F46E5] px-2 py-0.5 font-mono text-[11px] font-bold text-white shadow-sm transition active:scale-95"
                    title="Tap to change playback speed"
                  >
                    {playbackSpeed}x
                  </button>
                </div>
                <span className="font-mono text-xs sm:text-sm font-medium tabular-nums text-white">
                  {formatTime(duration)}
                </span>
              </div>

              {/* Sleek Scrub Bar */}
              <div
                ref={scrubBarRef}
                onPointerDown={handleScrubPointerDown}
                onPointerMove={(e) => {
                  if (e.pointerType !== 'mouse' || !duration || isScrubbing) return;
                  const ratio = getScrubRatio(e.clientX, e.clientY);
                  setHoverTime({ ratio, time: ratio * duration });
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse' && !isScrubbing) setHoverTime(null);
                }}
                className="group relative w-full py-2 -my-1 mb-2 cursor-pointer touch-none select-none"
              >
                <div className={`relative w-full rounded-full bg-white/20 transition-all ${isScrubbing ? 'h-2' : 'h-[3px] group-hover:h-1.5'}`}>
                  {(hoverTime || isScrubbing) && (
                    <div
                      className="pointer-events-none absolute -top-9 -translate-x-1/2 rounded-md bg-[#5B5CE6] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white shadow-lg"
                      style={{ left: `${(hoverTime ? hoverTime.ratio : progressPercent / 100) * 100}%` }}
                    >
                      {formatTime(hoverTime ? hoverTime.time : effectiveTime)}
                    </div>
                  )}
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-white/35 pointer-events-none"
                    style={{ width: `${bufferedPercent}%` }}
                  />
                  <div
                    className="relative h-full rounded-full bg-[#5B5CE6]"
                    style={{ width: `${progressPercent}%` }}
                  />
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 -ml-1.5 rounded-full bg-[#5B5CE6] ring-2 ring-white shadow-md transition-all ${
                      isScrubbing
                        ? 'h-4 w-4 scale-110 opacity-100'
                        : 'h-3 w-3 opacity-0 group-hover:opacity-100'
                    }`}
                    style={{ left: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Bottom Controls Row: Left [Play, -10s, +10s, Vol] | Right [Ask AI Pill, Screen Fit, Notes, Audio, Settings, PiP, Fullscreen] */}
              <div className="flex items-center justify-between gap-1 sm:gap-2 pt-0.5">
                {/* Left Transport Icons (Crisp White matching screenshot) */}
                <div className={`flex items-center shrink-0 ${showAiDrawer ? 'gap-0 sm:gap-1' : 'gap-0 min-[400px]:gap-0.5 sm:gap-2'}`}>
                  <button
                    onClick={togglePlayPause}
                    className={`flex items-center justify-center rounded-full text-white hover:bg-white/10 active:scale-95 transition ${
                      showAiDrawer ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-10 sm:w-10'
                    }`}
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4 sm:h-5 sm:w-5 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 sm:h-5 sm:w-5 fill-current" />
                    )}
                  </button>

                  <button
                    onClick={() => seekBy(-10)}
                    className={`relative flex items-center justify-center rounded-full text-white hover:bg-white/10 active:scale-95 transition ${
                      showAiDrawer ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-10 sm:w-10'
                    }`}
                    title="Rewind 10s"
                  >
                    <RotateCcw className="h-4 w-4 sm:h-5 sm:w-5" />
                    <span className="absolute text-[7px] sm:text-[8px] font-extrabold leading-none mt-0.5">10</span>
                  </button>

                  <button
                    onClick={() => seekBy(10)}
                    className={`relative flex items-center justify-center rounded-full text-white hover:bg-white/10 active:scale-95 transition ${
                      showAiDrawer ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-10 sm:w-10'
                    }`}
                    title="Forward 10s"
                  >
                    <RotateCw className="h-4 w-4 sm:h-5 sm:w-5" />
                    <span className="absolute text-[7px] sm:text-[8px] font-extrabold leading-none mt-0.5">10</span>
                  </button>

                  <button
                    onClick={() => setIsMuted(!isMuted)}
                    className={`flex items-center justify-center rounded-full transition active:scale-95 ${
                      showAiDrawer ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-10 sm:w-10'
                    } ${
                      isMuted
                        ? 'text-[#818CF8] bg-white/10'
                        : 'text-white hover:bg-white/10'
                    }`}
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" /> : <Volume2 className="h-4 w-4 sm:h-5 sm:w-5 fill-current" />}
                  </button>
                </div>

                {/* Right Utility Icons (Exact screenshot order & styling) */}
                <div className={`flex items-center shrink-0 ${showAiDrawer ? 'gap-0 sm:gap-1' : 'gap-0 min-[400px]:gap-0.5 sm:gap-1.5'}`}>
                  {/* Gradient-Bordered Institute-Aware Ask AI Pill */}
                  {(() => {
                    const pillPersona = resolveAiPersonaFromLecture(lecture);
                    const pillMeta = getAiPersonaMeta(pillPersona);
                    const isGuruPill = pillPersona === 'study-cloud';
                    return (
                      <button
                        onClick={() => {
                          setShowAiDrawer((prev) => !prev);
                          setShowNotesDrawer(false);
                          setShowSettingsMenu(false);
                          revealControls();
                        }}
                        className={`group relative rounded-full p-[1.5px] bg-gradient-to-r from-[#38BDF8] via-[#A78BFA] to-[#FB7185] transition active:scale-95 shrink-0 mr-0.5 sm:mr-1 ${
                          showAiDrawer ? 'shadow-[0_0_18px_rgba(244,114,182,0.55)]' : ''
                        }`}
                        aria-label={`Open ${pillMeta.title}`}
                        title={pillMeta.title}
                      >
                        <span className={`flex items-center gap-1 sm:gap-2 rounded-full bg-[#090B10] ${
                          showAiDrawer
                            ? 'h-7 px-2 sm:h-8 sm:px-3'
                            : 'h-7 min-[400px]:h-8 sm:h-9 px-2 min-[400px]:px-2.5 sm:px-3.5'
                        }`}>
                          <span className="flex h-4 w-4 min-[400px]:h-5 min-[400px]:w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#C7D2FE]">
                            <img
                              src={
                                isGuruPill
                                  ? '/assets/aistudio/Screenshot_2026_1126_234908_5c427dc1.png'
                                  : pillMeta.logoUrl
                              }
                              alt={pillMeta.shortName}
                              referrerPolicy="no-referrer"
                              className={
                                isGuruPill
                                  ? 'h-full w-full rounded-full object-cover scale-[2.02] -translate-x-[1.5%]'
                                  : 'h-full w-full rounded-full object-cover'
                              }
                            />
                          </span>
                          <span className="text-[10px] min-[400px]:text-[11px] sm:text-xs font-semibold tracking-tight text-white whitespace-nowrap">
                            {pillMeta.shortName}
                          </span>
                        </span>
                      </button>
                    );
                  })()}

                  {/* Aspect / Fit Screen Icon |[▶]| */}
                  <button
                    onClick={() => {
                      setFillMode((prev) => (prev === 'contain' ? 'cover' : 'contain'));
                      revealControls();
                    }}
                    className={`flex h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition active:scale-95 ${
                      fillMode === 'cover'
                        ? 'text-[#818CF8] bg-white/10'
                        : 'text-white hover:bg-white/10'
                    }`}
                    title={`Screen Scaling: ${fillMode === 'cover' ? 'Fill' : 'Fit'}`}
                  >
                    <svg className="h-4 w-4 sm:h-5 sm:w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="2.5" y1="5" x2="2.5" y2="19" />
                      <rect x="6" y="6" width="12" height="12" rx="1.5" />
                      <polygon points="10.5,9.5 15,12 10.5,14.5" fill="currentColor" stroke="none" />
                      <line x1="21.5" y1="5" x2="21.5" y2="19" />
                    </svg>
                  </button>

                  {/* Notes / Attachments */}
                  <button
                    onClick={() => {
                      setShowNotesDrawer((prev) => !prev);
                      setShowAiDrawer(false);
                      setShowSettingsMenu(false);
                      revealControls();
                    }}
                    className={`relative flex h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition active:scale-95 ${
                      showNotesDrawer
                        ? 'text-[#818CF8] bg-white/10'
                        : 'text-white hover:bg-white/10'
                    }`}
                    title={`Lecture Notes (${attachments.length})`}
                  >
                    <List className="h-4 w-4 sm:h-5 sm:w-5" />
                    {attachments.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-[14px] sm:h-4 sm:min-w-[16px] items-center justify-center rounded-full bg-[#5B5CE6] px-1 font-mono text-[8px] sm:text-[9px] font-bold text-white ring-1 ring-black">
                        {attachments.length}
                      </span>
                    )}
                  </button>

                  {/* Audio-Only Toggle */}
                  <button
                    onClick={() => setIsAudioOnly(!isAudioOnly)}
                    className={`flex h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition active:scale-95 ${
                      isAudioOnly
                        ? 'text-[#818CF8] bg-white/10'
                        : 'text-white hover:bg-white/10'
                    }`}
                    title="Audio-Only Mode"
                  >
                    <Headphones className="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>

                  {/* Settings (Quality, Speed & Captions) */}
                  <div className="relative">
                    <button
                      onClick={() => {
                        setShowSettingsMenu((prev) => !prev);
                        setShowMoreMenu(false);
                        revealControls();
                      }}
                      className={`flex h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition active:scale-95 ${
                        showSettingsMenu
                          ? 'text-[#818CF8] bg-white/10'
                          : 'text-white hover:bg-white/10'
                      }`}
                      title="Quality, Speed & Captions"
                    >
                      <Settings className="h-4 w-4 sm:h-5 sm:w-5" />
                    </button>

                    <input
                      ref={subtitleFileInputRef}
                      type="file"
                      accept=".vtt,.srt,text/vtt"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleLoadSubtitleFile(file);
                        e.target.value = '';
                      }}
                    />

                    {showSettingsMenu && (
                      <div className="absolute right-0 bottom-12 z-50 w-60 rounded-xl border border-white/15 bg-neutral-950/95 p-3 shadow-2xl backdrop-blur-xl text-xs space-y-3">
                        {qualityLevels.length > 0 && (
                          <div>
                            <div className="mb-1.5 font-bold text-neutral-400 uppercase tracking-wider text-[10px]">
                              Video Quality
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              <button
                                onClick={() => handleQualityChange(-1)}
                                className={`rounded-md py-1.5 font-semibold transition ${
                                  currentLevel === -1
                                    ? 'bg-[#5B5CE6] text-white'
                                    : 'bg-white/10 text-neutral-200 hover:bg-[#5B5CE6]/30'
                                }`}
                              >
                                {currentLevel === -1 && autoLevelLabel ? `Auto (${autoLevelLabel})` : 'Auto'}
                              </button>
                              {qualityLevels.map((lvl) => (
                                <button
                                  key={lvl.index}
                                  onClick={() => handleQualityChange(lvl.index)}
                                  className={`rounded-md py-1.5 font-semibold transition ${
                                    currentLevel === lvl.index
                                      ? 'bg-[#5B5CE6] text-white'
                                      : 'bg-white/10 text-neutral-200 hover:bg-[#5B5CE6]/30'
                                  }`}
                                >
                                  {lvl.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="mb-1.5 font-bold text-neutral-400 uppercase tracking-wider text-[10px]">
                            Playback Speed
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {speedOptions.map((spd) => (
                              <button
                                key={spd}
                                onClick={() => {
                                  setPlaybackSpeed(spd);
                                  setShowSettingsMenu(false);
                                  revealControls();
                                }}
                                className={`rounded-md py-1.5 font-mono font-semibold transition ${
                                  playbackSpeed === spd
                                    ? 'bg-[#5B5CE6] text-white'
                                    : 'bg-white/10 text-neutral-200 hover:bg-[#5B5CE6]/30'
                                }`}
                              >
                                {spd}x
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between font-bold text-neutral-400 uppercase tracking-wider text-[10px]">
                            <span className="flex items-center gap-1">
                              <Sun className="h-3 w-3 text-amber-400" />
                              Brightness
                            </span>
                            <button
                              type="button"
                              onClick={() => updateBrightness(100, true)}
                              className="font-mono text-[#818CF8] hover:underline normal-case font-semibold"
                            >
                              {brightness}% · Reset
                            </button>
                          </div>
                          <input
                            type="range"
                            min={25}
                            max={150}
                            step={5}
                            value={brightness}
                            onChange={(e) => updateBrightness(Number(e.target.value), true)}
                            className="w-full h-1.5 accent-[#5B5CE6] cursor-pointer"
                            aria-label="Video Brightness"
                          />
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between font-bold text-neutral-400 uppercase tracking-wider text-[10px]">
                            <span>Captions / Subtitles</span>
                            <button
                              type="button"
                              onClick={() => subtitleFileInputRef.current?.click()}
                              className="text-[#818CF8] hover:underline normal-case font-semibold"
                            >
                              + Load .VTT/.SRT
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <button
                              onClick={() => {
                                setCaptionsEnabled(false);
                                setActiveSubtitleTrack(-1);
                                setShowSettingsMenu(false);
                              }}
                              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                                !captionsEnabled
                                  ? 'bg-[#5B5CE6] text-white'
                                  : 'bg-white/10 text-neutral-200 hover:bg-[#5B5CE6]/30'
                              }`}
                            >
                              Off
                            </button>
                            {subtitleTracks.map((tr) => (
                              <button
                                key={tr.id}
                                onClick={() => {
                                  setActiveSubtitleTrack(tr.id);
                                  setCaptionsEnabled(true);
                                  setShowSettingsMenu(false);
                                }}
                                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                                  captionsEnabled && activeSubtitleTrack === tr.id
                                    ? 'bg-[#5B5CE6] text-white'
                                    : 'bg-white/10 text-neutral-200 hover:bg-[#5B5CE6]/30'
                                }`}
                              >
                                {tr.name}
                              </button>
                            ))}
                            {customSubtitleUrl && (
                              <button
                                onClick={() => {
                                  setCaptionsEnabled(true);
                                  setShowSettingsMenu(false);
                                }}
                                className={`rounded-md px-2.5 py-1 font-semibold transition truncate max-w-[140px] ${
                                  captionsEnabled ? 'bg-[#5B5CE6] text-white' : 'bg-white/10 text-neutral-200'
                                }`}
                              >
                                {customSubtitleName || 'Uploaded CC'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Picture in Picture */}
                  <button
                    onClick={togglePiP}
                    className="flex h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full text-white hover:bg-white/10 transition active:scale-95"
                    title="Picture in Picture"
                  >
                    <PictureInPicture2 className="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>

                  {/* Fullscreen Toggle */}
                  <button
                    onClick={toggleFullscreen}
                    className={`flex h-7 w-7 min-[400px]:h-8 min-[400px]:w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition active:scale-95 ${
                      isImmersiveFullscreen
                        ? 'text-[#818CF8] bg-white/10'
                        : 'text-white hover:bg-white/10'
                    }`}
                    title={isImmersiveFullscreen ? 'Exit Fullscreen' : 'Landscape Fullscreen'}
                  >
                    {isImmersiveFullscreen ? (
                      <Minimize2 className="h-4 w-4 sm:h-5 sm:w-5" />
                    ) : (
                      <Maximize2 className="h-4 w-4 sm:h-5 sm:w-5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Attachments / Notes Drawer */}
        {showNotesDrawer && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-0 bottom-0 z-30 w-full max-w-md border-l border-white/15 bg-neutral-950/95 p-4 backdrop-blur-xl flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#818CF8]" />
                <h4 className="font-['Sora'] text-sm sm:text-base font-bold text-white">
                  Lecture Notes &amp; Attachments
                </h4>
              </div>
              <button
                onClick={() => setShowNotesDrawer(false)}
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 flex-1 overflow-y-auto space-y-2.5">
              {attachments.length === 0 ? (
                <p className="text-xs sm:text-sm text-neutral-400 py-6 text-center">
                  No PDF attachments linked directly to this lecture. Check the Chapter Notes tab!
                </p>
              ) : (
                attachments.map((att, i) => {
                  const rawHref = resolveAttachmentUrl(att);
                  const fileName = att.name || `Attachment ${i + 1}.pdf`;
                  if (!rawHref) {
                    return (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs sm:text-sm opacity-70"
                      >
                        <span className="font-semibold text-white truncate pr-2">
                          {fileName}
                        </span>
                        <span className="text-xs text-neutral-400 shrink-0">Unavailable</span>
                      </div>
                    );
                  }
                  const attRef = lecture.batchId.startsWith('inst_')
                    ? lecture.batchId.replace(/^inst_/, '').split('_')[0]
                    : lecture.batchId.startsWith('nt_') || lecture.videoType === 'nexttoppers'
                    ? 'nt'
                    : undefined;
                  const isDownloading = downloadingAttIdx === i;
                  const isDone = downloadedAttIdx === i;
                  return (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs sm:text-sm hover:border-[#5B5CE6]/50 transition"
                    >
                      <span className="font-semibold text-white truncate pr-2 flex-1">
                        {fileName}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openPdfViewer(rawHref, fileName, attRef)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-neutral-100 hover:bg-[#5B5CE6] hover:border-[#5B5CE6] transition"
                          title="Open in Drive-style Viewer"
                          aria-label="Open PDF Viewer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <a
                          href={buildPdfProxyUrl(rawHref, fileName, false, attRef)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-neutral-100 hover:bg-white/20 transition"
                          title="Open File in New Tab"
                          aria-label="Open File Externally"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={async () => {
                            setDownloadingAttIdx(i);
                            try {
                              await downloadPdfFile(rawHref, fileName, attRef);
                              setDownloadedAttIdx(i);
                              setTimeout(() => setDownloadedAttIdx(null), 2500);
                            } catch {
                              window.location.assign(buildPdfProxyUrl(rawHref, fileName, true, attRef));
                            } finally {
                              setDownloadingAttIdx(null);
                            }
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B5CE6] text-white hover:bg-[#4F46E5] disabled:opacity-60 transition"
                          title={isDone ? 'Saved' : 'Download File'}
                          aria-label="Download File"
                        >
                          {isDownloading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : isDone ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        </div>

        {/* Docked Side-by-Side Institute-Dedicated ASK AI Panel */}
        {showAiDrawer && (() => {
          const resolvedAiPersona = resolveAiPersonaFromLecture(lecture);
          const scopeKey = `${resolvedAiPersona}-lecture:${lecture.batchId}:${lecture.videoId}`;
          return (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`shrink-0 overflow-hidden bg-white shadow-2xl ${
                isCssRotatedLandscape
                  ? 'w-[345px] h-full border-l border-white/15'
                  : 'w-full h-[55%] sm:h-full sm:w-[360px] md:w-[410px] border-t sm:border-t-0 sm:border-l border-white/15'
              }`}
            >
              <StudyAiPanel
                variant="drawer"
                aiPersona={resolvedAiPersona}
                scopeKey={scopeKey}
                context={{
                  batchName: lecture.batchName,
                  subjectName: lecture.subjectName,
                  topicName: lecture.topicName,
                  lectureTitle: lecture.title,
                  branch: resolvedAiPersona,
                }}
                onClose={() => setShowAiDrawer(false)}
              />
            </div>
          );
        })()}
      </div>

      {showPwLoginModal && (
        <div onClick={(e) => e.stopPropagation()}>
          <PwLoginModal
            onClose={() => setShowPwLoginModal(false)}
            onSuccess={() => {
              setResolveNeedsPwLogin(false);
              void loadStream(true, currentTime);
            }}
          />
        </div>
      )}
    </div>
  );
};
