import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

type ThemeMode = 'dark' | 'light' | 'system';

interface ThemeColors {
  bg: string;
  bgSecondary: string;
  bgTertiary: string;
  panel: string;
  panelHover: string;
  border: string;
  borderLight: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentDim: string;
  warning: string;
  error: string;
  success: string;
  highlight: string;
}

interface ThemeConfig {
  mode: ThemeMode;
  colors: ThemeColors;
  fontFamily: {
    sans: string;
    mono: string;
  };
  borderRadius: string;
  shadows: {
    sm: string;
    md: string;
    lg: string;
    xl: string;
    panel: string;
    panelHover: string;
    dropdown: string;
    modal: string;
  };
  transitions: {
    fast: string;
    normal: string;
    slow: string;
  };
  spacing: {
    xs: string;
    sm: string;
    md: string;
    lg: string;
    xl: string;
  };
}

const DARK_THEME: ThemeConfig = {
  mode: 'dark',
  colors: {
    bg: '#0a0e14',
    bgSecondary: '#111820',
    bgTertiary: '#161f2b',
    panel: '#141d29',
    panelHover: '#1a2534',
    border: '#243042',
    borderLight: '#2e3d52',
    text: '#e8edf3',
    textSecondary: '#94a3b8',
    textMuted: '#64748b',
    accent: '#22d3ee',
    accentHover: '#06b6d4',
    accentDim: '#155e6e',
    warning: '#fbbf24',
    error: '#f87171',
    success: '#4ade80',
    highlight: '#f472b6',
  },
  fontFamily: {
    sans: 'Inter, system-ui, sans-serif',
    mono: 'JetBrains Mono, Fira Code, Consolas, monospace',
  },
  borderRadius: '0.5rem',
  shadows: {
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
    panel: '0 0 0 1px rgb(36 48 66), 0 4px 12px -2px rgb(0 0 0 / 0.3)',
    panelHover: '0 0 0 1px rgb(46 61 82), 0 8px 24px -4px rgb(0 0 0 / 0.4)',
    dropdown: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    modal: '0 25px 50px -12px rgb(0 0 0 / 0.5)',
  },
  transitions: {
    fast: '100ms cubic-bezier(0.4, 0, 0.2, 1)',
    normal: '200ms cubic-bezier(0.4, 0, 0.2, 1)',
    slow: '300ms cubic-bezier(0.4, 0, 0.2, 1)',
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

const LIGHT_THEME: ThemeConfig = {
  mode: 'light',
  colors: {
    bg: '#f8fafc',
    bgSecondary: '#f1f5f9',
    bgTertiary: '#e2e8f0',
    panel: '#ffffff',
    panelHover: '#f8fafc',
    border: '#cbd5e1',
    borderLight: '#e2e8f0',
    text: '#0f172a',
    textSecondary: '#475569',
    textMuted: '#94a3b8',
    accent: '#0891b2',
    accentHover: '#0e7490',
    accentDim: '#164e63',
    warning: '#d97706',
    error: '#dc2626',
    success: '#16a34a',
    highlight: '#db2777',
  },
  fontFamily: DARK_THEME.fontFamily,
  borderRadius: DARK_THEME.borderRadius,
  shadows: {
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
    panel: '0 0 0 1px rgb(203 213 225), 0 4px 12px -2px rgb(0 0 0 / 0.1)',
    panelHover: '0 0 0 1px rgb(148 163 184), 0 8px 24px -4px rgb(0 0 0 / 0.15)',
    dropdown: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    modal: '0 25px 50px -12px rgb(0 0 0 / 0.25)',
  },
  transitions: DARK_THEME.transitions,
  spacing: DARK_THEME.spacing,
};

const THEMES: Record<ThemeMode, ThemeConfig> = {
  dark: DARK_THEME,
  light: LIGHT_THEME,
  system: DARK_THEME,
};

interface ThemeStoreState {
  mode: ThemeMode;
  resolvedMode: 'dark' | 'light';
  theme: ThemeConfig;
  customColors: Partial<ThemeColors>;

  setMode: (mode: ThemeMode) => void;
  setCustomColors: (colors: Partial<ThemeColors>) => void;
  resetCustomColors: () => void;
  getCSSVariables: () => string;
  toggleMode: () => void;
}

const STORAGE_KEY = 'spatial_theme';

export const useThemeStore = create<ThemeStoreState>()(
  subscribeWithSelector((set, get) => {
    const stored = localStorage.getItem(STORAGE_KEY);
    const initialMode = (stored as ThemeMode) || 'dark';

    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolvedMode = initialMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : initialMode;

    const theme = THEMES[resolvedMode];
    const customColors = JSON.parse(localStorage.getItem('spatial_custom_colors') || '{}');

    applyTheme(theme, customColors);

    return {
      mode: initialMode,
      resolvedMode,
      theme,
      customColors,

      setMode: (mode: ThemeMode) => {
        const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        const resolved = mode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : mode;
        const theme = THEMES[resolved];
        const customColors = get().customColors;

        applyTheme(theme, customColors);
        localStorage.setItem(STORAGE_KEY, mode);

        set({ mode, resolvedMode: resolved, theme });
      },

      setCustomColors: (colors: Partial<ThemeColors>) => {
        const newCustomColors = { ...get().customColors, ...colors };
        const theme = { ...get().theme, colors: { ...get().theme.colors, ...colors } };

        applyTheme(theme, newCustomColors);
        localStorage.setItem('spatial_custom_colors', JSON.stringify(newCustomColors));

        set({ customColors: newCustomColors, theme });
      },

      resetCustomColors: () => {
        localStorage.removeItem('spatial_custom_colors');
        const theme = THEMES[get().resolvedMode];
        applyTheme(theme, {});
        set({ customColors: {}, theme });
      },

      getCSSVariables: () => {
        const { theme, customColors } = get();
        const colors = { ...theme.colors, ...customColors };

        let css = ':root {\n';
        Object.entries(colors).forEach(([key, value]) => {
          css += `  --color-${key.replace(/([A-Z])/g, '-$1').toLowerCase()}: ${value};\n`;
        });

        Object.entries(theme.spacing).forEach(([key, value]) => {
          css += `  --spacing-${key}: ${value};\n`;
        });

        Object.entries(theme.shadows).forEach(([key, value]) => {
          css += `  --shadow-${key}: ${value};\n`;
        });

        Object.entries(theme.transitions).forEach(([key, value]) => {
          css += `  --transition-${key}: ${value};\n`;
        });

        css += '}';
        return css;
      },

      toggleMode: () => {
        const modes: ThemeMode[] = ['dark', 'light', 'system'];
        const currentIndex = modes.indexOf(get().mode);
        const nextMode = modes[(currentIndex + 1) % modes.length];
        get().setMode(nextMode);
      },
    };
  })
);

function applyTheme(theme: ThemeConfig, customColors: Partial<ThemeColors>) {
  const colors = { ...theme.colors, ...customColors };
  const root = document.documentElement;

  Object.entries(colors).forEach(([key, value]) => {
    root.style.setProperty(`--color-${key.replace(/([A-Z])/g, '-$1').toLowerCase()}`, value);
  });

  Object.entries(theme.spacing).forEach(([key, value]) => {
    root.style.setProperty(`--spacing-${key}`, value);
  });

  Object.entries(theme.shadows).forEach(([key, value]) => {
    root.style.setProperty(`--shadow-${key}`, value);
  });

  Object.entries(theme.transitions).forEach(([key, value]) => {
    root.style.setProperty(`--transition-${key}`, value);
  });

  root.style.setProperty('--font-sans', theme.fontFamily.sans);
  root.style.setProperty('--font-mono', theme.fontFamily.mono);
  root.style.setProperty('--border-radius', theme.borderRadius);

  document.documentElement.setAttribute('data-theme', theme.mode);
}

if (typeof window !== 'undefined') {
  const stored = localStorage.getItem(STORAGE_KEY);
  const initialMode = (stored as ThemeMode) || 'dark';
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolvedMode = initialMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : initialMode;
  const theme = THEMES[resolvedMode];
  const customColors = JSON.parse(localStorage.getItem('spatial_custom_colors') || '{}');

  applyTheme(theme, customColors);

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    const { mode } = useThemeStore.getState();
    if (mode === 'system') {
      const newResolved = e.matches ? 'dark' : 'light';
      const theme = THEMES[newResolved];
      const customColors = JSON.parse(localStorage.getItem('spatial_custom_colors') || '{}');
      applyTheme(theme, customColors);
    }
  });
}