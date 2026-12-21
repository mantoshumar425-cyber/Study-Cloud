import React from 'react';

/**
 * Live animated Study Cloud sky backdrop for the Batches catalog.
 * Uses GPU-composited drifting cloud silhouettes, breathing atmospheric glow orbs,
 * and subtle floating motes. Automatically adapts to both Light and Dark themes.
 */
export const LiveStudyCloudBg: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Adaptive Sky Gradient Wash */}
      <div className="absolute inset-0 bg-gradient-to-b from-sky-200/55 via-indigo-100/35 to-[var(--bg-primary)] dark:from-[#0b1330] dark:via-[#11193b]/80 dark:to-[var(--bg-primary)]" />

      {/* Breathing Atmospheric Aurora Glow Orbs */}
      <div className="sc-cloud-orb absolute -top-24 left-[8%] h-80 w-80 rounded-full bg-sky-400/25 dark:bg-sky-500/18 blur-3xl" />
      <div className="sc-cloud-orb-delay absolute top-32 right-[6%] h-96 w-96 rounded-full bg-indigo-400/22 dark:bg-indigo-500/20 blur-3xl" />
      <div className="sc-cloud-orb-slow absolute top-[46%] left-[38%] h-72 w-72 rounded-full bg-amber-300/14 dark:bg-violet-500/14 blur-3xl" />

      {/* Subtle Star Field (prominent in Dark Mode) */}
      <div className="hidden dark:block absolute inset-0 opacity-75">
        <span className="ny-twinkle absolute top-[6%] left-[12%] h-1 w-1 rounded-full bg-white/80" />
        <span className="ny-twinkle-delay absolute top-[14%] left-[44%] h-1.5 w-1.5 rounded-full bg-sky-200/75" />
        <span className="ny-twinkle-slow absolute top-[9%] right-[22%] h-1 w-1 rounded-full bg-amber-200/80" />
        <span className="ny-twinkle absolute top-[26%] right-[11%] h-1 w-1 rounded-full bg-white/70" />
        <span className="ny-twinkle-delay absolute top-[34%] left-[19%] h-1 w-1 rounded-full bg-indigo-200/70" />
        <span className="ny-twinkle-slow absolute top-[52%] right-[28%] h-1.5 w-1.5 rounded-full bg-sky-200/60" />
      </div>

      {/* Layered Drifting Clouds — Far Layer (slow) */}
      <div className="sc-cloud-drift-slow absolute top-[4%] -left-[18%] w-[340px] sm:w-[440px] opacity-75 dark:opacity-20">
        <svg viewBox="0 0 360 120" className="w-full h-auto fill-white dark:fill-sky-200/60 drop-shadow-sm">
          <path d="M72 104h218c28 0 50-20 50-44 0-22-18-40-41-43-8-18-27-31-49-31-20 0-38 11-47 28-6-2-12-3-19-3-24 0-44 17-48 40-3-1-7-1-10-1-24 0-44 18-44 40 0 8 3 15 8 21-10-3-18-7-18-7z" />
        </svg>
      </div>

      <div className="sc-cloud-drift-mid absolute top-[18%] -left-[22%] w-[280px] sm:w-[380px] opacity-60 dark:opacity-15">
        <svg viewBox="0 0 320 100" className="w-full h-auto fill-white dark:fill-indigo-200/60">
          <path d="M58 90h198c24 0 42-16 42-36s-16-34-37-36C253 6 239-2 222-2c-18 0-34 10-41 26-8-4-17-6-27-6-25 0-46 18-50 41-21 1-38 15-38 31h-8z" />
        </svg>
      </div>

      {/* Near Layer (medium speed, lower parallax) */}
      <div className="sc-cloud-drift-fast absolute top-[32%] -left-[26%] w-[300px] sm:w-[420px] opacity-50 dark:opacity-14">
        <svg viewBox="0 0 360 110" className="w-full h-auto fill-white dark:fill-sky-300/50">
          <path d="M60 98h236c24 0 44-17 44-39 0-20-16-37-37-39-9-16-27-26-47-26-22 0-42 12-50 30-7-3-15-4-23-4-27 0-49 20-52 46-4-1-8-1-12-1-22 0-40 14-43 33H60z" />
        </svg>
      </div>

      {/* Catalog Depth Cloud Band (visible behind batch cards when scrolling) */}
      <div className="sc-cloud-drift-slow-rev absolute top-[58%] -right-[20%] w-[360px] sm:w-[480px] opacity-50 dark:opacity-14">
        <svg viewBox="0 0 360 120" className="w-full h-auto fill-white dark:fill-indigo-300/55">
          <path d="M64 106h232c26 0 46-18 46-41s-18-38-41-40c-9-19-28-31-51-31-22 0-41 12-49 30-7-2-14-3-22-3-26 0-48 18-52 43-23 1-42 17-42 36v6h-21z" />
        </svg>
      </div>

      <div className="sc-cloud-drift-mid absolute top-[78%] -left-[22%] w-[320px] sm:w-[420px] opacity-45 dark:opacity-12">
        <svg viewBox="0 0 320 100" className="w-full h-auto fill-white dark:fill-sky-200/50">
          <path d="M48 92h212c22 0 40-15 40-34s-16-32-36-34c-8-14-23-23-41-23-18 0-34 9-42 24-7-3-14-4-22-4-23 0-42 16-46 37-20 1-37 15-37 30v4H48z" />
        </svg>
      </div>

      {/* Subtle Floating Study Cloud Motes */}
      <span className="sc-mote-rise absolute bottom-[18%] left-[14%] h-2 w-2 rounded-full bg-sky-400/40 dark:bg-sky-300/35" />
      <span className="sc-mote-rise-delay absolute bottom-[34%] left-[48%] h-1.5 w-1.5 rounded-full bg-indigo-400/40 dark:bg-indigo-300/40" />
      <span className="sc-mote-rise-slow absolute bottom-[26%] right-[16%] h-2.5 w-2.5 rounded-full bg-amber-300/35 dark:bg-amber-200/30" />
    </div>
  );
};
