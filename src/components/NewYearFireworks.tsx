import React, { useEffect, useRef } from 'react';

interface NewYearFireworksProps {
  triggerKey: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  shape: 'circle' | 'rect';
  rotation: number;
  vr: number;
}

const COLORS = ['#fbbf24', '#fde68a', '#f59e0b', '#a5b4fc', '#f472b6', '#34d399', '#ffffff'];

export const NewYearFireworks: React.FC<NewYearFireworksProps> = ({ triggerKey }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (triggerKey <= 0) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const particles: Particle[] = [];
    const spawnBurst = (cx: number, cy: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 2.2 + Math.random() * 5.2;
        const isRect = Math.random() > 0.55;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.01,
          size: isRect ? 4 + Math.random() * 4 : 2 + Math.random() * 2.6,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          shape: isRect ? 'rect' : 'circle',
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.22,
        });
      }
    };

    const w = canvas.width;
    const h = canvas.height;
    spawnBurst(w * 0.25, h * 0.28, 34);
    spawnBurst(w * 0.75, h * 0.24, 34);
    const t1 = window.setTimeout(() => spawnBurst(w * 0.5, h * 0.2, 42), 380);
    const t2 = window.setTimeout(() => spawnBurst(w * 0.35, h * 0.36, 26), 760);
    const t3 = window.setTimeout(() => spawnBurst(w * 0.68, h * 0.34, 26), 1020);

    let rafId = 0;
    const startedAt = performance.now();

    const frame = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.095;
        p.vx *= 0.985;
        p.alpha -= p.decay;
        p.rotation += p.vr;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (particles.length > 0 && now - startedAt < 4200) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    window.addEventListener('resize', resize);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [triggerKey]);

  if (triggerKey <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[95] h-full w-full"
    />
  );
};
