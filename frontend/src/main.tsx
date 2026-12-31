import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@components/ui/ErrorBoundary';
import { HotkeysProvider } from 'react-hotkeys-hook';
import App from './App';
import { enableMocking } from './mocks/browser';
import './styles/globals.css';

interface ErrorFallbackProps {
  error: Error;
  resetErrorBoundary: () => void;
}

function ErrorFallback({ error, resetErrorBoundary }: ErrorFallbackProps) {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-spatial-bg z-50 p-4">
      <div className="spatial-panel max-w-md w-full p-6 text-center animate-slide-up">
        <div className="w-16 h-16 mx-auto mb-4 bg-spatial-error/10 rounded-full flex items-center justify-center">
          <svg className="w-8 h-8 text-spatial-error" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77-1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-spatial-text mb-2">Something went wrong</h2>
        <p className="text-spatial-text-secondary text-sm mb-4">{error.message}</p>
        <details className="text-left mb-4 p-3 bg-spatial-bg rounded text-xs text-spatial-text-muted">
          <summary className="cursor-pointer font-mono">Stack trace</summary>
          <pre className="mt-2 whitespace-pre-wrap">{error.stack}</pre>
        </details>
        <button
          onClick={resetErrorBoundary}
          className="spatial-btn-primary w-full"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

// Initialize query client with optimized defaults
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60 * 1000,
      retry: (failureCount, error) => {
        if (error instanceof Response && error.status === 404) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
});

// Register service worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('SW registration failed:', err);
    });
  });
}

// Theme initialization to prevent flash
(function initTheme() {
  try {
    const saved = localStorage.getItem('spatial-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    document.documentElement.classList.add(theme);
    localStorage.setItem('spatial-theme', theme);
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();

// Enable MSW mocking in development
// @ts-ignore - Vite provides import.meta.env at build time
if (import.meta.env?.DEV) {
  enableMocking().catch(console.error);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <HotkeysProvider>
        <ErrorBoundary
          fallback={(error: Error, resetErrorBoundary: () => void) => (
            <ErrorFallback error={error} resetErrorBoundary={resetErrorBoundary} />
          )}
        >
          <App />
        </ErrorBoundary>
      </HotkeysProvider>
    </QueryClientProvider>
  </React.StrictMode>
);