/* ==========================================================================
   Notes Pro — Bootstrap Entry Point
   ========================================================================== */

import { NotesApp } from './ui.js';

const app = new NotesApp();
window.__notesApp = app;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => app.init());
} else {
  app.init();
}
