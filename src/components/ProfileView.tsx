import React, { useEffect, useState } from 'react';
import {
  User,
  Award,
  CheckCircle2,
  Download,
  LogOut,
  ShieldCheck,
  BookOpen,
  ClipboardCheck,
  Save,
  Loader2,
  ArrowLeft,
  Edit3,
  Flame,
  Trophy,
  Clock,
  X,
} from 'lucide-react';
import { AdventureState } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { getAdventureMetrics } from '../services/adventureService';

interface ProfileViewProps {
  adventureState: AdventureState;
  onBack?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ adventureState, onBack }) => {
  const {
    user,
    profile,
    otpSessionActive,
    openAuthModal,
    logout,
    updateStudentProfile,
    sendVerificationEmail,
    reloadSession,
    getIdToken,
  } = useAuth();
  const isSignedInAccount = Boolean(user || otpSessionActive);
  const isVerifiedAccount = Boolean(user?.emailVerified || user?.phoneNumber || otpSessionActive);
  const metrics = getAdventureMetrics(adventureState);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [mobile, setMobile] = useState(profile?.mobile || '');
  const [targetClass, setTargetClass] = useState(profile?.targetClass || 'Class 12');
  const [targetExam, setTargetExam] = useState(profile?.targetExam || 'IIT-JEE');
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setMobile(profile?.mobile || '');
    setTargetClass(profile?.targetClass || 'Class 12');
    setTargetExam(profile?.targetExam || 'IIT-JEE');
  }, [profile, user]);

  useEffect(() => {
    if (!user && !otpSessionActive) {
      setAttempts([]);
      setEnrollments([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await getIdToken();
        if (!token || cancelled) return;
        const [aRes, eRes] = await Promise.all([
          fetch('/api/platform/tests/attempts', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/platform/enrollments', { headers: { Authorization: `Bearer ${token}` } }),
        ]);
        const aData = await aRes.json().catch(() => ({}));
        const eData = await eRes.json().catch(() => ({}));
        if (cancelled) return;
        if (aData?.success) setAttempts(aData.attempts || []);
        if (eData?.success) setEnrollments(eData.enrollments || []);
      } catch {
        // ignore transient fetch failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, otpSessionActive, getIdToken]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    setSaveError(null);
    try {
      await updateStudentProfile({ displayName, mobile, targetClass, targetExam });
      setSavedNotice('Profile saved successfully.');
      setIsEditing(false);
    } catch (err: any) {
      setSaveError(err?.message || 'Could not save profile changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const downloadCertificate = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#061912';
    ctx.fillRect(0, 0, 1200, 800);
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 10;
    ctx.strokeRect(36, 36, 1128, 728);

    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STUDY CLOUD · CERTIFICATE OF ACHIEVEMENT', 600, 150);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(displayName || 'Study Cloud Scholar', 600, 310);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px sans-serif';
    ctx.fillText(
      `For completing ${metrics.completedCount} lectures, maintaining a ${metrics.currentStreak}-day study streak,`,
      600,
      395
    );
    ctx.fillText(
      `and achieving Level ${metrics.level} (${metrics.rank}) with ${metrics.xp} XP in ${targetExam}.`,
      600,
      438
    );

    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`Issued on ${new Date().toLocaleDateString()} · studycloud-study.vercel.app`, 600, 620);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `StudyCloud-Certificate-${(displayName || 'Scholar').replace(/\s+/g, '-')}.png`;
    a.click();
  };

  if (!isSignedInAccount) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center space-y-4">
        <User className="h-12 w-12 text-[#22C55E] mx-auto" />
        <h2 className="font-['Sora'] text-xl font-extrabold">Student Profile &amp; Certificates</h2>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
          Sign in or register with your Mobile OTP, Name, Email, or Google account to manage enrolled courses, view test performance, and download certificates.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="rounded-xl bg-[#16A34A] hover:bg-[#22C55E] px-6 py-2.5 text-sm font-bold text-white transition"
        >
          Login / Sign Up
        </button>
      </div>
    );
  }

  const watchedMinutes = Math.floor((metrics.watchedSeconds || 0) / 60);

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--bg-secondary)] transition"
            >
              <ArrowLeft className="h-5 w-5 text-[var(--text-primary)]" />
            </button>
          )}
          <h1 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
            My Profile
          </h1>
        </div>
        <button
          type="button"
          onClick={downloadCertificate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary-color)] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-92 transition"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Download Certificate</span>
          <span className="sm:hidden">Certificate</span>
        </button>
      </div>

      {/* Centered Avatar & Rank Header */}
      <div className="rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center space-y-3 shadow-[var(--card-shadow)]">
        <div className="relative mx-auto h-24 w-24">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-24 w-24 rounded-full object-cover ring-4 ring-[var(--primary-color)]/25"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] font-display text-3xl font-extrabold ring-4 ring-[var(--primary-color)]/15">
              {(displayName || 'S')[0].toUpperCase()}
            </div>
          )}
          {isVerifiedAccount && (
            <span
              className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-[var(--card-bg)]"
              title="Verified Account"
            >
              <ShieldCheck className="h-4 w-4" />
            </span>
          )}
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            {displayName || 'Study Cloud Scholar'}
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
            <span className="rounded-lg bg-indigo-500/12 px-2.5 py-1 text-indigo-600 dark:text-indigo-400">
              Level {metrics.level}
            </span>
            <span className="rounded-lg bg-amber-500/12 px-2.5 py-1 text-amber-600 dark:text-amber-400">
              {metrics.rank}
            </span>
            <span className="rounded-lg bg-[var(--bg-secondary)] px-2.5 py-1 text-[var(--text-secondary)]">
              {targetClass} · {targetExam}
            </span>
          </div>
        </div>
      </div>

      {/* 2x2 Stat Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-500">
            <Trophy className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
              {metrics.xp}
            </div>
            <div className="text-[11px] font-semibold text-[var(--text-tertiary)]">Total XP</div>
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-500">
            <Award className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
              Lv.{metrics.level}
            </div>
            <div className="text-[11px] font-semibold text-[var(--text-tertiary)]">Current Level</div>
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/12 text-rose-500">
            <Flame className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
              {metrics.currentStreak}d
            </div>
            <div className="text-[11px] font-semibold text-[var(--text-tertiary)]">Study Streak</div>
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-500">
            <Clock className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
              {watchedMinutes}m
            </div>
            <div className="text-[11px] font-semibold text-[var(--text-tertiary)]">Watch Time</div>
          </div>
        </div>
      </div>

      {user && !user.emailVerified && !user.phoneNumber && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-amber-800 dark:text-amber-300 font-semibold">
            Your email is not verified yet. Verify via the link sent to {user.email} to enable cloud Firestore writes.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                setSaveError(null);
                setSavedNotice(null);
                try {
                  await sendVerificationEmail();
                  setSavedNotice('Verification email sent. Check your inbox.');
                } catch (err: any) {
                  setSaveError(err?.message || 'Could not send verification email right now.');
                }
              }}
              className="rounded-xl border border-amber-500/40 px-3 py-1.5 font-bold text-amber-800 dark:text-amber-200"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={async () => {
                setSaveError(null);
                try {
                  const ok = await reloadSession();
                  if (ok) {
                    setSavedNotice('Email verified successfully!');
                  } else {
                    setSaveError('Email is still unverified. Click the link in your inbox first.');
                  }
                } catch (err: any) {
                  setSaveError(err?.message || 'Could not refresh verification status.');
                }
              }}
              className="rounded-xl bg-[#16A34A] px-3 py-1.5 font-bold text-white"
            >
              Refresh Status
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {/* Personal Details Card */}
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Personal Details
            </h2>
            <button
              type="button"
              onClick={() => setIsEditing((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-[var(--primary-color)] hover:bg-[var(--primary-color)]/10 transition"
            >
              {isEditing ? <X className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
              <span>{isEditing ? 'Cancel' : 'Edit'}</span>
            </button>
          </div>

          {savedNotice && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-2.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
              {savedNotice}
            </div>
          )}
          {saveError && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-2.5 text-xs text-red-700 dark:text-red-300 font-semibold">
              {saveError}
            </div>
          )}

          {isEditing ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--text-secondary)]">Student Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-primary)] px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--text-secondary)]">Mobile Number</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-primary)] px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--text-secondary)]">Class</label>
                  <select
                    value={targetClass}
                    onChange={(e) => setTargetClass(e.target.value)}
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-primary)] px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="Class 9">Class 9</option>
                    <option value="Class 10">Class 10</option>
                    <option value="Class 11">Class 11</option>
                    <option value="Class 12">Class 12</option>
                    <option value="Dropper">Dropper</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--text-secondary)]">Target Exam</label>
                  <select
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value)}
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-primary)] px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="IIT-JEE">IIT-JEE</option>
                    <option value="NEET">NEET</option>
                    <option value="CBSE Boards">CBSE Boards</option>
                    <option value="UPSC">UPSC</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary-color)] hover:opacity-92 px-5 py-2 text-xs font-bold text-white transition"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Save Changes</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--card-border)] text-sm">
              <div className="flex items-center justify-between py-2.5 first:pt-0">
                <span className="text-xs text-[var(--text-tertiary)] font-semibold">Full Name</span>
                <span className="font-semibold text-[var(--text-primary)]">{displayName || '—'}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-xs text-[var(--text-tertiary)] font-semibold">Email</span>
                <span className="font-semibold text-[var(--text-primary)] truncate max-w-[60%]">
                  {user?.email || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 last:pb-0">
                <span className="text-xs text-[var(--text-tertiary)] font-semibold">Mobile</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {mobile || user?.phoneNumber || '—'}
                </span>
              </div>
            </div>
          )}
        </form>

        {/* Academic Details Card */}
        <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-2.5">
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
            Academic Details
          </h2>
          <div className="divide-y divide-[var(--card-border)] text-sm">
            <div className="flex items-center justify-between py-2.5 first:pt-0">
              <span className="text-xs text-[var(--text-tertiary)] font-semibold">Class</span>
              <span className="font-semibold text-[var(--text-primary)]">{targetClass}</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-xs text-[var(--text-tertiary)] font-semibold">Target Exam</span>
              <span className="font-semibold text-[var(--text-primary)]">{targetExam}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 last:pb-0">
              <span className="text-xs text-[var(--text-tertiary)] font-semibold">Lectures Completed</span>
              <span className="font-mono font-bold text-[var(--text-primary)]">{metrics.completedCount}</span>
            </div>
          </div>
        </div>

        {/* Enrolled Courses & Tests */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-2.5">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--primary-color)]" />
              <span>Enrolled Store Courses ({enrollments.length})</span>
            </h3>
            {enrollments.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No store courses enrolled yet.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {enrollments.map((enr) => (
                  <div key={enr.courseId} className="flex items-center justify-between">
                    <span className="font-semibold truncate pr-2">{enr.courseTitle}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {enr.paymentStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5 space-y-2.5">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[var(--primary-color)]" />
              <span>Recent Tests ({attempts.length})</span>
            </h3>
            {attempts.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No test attempts recorded yet.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {attempts.slice(0, 4).map((a) => (
                  <div key={a.attemptId} className="flex items-center justify-between">
                    <span className="truncate pr-2">{a.testTitle}</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {a.score}/{a.maxScore} · {a.accuracyPercent}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Logout */}
        <button
          type="button"
          onClick={() => void logout()}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/8 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/15 transition"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );
};
