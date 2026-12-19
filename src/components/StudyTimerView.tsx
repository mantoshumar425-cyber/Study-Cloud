import React, { useEffect, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  Clock,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Volume2,
  Flag,
  Timer,
  ArrowLeft,
} from 'lucide-react';
import {
  AlarmTone,
  StudyAlarmSnapshot,
  addStudyAlarm,
  deleteStudyAlarm,
  extendStudyTimer,
  formatClock12,
  formatCountdown,
  getStudyAlarmSnapshot,
  getTimeUntilAlarmText,
  pauseStudyTimer,
  playAlarmToneOnce,
  requestAlarmNotificationPermission,
  resetStudyTimer,
  setStudyTimerDuration,
  setStudyTimerLabel,
  setStudyTimerTone,
  snoozeRingingAlarm,
  startStudyTimer,
  stopRingingAlarm,
  subscribeStudyAlarm,
  toggleStudyAlarm,
} from '../services/studyAlarmService';

const TIMER_PRESETS = [
  { label: '15m', minutes: 15, desc: 'Quick Review' },
  { label: '25m', minutes: 25, desc: 'Pomodoro' },
  { label: '45m', minutes: 45, desc: 'Deep Class' },
  { label: '60m', minutes: 60, desc: '1 Hour' },
  { label: '90m', minutes: 90, desc: 'Mock Test' },
];

const TONE_OPTIONS: Array<{ id: AlarmTone; label: string }> = [
  { id: 'bell', label: 'Classic Bell' },
  { id: 'chime', label: 'Soft Chime' },
  { id: 'digital', label: 'Digital Beep' },
];

/** Global ringing overlay shown over any screen (including full-screen video player). */
export const StudyAlarmRingingBanner: React.FC = () => {
  const [ringing, setRinging] = useState(() => getStudyAlarmSnapshot().ringing);

  useEffect(() => {
    return subscribeStudyAlarm(() => {
      setRinging(getStudyAlarmSnapshot().ringing);
    });
  }, []);

  if (!ringing) return null;

  return (
    <div className="fixed inset-x-0 top-4 z-[110] flex justify-center px-3 pointer-events-none">
      <div className="pointer-events-auto flex w-full max-w-md flex-col gap-3 rounded-2xl border border-amber-400/60 bg-neutral-950/95 p-4 text-white shadow-[0_12px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-400 ring-2 ring-amber-400/40 animate-pulse">
            <AlarmClock className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white truncate">{ringing.title}</div>
            <div className="text-xs text-neutral-300 truncate">{ringing.subtitle}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => snoozeRingingAlarm(5)}
            className="rounded-xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition active:scale-95"
          >
            Snooze 5 min
          </button>
          <button
            type="button"
            onClick={stopRingingAlarm}
            className="rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-neutral-950 hover:bg-amber-400 transition active:scale-95"
          >
            Stop Alarm
          </button>
        </div>
      </div>
    </div>
  );
};

interface StudyTimerViewProps {
  onBack?: () => void;
}

