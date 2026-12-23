/* ==========================================================================
   notemin — Bootstrap Entry Point
   ========================================================================== */

import { NotesApp } from './ui.js';

const app = new NotesApp();
window.__notesApp = app;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => app.init());
} else {
  app.init();
}

const canUseSW =
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1');

if (canUseSW) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(err => {
      console.warn('Service worker registration failed:', err?.message || err);
    });
  });
}
