import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';

export const worker = setupWorker(...handlers);

export async function enableMocking() {
  // @ts-ignore - Vite provides import.meta.env at build time
  if (import.meta.env?.DEV || import.meta.env?.VITE_MOCK_API === 'true') {
    await worker.start({
      onUnhandledRequest: 'bypass',
      serviceWorker: {
        url: '/mockServiceWorker.js',
      },
    });
    console.log('[MSW] Mocking enabled');
  }
}