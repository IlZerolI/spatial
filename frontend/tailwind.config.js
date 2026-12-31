/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        spatial: {
          bg: 'var(--color-bg)',
          'bg-secondary': 'var(--color-bgSecondary)',
          'bg-tertiary': 'var(--color-bgTertiary)',
          panel: 'var(--color-bgSecondary)',
          'panel-hover': 'var(--color-bgTertiary)',
          text: 'var(--color-text)',
          'text-secondary': 'var(--color-textSecondary)',
          'text-muted': 'var(--color-textMuted)',
          accent: 'var(--color-accent)',
          'accent-hover': 'var(--color-accentHover)',
          border: 'var(--color-border)',
          success: 'var(--color-success)',
          warning: 'var(--color-warning)',
          error: 'var(--color-error)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      animation: {
        'slide-down': 'slideDown 0.2s ease-out',
        'slide-up': 'slideUp 0.2s ease-out',
        'fade-in': 'fadeIn 0.15s ease-out',
        'fade-out': 'fadeOut 0.15s ease-in',
        'spin-slow': 'spin 3s linear infinite',
        'pulse-slow': 'pulse 3s ease-in-out infinite',
        'bounce-subtle': 'bounceSubtle 2s ease-in-out infinite',
      },
      keyframes: {
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        fadeOut: {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        bounceSubtle: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-4px)' },
        },
      },
      boxShadow: {
        'spatial': '0 4px 24px rgba(0, 0, 0, 0.3)',
        'spatial-lg': '0 8px 48px rgba(0, 0, 0, 0.4)',
        'spatial-inner': 'inset 0 2px 8px rgba(0, 0, 0, 0.2)',
        'glow': '0 0 20px var(--color-accent)',
        'glow-lg': '0 0 40px var(--color-accent)',
      },
      backdropBlur: {
        'spatial': '12px',
      },
      zIndex: {
        'spatial-base': '10',
        'spatial-dropdown': '20',
        'spatial-modal': '30',
        'spatial-popover': '40',
        'spatial-tooltip': '50',
      },
    },
  },
  plugins: [],
};