import { useState, useEffect } from 'react';
import { useWorldStore } from '../../stores/worldStore';
import { Button } from './Button';
import { 
  Sun, Moon, Monitor, Palette, Contrast, 
  Eye, Droplet, Brush, Save, RotateCcw 
} from 'lucide-react';

interface ThemePreset {
  id: string;
  name: string;
  colors: {
    bg: string;
    bgSecondary: string;
    bgTertiary: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
    accentHover: string;
    border: string;
    success: string;
    warning: string;
    error: string;
  };
}

const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'dark',
    name: 'Dark (Default)',
    colors: {
      bg: '#0a0e14',
      bgSecondary: '#111820',
      bgTertiary: '#1a2330',
      text: '#e8eaed',
      textSecondary: '#9aa4b2',
      textMuted: '#6b7280',
      accent: '#06b6d4',
      accentHover: '#0891b2',
      border: '#243042',
      success: '#22c55e',
      warning: '#f59e0b',
      error: '#ef4444',
    },
  },
  {
    id: 'light',
    name: 'Light',
    colors: {
      bg: '#f8fafc',
      bgSecondary: '#ffffff',
      bgTertiary: '#f1f5f9',
      text: '#0f172a',
      textSecondary: '#475569',
      textMuted: '#94a3b8',
      accent: '#0891b2',
      accentHover: '#0e7490',
      border: '#e2e8f0',
      success: '#16a34a',
      warning: '#d97706',
      error: '#dc2626',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight Blue',
    colors: {
      bg: '#020617',
      bgSecondary: '#0f172a',
      bgTertiary: '#1e293b',
      text: '#f1f5f9',
      textSecondary: '#94a3b8',
      textMuted: '#64748b',
      accent: '#38bdf8',
      accentHover: '#0ea5e9',
      border: '#334155',
      success: '#4ade80',
      warning: '#fbbf24',
      error: '#f87171',
    },
  },
  {
    id: 'forest',
    name: 'Forest Green',
    colors: {
      bg: '#052e16',
      bgSecondary: '#064e2a',
      bgTertiary: '#0a6b3a',
      text: '#dcfce7',
      textSecondary: '#86efac',
      textMuted: '#4ade80',
      accent: '#22c55e',
      accentHover: '#16a34a',
      border: '#166534',
      success: '#4ade80',
      warning: '#fbbf24',
      error: '#f87171',
    },
  },
  {
    id: 'desert',
    name: 'Desert Sand',
    colors: {
      bg: '#1c1917',
      bgSecondary: '#292524',
      bgTertiary: '#44403c',
      text: '#fef9f3',
      textSecondary: '#d6d3d1',
      textMuted: '#a8a29e',
      accent: '#f59e0b',
      accentHover: '#d97706',
      border: '#78716c',
      success: '#84cc16',
      warning: '#fbbf24',
      error: '#f87171',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean Teal',
    colors: {
      bg: '#083344',
      bgSecondary: '#0e4d5e',
      bgTertiary: '#136f8a',
      text: '#e0f2fe',
      textSecondary: '#7dd3fc',
      textMuted: '#38bdf8',
      accent: '#06b6d4',
      accentHover: '#0891b2',
      border: '#155e75',
      success: '#2dd4bf',
      warning: '#fbbf24',
      error: '#f87171',
    },
  },
  {
    id: 'sunset',
    name: 'Sunset Orange',
    colors: {
      bg: '#2d0d0d',
      bgSecondary: '#450a0a',
      bgTertiary: '#7f1d1d',
      text: '#fff1f2',
      textSecondary: '#fda4af',
      textMuted: '#f87171',
      accent: '#f43f5e',
      accentHover: '#e11d48',
      border: '#9f1239',
      success: '#4ade80',
      warning: '#fbbf24',
      error: '#fb7185',
    },
  },
  {
    id: 'purple',
    name: 'Deep Purple',
    colors: {
      bg: '#1e0a3a',
      bgSecondary: '#3b0764',
      bgTertiary: '#5b21b6',
      text: '#faf5ff',
      textSecondary: '#e9d5ff',
      textMuted: '#d8b4fe',
      accent: '#a855f7',
      accentHover: '#9333ea',
      border: '#6d28d9',
      success: '#4ade80',
      warning: '#fbbf24',
      error: '#f87171',
    },
  },
];

export function ThemeCustomizer() {
  const { preferences, updatePreferences } = useWorldStore();
  const [activePreset, setActivePreset] = useState<string>(preferences.theme);
  const [customColors, setCustomColors] = useState<ThemePreset['colors']>(THEME_PRESETS[0].colors);
  const [isExpanded, setIsExpanded] = useState(false);

  // Apply theme preset
  const applyPreset = (preset: ThemePreset) => {
    const root = document.documentElement;
    Object.entries(preset.colors).forEach(([key, value]) => {
      root.style.setProperty(`--color-${key}`, value);
    });
    // Map preset IDs to valid theme values
    let themeValue: 'dark' | 'light' | 'system' | 'custom' = 'dark';
    switch (preset.id) {
      case 'dark':
      case 'light':
      case 'system':
      case 'custom':
        themeValue = preset.id;
        break;
      default:
        themeValue = 'dark';
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    updatePreferences({ theme: themeValue as any });
    setActivePreset(preset.id);
    setCustomColors(preset.colors);
  };

  // Apply custom colors
  const applyCustomColors = () => {
    const root = document.documentElement;
    Object.entries(customColors).forEach(([key, value]) => {
      root.style.setProperty(`--color-${key}`, value);
    });
  };

  // Initialize on mount
  useEffect(() => {
    const preset = THEME_PRESETS.find(p => p.id === preferences.theme) || THEME_PRESETS[0];
    applyPreset(preset);
  }, [preferences.theme]);

  // Update CSS variables when custom colors change
  useEffect(() => {
    if (activePreset === 'custom') {
      applyCustomColors();
    }
  }, [customColors, activePreset]);

  const handleColorChange = (key: keyof ThemePreset['colors'], value: string) => {
    setCustomColors(prev => ({ ...prev, [key]: value }));
    setActivePreset('custom');
    updatePreferences({ theme: 'custom' });
  };

  const resetToDefault = () => {
    const preset = THEME_PRESETS[0];
    applyPreset(preset);
  };

  const exportTheme = () => {
    const themeData = {
      id: 'custom',
      name: 'Custom Theme',
      colors: customColors,
    };
    const blob = new Blob([JSON.stringify(themeData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spatial-theme.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importTheme = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const theme = JSON.parse(e.target?.result as string);
        if (theme.colors) {
          setCustomColors(theme.colors);
          setActivePreset('custom');
          updatePreferences({ theme: 'custom' });
        }
      } catch (err) {
        console.error('Failed to import theme:', err);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="spatial-panel p-4 space-y-4">
      {/* Presets */}
      <div>
        <h4 className="text-sm font-semibold text-spatial-text mb-3 flex items-center gap-2">
          <Palette className="w-4 h-4" />
          Theme Presets
        </h4>
        <div className="grid grid-cols-2 gap-2">
          {THEME_PRESETS.map(preset => (
            <button
              key={preset.id}
              onClick={() => applyPreset(preset)}
              className={`relative p-3 rounded-lg border-2 transition-all ${
                activePreset === preset.id
                  ? 'border-spatial-accent bg-spatial-accent/10'
                  : 'border-spatial-border hover:border-spatial-accent/50'
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded border border-spatial-border flex items-center justify-center">
                  <div className="w-full h-full rounded" style={{ background: `linear-gradient(135deg, ${preset.colors.bg}, ${preset.colors.accent})` }} />
                </div>
                <span className="text-sm font-medium text-spatial-text truncate">{preset.name}</span>
              </div>
              {activePreset === preset.id && (
                <div className="absolute top-1 right-1 w-5 h-5 bg-spatial-accent text-white rounded-full flex items-center justify-center text-xs">
                  ✓
                </div>
              )}
            </button>
          ))}
          {/* Custom theme option */}
          <button
            onClick={() => setActivePreset('custom')}
            className={`relative p-3 rounded-lg border-2 dashed transition-all ${
              activePreset === 'custom'
                ? 'border-spatial-accent bg-spatial-accent/10'
                : 'border-spatial-border/50 hover:border-spatial-accent/50'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-spatial-text-secondary">
              <Brush className="w-4 h-4" />
              <span className="text-sm">Custom</span>
            </div>
          </button>
        </div>
      </div>

      {/* Custom Color Controls */}
      {activePreset === 'custom' && (
        <div className="pt-4 border-t border-spatial-border space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-spatial-text flex items-center gap-2">
              <Brush className="w-4 h-4" />
              Custom Colors
            </h4>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={exportTheme}>
                <Save className="w-3 h-3 mr-1" /> Export
              </Button>
              <Button variant="ghost" size="sm" onClick={resetToDefault}>
                <RotateCcw className="w-3 h-3 mr-1" /> Reset
              </Button>
            </div>
          </div>
          
          <div className="space-y-3">
            {Object.entries(customColors).map(([key, value]) => (
              <div key={key} className="flex items-center gap-3">
                <label className="w-24 text-xs text-spatial-text-secondary capitalize font-mono">
                  {key.replace(/([A-Z])/g, ' $1').trim()}
                </label>
                <input
                  type="color"
                  value={value}
                  onChange={e => handleColorChange(key as keyof ThemePreset['colors'], e.target.value)}
                  className="w-10 h-10 rounded border border-spatial-border cursor-pointer"
                />
                <input
                  type="text"
                  value={value}
                  onChange={e => handleColorChange(key as keyof ThemePreset['colors'], e.target.value)}
                  className="flex-1 spatial-input text-xs font-mono"
                />
              </div>
            ))}
          </div>

          {/* Import theme */}
          <div className="pt-4 border-t border-spatial-border">
            <label className="text-xs text-spatial-text-secondary mb-2 block">Import Theme</label>
            <input
              type="file"
              accept=".json"
              onChange={e => e.target.files?.[0] && importTheme(e.target.files[0])}
              className="spatial-input text-xs"
            />
          </div>
        </div>
      )}

      {/* Quick toggles */}
      <div className="pt-4 border-t border-spatial-border">
        <h4 className="text-sm font-semibold text-spatial-text mb-3 flex items-center gap-2">
          <Contrast className="w-4 h-4" />
          Quick Options
        </h4>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center gap-2 p-2 bg-spatial-bg border border-spatial-border rounded cursor-pointer hover:border-spatial-accent/50 transition-colors">
            <input
              type="checkbox"
              checked={preferences.theme !== 'light' && preferences.theme !== 'system'}
              onChange={e => updatePreferences({ theme: e.target.checked ? 'dark' : 'light' })}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            <div className="flex flex-col">
              <span className="text-xs font-medium text-spatial-text">Dark Mode</span>
              <span className="text-xs text-spatial-text-muted">Dark color scheme</span>
            </div>
          </label>
          <label className="flex items-center gap-2 p-2 bg-spatial-bg border border-spatial-border rounded cursor-pointer hover:border-spatial-accent/50 transition-colors">
            <input
              type="checkbox"
              checked={preferences.showCoordinates}
              onChange={e => updatePreferences({ showCoordinates: e.target.checked })}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            <div className="flex flex-col">
              <span className="text-xs font-medium text-spatial-text">Coordinates</span>
              <span className="text-xs text-spatial-text-muted">Show coordinate display</span>
            </div>
          </label>
          <label className="flex items-center gap-2 p-2 bg-spatial-bg border border-spatial-border rounded cursor-pointer hover:border-spatial-accent/50 transition-colors">
            <input
              type="checkbox"
              checked={preferences.showScale}
              onChange={e => updatePreferences({ showScale: e.target.checked })}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            <div className="flex flex-col">
              <span className="text-xs font-medium text-spatial-text">Scale Bar</span>
              <span className="text-xs text-spatial-text-muted">Show distance scale</span>
            </div>
          </label>
          <label className="flex items-center gap-2 p-2 bg-spatial-bg border border-spatial-border rounded cursor-pointer hover:border-spatial-accent/50 transition-colors">
            <input
              type="checkbox"
              checked={preferences.showCompass}
              onChange={e => updatePreferences({ showCompass: e.target.checked })}
              className="w-4 h-4 accent-spatial-accent rounded border-spatial-border bg-spatial-bg-tertiary"
            />
            <div className="flex flex-col">
              <span className="text-xs font-medium text-spatial-text">Compass</span>
              <span className="text-xs text-spatial-text-muted">Show north indicator</span>
            </div>
          </label>
        </div>
      </div>
    </div>
  );
}