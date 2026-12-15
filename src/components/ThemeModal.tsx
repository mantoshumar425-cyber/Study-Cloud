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
} from 'lucide-react';
import { ThemeId } from '../types';

interface ThemeModalProps {
  currentTheme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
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

export const ThemeModal: React.FC<ThemeModalProps> = ({
  currentTheme,
  onSelectTheme,
  onClose,
}) => {
  const themes: ThemeOption[] = [
    {
      id: 'light',
      name: 'Studio Light (Default)',
      desc: 'Warm paper canvas with deep cobalt ink & zero-glare cards',
      icon: Sun,
      previewBg: '#f7f7f5',
      previewAccent: '#3730a3',
    },
    {
      id: 'dark',
      name: 'Obsidian Dark',
      desc: 'Focused low-glare studio slate for night study',
      icon: Moon,
      previewBg: '#0a0b0f',
      previewAccent: '#7c83ff',
    },
    {
      id: 'sandalwood',
      name: 'Sandalwood',
      desc: 'Warm & cozy wood tones',
      icon: Flame,
      previewBg: '#1a1410',
      previewAccent: '#d97706',
    },
    {
      id: 'forest-emerald',
      name: 'Forest Emerald',
      desc: 'Deep natural greens',
      icon: Trees,
      previewBg: '#061610',
      previewAccent: '#10b981',
    },
    {
      id: 'ocean-deep',
      name: 'Ocean Deep',
      desc: 'Abyssal deep blues',
      icon: Waves,
      previewBg: '#04101c',
      previewAccent: '#0ea5e9',
    },
    {
      id: 'sakura-blossom',
      name: 'Sakura Blossom',
      desc: 'Soft pink floral hues',
      icon: Flower2,
      previewBg: '#170812',
      previewAccent: '#ec4899',
    },
    {
      id: 'dracula-midnight',
      name: 'Dracula Midnight',
      desc: 'Twilight purple contrast',
      icon: Skull,
      previewBg: '#1a1b24',
      previewAccent: '#bd93f9',
    },
    {
      id: 'lavender-mist',
      name: 'Lavender Mist',
      desc: 'Gentle pastel violet',
      icon: Sparkles,
      previewBg: '#110a1c',
      previewAccent: '#a855f7',
    },
    {
      id: 'cyberpunk-neon',
      name: 'Cyberpunk Neon',
      desc: 'High contrast neon synth',
      icon: Zap,
      previewBg: '#090a0f',
      previewAccent: '#00f0ff',
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative my-auto flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--card-border)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--primary-color)]/12 text-[var(--primary-color)]">
              <Palette className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                Appearance &amp; Theme
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Select your preferred Study Cloud color palette
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] transition"
            aria-label="Close appearance settings"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2">
          {themes.map((theme) => {
            const Icon = theme.icon;
            const isSelected = currentTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 transition-all text-left ${
                  isSelected
                    ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/8 ring-1 ring-[var(--primary-color)]/25'
                    : 'border-[var(--card-border)] bg-[var(--bg-secondary)]/60 hover:border-[var(--primary-color)]/50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-black/10 dark:border-white/10"
                    style={{ backgroundColor: theme.previewBg, color: theme.previewAccent }}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {theme.name}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] truncate">{theme.desc}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="flex items-center gap-1 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: theme.previewAccent }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/10 dark:border-white/15"
                      style={{ backgroundColor: theme.previewBg }}
                    />
                  </div>

                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded-full transition ${
                      isSelected
                        ? 'bg-[var(--primary-color)] text-white'
                        : 'border border-[var(--card-border)] text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
