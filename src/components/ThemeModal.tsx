import React from 'react';
import {
  X,
  Check,
  Palette,
  Sparkles,
  Sun,
  Moon,
  Flame,
  Trees,
  Waves,
  Flower2,
  Skull,
  Zap,
  Type,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { FontStyleId, ThemeId } from '../types';
import { FONT_STYLE_OPTIONS } from '../services/batchService';

interface ThemeModalProps {
  currentTheme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  fontScale: number;
  onChangeFontScale: (scale: number) => void;
  fontStyle: FontStyleId;
  onChangeFontStyle: (style: FontStyleId) => void;
  onClose: () => void;
}

interface ThemeOption {
  id: ThemeId;
  name: string;
  desc: string;
  icon: React.ElementType;
  previewBg: string;
  previewAccent: string;
}

const FONT_SIZE_PRESETS = [
  { label: 'Compact', scale: 90 },
  { label: 'Normal', scale: 100 },
  { label: 'Large', scale: 112 },
  { label: 'XL', scale: 124 },
];

export const ThemeModal: React.FC<ThemeModalProps> = ({
  currentTheme,
  onSelectTheme,
  fontScale,
  onChangeFontScale,
  fontStyle,
  onChangeFontStyle,
  onClose,
}) => {
  const themes: ThemeOption[] = [
    {
      id: 'light',
      name: 'White Mode (Default)',
      desc: 'Bright & crisp clean white',
      icon: Sun,
      previewBg: '#ffffff',
      previewAccent: '#2563eb',
    },
    {
      id: 'dark',
      name: 'Dark Mode',
      desc: 'Sleek midnight look',
      icon: Moon,
      previewBg: '#09090f',
      previewAccent: '#6366f1',
    },
    {
      id: 'sandalwood',
      name: 'Sandalwood',
      desc: 'Warm & cozy wood tones',
      icon: Flame,
      previewBg: '#1d1712',
      previewAccent: '#c27803',
    },
    {
      id: 'forest-emerald',
      name: 'Forest Emerald',
      desc: 'Deep natural greens',
      icon: Trees,
      previewBg: '#061912',
      previewAccent: '#10b981',
    },
    {
      id: 'ocean-deep',
      name: 'Ocean Deep',
      desc: 'Abyssal deep blues',
      icon: Waves,
      previewBg: '#04121e',
      previewAccent: '#0284c7',
    },
    {
      id: 'sakura-blossom',
      name: 'Sakura Blossom',
      desc: 'Soft pink floral hues',
      icon: Flower2,
      previewBg: '#190914',
      previewAccent: '#ec4899',
    },
    {
      id: 'dracula-midnight',
      name: 'Dracula Midnight',
      desc: 'Vampiric gothic purple',
      icon: Skull,
      previewBg: '#1e1f29',
      previewAccent: '#bd93f9',
    },
    {
      id: 'lavender-mist',
      name: 'Lavender Mist',
      desc: 'Gentle pastel violet',
      icon: Sparkles,
      previewBg: '#120b1e',
      previewAccent: '#a855f7',
    },
    {
      id: 'cyberpunk-neon',
      name: 'Cyberpunk Neon',
      desc: 'High contrast neon synth',
      icon: Zap,
      previewBg: '#0a0b10',
      previewAccent: '#00f0ff',
    },
  ];

  const activeFontMeta =
    FONT_STYLE_OPTIONS.find((f) => f.id === fontStyle) || FONT_STYLE_OPTIONS[0];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative my-auto flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--card-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-[var(--primary-color)]">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Appearance, Font Style &amp; Text Size
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Customize reading size, font style, and theme
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] transition"
            aria-label="Close appearance settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* 1. Text Size (Chota / Bada) */}
          <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--bg-secondary)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Type className="h-4 w-4 text-[var(--primary-color)]" />
                <span className="text-sm font-extrabold text-[var(--text-primary)]">
                  Text Size
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-extrabold tabular-nums text-[var(--primary-color)]">
                  {fontScale}%
                </span>
                {fontScale !== 100 && (
                  <button
                    type="button"
                    onClick={() => onChangeFontScale(100)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeFontScale(Math.max(85, fontScale - 5))}
                disabled={fontScale <= 85}
                className="flex h-10 w-12 shrink-0 items-center justify-center gap-0.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-xs font-extrabold text-[var(--text-primary)] hover:border-[var(--primary-color)] disabled:opacity-40 transition"
                title="Smaller text"
              >
                <span>A</span>
                <Minus className="h-3 w-3" />
              </button>

              <div className="grid flex-1 grid-cols-4 gap-1.5">
                {FONT_SIZE_PRESETS.map((preset) => {
                  const active = Math.abs(fontScale - preset.scale) <= 2;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onChangeFontScale(preset.scale)}
                      className={`h-10 rounded-xl border text-xs font-bold transition ${
                        active
                          ? 'border-[var(--primary-color)] bg-[var(--primary-color)] text-white shadow-sm'
                          : 'border-[var(--card-border)] bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onChangeFontScale(Math.min(130, fontScale + 5))}
                disabled={fontScale >= 130}
                className="flex h-10 w-12 shrink-0 items-center justify-center gap-0.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-sm font-extrabold text-[var(--text-primary)] hover:border-[var(--primary-color)] disabled:opacity-40 transition"
                title="Larger text"
              >
                <span>A</span>
                <Plus className="h-3 w-3" />
              </button>
            </div>

            <input
              type="range"
              min={85}
              max={130}
              step={1}
              value={fontScale}
              onChange={(e) => onChangeFontScale(Number(e.target.value))}
              aria-label="Adjust text size percentage"
              className="w-full accent-[var(--primary-color)] cursor-pointer"
            />
          </section>

          {/* 2. Font Style Switcher */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                Font Style
              </h4>
              <span className="text-xs font-bold text-[var(--primary-color)]">
                {activeFontMeta.name}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {FONT_STYLE_OPTIONS.map((opt) => {
                const selected = fontStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeFontStyle(opt.id)}
                    style={{ fontFamily: opt.stack }}
                    className={`rounded-2xl border p-3 text-left transition ${
                      selected
                        ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10 ring-2 ring-[var(--primary-color)]/20'
                        : 'border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                        {opt.name}
                      </span>
                      {selected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--primary-color)] stroke-[3]" />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)] line-clamp-1">
                      Aa Bb 123 · Study Cloud
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Color Themes Grid */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              Color Theme
            </h4>
            <div className="grid grid-cols-1 gap-2">
              {themes.map((theme) => {
                const Icon = theme.icon;
                const isSelected = currentTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme.id)}
                    className={`flex items-center justify-between rounded-2xl border p-3 transition-all text-left ${
                      isSelected
                        ? 'border-[var(--primary-color)] bg-[var(--bg-tertiary)] shadow-md ring-2 ring-[var(--primary-color)]/20'
                        : 'border-[var(--card-border)] bg-[var(--bg-secondary)] hover:border-[var(--primary-color)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl shadow-inner border border-white/10"
                        style={{ backgroundColor: theme.previewBg, color: theme.previewAccent }}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-[var(--text-primary)]">
                          {theme.name}
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)]">{theme.desc}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--bg-primary)] px-2 py-1">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: theme.previewAccent }}
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-white/20"
                          style={{ backgroundColor: theme.previewBg }}
                        />
                      </div>

                      <div
                        className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
                          isSelected
                            ? 'bg-[var(--primary-color)] text-white shadow-sm'
                            : 'border border-[var(--card-border)] text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