export const StudyTimerView: React.FC<StudyTimerViewProps> = ({ onBack }) => {
  const [snap, setSnap] = useState<StudyAlarmSnapshot>(() => getStudyAlarmSnapshot());
  const [activeSubTab, setActiveSubTab] = useState<'timer' | 'alarm' | 'stopwatch'>('timer');
  const [customMinutes, setCustomMinutes] = useState<string>('30');
  const [nowClock, setNowClock] = useState<Date>(() => new Date());

  // New alarm form state
  const [newAlarmTime, setNewAlarmTime] = useState<string>(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 30);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [newAlarmLabel, setNewAlarmLabel] = useState<string>('Study Revision');
  const [newAlarmTone, setNewAlarmTone] = useState<AlarmTone>('bell');
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Stopwatch state
  const [swRunning, setSwRunning] = useState(false);
  const [swElapsedMs, setSwElapsedMs] = useState(0);
  const [swLaps, setSwLaps] = useState<number[]>([]);

  useEffect(() => {
    return subscribeStudyAlarm(() => {
      setSnap(getStudyAlarmSnapshot());
    });
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!swRunning) return;
    const start = Date.now() - swElapsedMs;
    const id = window.setInterval(() => {
      setSwElapsedMs(Date.now() - start);
    }, 100);
    return () => window.clearInterval(id);
  }, [swRunning]);

  const { timer, alarms } = snap;
  const progress =
    timer.durationSeconds > 0
      ? Math.max(0, Math.min(1, timer.remainingSeconds / timer.durationSeconds))
      : 0;
  const ringRadius = 104;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progress);

  const handleApplyCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = parseFloat(customMinutes);
    if (!Number.isFinite(mins) || mins < 1 || mins > 300) return;
    setStudyTimerDuration(mins);
  };

  const handleAddAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlarmTime) return;
    addStudyAlarm({
      time: newAlarmTime,
      label: newAlarmLabel,
      tone: newAlarmTone,
    });
    setNewAlarmLabel('Study Revision');
  };

  const handleEnableNotif = async () => {
    const perm = await requestAlarmNotificationPermission();
    setNotifPermission(perm);
  };

  const formatSw = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  };

  const currentTimeStr = nowClock.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)]">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-color)]/15 text-[var(--primary-color)]">
            <AlarmClock className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate">
              Study Timer &amp; Alarm
            </h1>
            <p className="text-xs text-[var(--text-secondary)] truncate">
              Runs in background while you watch lectures or solve DPPs
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-center">
          <div className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-1.5 font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
            {currentTimeStr}
          </div>
          {notifPermission === 'default' && (
            <button
              type="button"
              onClick={() => void handleEnableNotif()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Enable Alerts</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-1.5">
        {(
          [
            { id: 'timer', label: 'Focus Timer', icon: Timer },
            { id: 'alarm', label: `Alarms (${alarms.filter((a) => a.enabled).length})`, icon: AlarmClock },
            { id: 'stopwatch', label: 'Stopwatch', icon: Clock },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'bg-[var(--card-bg)] text-[var(--primary-color)] shadow-sm border border-[var(--card-border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FOCUS TIMER */}
      {activeSubTab === 'timer' && (
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Circular Countdown Card */}
          <div className="flex flex-col items-center justify-center gap-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 shadow-[var(--card-shadow)]">
            <input
              type="text"
              value={timer.label}
              onChange={(e) => setStudyTimerLabel(e.target.value)}
              placeholder="Session name (e.g. Physics Revision)"
              className="w-full max-w-xs rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 py-2 text-center text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
            />

            {/* Progress Ring */}
            <div className="relative flex h-60 w-60 items-center justify-center">
              <svg className="h-60 w-60 -rotate-90" viewBox="0 0 240 240">
                <circle
                  cx="120"
                  cy="120"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-[var(--bg-tertiary)]"
                />
                <circle
                  cx="120"
                  cy="120"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--primary-color)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-700 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                <span className="font-mono text-4xl sm:text-5xl font-bold tabular-nums text-[var(--text-primary)]">
                  {formatCountdown(timer.remainingSeconds)}
                </span>
                <span className="text-xs font-medium text-[var(--text-tertiary)]">
                  {timer.isRunning ? 'Running in background' : 'Paused'}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={resetStudyTimer}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition active:scale-95"
                title="Reset Timer"
                aria-label="Reset Timer"
              >
                <RotateCcw className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => (timer.isRunning ? pauseStudyTimer() : startStudyTimer())}
                className="flex h-12 min-w-[140px] items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-6 text-sm font-bold text-white shadow-md hover:opacity-95 transition active:scale-95"
              >
                {timer.isRunning ? (
                  <>
                    <Pause className="h-4.5 w-4.5 fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4.5 w-4.5 fill-current" />
                    <span>Start Timer</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => extendStudyTimer(5)}
                className="h-11 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary-color)]/60 transition active:scale-95"
              >
                +5 min
              </button>
            </div>
          </div>

          {/* Presets & Alarm Tone Card */}
          <div className="flex flex-col gap-4 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 shadow-[var(--card-shadow)]">
            <div>
              <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Quick Presets
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                {TIMER_PRESETS.map((p) => {
                  const selected =
                    !timer.isRunning && timer.durationSeconds === p.minutes * 60;
                  return (
                    <button
                      key={p.minutes}
                      type="button"
                      onClick={() => setStudyTimerDuration(p.minutes)}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10 text-[var(--primary-color)]'
                          : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--primary-color)]/50'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold">{p.label}</span>
                      <span className="text-[11px] text-[var(--text-tertiary)]">{p.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleApplyCustomMinutes} className="space-y-2 border-t border-[var(--card-border)] pt-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Custom Minutes (1–300)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  className="flex-1 min-w-0 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white hover:opacity-90 transition"
                >
                  Set
                </button>
              </div>
            </form>

            <div className="space-y-2 border-t border-[var(--card-border)] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                  Alarm Tone
                </span>
                <button
                  type="button"
                  onClick={() => playAlarmToneOnce(timer.tone)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] bg-[var(--bg-secondary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary-color)] hover:border-[var(--primary-color)]/60 transition"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Test</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {TONE_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setStudyTimerTone(t.id);
                      playAlarmToneOnce(t.id);
                    }}
                    className={`rounded-xl py-2 text-[11px] font-semibold transition border ${
                      timer.tone === t.id
                        ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white'
                        : 'border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STUDY ALARMS */}
      {activeSubTab === 'alarm' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddAlarm}
            className="grid gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 sm:p-5 shadow-[var(--card-shadow)] sm:grid-cols-[140px_1fr_140px_auto]"
          >
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-tertiary)]">
                Time
              </label>
              <input
                type="time"
                required
                value={newAlarmTime}
                onChange={(e) => setNewAlarmTime(e.target.value)}
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 font-mono text-sm font-bold text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-tertiary)]">
                Alarm Label
              </label>
              <input
                type="text"
                value={newAlarmLabel}
                onChange={(e) => setNewAlarmLabel(e.target.value)}
                placeholder="e.g. Morning Mock Test"
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-tertiary)]">
                Sound
              </label>
              <select
                value={newAlarmTone}
                onChange={(e) => setNewAlarmTone(e.target.value as AlarmTone)}
                className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--primary-color)] focus:outline-none"
              >
                {TONE_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="flex h-[42px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-5 text-sm font-bold text-white hover:opacity-95 transition active:scale-95"
              >
                <Plus className="h-4 w-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          {alarms.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] py-12 px-4 text-center">
              <AlarmClock className="h-10 w-10 text-[var(--text-tertiary)]" />
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No study alarms set yet
              </p>
              <p className="text-xs text-[var(--text-tertiary)] max-w-sm">
                Add a daily study or class alarm above. Keep Study Cloud open in a tab and it will ring automatically.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {alarms.map((alarm) => (
                <div
                  key={alarm.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                    alarm.enabled
                      ? 'border-[var(--primary-color)]/45 bg-[var(--card-bg)] shadow-[var(--card-shadow)]'
                      : 'border-[var(--card-border)] bg-[var(--bg-secondary)]/60 opacity-75'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                        {formatClock12(alarm.time)}
                      </span>
                      {alarm.enabled && (
                        <span className="text-[11px] font-semibold text-[var(--primary-color)]">
                          {getTimeUntilAlarmText(alarm.time)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-[var(--text-secondary)] truncate">
                      {alarm.label} · {TONE_OPTIONS.find((t) => t.id === alarm.tone)?.label}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleStudyAlarm(alarm.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                        alarm.enabled
                          ? 'bg-[var(--primary-color)] text-white'
                          : 'border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-tertiary)]'
                      }`}
                      title={alarm.enabled ? 'Disable alarm' : 'Enable alarm'}
                    >
                      {alarm.enabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteStudyAlarm(alarm.id)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-tertiary)] hover:text-rose-500 hover:border-rose-500/40 transition"
                      title="Delete alarm"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STOPWATCH */}
      {activeSubTab === 'stopwatch' && (
        <div className="flex flex-col items-center gap-5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 sm:p-8 shadow-[var(--card-shadow)]">
          <div className="font-mono text-5xl sm:text-6xl font-bold tabular-nums tracking-tight text-[var(--text-primary)]">
            {formatSw(swElapsedMs)}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSwRunning(false);
                setSwElapsedMs(0);
                setSwLaps([]);
              }}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              title="Reset Stopwatch"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSwRunning((v) => !v)}
              className="flex h-12 min-w-[140px] items-center justify-center gap-2 rounded-xl bg-[var(--primary-color)] px-6 text-sm font-bold text-white shadow-md hover:opacity-95 transition active:scale-95"
            >
              {swRunning ? (
                <>
                  <Pause className="h-4.5 w-4.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4.5 w-4.5 fill-current" />
                  <span>Start</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!swRunning}
              onClick={() => setSwLaps((prev) => [swElapsedMs, ...prev])}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)] px-4 text-xs font-bold text-[var(--text-primary)] disabled:opacity-40 hover:border-[var(--primary-color)]/60 transition"
            >
              <Flag className="h-4 w-4" />
              <span>Lap</span>
            </button>
          </div>
          {swLaps.length > 0 && (
            <div className="w-full max-w-sm divide-y divide-[var(--card-border)] rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/60 px-4 py-1">
              {swLaps.map((lap, idx) => (
                <div key={`${lap}-${idx}`} className="flex items-center justify-between py-2 text-xs font-mono tabular-nums">
                  <span className="text-[var(--text-tertiary)]">Lap {swLaps.length - idx}</span>
                  <span className="font-bold text-[var(--text-primary)]">{formatSw(lap)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
