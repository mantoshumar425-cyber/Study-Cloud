import React, { useEffect, useState } from 'react';
import {
  Play,
  Radio,
  Flame,
  Trophy,
  BookOpen,
  Bell,
  ClipboardCheck,
  Sparkles,
  ArrowRight,
  GraduationCap,
  LogIn,
} from 'lucide-react';
import {
  AdventureState,
  LiveClassSession,
  NavTab,
  PlatformCourse,
  PlatformNotification,
  WatchHistoryItem,
} from '../types';
import { useAuth } from '../contexts/AuthContext';
import { getAdventureMetrics } from '../services/adventureService';
import { UpcomingClassCard } from './batch/UpcomingClassCard';

interface DashboardViewProps {
  adventureState: AdventureState;
  watchHistory: WatchHistoryItem[];
  onNavigateTab: (tab: NavTab) => void;
  onResumeHistory: (item: WatchHistoryItem) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  adventureState,
  watchHistory,
  onNavigateTab,
  onResumeHistory,
}) => {
  const { user, profile, openAuthModal, getIdToken } = useAuth();
  const metrics = getAdventureMetrics(adventureState);

  const [courses, setCourses] = useState<PlatformCourse[]>([]);
  const [liveClasses, setLiveClasses] = useState<LiveClassSession[]>([]);
  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [recentAttempts, setRecentAttempts] = useState<any[]>([]);

  useEffect(() => {
    void fetch('/api/platform/courses')
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.courses)) setCourses(d.courses.slice(0, 4));
      })
      .catch(() => {});

    void fetch('/api/live-classes')
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.classes)) setLiveClasses(d.classes.slice(0, 3));
      })
      .catch(() => {});

    void fetch('/api/notifications')
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.notifications)) setNotifications(d.notifications.slice(0, 4));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setRecentAttempts([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await getIdToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/platform/tests/attempts', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (!cancelled && data?.success && Array.isArray(data.attempts)) {
          setRecentAttempts(data.attempts.slice(0, 3));
        }
      } catch {
        // ignore transient fetch failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, getIdToken]);

  const studentName = profile?.displayName || user?.displayName || 'Study Scholar';
  const continueList = watchHistory.slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 shadow-[var(--card-shadow)]">
        <div
          className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full blur-3xl opacity-20"
          style={{ backgroundColor: 'var(--primary-color)' }}
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-color)]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Study Cloud · Student Workspace</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Welcome back, {studentName}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
              {profile?.targetClass || 'Class 12'} · {profile?.targetExam || 'IIT-JEE'} · Continue your
              recorded lectures, join live classes, solve daily DPPs, and track your All-India percentile.
            </p>
            {!user && (
              <button
                type="button"
                onClick={openAuthModal}
                className="sc-card-cta mt-1 inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-sm transition"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In / Register to Sync Progress</span>
              </button>
            )}
          </div>

          {/* Live Metrics Strip */}
          <div className="grid grid-cols-3 divide-x divide-[var(--card-border)] rounded-xl border border-[var(--card-border)] bg-[var(--bg-secondary)]/60 py-3 px-2 text-center shrink-0">
            <div className="px-4">
              <div className="flex items-center justify-center gap-1 font-mono text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400">
                <Flame className="h-4 w-4" />
                <span>{metrics.currentStreak}d</span>
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">Streak</div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('leaderboard')}
              className="px-4 hover:opacity-80 transition"
            >
              <div className="flex items-center justify-center gap-1 font-mono text-lg font-bold tabular-nums text-[var(--primary-color)]">
                <Trophy className="h-4 w-4" />
                <span>{metrics.xp}</span>
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">Total XP</div>
            </button>
            <div className="px-4">
              <div className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                {metrics.completedCount}
              </div>
              <div className="text-[11px] font-medium text-[var(--text-secondary)]">Cleared</div>
            </div>
          </div>
        </div>
      </div>

      {/* Continue Learning Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base sm:text-lg font-bold flex items-center gap-2 text-[var(--text-primary)]">
            <Play className="h-4 w-4 text-[var(--primary-color)]" />
            <span>Continue Learning</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('history')}
            className="text-xs font-semibold text-[var(--primary-color)] hover:underline flex items-center gap-1"
          >
            <span>Watch History</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {continueList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-center text-xs sm:text-sm text-[var(--text-secondary)]">
            Start watching any batch lecture or recorded vault session — your exact resume timestamp will appear here automatically.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {continueList.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onResumeHistory(item)}
                className="group text-left rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[var(--card-shadow)] hover:border-[var(--primary-color)]/60 transition space-y-2.5"
              >
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate font-semibold text-[var(--primary-color)]">
                    {item.batchName || 'Recorded Lecture'}
                  </span>
                  <span className="font-mono tabular-nums">{item.progressPercent || 0}%</span>
                </div>
                <div className="font-display text-xs sm:text-sm font-bold line-clamp-2 text-[var(--text-primary)] group-hover:text-[var(--primary-color)] transition-colors">
                  {item.title}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                  <div
                    className="h-full rounded-full bg-[var(--primary-color)]"
                    style={{ width: `${Math.min(100, Math.max(4, item.progressPercent || 0))}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Live Classes + Notifications Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base sm:text-lg font-bold flex items-center gap-2 text-[var(--text-primary)]">
              <Radio className="h-4 w-4 text-rose-500" />
              <span>Upcoming &amp; Live Classes</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('live')}
              className="text-xs font-semibold text-[var(--primary-color)] hover:underline flex items-center gap-1"
            >
              <span>Open Live Classroom</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {liveClasses.map((cls) => {
              const liveStatus =
                cls.status === 'live'
                  ? 'LIVE'
                  : cls.status === 'scheduled'
                    ? 'UPCOMING'
                    : 'COMPLETED';
              return (
                <UpcomingClassCard
                  key={cls.classId}
                  title={cls.title}
                  subjectName={cls.subject}
                  teacherName={cls.teacherName}
                  teacherImage={cls.teacherImage}
                  startTime={cls.scheduledAt}
                  endTime={cls.endTime}
                  liveStatus={liveStatus}
                  onCardClick={() => onNavigateTab('live')}
                />
              );
            })}
          </div>
        </section>

        {/* Announcements & Recent Test Results */}
        <section className="space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold flex items-center gap-2 text-[var(--text-primary)]">
                <Bell className="h-4 w-4 text-amber-500" />
                <span>Announcements</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('notifications')}
                className="text-xs font-semibold text-[var(--primary-color)] hover:underline"
              >
                All Alerts
              </button>
            </div>
            <div className="space-y-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[var(--card-shadow)]">
              {notifications.map((n) => (
                <div
                  key={n.notificationId}
                  className="border-b last:border-b-0 border-[var(--card-border)] pb-2.5 last:pb-0"
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{n.title}</div>
                  <div className="text-[11px] text-[var(--text-secondary)] line-clamp-2 mt-0.5">{n.body}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold flex items-center gap-2 text-[var(--text-primary)]">
                <ClipboardCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Recent Test Results</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('test')}
                className="text-xs font-semibold text-[var(--primary-color)] hover:underline"
              >
                Take Test
              </button>
            </div>
            <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[var(--card-shadow)] space-y-2">
              {recentAttempts.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Attempt any Weekly or Chapter test to view your live score &amp; accuracy here.
                </p>
              ) : (
                recentAttempts.map((att) => (
                  <div key={att.attemptId} className="flex items-center justify-between text-xs">
                    <span className="truncate font-semibold pr-2 text-[var(--text-primary)]">{att.testTitle}</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                      {att.score}/{att.maxScore} ({att.accuracyPercent}%)
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Featured Courses & Batches */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base sm:text-lg font-bold flex items-center gap-2 text-[var(--text-primary)]">
            <GraduationCap className="h-4 w-4 text-[var(--primary-color)]" />
            <span>Featured Courses (Class 9–12, JEE &amp; NEET)</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('cart')}
            className="text-xs font-semibold text-[var(--primary-color)] hover:underline flex items-center gap-1"
          >
            <span>Course Store &amp; Cart</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {courses.map((course) => (
            <div
              key={course.courseId}
              className="flex flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[var(--card-shadow)]"
            >
              <div className="aspect-video w-full bg-[var(--bg-tertiary)] overflow-hidden border-b border-[var(--card-border)]/70">
                <img
                  src={course.thumbnail}
                  alt={course.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[var(--primary-color)]">{course.classLevel}</span>
                    <span className="text-[var(--text-secondary)]">{course.category}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-[var(--text-primary)] line-clamp-2 mt-1">
                    {course.title}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                    {course.facultyName}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--card-border)]">
                  <span className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {course.isFree || course.price === 0 ? 'FREE' : `₹${course.price}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('cart')}
                    className="sc-card-cta rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                  >
                    <BookOpen className="inline h-3 w-3 mr-1" />
                    Enroll
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
