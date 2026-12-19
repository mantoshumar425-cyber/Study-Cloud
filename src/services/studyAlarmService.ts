export type AlarmTone = 'bell' | 'chime' | 'digital';

export interface StudyAlarmItem {
  id: string;
  time: string; // HH:MM (24-hour)
  label: string;
  enabled: boolean;
  tone: AlarmTone;
  lastTriggeredDate?: string; // YYYY-MM-DD
}

export interface StudyTimerState {
  label: string;
  durationSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  endsAt: number | null;
  tone: AlarmTone;
}

export interface ActiveRingingAlert {
  id: string;
  kind: 'timer' | 'alarm';
  title: string;
  subtitle: string;
  tone: AlarmTone;
  startedAt: number;
}

export interface StudyAlarmSnapshot {
  timer: StudyTimerState;
  alarms: StudyAlarmItem[];
  ringing: ActiveRingingAlert | null;
}

const TIMER_STORAGE_KEY = 'studycloud_study_timer_v1';
const ALARMS_STORAGE_KEY = 'studycloud_study_alarms_v1';

const DEFAULT_TIMER: StudyTimerState = {
  label: 'Focus Study Session',
  durationSeconds: 25 * 60,
  remainingSeconds: 25 * 60,
  isRunning: false,
  endsAt: null,
  tone: 'bell',
};

function todayDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nowTimeKey(d = new Date()): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatClock12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getTimeUntilAlarmText(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
  const now = new Date();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  const diffMins = Math.max(1, Math.round((target.getTime() - now.getTime()) / 60000));
  const dh = Math.floor(diffMins / 60);
  const dm = diffMins % 60;
  if (dh === 0) return `In ${dm}m`;
  if (dm === 0) return `In ${dh}h`;
  return `In ${dh}h ${dm}m`;
}

function loadTimer(): StudyTimerState {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TIMER };
    const parsed = JSON.parse(raw) as Partial<StudyTimerState>;
    const durationSeconds =
      typeof parsed.durationSeconds === 'number' && parsed.durationSeconds >= 60
        ? Math.floor(parsed.durationSeconds)
        : DEFAULT_TIMER.durationSeconds;
    const isRunning = Boolean(parsed.isRunning && typeof parsed.endsAt === 'number');
    let remainingSeconds =
      typeof parsed.remainingSeconds === 'number'
        ? Math.max(0, Math.floor(parsed.remainingSeconds))
        : durationSeconds;
    let endsAt = typeof parsed.endsAt === 'number' ? parsed.endsAt : null;

    if (isRunning && endsAt) {
      remainingSeconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    } else {
      endsAt = null;
    }

    return {
      label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label : DEFAULT_TIMER.label,
      durationSeconds,
      remainingSeconds,
      isRunning: isRunning && remainingSeconds > 0,
      endsAt: isRunning && remainingSeconds > 0 ? endsAt : null,
      tone: parsed.tone === 'chime' || parsed.tone === 'digital' ? parsed.tone : 'bell',
    };
  } catch {
    return { ...DEFAULT_TIMER };
  }
}

function loadAlarms(): StudyAlarmItem[] {
  try {
    const raw = localStorage.getItem(ALARMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((a) => a && typeof a.id === 'string' && typeof a.time === 'string')
      .map((a) => ({
        id: String(a.id),
        time: String(a.time),
        label: typeof a.label === 'string' ? a.label : 'Study Alarm',
        enabled: Boolean(a.enabled),
        tone: a.tone === 'chime' || a.tone === 'digital' ? a.tone : 'bell',
        lastTriggeredDate: typeof a.lastTriggeredDate === 'string' ? a.lastTriggeredDate : undefined,
      }));
  } catch {
    return [];
  }
}

let timerState: StudyTimerState = typeof window !== 'undefined' ? loadTimer() : { ...DEFAULT_TIMER };
let alarmsState: StudyAlarmItem[] = typeof window !== 'undefined' ? loadAlarms() : [];
let ringingState: ActiveRingingAlert | null = null;

const listeners = new Set<() => void>();
let tickIntervalId: number | null = null;
let ringRepeatIntervalId: number | null = null;
let sharedAudioCtx: AudioContext | null = null;

function persistTimer() {
  try {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timerState));
  } catch {
    // ignore storage errors
  }
}

