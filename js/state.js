/* ==========================================================================
   notemin — Explicit Application State & Event Bus
   ========================================================================== */

import { DEFAULT_DOC_THEME, normalizeDocTheme } from './themes.js';

const DEFAULT_PREFS = Object.freeze({
  theme: 'auto',          // 'auto' | 'light' | 'dark'
  accent: 'amber',        // 'amber' | 'blue' | 'indigo' | 'teal' | 'rose'
  docTheme: DEFAULT_DOC_THEME, // preview theme id from js/themes.js
  editorFont: 'mono',     // 'mono' | 'prose' | 'serif'
  editorFontSize: 14.5,   // 12..22
  previewFontSize: 15.5,  // 13..22
  maxWidth: 740,          // 580..1100
  lineHeight: 1.68,       // 1.35..2.1
  spellcheck: true,
  scrollSync: true,
  typewriterMode: false,
  formatBarOpen: true,
  splitRatio: 50,
  sortBy: 'updatedDesc',  // 'updatedDesc' | 'updatedAsc' | 'titleAsc' | 'createdDesc'
  viewMode: 'split',      // 'edit' | 'split' | 'preview'
  sidebarOpen: true,
  inspectorOpen: false
});

function loadPersistedPrefs() {
  try {
    const raw = localStorage.getItem('notes-pro-prefs-v3');
    if (raw) {
      const merged = { ...DEFAULT_PREFS, ...JSON.parse(raw) };
      merged.docTheme = normalizeDocTheme(merged.docTheme);
      return merged;
    }
    // Migrate legacy v2 preferences if present
    const legacyTheme = localStorage.getItem('notes-pro-theme') || 'auto';
    const legacyDoc = normalizeDocTheme(localStorage.getItem('notes-pro-doc-theme'));
    return { ...DEFAULT_PREFS, theme: legacyTheme, docTheme: legacyDoc };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export const AppState = {
  prefs: loadPersistedPrefs(),
  activeNoteId: null,
  activeCollection: 'all', // 'all' | 'pinned' | 'tasks' | 'trash'
  activeFolder: 'all',     // 'all' | folderName
  activeTag: null,         // string | null
  searchQuery: '',
  focusMode: false,
  saveStatus: 'saved',     // 'saved' | 'saving' | 'error'
  notes: [],               // cached array of all notes (for fast filtering, graph, backlinks)
  folders: [],             // cached array of custom folder names
  imageCache: new Map(),   // note image id -> data URL
  listeners: new Map()
};

export function on(event, handler) {
  if (!AppState.listeners.has(event)) AppState.listeners.set(event, new Set());
  AppState.listeners.get(event).add(handler);
  return () => AppState.listeners.get(event)?.delete(handler);
}

export function emit(event, payload) {
  AppState.listeners.get(event)?.forEach(fn => {
    try { fn(payload); } catch (err) { console.error(`Event handler error [${event}]:`, err); }
  });
}

export function updatePrefs(patch) {
  const next = { ...AppState.prefs, ...patch };
  if ('docTheme' in patch) next.docTheme = normalizeDocTheme(patch.docTheme);
  AppState.prefs = next;
  try {
    localStorage.setItem('notes-pro-prefs-v3', JSON.stringify(AppState.prefs));
  } catch {
    // Ignore storage quota errors
  }
  emit('prefs:changed', AppState.prefs);
}

export function setSaveStatus(status) {
  if (AppState.saveStatus === status) return;
  AppState.saveStatus = status;
  emit('save:status', status);
}
