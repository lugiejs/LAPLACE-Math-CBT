import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'cbt_theme_mode';

function readStoredTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return 'light';
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
}

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const initial = readStoredTheme();
    applyThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
  };

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export type QuestionFontSize = 'sm' | 'base' | 'lg' | 'xl';

export const QUESTION_FONT_OPTIONS: Array<{
  key: QuestionFontSize;
  label: string;
  shortLabel: string;
  proseClass: string;
  optionClass: string;
}> = [
  {
    key: 'sm',
    label: 'Kecil',
    shortLabel: 'A-',
    proseClass: 'text-sm leading-relaxed',
    optionClass: 'text-xs sm:text-sm leading-relaxed',
  },
  {
    key: 'base',
    label: 'Normal',
    shortLabel: 'A',
    proseClass: 'text-base sm:text-[17px] leading-relaxed',
    optionClass: 'text-sm sm:text-[15px] leading-relaxed',
  },
  {
    key: 'lg',
    label: 'Besar',
    shortLabel: 'A+',
    proseClass: 'text-lg sm:text-[19px] leading-relaxed',
    optionClass: 'text-base sm:text-[17px] leading-relaxed',
  },
  {
    key: 'xl',
    label: 'Ekstra',
    shortLabel: 'A++',
    proseClass: 'text-xl sm:text-[22px] leading-relaxed',
    optionClass: 'text-lg sm:text-[19px] leading-relaxed',
  },
];

const FONT_SIZE_STORAGE_KEY = 'cbt_question_font_size';

export function readStoredQuestionFontSize(): QuestionFontSize {
  try {
    const saved = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (saved === 'sm' || saved === 'base' || saved === 'lg' || saved === 'xl') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'base';
}

export function saveQuestionFontSize(size: QuestionFontSize): void {
  try {
    window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, size);
  } catch {
    // Ignore storage write errors
  }
}

export function getQuestionFontConfig(size: QuestionFontSize) {
  return QUESTION_FONT_OPTIONS.find((opt) => opt.key === size) ?? QUESTION_FONT_OPTIONS[1];
}
