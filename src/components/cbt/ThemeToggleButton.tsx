import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../lib/theme';

interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggleButton({ compact = false, className = '' }: ThemeToggleButtonProps) {
  const { theme, setTheme, toggleTheme } = useTheme();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        title={
          theme === 'light'
            ? 'Ganti ke tema Hijau Gelap / Hitam'
            : 'Ganti ke tema Hijau Terang'
        }
        aria-label={
          theme === 'light'
            ? 'Ganti ke tema Hijau Gelap / Hitam'
            : 'Ganti ke tema Hijau Terang'
        }
        className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer ${className}`}
      >
        {theme === 'light' ? (
          <>
            <Sun className="h-3.5 w-3.5 text-emerald-600" />
            <span className="hidden sm:inline">Hijau Terang</span>
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Hijau Gelap</span>
          </>
        )}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Pilihan tema warna"
      className={`inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 ${className}`}
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={theme === 'light'}
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
          theme === 'light'
            ? 'bg-emerald-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Sun className="h-3.5 w-3.5" />
        <span>Terang</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={theme === 'dark'}
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
          theme === 'dark'
            ? 'bg-emerald-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Moon className="h-3.5 w-3.5" />
        <span>Gelap</span>
      </button>
    </div>
  );
}