function persistAlarms() {
  try {
    localStorage.setItem(ALARMS_STORAGE_KEY, JSON.stringify(alarmsState));
  } catch {
    // ignore storage errors
  }
}

function emit() {
  listeners.forEach((fn) => fn());
}

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playAlarmToneOnce(tone: AlarmTone): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const playNote = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    peakGain: number
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.05);
  };

  if (tone === 'bell') {
    playNote(880, 0, 0.55, 'triangle', 0.28);
    playNote(1760, 0, 0.45, 'sine', 0.14);
    playNote(880, 0.6, 0.55, 'triangle', 0.28);
    playNote(1320, 0.6, 0.45, 'sine', 0.18);
  } else if (tone === 'chime') {
    playNote(523.25, 0, 0.5, 'sine', 0.22);
    playNote(659.25, 0.22, 0.5, 'sine', 0.22);
    playNote(783.99, 0.44, 0.65, 'sine', 0.25);
    playNote(1046.5, 0.72, 0.9, 'sine', 0.2);
  } else {
    playNote(1040, 0, 0.14, 'square', 0.14);
    playNote(1040, 0.2, 0.14, 'square', 0.14);
    playNote(1040, 0.4, 0.14, 'square', 0.14);
    playNote(1320, 0.65, 0.28, 'square', 0.16);
  }
}

function sendSystemNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // ignore notification failure
    }
  }
}

function triggerRinging(alert: ActiveRingingAlert) {
  ringingState = alert;
  playAlarmToneOnce(alert.tone);
  sendSystemNotification(alert.title, alert.subtitle);

  if (navigator.vibrate) {
    try {
      navigator.vibrate([300, 150, 300, 150, 400]);
    } catch {
      // ignore
    }
  }

  if (ringRepeatIntervalId) window.clearInterval(ringRepeatIntervalId);
  ringRepeatIntervalId = window.setInterval(() => {
    if (!ringingState) {
      if (ringRepeatIntervalId) {
        window.clearInterval(ringRepeatIntervalId);
        ringRepeatIntervalId = null;
      }
      return;
    }
    playAlarmToneOnce(ringingState.tone);
  }, 2400);

  emit();
}

export function requestAlarmNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return Promise.resolve('unsupported');
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Promise.resolve(Notification.permission);
  }
  return Notification.requestPermission().catch(() => 'default');
}

function tickEngine() {
  let changed = false;
  const now = Date.now();

  if (timerState.isRunning && timerState.endsAt) {
    const left = Math.max(0, Math.ceil((timerState.endsAt - now) / 1000));
    if (left !== timerState.remainingSeconds) {
      timerState = { ...timerState, remainingSeconds: left };
      changed = true;
    }
    if (left <= 0) {
      const doneLabel = timerState.label || 'Focus Study Session';
      const doneTone = timerState.tone;
      timerState = {
        ...timerState,
        isRunning: false,
        endsAt: null,
        remainingSeconds: timerState.durationSeconds,
      };
      persistTimer();
      triggerRinging({
        id: `timer-${now}`,
        kind: 'timer',
        title: 'Study Timer Complete!',
        subtitle: doneLabel,
        tone: doneTone,
        startedAt: now,
      });
      return;
    }
  }

  // Check exact-time scheduled alarms
  const currentHHMM = nowTimeKey();
  const today = todayDateKey();
  let alarmsUpdated = false;

  for (let i = 0; i < alarmsState.length; i++) {
    const alarm = alarmsState[i];
    if (!alarm.enabled) continue;
    if (alarm.time === currentHHMM && alarm.lastTriggeredDate !== today) {
      alarmsState = alarmsState.map((a) =>
        a.id === alarm.id ? { ...a, lastTriggeredDate: today } : a
      );
      alarmsUpdated = true;
      persistAlarms();
      triggerRinging({
        id: `alarm-${alarm.id}-${now}`,
        kind: 'alarm',
        title: alarm.label || 'Study Alarm',
        subtitle: `Scheduled for ${formatClock12(alarm.time)}`,
        tone: alarm.tone,
        startedAt: now,
      });
      return;
    }
  }

  if (changed || alarmsUpdated) emit();
}

export function startStudyAlarmEngine(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!tickIntervalId) {
    tickEngine();
    tickIntervalId = window.setInterval(tickEngine, 1000);
  }
  return () => {
    // Keep engine alive across view mounts; only cleared manually if needed
  };
}

