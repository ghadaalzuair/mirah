// Entry point: registers screens, starts the app, registers the service worker (offline support).
import { start } from './app.js';
import { discover, camera, picker, extract, source } from './screens/discover.js';
import { color, harmony } from './screens/color.js';
import { compare } from './screens/compare.js';
import { library, palette, collection, pickSaved, boards, board, settings } from './screens/library.js';

const screens = { discover, camera, picker, extract, source, color, harmony, compare, library, palette, collection, pickSaved, boards, board, settings };

window.addEventListener('error', (e) => console.error('Unhandled error:', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => console.error('Unhandled rejection:', e.reason));

start(screens).then(() => {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Service worker not registered:', e));
  }
});
// Test hook (read-only access for automated end-to-end tests).
window.__mirah = { ready: () => document.documentElement.classList.contains('ready') };
