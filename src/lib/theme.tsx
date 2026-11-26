import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ThemeId } from '../visualizations/types';

export interface ThemeMeta {
  id: ThemeId;
  code: string;
  name: string;
  tagline: string;
  rationale: string;
  swatches: string[];
  fontLabel: string;
}

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: 'drafting',
    code: 'A',
    name: 'Drafting Table',
    tagline: 'Warm Editorial Print',
    rationale:
      'Calm ivory paper, serif headings, and crisp ink lines inspired by museum-grade textbooks and Ciechanowski explainers. Low fatigue for extended reading.',
    swatches: ['#FAF7F2', '#1D4ED8', '#B45309', '#C83E2B', '#0F766E'],
    fontLabel: 'Newsreader + Plus Jakarta Sans',
  },
  {
    id: 'chalkboard',
    code: 'B',
    name: 'Dark Studio',
    tagline: 'Luminous Math Cinema',
    rationale:
      'Midnight slate canvas with glowing cyan, amber, and coral math curves inspired by 3Blue1Brown. Dramatic for 3D surfaces and classroom projection.',
    swatches: ['#0B101B', '#38BDF8', '#FBBF24', '#FB7185', '#34D399'],
    fontLabel: 'Space Grotesk + Plus Jakarta Sans',
  },
];

const STORAGE_KEY = 'openstax-viz-theme';

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeId {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'drafting' || saved === 'chalkboard') {
      return saved;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return 'drafting';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeId>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