export function getStudyAlarmSnapshot(): StudyAlarmSnapshot {
  return {
    timer: timerState,
    alarms: alarmsState,
    ringing: ringingState,
  };
}

export function subscribeStudyAlarm(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Timer controls
export function setStudyTimerDuration(minutes: number, label?: string) {
  const safeSecs = Math.max(60, Math.min(300 * 60, Math.round(minutes * 60)));
  timerState = {
    ...timerState,
    label: label !== undefined ? label : timerState.label,
    durationSeconds: safeSecs,
    remainingSeconds: safeSecs,
    isRunning: false,
    endsAt: null,
  };
  persistTimer();
  emit();
}

export function setStudyTimerLabel(label: string) {
  timerState = { ...timerState, label };
  persistTimer();
  emit();
}

export function setStudyTimerTone(tone: AlarmTone) {
  timerState = { ...timerState, tone };
  persistTimer();
  emit();
}

export function startStudyTimer() {
  // Unlock Web Audio context on user gesture so alarm plays reliably later
  getAudioCtx();
  void requestAlarmNotificationPermission();
  const secs = timerState.remainingSeconds > 0 ? timerState.remainingSeconds : timerState.durationSeconds;
  timerState = {
    ...timerState,
    remainingSeconds: secs,
    isRunning: true,
    endsAt: Date.now() + secs * 1000,
  };
  persistTimer();
  emit();
}

export function pauseStudyTimer() {
  if (!timerState.isRunning) return;
  const left = timerState.endsAt
    ? Math.max(0, Math.ceil((timerState.endsAt - Date.now()) / 1000))
    : timerState.remainingSeconds;
  timerState = {
    ...timerState,
    isRunning: false,
    endsAt: null,
    remainingSeconds: left,
  };
  persistTimer();
  emit();
}

export function resetStudyTimer() {
  timerState = {
    ...timerState,
    isRunning: false,
    endsAt: null,
    remainingSeconds: timerState.durationSeconds,
  };
  persistTimer();
  emit();
}

export function extendStudyTimer(extraMinutes: number) {
  const delta = Math.round(extraMinutes * 60);
  const nextRemaining = Math.max(60, timerState.remainingSeconds + delta);
  timerState = {
    ...timerState,
    durationSeconds: Math.max(timerState.durationSeconds, nextRemaining),
    remainingSeconds: nextRemaining,
    endsAt: timerState.isRunning ? Date.now() + nextRemaining * 1000 : null,
  };
  persistTimer();
  emit();
}

// Alarm controls
export function addStudyAlarm(input: { time: string; label: string; tone: AlarmTone }) {
  getAudioCtx();
  void requestAlarmNotificationPermission();
  const newAlarm: StudyAlarmItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    time: input.time,
    label: input.label.trim() || 'Study Alarm',
    enabled: true,
    tone: input.tone,
  };
  alarmsState = [...alarmsState, newAlarm].sort((a, b) => a.time.localeCompare(b.time));
  persistAlarms();
  emit();
}

export function toggleStudyAlarm(id: string) {
  getAudioCtx();
  alarmsState = alarmsState.map((a) =>
    a.id === id
      ? {
          ...a,
          enabled: !a.enabled,
          // Reset lastTriggeredDate if re-enabling so same-day edited time can fire
          lastTriggeredDate: !a.enabled ? undefined : a.lastTriggeredDate,
        }
      : a
  );
  persistAlarms();
  emit();
}

export function deleteStudyAlarm(id: string) {
  alarmsState = alarmsState.filter((a) => a.id !== id);
  persistAlarms();
  emit();
}

export function stopRingingAlarm() {
  ringingState = null;
  if (ringRepeatIntervalId) {
    window.clearInterval(ringRepeatIntervalId);
    ringRepeatIntervalId = null;
  }
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
  emit();
}

export function snoozeRingingAlarm(minutes = 5) {
  const prev = ringingState;
  stopRingingAlarm();
  const secs = Math.max(60, Math.round(minutes * 60));
  timerState = {
    label: prev ? `Snooze: ${prev.title}` : 'Study Snooze',
    durationSeconds: secs,
    remainingSeconds: secs,
    isRunning: true,
    endsAt: Date.now() + secs * 1000,
    tone: prev?.tone || 'bell',
  };
  persistTimer();
  emit();
}
