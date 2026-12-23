/* ==========================================================================
   notemin — UI Controller (Sidebar, Inspector, Overlays, Palette & Bindings)
   ========================================================================== */

import { AppState, on, updatePrefs, setSaveStatus } from './state.js';
import { DOC_THEMES, normalizeDocTheme, populateDocThemeSelect } from './themes.js';
import {
  db,
  getAllNotes,
  getNoteById,
  createNoteRecord,
  updateNoteRecord,
  permanentlyDeleteNote,
  emptyTrashNotes,
  getImagesForNote,
  getFolders,
  addFolder,
  saveSnapshot,
  getSnapshotsForNote
} from './db.js';
import {
  escapeHtml,
  formatRelativeTime,
  formatDateTime,
  getSnippet,
  deriveTitleFromContent,
  getDocStats,
  getTaskProgress,
  extractHeadings,
  extractWikiLinks,
  toggleTaskInMarkdown,
  debounce
} from './utils.js';
import { renderMarkdown, hydrateMermaidDiagrams } from './markdown.js';
import { EditorController } from './editor.js';
import { KnowledgeGraph } from './graph.js';
import { PreviewZoomController } from './preview-zoom.js';
import { NOTE_TEMPLATES, STARTER_NOTES } from './templates.js';
import {
  exportMarkdown,
  exportHtml,
  copyToClipboard,
  exportVaultJson,
  importVaultJson
} from './export.js';

/* ---------- Toast Notifications ---------- */
export function showToast(message, { actionLabel, onAction, duration = 3000 } = {}) {
  const container = document.getElementById('toast-container');
  const pill = document.createElement('div');
  pill.className = 'toast-pill';
  pill.innerHTML = `<span>${escapeHtml(message)}</span>`;
  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      onAction();
      pill.remove();
    });
    pill.appendChild(btn);
  }
  container.appendChild(pill);
  setTimeout(() => {
    pill.classList.add('leaving');
    setTimeout(() => pill.remove(), 180);
  }, duration);
}

/* ---------- Custom Alert & Prompt ---------- */
function showConfirm({ title, message, confirmLabel = 'Confirm', danger = true }) {
  return new Promise(resolve => {
    const modal = document.getElementById('alert-modal');
    const titleEl = document.getElementById('alert-title');
    const msgEl = document.getElementById('alert-message');
    const cancelBtn = document.getElementById('alert-cancel');
    const okBtn = document.getElementById('alert-confirm');

    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = confirmLabel;
    okBtn.className = danger ? 'danger' : 'primary';

    const cleanup = result => {
      modal.classList.remove('active');
      cancelBtn.removeEventListener('click', onCancel);
      okBtn.removeEventListener('click', onOk);
      resolve(result);
    };
    const onCancel = () => cleanup(false);
    const onOk = () => cleanup(true);
    cancelBtn.addEventListener('click', onCancel);
    okBtn.addEventListener('click', onOk);
    modal.classList.add('active');
  });
}

function showPrompt({ title, label, placeholder = '', confirmLabel = 'Create', initialValue = '' }) {
  return new Promise(resolve => {
    const modal = document.getElementById('prompt-modal');
    const input = document.getElementById('prompt-input');
    const okBtn = document.getElementById('prompt-confirm');
    const cancelBtn = document.getElementById('prompt-cancel');

    document.getElementById('prompt-title').textContent = title;
    document.getElementById('prompt-label').textContent = label;
    input.placeholder = placeholder;
    input.value = initialValue;
    okBtn.textContent = confirmLabel;

    const cleanup = val => {
      modal.classList.remove('active');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      input.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onOk = () => cleanup(input.value.trim() || null);
    const onCancel = () => cleanup(null);
    const onKey = e => {
      if (e.key === 'Enter') { e.preventDefault(); onOk(); }
      if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
    };

    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    input.addEventListener('keydown', onKey);
    modal.classList.add('active');
    setTimeout(() => { input.focus(); input.select(); }, 40);
  });
}

/* ---------- Main Application Controller ---------- */
export class NotesApp {
  constructor() {
    this.el = {
      sidebar: document.getElementById('sidebar'),
      overlay: document.getElementById('sidebar-overlay'),
      inspector: document.getElementById('inspector'),
      inspectorBody: document.getElementById('inspector-body'),
      mainArea: document.getElementById('main-area'),
      editorContainer: document.getElementById('editor-container'),
      editor: document.getElementById('editor'),
      preview: document.getElementById('preview'),
      previewInner: document.getElementById('preview-inner'),
      resizer: document.getElementById('resizer'),
      formatBar: document.getElementById('format-bar'),
      titleInput: document.getElementById('topbar-title-input'),
      saveIndicator: document.getElementById('save-indicator'),
      saveText: document.getElementById('save-text'),
      listContainer: document.getElementById('note-list-container'),
      sidebarCount: document.getElementById('sidebar-count'),
      folderFilter: document.getElementById('folder-filter'),
      sortSelect: document.getElementById('sort-select'),
      tagRibbon: document.getElementById('tag-ribbon'),
      trashBanner: document.getElementById('trash-banner'),
      searchInput: document.getElementById('search-input'),
      searchClear: document.getElementById('search-clear'),
      statWords: document.getElementById('stat-words'),
      statRead: document.getElementById('stat-read'),
      statTasks: document.getElementById('stat-tasks'),
      btnUndo: document.getElementById('btn-undo'),
      btnRedo: document.getElementById('btn-redo'),
      docThemeSelect: document.getElementById('doc-theme-select')
    };

    this.findMatches = [];
    this.findIdx = -1;
    this.cmdItems = [];
    this.cmdSelectedIdx = 0;
    this.snapshotTimer = null;

    this.editorCtrl = new EditorController(
      this.el.editor,
      this.el.preview,
      document.getElementById('autocomplete-menu'),
      {
        onChange: (content, opts) => this.handleEditorChange(content, opts),
        onImportMdFile: file => this.importMarkdownFile(file),
        onNotify: msg => showToast(msg)
      }
    );

    this.graph = new KnowledgeGraph(document.getElementById('graph-canvas'), {
      onOpenNote: id => {
        this.closeModal('graph-modal');
        this.switchNote(id);
      },
      onFilterTag: tag => {
        this.closeModal('graph-modal');
        AppState.activeTag = tag;
        AppState.activeCollection = 'all';
        this.renderSidebar();
      }
    });

    this.previewZoom = new PreviewZoomController(
      this.el.preview,
      document.getElementById('preview-zoom-sizer'),
      document.getElementById('preview-zoom-content'),
      document.getElementById('preview-zoom-badge')
    );

    this.debouncedSave = debounce(() => this.persistActiveNote(), 420);
    this.debouncedMermaid = debounce(async () => {
      await hydrateMermaidDiagrams(this.el.previewInner);
      this.previewZoom?.syncHeight();
    }, 350);
    this.debouncedInspector = debounce(() => {
      if (AppState.prefs.inspectorOpen) this.renderInspector();
    }, 320);

    this.bindEvents();
    this.buildTablePickerGrid();
    this.buildTemplateGrid();
    populateDocThemeSelect(this.el.docThemeSelect);
    this.subscribeState();
  }

  async init() {
    this.applyPrefs(AppState.prefs);
    if (window.lucide) lucide.createIcons();

    // Handle mobile initial view mode nicely
    if (window.innerWidth <= 768 && AppState.prefs.viewMode === 'split') {
      updatePrefs({ viewMode: 'edit', sidebarOpen: false });
    }

    await this.refreshCache();

    // Seed welcoming starter vault if database is completely empty
    if (AppState.notes.length === 0) {
      let firstId = null;
      for (const seed of STARTER_NOTES) {
        const created = await createNoteRecord(seed);
        if (!firstId) firstId = created.id;
      }
      await addFolder('Research');
      await this.refreshCache();
      await this.switchNote(firstId);
    } else {
      const savedId = parseInt(localStorage.getItem('notes-pro-active-note') || '', 10);
      const target = AppState.notes.find(n => n.id === savedId) ||
                     AppState.notes.filter(n => !n.trashed).sort((a, b) => b.updatedAt - a.updatedAt)[0] ||
                     AppState.notes[0];
      if (target) await this.switchNote(target.id);
    }

    this.renderSidebar();
    if (window.lucide) lucide.createIcons();
  }

  subscribeState() {
    on('prefs:changed', prefs => this.applyPrefs(prefs));
    on('history:changed', ({ canUndo, canRedo }) => {
      this.el.btnUndo.disabled = !canUndo;
      this.el.btnRedo.disabled = !canRedo;
    });
    on('save:status', status => {
      this.el.saveIndicator.classList.toggle('saving', status === 'saving');
      this.el.saveText.textContent = status === 'saving' ? 'Saving...' : status === 'error' ? 'Error' : 'Saved';
    });
  }

  applyPrefs(prefs) {
    // Theme
    const prevThemeAttr = document.documentElement.getAttribute('data-theme');
    if (prefs.theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', prefs.theme);
    const nextThemeAttr = document.documentElement.getAttribute('data-theme');
    if (prevThemeAttr !== nextThemeAttr && this.el.previewInner.querySelector('.mermaid-wrap')) {
      this.debouncedMermaid();
    }

    document.querySelectorAll('.ios-segment[data-theme-btn]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themeBtn === prefs.theme);
    });

    // Accent tint
    document.documentElement.setAttribute('data-accent', prefs.accent || 'amber');
    document.querySelectorAll('.accent-dot').forEach(dot => {
      dot.classList.toggle('active', dot.dataset.accentBtn === (prefs.accent || 'amber'));
    });

    // Document preview theme
    const resolvedDocTheme = normalizeDocTheme(prefs.docTheme);
    this.el.preview.setAttribute('data-doc-theme', resolvedDocTheme);
    if (this.el.docThemeSelect) this.el.docThemeSelect.value = resolvedDocTheme;

    // Typography & spacing vars
    document.documentElement.style.setProperty('--editor-font-size', `${prefs.editorFontSize}px`);
    document.documentElement.style.setProperty('--preview-font-size', `${prefs.previewFontSize}px`);
    document.documentElement.style.setProperty('--editor-max-width', `${prefs.maxWidth}px`);
    document.documentElement.style.setProperty('--preview-max-width', `${prefs.maxWidth}px`);
    document.documentElement.style.setProperty('--editor-line-height', String(prefs.lineHeight));

    this.el.editor.classList.toggle('prose-font', prefs.editorFont === 'prose');
    this.el.editor.classList.toggle('serif-font', prefs.editorFont === 'serif');
    this.el.editor.spellcheck = Boolean(prefs.spellcheck);

    // Format bar & Scroll Sync
    this.el.formatBar.classList.toggle('collapsed', !prefs.formatBarOpen);
    document.getElementById('btn-toggle-fmtbar').classList.toggle('active', Boolean(prefs.formatBarOpen));
    document.getElementById('btn-scroll-sync').classList.toggle('active', Boolean(prefs.scrollSync));

    // View mode
    const prevView = this.el.mainArea.getAttribute('data-view');
    this.el.mainArea.setAttribute('data-view', prefs.viewMode);
    if (prevView && prevView !== prefs.viewMode && prefs.viewMode === 'edit') {
      this.previewZoom?.reset();
    }
    document.querySelectorAll('.mode-switch button').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === prefs.viewMode);
    });

    // Split ratio
    if (prefs.viewMode === 'split' && window.innerWidth > 768) {
      this.el.editorContainer.style.width = `${prefs.splitRatio}%`;
      this.el.preview.style.width = `${100 - prefs.splitRatio}%`;
    }

    // Sidebar / Inspector visibility — strictly decouple desktop (.closed) from mobile (.open)
    if (window.innerWidth > 768) {
      this.el.sidebar.classList.toggle('closed', !prefs.sidebarOpen);
      this.el.sidebar.classList.remove('open');
      this.el.overlay.classList.remove('active');
    } else {
      this.el.sidebar.classList.remove('closed');
    }
    if (window.innerWidth > 900) {
      this.el.inspector.classList.toggle('closed', !prefs.inspectorOpen);
      this.el.inspector.classList.remove('open');
    } else {
      this.el.inspector.classList.remove('closed');
    }
    document.getElementById('btn-inspector').classList.toggle('active', Boolean(prefs.inspectorOpen) || this.el.inspector.classList.contains('open'));

    this.el.sortSelect.value = prefs.sortBy;
  }

  async refreshCache() {
    AppState.notes = await getAllNotes();
    AppState.folders = await getFolders();
  }

  getActiveNote() {
    return AppState.notes.find(n => n.id === AppState.activeNoteId) || null;
  }

  /* ---------- Note Switching, Creation & Persistence ---------- */
  async switchNote(id) {
    const note = await getNoteById(id);
    if (!note) return;

    this.previewZoom?.reset();

    AppState.activeNoteId = note.id;
    localStorage.setItem('notes-pro-active-note', String(note.id));

    AppState.imageCache.clear();
    const images = await getImagesForNote(note.id);
    images.forEach(img => AppState.imageCache.set(img.id, img.data));

    this.el.titleInput.value = note.title || 'Untitled Note';
    this.editorCtrl.resetHistory(note.content || '');
    this.renderPreview(note.content || '');
    this.updateStatusStats(note.content || '');
    this.renderSidebar();
    if (AppState.prefs.inspectorOpen) this.renderInspector();

    // Update mobile drawer state
    if (window.innerWidth <= 768 && this.el.sidebar.classList.contains('open')) {
      this.toggleSidebar(false);
    }

    setSaveStatus('saved');
    clearTimeout(this.snapshotTimer);
    this.snapshotTimer = setTimeout(() => {
      const curr = this.getActiveNote();
      if (curr) saveSnapshot(curr.id, curr.title, curr.content, 'Auto snapshot');
    }, 30000);
  }

  async createNote(opts = {}) {
    const folder = opts.folder || (AppState.activeFolder !== 'all' ? AppState.activeFolder : 'General');
    const created = await createNoteRecord({
      title: opts.title || 'Untitled Note',
      content: opts.content ?? '# Untitled Note\n\n',
      folder,
      titleLocked: Boolean(opts.titleLocked)
    });
    if (AppState.activeCollection === 'trash') AppState.activeCollection = 'all';
    await this.refreshCache();
    await this.switchNote(created.id);
    if (AppState.prefs.viewMode === 'preview') updatePrefs({ viewMode: 'split' });
    setTimeout(() => {
      this.el.editor.focus();
      const len = this.el.editor.value.length;
      this.el.editor.setSelectionRange(len, len);
    }, 40);
    return created;
  }

  async openOrCreateByTitle(title) {
    const clean = String(title || '').trim();
    if (!clean) return;
    const match = AppState.notes.find(
      n => !n.trashed && (n.title || '').trim().toLowerCase() === clean.toLowerCase()
    );
    if (match) {
      await this.switchNote(match.id);
    } else {
      await this.createNote({
        title: clean,
        content: `# ${clean}\n\n`,
        titleLocked: true
      });
      showToast(`Created "${clean}"`);
    }
  }

  handleEditorChange(content, { immediate = false } = {}) {
    setSaveStatus('saving');
    this.renderPreview(content);
    this.updateStatusStats(content);
    this.debouncedInspector();

    const active = this.getActiveNote();
    if (active) {
      active.content = content;
      if (!active.titleLocked) {
        const derived = deriveTitleFromContent(content);
        if (derived !== active.title) {
          active.title = derived;
          this.el.titleInput.value = derived;
        }
      }
    }

    if (immediate) {
      this.debouncedSave.cancel();
      this.persistActiveNote();
    } else {
      this.debouncedSave();
    }
  }

  async persistActiveNote() {
    const active = this.getActiveNote();
    if (!active) return;
    try {
      const updated = await updateNoteRecord(active.id, {
        title: active.title,
        content: active.content,
        updatedAt: Date.now()
      });
      const idx = AppState.notes.findIndex(n => n.id === active.id);
      if (idx !== -1 && updated) AppState.notes[idx] = updated;
      setSaveStatus('saved');
      this.renderSidebar();
    } catch {
      setSaveStatus('error');
    }
  }

  renderPreview(content) {
    this.el.previewInner.innerHTML = renderMarkdown(content);
    if (window.lucide) lucide.createIcons({ nodes: [this.el.previewInner] });
    this.previewZoom?.syncHeight();
    this.debouncedMermaid();
  }

  updateStatusStats(content) {
    const s = getDocStats(content);
    this.el.statWords.textContent = `${s.words.toLocaleString()} ${s.words === 1 ? 'word' : 'words'}`;
    this.el.statRead.textContent = `${s.readMin} min read`;
    if (s.tasks.total > 0) {
      this.el.statTasks.style.display = 'inline-flex';
      this.el.statTasks.innerHTML = `<i data-lucide="check-square"></i> ${s.tasks.done}/${s.tasks.total}`;
      if (window.lucide) lucide.createIcons({ nodes: [this.el.statTasks] });
    } else {
      this.el.statTasks.style.display = 'none';
    }
  }

  /* ---------- Sidebar Rendering ---------- */
  getFilteredNotes() {
    const q = AppState.searchQuery.trim().toLowerCase();
    let list = AppState.notes.slice();

    if (AppState.activeCollection === 'trash') {
      list = list.filter(n => Boolean(n.trashed));
    } else {
      list = list.filter(n => !n.trashed);
      if (AppState.activeCollection === 'pinned') list = list.filter(n => Boolean(n.pinned));
      if (AppState.activeCollection === 'tasks') list = list.filter(n => getTaskProgress(n.content).total > 0);
      if (AppState.activeFolder !== 'all') list = list.filter(n => (n.folder || 'General') === AppState.activeFolder);
      if (AppState.activeTag) list = list.filter(n => (n.tags || []).includes(AppState.activeTag));
    }

    if (q) {
      list = list.filter(n =>
        (n.title || '').toLowerCase().includes(q) ||
        (n.content || '').toLowerCase().includes(q) ||
        (n.folder || '').toLowerCase().includes(q) ||
        (n.tags || []).some(t => t.includes(q))
      );
    }

    const sort = AppState.prefs.sortBy;
    list.sort((a, b) => {
      if (sort === 'titleAsc') return (a.title || '').localeCompare(b.title || '');
      if (sort === 'updatedAsc') return (a.updatedAt || 0) - (b.updatedAt || 0);
      if (sort === 'createdDesc') return (b.createdAt || 0) - (a.createdAt || 0);
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return list;
  }

  renderSidebar() {
    // Update collection tabs
    document.querySelectorAll('.collection-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.collection === AppState.activeCollection);
    });
    this.el.trashBanner.style.display = AppState.activeCollection === 'trash' ? 'flex' : 'none';

    // Update folder dropdown
    const prevFolder = AppState.activeFolder;
    this.el.folderFilter.innerHTML =
      `<option value="all">All Folders</option>` +
      AppState.folders.map(f => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join('') +
      `<option value="__new__">+ New Folder...</option>`;
    this.el.folderFilter.value = AppState.folders.includes(prevFolder) || prevFolder === 'all' ? prevFolder : 'all';

    // Update tag ribbon from active non-trashed notes
    const tagCounts = new Map();
    AppState.notes.filter(n => !n.trashed).forEach(n => {
      (n.tags || []).forEach(t => tagCounts.set(t, (tagCounts.get(t) || 0) + 1));
    });
    const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 14);
    this.el.tagRibbon.innerHTML = sortedTags.map(([tag]) =>
      `<button type="button" class="tag-filter-btn ${AppState.activeTag === tag ? 'active' : ''}" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`
    ).join('');

    // Render grouped notes
    const filtered = this.getFilteredNotes();
    this.el.sidebarCount.textContent = String(filtered.length);

    if (filtered.length === 0) {
      const msg = AppState.activeCollection === 'trash'
        ? 'Trash is empty'
        : AppState.searchQuery
          ? 'No matching notes'
          : 'No notes in this view';
      this.el.listContainer.innerHTML = `
        <div class="empty-list-state">
          <i data-lucide="inbox"></i>
          <span>${msg}</span>
        </div>`;
      if (window.lucide) lucide.createIcons({ nodes: [this.el.listContainer] });
      return;
    }

    const inTrash = AppState.activeCollection === 'trash';
    const pinned = inTrash ? [] : filtered.filter(n => Boolean(n.pinned));
    const regular = inTrash ? filtered : filtered.filter(n => !n.pinned);

    let html = '';
    if (pinned.length) {
      html += `<div class="note-group-label"><i data-lucide="pin"></i>Pinned</div>`;
      html += `<ul id="note-list-pinned" class="note-group-list">${pinned.map(n => this.renderNoteCard(n, false)).join('')}</ul>`;
    }
    if (regular.length) {
      if (pinned.length) html += `<div class="note-group-label">Notes</div>`;
      html += `<ul id="note-list">${regular.map(n => this.renderNoteCard(n, inTrash)).join('')}</ul>`;
    }

    this.el.listContainer.innerHTML = html;
    if (window.lucide) lucide.createIcons({ nodes: [this.el.listContainer] });
  }

  renderNoteCard(note, inTrash) {
    const isActive = note.id === AppState.activeNoteId;
    const tasks = getTaskProgress(note.content);
    const snippet = getSnippet(note.content);
    const folder = note.folder || 'General';
    const time = formatRelativeTime(note.updatedAt);

    const actions = inTrash
      ? `
        <button type="button" class="note-action-btn" data-card-action="restore" data-id="${note.id}" title="Restore">
          <i data-lucide="rotate-ccw"></i>
        </button>
        <button type="button" class="note-action-btn danger" data-card-action="purge" data-id="${note.id}" title="Delete permanently">
          <i data-lucide="trash-2"></i>
        </button>`
      : `
        <button type="button" class="note-action-btn ${note.pinned ? 'pinned' : ''}" data-card-action="pin" data-id="${note.id}" title="${note.pinned ? 'Unpin' : 'Pin'}">
          <i data-lucide="pin"></i>
        </button>
        <button type="button" class="note-action-btn danger" data-card-action="trash" data-id="${note.id}" title="Move to Trash">
          <i data-lucide="trash-2"></i>
        </button>`;

    return `
      <li class="note-card ${isActive ? 'active' : ''}" data-note-id="${note.id}">
        <div class="note-card-row">
          ${note.pinned && !inTrash ? '<i data-lucide="pin" class="note-pin-mark"></i>' : ''}
          <span class="note-card-title">${escapeHtml(note.title || 'Untitled Note')}</span>
        </div>
        <div class="note-card-snippet">${escapeHtml(snippet)}</div>
        <div class="note-card-meta">
          <span>${escapeHtml(time)}</span>
          <span class="note-card-folder"><i data-lucide="folder"></i>${escapeHtml(folder)}</span>
          ${tasks.total > 0 ? `<span class="note-card-tasks"><i data-lucide="check-square"></i>${tasks.done}/${tasks.total}</span>` : ''}
        </div>
        <div class="note-card-actions">${actions}</div>
      </li>`;
  }

  /* ---------- Inspector Drawer ---------- */
  async renderInspector() {
    const note = this.getActiveNote();
    if (!note) {
      this.el.inspectorBody.innerHTML = '';
      return;
    }

    const stats = getDocStats(note.content);
    const headings = extractHeadings(note.content);
    const outgoing = extractWikiLinks(note.content);
    const noteTitleLower = (note.title || '').trim().toLowerCase();
    const backlinks = AppState.notes.filter(n =>
      !n.trashed && n.id !== note.id &&
      extractWikiLinks(n.content).some(l => l.toLowerCase() === noteTitleLower)
    );
    const snapshots = await getSnapshotsForNote(note.id);
    const taskPct = stats.tasks.total ? Math.round((stats.tasks.done / stats.tasks.total) * 100) : 0;

    const p = AppState.prefs;
    this.el.inspectorBody.innerHTML = `
      <div class="inspector-section">
        <div class="inspector-section-title"><span>Overview</span></div>
        <div class="stats-grid">
          <div class="stat-tile"><span class="stat-num">${stats.words.toLocaleString()}</span><span class="stat-lbl">Words</span></div>
          <div class="stat-tile"><span class="stat-num">${stats.chars.toLocaleString()}</span><span class="stat-lbl">Characters</span></div>
          <div class="stat-tile"><span class="stat-num">${stats.paragraphs}</span><span class="stat-lbl">Paragraphs</span></div>
          <div class="stat-tile"><span class="stat-num">${stats.readMin}m</span><span class="stat-lbl">Read time</span></div>
        </div>
        ${stats.tasks.total > 0 ? `
          <div class="inspector-group" style="padding: 9px 11px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px;">
              <span style="color:var(--ios-text-secondary);">Tasks completed</span>
              <strong class="tabular-nums">${stats.tasks.done}/${stats.tasks.total} (${taskPct}%)</strong>
            </div>
            <div class="task-progress-bar"><div class="task-progress-fill" style="width:${taskPct}%"></div></div>
          </div>
        ` : ''}
      </div>

      <div class="inspector-section">
        <div class="inspector-section-title"><span>Organization</span></div>
        <div class="inspector-group">
          <div class="inspector-row">
            <span class="inspector-row-label">Folder</span>
            <select id="insp-folder" class="ios-select-inline">
              ${AppState.folders.map(f => `<option value="${escapeHtml(f)}" ${f === (note.folder || 'General') ? 'selected' : ''}>${escapeHtml(f)}</option>`).join('')}
            </select>
          </div>
          <div class="inspector-row">
            <span class="inspector-row-label">Pinned</span>
            <label class="ios-switch">
              <input type="checkbox" id="insp-pin" ${note.pinned ? 'checked' : ''}>
              <span class="ios-switch-slider"></span>
            </label>
          </div>
        </div>
      </div>

      <div class="inspector-section">
        <div class="inspector-section-title"><span>Outline</span><span class="tabular-nums">${headings.length}</span></div>
        <div class="inspector-group">
          ${headings.length
            ? `<div class="outline-list" style="padding:4px;">${headings.map(h => `<button type="button" class="outline-item level-${Math.min(3, h.level)}" data-jump-heading="${escapeHtml(h.id)}">${escapeHtml(h.text)}</button>`).join('')}</div>`
            : `<div style="padding:10px 12px;font-size:12.5px;color:var(--ios-text-tertiary);">Add # headings to generate an outline.</div>`}
        </div>
      </div>

      <div class="inspector-section">
        <div class="inspector-section-title"><span>Connections</span><span class="tabular-nums">${backlinks.length + outgoing.length}</span></div>
        <div class="inspector-group">
          ${backlinks.map(b => `
            <button type="button" class="link-item" data-open-note="${b.id}">
              <span><i data-lucide="corner-down-left" style="width:13px;height:13px;margin-right:6px;color:var(--ios-tint);vertical-align:-2px;"></i>${escapeHtml(b.title)}</span>
              <span style="font-size:11px;color:var(--ios-text-tertiary);">Backlink</span>
            </button>`).join('')}
          ${outgoing.map(target => `
            <button type="button" class="link-item" data-wiki-open="${escapeHtml(target)}">
              <span><i data-lucide="arrow-up-right" style="width:13px;height:13px;margin-right:6px;color:var(--ios-text-tertiary);vertical-align:-2px;"></i>${escapeHtml(target)}</span>
              <span style="font-size:11px;color:var(--ios-text-tertiary);">Link</span>
            </button>`).join('')}
          ${!backlinks.length && !outgoing.length
            ? `<div style="padding:10px 12px;font-size:12.5px;color:var(--ios-text-tertiary);">Use [[Note Title]] to connect notes.</div>` : ''}
        </div>
      </div>

      <div class="inspector-section">
        <div class="inspector-section-title">
          <span>Version History</span>
          <button type="button" id="insp-save-snap" class="status-btn" style="color:var(--ios-tint);font-weight:600;">+ Save</button>
        </div>
        <div class="inspector-group">
          ${snapshots.length
            ? snapshots.slice(0, 6).map(s => `
              <div class="snapshot-item">
                <div class="snapshot-meta">
                  <span class="snapshot-time">${formatDateTime(s.createdAt)}</span>
                  <span class="snapshot-sub">${escapeHtml(s.reason || 'Snapshot')} · ${getDocStats(s.content).words}w</span>
                </div>
                <button type="button" class="snapshot-restore" data-restore-snap="${s.id}">Restore</button>
              </div>`).join('')
            : `<div style="padding:10px 12px;font-size:12.5px;color:var(--ios-text-tertiary);">No snapshots saved yet.</div>`}
        </div>
      </div>

      <div class="inspector-section">
        <div class="inspector-section-title"><span>Display</span></div>
        <div class="inspector-group">
          <div class="inspector-row">
            <span class="inspector-row-label">Editor font</span>
            <select id="insp-ed-font" class="ios-select-inline">
              <option value="mono" ${p.editorFont === 'mono' ? 'selected' : ''}>Mono</option>
              <option value="prose" ${p.editorFont === 'prose' ? 'selected' : ''}>Sans</option>
              <option value="serif" ${p.editorFont === 'serif' ? 'selected' : ''}>Serif</option>
            </select>
          </div>
          <div class="inspector-row">
            <span class="inspector-row-label">Editor size (${p.editorFontSize}px)</span>
            <input type="range" class="ios-range" id="insp-ed-size" min="12" max="21" step="0.5" value="${p.editorFontSize}">
          </div>
          <div class="inspector-row">
            <span class="inspector-row-label">Preview size (${p.previewFontSize}px)</span>
            <input type="range" class="ios-range" id="insp-pr-size" min="13" max="22" step="0.5" value="${p.previewFontSize}">
          </div>
          <div class="inspector-row">
            <span class="inspector-row-label">Width (${p.maxWidth}px)</span>
            <input type="range" class="ios-range" id="insp-width" min="580" max="1080" step="20" value="${p.maxWidth}">
          </div>
          <div class="inspector-row">
            <span class="inspector-row-label">Typewriter scroll</span>
            <label class="ios-switch"><input type="checkbox" id="insp-typewriter" ${p.typewriterMode ? 'checked' : ''}><span class="ios-switch-slider"></span></label>
          </div>
          <div class="inspector-row">
            <span class="inspector-row-label">Spellcheck</span>
            <label class="ios-switch"><input type="checkbox" id="insp-spell" ${p.spellcheck ? 'checked' : ''}><span class="ios-switch-slider"></span></label>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons({ nodes: [this.el.inspectorBody] });

    // Bind inspector controls
    document.getElementById('insp-folder')?.addEventListener('change', async e => {
      await updateNoteRecord(note.id, { folder: e.target.value, updatedAt: Date.now() });
      await this.refreshCache();
      this.renderSidebar();
      showToast(`Moved to ${e.target.value}`);
    });
    document.getElementById('insp-pin')?.addEventListener('change', e => this.togglePin(note.id, e.target.checked));
    document.getElementById('insp-save-snap')?.addEventListener('click', async () => {
      await saveSnapshot(note.id, note.title, note.content, 'Manual snapshot');
      showToast('Snapshot saved');
      this.renderInspector();
    });
    document.getElementById('insp-ed-font')?.addEventListener('change', e => updatePrefs({ editorFont: e.target.value }));
    document.getElementById('insp-ed-size')?.addEventListener('input', e => updatePrefs({ editorFontSize: parseFloat(e.target.value) }));
    document.getElementById('insp-pr-size')?.addEventListener('input', e => updatePrefs({ previewFontSize: parseFloat(e.target.value) }));
    document.getElementById('insp-width')?.addEventListener('input', e => updatePrefs({ maxWidth: parseInt(e.target.value, 10) }));
    document.getElementById('insp-typewriter')?.addEventListener('change', e => updatePrefs({ typewriterMode: e.target.checked }));
    document.getElementById('insp-spell')?.addEventListener('change', e => updatePrefs({ spellcheck: e.target.checked }));

    this.el.inspectorBody.querySelectorAll('[data-jump-heading]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (AppState.prefs.viewMode === 'edit') updatePrefs({ viewMode: 'split' });
        const target = this.el.previewInner.querySelector(`#${CSS.escape(btn.dataset.jumpHeading)}`);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    this.el.inspectorBody.querySelectorAll('[data-open-note]').forEach(btn => {
      btn.addEventListener('click', () => this.switchNote(parseInt(btn.dataset.openNote, 10)));
    });
    this.el.inspectorBody.querySelectorAll('[data-wiki-open]').forEach(btn => {
      btn.addEventListener('click', () => this.openOrCreateByTitle(btn.dataset.wikiOpen));
    });
    this.el.inspectorBody.querySelectorAll('[data-restore-snap]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const snap = await db.snapshots.get(parseInt(btn.dataset.restoreSnap, 10));
        if (!snap) return;
        const ok = await showConfirm({
          title: 'Restore Version?',
          message: `Replace current text with snapshot from ${formatDateTime(snap.createdAt)}?`,
          confirmLabel: 'Restore',
          danger: false
        });
        if (ok) {
          await saveSnapshot(note.id, note.title, note.content, 'Before restore');
          this.editorCtrl.execute(() => { this.el.editor.value = snap.content; });
          showToast('Snapshot restored');
          this.renderInspector();
        }
      });
    });
  }

  /* ---------- Actions ---------- */
  async togglePin(id, forceVal) {
    const note = await getNoteById(id);
    if (!note) return;
    const next = forceVal !== undefined ? (forceVal ? 1 : 0) : (note.pinned ? 0 : 1);
    await updateNoteRecord(id, { pinned: next });
    await this.refreshCache();
    this.renderSidebar();
    showToast(next ? 'Note pinned' : 'Note unpinned');
  }

  async duplicateNote(id) {
    const note = await getNoteById(id);
    if (!note) return;
    const copy = await createNoteRecord({
      title: `${note.title || 'Untitled Note'} (Copy)`,
      content: note.content,
      folder: note.folder,
      titleLocked: true
    });
    await this.refreshCache();
    await this.switchNote(copy.id);
    showToast('Note duplicated');
  }

  async moveToTrash(id) {
    const note = await getNoteById(id);
    if (!note) return;
    await updateNoteRecord(id, { trashed: 1, pinned: 0 });
    await this.refreshCache();
    if (AppState.activeNoteId === id) {
      const next = AppState.notes.find(n => !n.trashed);
      if (next) await this.switchNote(next.id);
      else await this.createNote();
    } else {
      this.renderSidebar();
    }
    showToast('Moved to Trash', {
      actionLabel: 'Undo',
      duration: 4500,
      onAction: () => this.restoreFromTrash(id)
    });
  }

  async restoreFromTrash(id) {
    await updateNoteRecord(id, { trashed: 0 });
    await this.refreshCache();
    await this.switchNote(id);
    showToast('Note restored');
  }

  async purgeNote(id) {
    const ok = await showConfirm({
      title: 'Delete Permanently?',
      message: 'This note and its embedded images will be permanently erased.',
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return;
    await permanentlyDeleteNote(id);
    await this.refreshCache();
    if (AppState.activeNoteId === id) {
      const next = AppState.notes[0];
      if (next) await this.switchNote(next.id);
      else await this.createNote();
    } else {
      this.renderSidebar();
    }
    showToast('Deleted permanently');
  }

  async importMarkdownFile(file) {
    const text = await file.text();
    const title = file.name.replace(/\.(md|markdown|txt)$/i, '').trim() || deriveTitleFromContent(text);
    await this.createNote({ title, content: text, titleLocked: true });
    showToast(`Imported "${title}"`);
  }

  toggleSidebar(force) {
    if (window.innerWidth <= 768) {
      const open = force !== undefined ? force : !this.el.sidebar.classList.contains('open');
      this.el.sidebar.classList.remove('closed');
      if (open) this.el.inspector.classList.remove('open');
      this.el.sidebar.classList.toggle('open', open);
      this.el.overlay.classList.toggle('active', open || this.el.inspector.classList.contains('open'));
    } else {
      updatePrefs({ sidebarOpen: force !== undefined ? force : !AppState.prefs.sidebarOpen });
    }
  }

  toggleInspector(force) {
    if (window.innerWidth <= 900) {
      const open = force !== undefined ? force : !this.el.inspector.classList.contains('open');
      this.el.inspector.classList.remove('closed');
      if (open && window.innerWidth <= 768) this.el.sidebar.classList.remove('open');
      this.el.inspector.classList.toggle('open', open);
      this.el.overlay.classList.toggle('active', open || this.el.sidebar.classList.contains('open'));
      document.getElementById('btn-inspector').classList.toggle('active', open);
      if (open) this.renderInspector();
    } else {
      const next = force !== undefined ? force : !AppState.prefs.inspectorOpen;
      updatePrefs({ inspectorOpen: next });
      if (next) this.renderInspector();
    }
  }

  toggleFocusMode() {
    AppState.focusMode = !AppState.focusMode;
    document.body.classList.toggle('focus-mode', AppState.focusMode);
    if (AppState.focusMode && AppState.prefs.viewMode === 'split') {
      showToast('Focus mode enabled · ⌘⇧F to exit');
    }
  }

  /* ---------- Command Palette (⌘K) ---------- */
  openCommandPalette() {
    const modal = document.getElementById('command-modal');
    const input = document.getElementById('cmd-input');
    input.value = '';
    modal.classList.add('active');
    this.renderCommandResults('');
    setTimeout(() => input.focus(), 20);
  }

  renderCommandResults(query) {
    const q = query.trim().toLowerCase();
    const active = this.getActiveNote();
    const items = [];

    // 1. Matching Notes
    const matchingNotes = AppState.notes
      .filter(n => !n.trashed)
      .filter(n => !q || (n.title || '').toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q) || (n.tags || []).some(t => t.includes(q)))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, q ? 8 : 5);

    matchingNotes.forEach(n => {
      items.push({
        group: 'Notes',
        icon: n.pinned ? 'pin' : 'file-text',
        title: n.title || 'Untitled Note',
        sub: `${n.folder || 'General'} · ${formatRelativeTime(n.updatedAt)}`,
        run: () => this.switchNote(n.id)
      });
    });

    // 2. Headings in active note
    if (active && q) {
      extractHeadings(active.content)
        .filter(h => h.text.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach(h => {
          items.push({
            group: 'Headings in Current Note',
            icon: 'hash',
            title: h.text,
            sub: `Jump to H${h.level}`,
            run: () => {
              if (AppState.prefs.viewMode === 'edit') updatePrefs({ viewMode: 'split' });
              this.el.previewInner.querySelector(`#${CSS.escape(h.id)}`)?.scrollIntoView({ behavior: 'smooth' });
            }
          });
        });
    }

    // Determine current effective dark/light theme for smart toggle label
    const isCurrentlyDark =
      document.documentElement.getAttribute('data-theme') === 'dark' ||
      (!document.documentElement.hasAttribute('data-theme') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);

    // 3. Actions
    const actions = [
      { title: 'New Note', sub: 'Create a blank note', icon: 'square-pen', kbd: '⌘N', run: () => this.createNote() },
      { title: 'New from Template', sub: 'Meeting, Journal, Spec, Research', icon: 'layout-template', run: () => this.openModal('template-modal') },
      { title: 'Open Knowledge Graph', sub: 'Visualize notes & links', icon: 'network', kbd: '⌘G', run: () => this.openGraphModal() },
      { title: 'Toggle Focus Mode', sub: 'Distraction-free writing', icon: 'maximize-2', kbd: '⌘⇧F', run: () => this.toggleFocusMode() },
      { title: 'Toggle Inspector', sub: 'Outline, stats & history', icon: 'panel-right', run: () => this.toggleInspector() },
      { title: 'Save Version Snapshot', sub: 'Checkpoint current note', icon: 'history', run: async () => { if (active) { await saveSnapshot(active.id, active.title, active.content, 'Manual snapshot'); showToast('Snapshot saved'); } } },
      isCurrentlyDark
        ? { title: 'Switch to Light Mode', sub: 'Appearance', icon: 'sun', run: () => updatePrefs({ theme: 'light' }) }
        : { title: 'Switch to Dark Mode', sub: 'Appearance', icon: 'moon', run: () => updatePrefs({ theme: 'dark' }) },
      { title: 'Use System Appearance', sub: 'Follow OS theme', icon: 'monitor-smartphone', run: () => updatePrefs({ theme: 'auto' }) },
      { title: 'View: Edit Only', sub: 'Layout', icon: 'pencil', kbd: '⌘1', run: () => updatePrefs({ viewMode: 'edit' }) },
      { title: 'View: Split', sub: 'Layout', icon: 'columns-2', kbd: '⌘2', run: () => updatePrefs({ viewMode: 'split' }) },
      { title: 'View: Preview Only', sub: 'Layout', icon: 'eye', kbd: '⌘3', run: () => updatePrefs({ viewMode: 'preview' }) },
      { title: 'Export Markdown (.md)', sub: 'Download current note', icon: 'file-down', run: () => exportMarkdown(active) },
      { title: 'Export Standalone HTML', sub: 'Styled web page', icon: 'file-code', run: () => exportHtml(active) },
      { title: 'Print / Save PDF', sub: 'Open print dialog', icon: 'printer', run: () => window.print() },
      { title: 'Export Full Vault (.json)', sub: 'Backup all notes & images', icon: 'archive', run: () => exportVaultJson() },
      ...DOC_THEMES.map(theme => ({
        title: `Theme: ${theme.label}`,
        sub: `Preview style · ${theme.group}`,
        icon: theme.icon,
        run: () => updatePrefs({ docTheme: theme.id })
      }))
    ];

    actions
      .filter(a => !q || a.title.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q))
      .slice(0, q ? 16 : 8)
      .forEach(a => items.push({ group: 'Commands', ...a }));

    if (q && !matchingNotes.some(n => (n.title || '').toLowerCase() === q)) {
      items.push({
        group: 'Create',
        icon: 'plus-circle',
        title: `Create note "${query.trim()}"`,
        sub: 'New note with this title',
        run: () => this.openOrCreateByTitle(query.trim())
      });
    }

    this.cmdItems = items;
    this.cmdSelectedIdx = 0;
    const container = document.getElementById('cmd-results');

    let lastGroup = '';
    container.innerHTML = items.map((item, i) => {
      const hdr = item.group !== lastGroup ? `<div class="cmd-group-title">${escapeHtml(item.group)}</div>` : '';
      lastGroup = item.group;
      return `${hdr}
        <button type="button" class="cmd-item ${i === 0 ? 'selected' : ''}" data-cmd-idx="${i}">
          <i data-lucide="${item.icon}"></i>
          <div class="cmd-item-body">
            <span class="cmd-item-title">${escapeHtml(item.title)}</span>
            <span class="cmd-item-sub">${escapeHtml(item.sub || '')}</span>
          </div>
          ${item.kbd ? `<span class="cmd-item-shortcut">${item.kbd}</span>` : ''}
        </button>`;
    }).join('');
    if (window.lucide) lucide.createIcons({ nodes: [container] });
  }

  /* ---------- Popovers & Modals ---------- */
  openPopover(popoverEl, anchorEl) {
    this.closeAllPopovers();
    if (window.innerWidth <= 768) {
      document.getElementById('popover-backdrop')?.classList.add('active');
    } else {
      const rect = anchorEl.getBoundingClientRect();
      popoverEl.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 360)}px`;
      const left = Math.min(rect.left, window.innerWidth - 240);
      popoverEl.style.left = `${Math.max(10, left)}px`;
    }
    popoverEl.classList.add('active');
  }

  closeAllPopovers() {
    document.querySelectorAll('.popover-menu.active').forEach(p => p.classList.remove('active'));
    document.getElementById('popover-backdrop')?.classList.remove('active');
  }

  openModal(id) {
    document.getElementById(id)?.classList.add('active');
  }

  closeModal(id) {
    document.getElementById(id)?.classList.remove('active');
    if (id === 'graph-modal') this.graph.stop();
  }

  openGraphModal() {
    this.openModal('graph-modal');
    setTimeout(() => this.graph.start(), 30);
  }

  buildTablePickerGrid() {
    const grid = document.getElementById('table-picker-grid');
    const label = document.getElementById('table-picker-label');
    let html = '';
    for (let r = 1; r <= 8; r++) {
      for (let c = 1; c <= 8; c++) {
        html += `<div class="table-cell-pick" data-r="${r}" data-c="${c}"></div>`;
      }
    }
    grid.innerHTML = html;

    const highlight = (maxR, maxC) => {
      grid.querySelectorAll('.table-cell-pick').forEach(cell => {
        const cr = parseInt(cell.dataset.r, 10);
        const cc = parseInt(cell.dataset.c, 10);
        cell.classList.toggle('active', cr <= maxR && cc <= maxC);
      });
      label.textContent = `${maxR} × ${maxC} Table`;
    };
    highlight(3, 3);

    grid.addEventListener('mouseover', e => {
      const cell = e.target.closest('.table-cell-pick');
      if (cell) highlight(parseInt(cell.dataset.r, 10), parseInt(cell.dataset.c, 10));
    });
    grid.addEventListener('click', e => {
      const cell = e.target.closest('.table-cell-pick');
      if (!cell) return;
      this.editorCtrl.insertTable(parseInt(cell.dataset.r, 10), parseInt(cell.dataset.c, 10));
      this.closeAllPopovers();
    });
  }

  buildTemplateGrid() {
    const grid = document.getElementById('template-grid');
    grid.innerHTML = NOTE_TEMPLATES.map(t => `
      <button type="button" class="template-card" data-tpl-id="${t.id}">
        <span class="template-icon"><i data-lucide="${t.icon}"></i></span>
        <h4>${escapeHtml(t.name)}</h4>
        <p>${escapeHtml(t.description)}</p>
      </button>
    `).join('');
    grid.addEventListener('click', async e => {
      const card = e.target.closest('[data-tpl-id]');
      if (!card) return;
      const tpl = NOTE_TEMPLATES.find(t => t.id === card.dataset.tplId);
      if (!tpl) return;
      this.closeModal('template-modal');
      if (tpl.folder && tpl.folder !== 'General') await addFolder(tpl.folder);
      await this.createNote({
        title: tpl.name === 'Blank Note' ? 'Untitled Note' : tpl.name,
        content: tpl.content(),
        folder: tpl.folder,
        titleLocked: false
      });
      showToast(`Created from "${tpl.name}"`);
    });
  }

  /* ---------- In-Note Find Bar ---------- */
  openFindBar() {
    if (AppState.prefs.viewMode === 'preview') updatePrefs({ viewMode: 'split' });
    document.getElementById('find-bar').classList.add('active');
    const input = document.getElementById('find-input');
    input.focus();
    input.select();
    this.runFind(input.value);
  }

  runFind(term) {
    this.findMatches = [];
    this.findIdx = -1;
    const countEl = document.getElementById('find-count');
    if (!term) { countEl.textContent = '0/0'; return; }
    const hay = this.el.editor.value.toLowerCase();
    const needle = term.toLowerCase();
    let idx = hay.indexOf(needle);
    while (idx !== -1 && this.findMatches.length < 500) {
      this.findMatches.push({ start: idx, end: idx + needle.length });
      idx = hay.indexOf(needle, idx + needle.length);
    }
    if (this.findMatches.length) {
      this.findIdx = 0;
      this.selectFindMatch();
    } else {
      countEl.textContent = '0/0';
    }
  }

  stepFind(dir) {
    if (!this.findMatches.length) return;
    this.findIdx = (this.findIdx + dir + this.findMatches.length) % this.findMatches.length;
    this.selectFindMatch();
  }

  selectFindMatch() {
    const m = this.findMatches[this.findIdx];
    if (!m) return;
    document.getElementById('find-count').textContent = `${this.findIdx + 1}/${this.findMatches.length}`;
    this.el.editor.focus();
    this.el.editor.setSelectionRange(m.start, m.end);
    // Approximate scroll into view
    const lines = this.el.editor.value.slice(0, m.start).split('\n').length;
    const lh = parseFloat(getComputedStyle(this.el.editor).lineHeight) || 24;
    this.el.editor.scrollTop = Math.max(0, lines * lh - this.el.editor.clientHeight / 2);
    document.getElementById('find-input').focus();
  }

  /* ---------- Event Wiring ---------- */
  bindEvents() {
    // Topbar
    document.getElementById('btn-sidebar').addEventListener('click', () => this.toggleSidebar());
    this.el.overlay.addEventListener('click', () => {
      if (this.el.sidebar.classList.contains('open')) this.toggleSidebar(false);
      if (this.el.inspector.classList.contains('open')) this.toggleInspector(false);
    });
    document.getElementById('popover-backdrop')?.addEventListener('click', () => this.closeAllPopovers());
    document.getElementById('btn-mobile-new')?.addEventListener('click', () => this.createNote());
    this.el.statWords.addEventListener('click', () => {
      if (window.innerWidth <= 768) this.toggleInspector(true);
    });
    document.getElementById('btn-inspector').addEventListener('click', () => this.toggleInspector());
    document.getElementById('btn-inspector-close').addEventListener('click', () => this.toggleInspector(false));
    document.getElementById('btn-focus').addEventListener('click', () => this.toggleFocusMode());
    document.getElementById('btn-command').addEventListener('click', () => this.openCommandPalette());
    document.getElementById('btn-graph').addEventListener('click', () => this.openGraphModal());
    document.getElementById('btn-graph-tags').addEventListener('click', e => {
      this.graph.showTags = !this.graph.showTags;
      e.currentTarget.classList.toggle('active', this.graph.showTags);
      this.graph.build();
    });

    // Title editing in topbar
    this.el.titleInput.addEventListener('blur', async () => {
      const note = this.getActiveNote();
      if (!note) return;
      const val = this.el.titleInput.value.trim() || 'Untitled Note';
      if (val !== note.title) {
        await updateNoteRecord(note.id, { title: val, titleLocked: true, updatedAt: Date.now() });
        await this.refreshCache();
        this.renderSidebar();
      }
    });
    this.el.titleInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); this.el.titleInput.blur(); this.el.editor.focus(); }
    });

    // View mode switch
    document.querySelectorAll('.mode-switch button').forEach(btn => {
      btn.addEventListener('click', () => updatePrefs({ viewMode: btn.dataset.mode }));
    });

    // Sidebar controls
    document.getElementById('btn-new-note').addEventListener('click', () => this.createNote());
    document.getElementById('btn-templates').addEventListener('click', () => this.openModal('template-modal'));
    document.getElementById('btn-import-vault').addEventListener('click', () => document.getElementById('import-file-input').click());

    this.el.searchInput.addEventListener('input', e => {
      AppState.searchQuery = e.target.value;
      this.el.searchClear.classList.toggle('visible', Boolean(e.target.value));
      this.renderSidebar();
    });
    this.el.searchClear.addEventListener('click', () => {
      this.el.searchInput.value = '';
      AppState.searchQuery = '';
      this.el.searchClear.classList.remove('visible');
      this.renderSidebar();
    });

    document.querySelectorAll('.collection-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        AppState.activeCollection = tab.dataset.collection;
        AppState.activeTag = null;
        this.renderSidebar();
      });
    });

    this.el.folderFilter.addEventListener('change', async e => {
      if (e.target.value === '__new__') {
        const name = await showPrompt({ title: 'New Folder', label: 'Folder name', placeholder: 'e.g. Projects' });
        if (name) {
          await addFolder(name);
          await this.refreshCache();
          AppState.activeFolder = name;
          showToast(`Created folder "${name}"`);
        }
        this.renderSidebar();
        return;
      }
      AppState.activeFolder = e.target.value;
      this.renderSidebar();
    });

    this.el.sortSelect.addEventListener('change', e => updatePrefs({ sortBy: e.target.value }));

    this.el.tagRibbon.addEventListener('click', e => {
      const btn = e.target.closest('[data-tag]');
      if (!btn) return;
      const t = btn.dataset.tag;
      AppState.activeTag = AppState.activeTag === t ? null : t;
      this.renderSidebar();
    });

    document.getElementById('btn-empty-trash').addEventListener('click', async () => {
      const ok = await showConfirm({
        title: 'Empty Trash?',
        message: 'All notes in Trash and their embedded images will be permanently deleted.',
        confirmLabel: 'Empty Trash',
        danger: true
      });
      if (!ok) return;
      const count = await emptyTrashNotes();
      await this.refreshCache();
      const first = AppState.notes[0];
      if (first) await this.switchNote(first.id);
      else await this.createNote();
      showToast(`Deleted ${count} note${count === 1 ? '' : 's'}`);
    });

    // Note list event delegation
    this.el.listContainer.addEventListener('click', async e => {
      const actionBtn = e.target.closest('[data-card-action]');
      if (actionBtn) {
        e.stopPropagation();
        const id = parseInt(actionBtn.dataset.id, 10);
        const action = actionBtn.dataset.cardAction;
        if (action === 'pin') await this.togglePin(id);
        if (action === 'trash') await this.moveToTrash(id);
        if (action === 'restore') await this.restoreFromTrash(id);
        if (action === 'purge') await this.purgeNote(id);
        return;
      }
      const card = e.target.closest('[data-note-id]');
      if (card) await this.switchNote(parseInt(card.dataset.noteId, 10));
    });

    // Appearance & Accent Controls
    document.querySelectorAll('.ios-segment[data-theme-btn]').forEach(btn => {
      btn.addEventListener('click', () => updatePrefs({ theme: btn.dataset.themeBtn }));
    });
    document.querySelectorAll('.accent-dot').forEach(dot => {
      dot.addEventListener('click', () => updatePrefs({ accent: dot.dataset.accentBtn }));
    });

    // Status bar controls
    document.getElementById('btn-toggle-fmtbar').addEventListener('click', () => {
      if (window.innerWidth <= 768 && AppState.prefs.viewMode === 'preview') {
        updatePrefs({ viewMode: 'edit', formatBarOpen: true });
      } else {
        updatePrefs({ formatBarOpen: !AppState.prefs.formatBarOpen });
      }
    });
    document.getElementById('doc-theme-select').addEventListener('change', e => {
      updatePrefs({ docTheme: e.target.value });
    });
    document.getElementById('btn-scroll-sync').addEventListener('click', () => {
      updatePrefs({ scrollSync: !AppState.prefs.scrollSync });
    });

    // Format bar actions
    this.el.btnUndo.addEventListener('click', () => this.editorCtrl.undo());
    this.el.btnRedo.addEventListener('click', () => this.editorCtrl.redo());
    document.getElementById('btn-table-picker').addEventListener('click', e => {
      e.stopPropagation();
      this.openPopover(document.getElementById('table-picker-popover'), e.currentTarget);
    });

    this.el.formatBar.addEventListener('click', e => {
      const btn = e.target.closest('[data-fmt]');
      if (!btn) return;
      const fmt = btn.dataset.fmt;
      const map = {
        h1: () => this.editorCtrl.insertLinePrefix('# '),
        h2: () => this.editorCtrl.insertLinePrefix('## '),
        h3: () => this.editorCtrl.insertLinePrefix('### '),
        bold: () => this.editorCtrl.wrap('**', '**'),
        italic: () => this.editorCtrl.wrap('*', '*'),
        highlight: () => this.editorCtrl.wrap('==', '=='),
        strike: () => this.editorCtrl.wrap('~~', '~~'),
        inlineCode: () => this.editorCtrl.wrap('`', '`'),
        bullet: () => this.editorCtrl.insertLinePrefix('- '),
        number: () => this.editorCtrl.insertLinePrefix('1. '),
        task: () => this.editorCtrl.insertLinePrefix('- [ ] '),
        quote: () => this.editorCtrl.insertLinePrefix('> '),
        callout: () => this.editorCtrl.insertBlock('> [!NOTE]\n> '),
        link: () => this.editorCtrl.wrap('[', '](https://)'),
        wiki: () => { this.editorCtrl.insertText('[['); setTimeout(() => this.editorCtrl.checkAutocomplete(), 10); },
        image: () => document.getElementById('image-upload').click(),
        codeBlock: () => this.editorCtrl.insertBlock('```javascript\n\n```', 4),
        math: () => this.editorCtrl.insertBlock('$$\n\n$$', 3),
        mermaid: () => this.editorCtrl.insertBlock('```mermaid\nflowchart LR\n  A[Start] --> B[End]\n```'),
        hr: () => this.editorCtrl.insertBlock('---')
      };
      map[fmt]?.();
    });

    // File inputs
    document.getElementById('image-upload').addEventListener('change', async e => {
      await this.editorCtrl.handleImageFiles(Array.from(e.target.files || []));
      e.target.value = '';
    });
    document.getElementById('import-file-input').addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      for (const file of files) {
        if (/\.json$/i.test(file.name)) {
          try {
            const count = await importVaultJson(file);
            await this.refreshCache();
            this.renderSidebar();
            showToast(`Imported ${count} note${count === 1 ? '' : 's'} from backup`);
          } catch {
            showToast('Invalid JSON backup file');
          }
        } else {
          await this.importMarkdownFile(file);
        }
      }
      e.target.value = '';
    });

    // Share menu popover
    const shareMenu = document.getElementById('share-menu');
    document.getElementById('btn-share').addEventListener('click', e => {
      e.stopPropagation();
      const note = this.getActiveNote();
      document.getElementById('share-pin-label').textContent = note?.pinned ? 'Unpin Note' : 'Pin Note';
      document.getElementById('share-trash-label').textContent = note?.trashed ? 'Restore Note' : 'Move to Trash';
      this.openPopover(shareMenu, e.currentTarget);
    });
    shareMenu.addEventListener('click', async e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      this.closeAllPopovers();
      const note = this.getActiveNote();
      if (btn.dataset.export === 'md') { exportMarkdown(note); showToast('Exported Markdown'); }
      if (btn.dataset.export === 'html') { exportHtml(note); showToast('Exported HTML'); }
      if (btn.dataset.export === 'print') {
        if (AppState.prefs.viewMode === 'edit') updatePrefs({ viewMode: 'preview' });
        setTimeout(() => window.print(), 100);
      }
      if (btn.dataset.export === 'vault') { await exportVaultJson(); showToast('Vault backup exported'); }
      if (btn.dataset.export === 'import') document.getElementById('import-file-input').click();
      if (btn.dataset.copy) {
        await copyToClipboard(btn.dataset.copy, note);
        showToast(`Copied ${btn.dataset.copy.toUpperCase()} to clipboard`);
      }
      if (btn.dataset.action === 'snapshot' && note) {
        await saveSnapshot(note.id, note.title, note.content, 'Manual snapshot');
        showToast('Snapshot saved');
        if (AppState.prefs.inspectorOpen) this.renderInspector();
      }
      if (btn.dataset.action === 'pin' && note) await this.togglePin(note.id);
      if (btn.dataset.action === 'duplicate' && note) await this.duplicateNote(note.id);
      if (btn.dataset.action === 'trash' && note) {
        note.trashed ? await this.restoreFromTrash(note.id) : await this.moveToTrash(note.id);
      }
    });

    // Preview interactions: Task checkbox toggle, Wiki-Links, Tags, Copy Code, Image Lightbox
    this.el.previewInner.addEventListener('click', async e => {
      const cb = e.target.closest('input[type="checkbox"][data-task-index]');
      if (cb) {
        const idx = parseInt(cb.dataset.taskIndex, 10);
        const updatedMd = toggleTaskInMarkdown(this.el.editor.value, idx);
        this.editorCtrl.execute(() => { this.el.editor.value = updatedMd; });
        return;
      }

      const wiki = e.target.closest('[data-wiki-target]');
      if (wiki) {
        e.preventDefault();
        await this.openOrCreateByTitle(wiki.dataset.wikiTarget);
        return;
      }

      const tag = e.target.closest('[data-filter-tag]');
      if (tag) {
        AppState.activeTag = tag.dataset.filterTag;
        AppState.activeCollection = 'all';
        this.renderSidebar();
        if (window.innerWidth <= 768) this.toggleSidebar(true);
        return;
      }

      const copyBtn = e.target.closest('[data-copy-code]');
      if (copyBtn) {
        const codeEl = copyBtn.closest('.code-block-wrap')?.querySelector('pre code');
        if (codeEl) {
          await navigator.clipboard.writeText(codeEl.textContent || '');
          copyBtn.classList.add('copied');
          copyBtn.innerHTML = `<i data-lucide="check"></i><span>Copied</span>`;
          if (window.lucide) lucide.createIcons({ nodes: [copyBtn] });
          setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = `<i data-lucide="copy"></i><span>Copy</span>`;
            if (window.lucide) lucide.createIcons({ nodes: [copyBtn] });
          }, 1500);
        }
        return;
      }

      const img = e.target.closest('img[data-lightbox]');
      if (img) {
        document.getElementById('lightbox-img').src = img.src;
        this.openModal('lightbox-modal');
      }
    });

    // Command palette events
    const cmdInput = document.getElementById('cmd-input');
    const cmdResults = document.getElementById('cmd-results');
    cmdInput.addEventListener('input', () => this.renderCommandResults(cmdInput.value));
    cmdInput.addEventListener('keydown', e => {
      if (!this.cmdItems.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.cmdSelectedIdx = (this.cmdSelectedIdx + 1) % this.cmdItems.length;
        cmdResults.querySelectorAll('.cmd-item').forEach((el, i) => el.classList.toggle('selected', i === this.cmdSelectedIdx));
        cmdResults.querySelector('.cmd-item.selected')?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.cmdSelectedIdx = (this.cmdSelectedIdx - 1 + this.cmdItems.length) % this.cmdItems.length;
        cmdResults.querySelectorAll('.cmd-item').forEach((el, i) => el.classList.toggle('selected', i === this.cmdSelectedIdx));
        cmdResults.querySelector('.cmd-item.selected')?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const item = this.cmdItems[this.cmdSelectedIdx];
        this.closeModal('command-modal');
        item?.run?.();
      }
    });
    cmdResults.addEventListener('click', e => {
      const btn = e.target.closest('[data-cmd-idx]');
      if (!btn) return;
      const item = this.cmdItems[parseInt(btn.dataset.cmdIdx, 10)];
      this.closeModal('command-modal');
      item?.run?.();
    });

    // Find bar events
    document.getElementById('find-input').addEventListener('input', e => this.runFind(e.target.value));
    document.getElementById('find-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); this.stepFind(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { document.getElementById('find-bar').classList.remove('active'); this.el.editor.focus(); }
    });
    document.getElementById('find-prev').addEventListener('click', () => this.stepFind(-1));
    document.getElementById('find-next').addEventListener('click', () => this.stepFind(1));
    document.getElementById('find-close').addEventListener('click', () => {
      document.getElementById('find-bar').classList.remove('active');
      this.el.editor.focus();
    });

    // Close modals & popovers
    document.addEventListener('click', () => this.closeAllPopovers());
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => this.closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.ios-modal-overlay').forEach(ov => {
      ov.addEventListener('click', e => {
        if (e.target === ov) this.closeModal(ov.id);
      });
    });

    // Fixed Split Resizer (relative to #main-area rect!)
    let resizing = false;
    this.el.resizer.addEventListener('pointerdown', e => {
      resizing = true;
      document.body.style.cursor = 'col-resize';
      this.el.editor.style.pointerEvents = 'none';
      this.el.preview.style.pointerEvents = 'none';
      this.el.resizer.setPointerCapture(e.pointerId);
    });
    document.addEventListener('pointermove', e => {
      if (!resizing) return;
      const rect = this.el.mainArea.getBoundingClientRect();
      const pct = Math.max(20, Math.min(80, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
      this.el.editorContainer.style.width = `${pct}%`;
      this.el.preview.style.width = `${100 - pct}%`;
      AppState.prefs.splitRatio = Math.round(pct);
    });
    document.addEventListener('pointerup', e => {
      if (!resizing) return;
      resizing = false;
      document.body.style.cursor = '';
      this.el.editor.style.pointerEvents = '';
      this.el.preview.style.pointerEvents = '';
      try { this.el.resizer.releasePointerCapture(e.pointerId); } catch {}
      updatePrefs({ splitRatio: AppState.prefs.splitRatio });
    });

    // Global Keyboard Shortcuts
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.ios-modal-overlay.active').forEach(m => this.closeModal(m.id));
        this.closeAllPopovers();
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 'k') { e.preventDefault(); this.openCommandPalette(); }
      else if (k === 'g') { e.preventDefault(); this.openGraphModal(); }
      else if (k === 'n') { e.preventDefault(); this.createNote(); }
      else if (k === 'f' && e.shiftKey) { e.preventDefault(); this.toggleFocusMode(); }
      else if (k === 'f' && !e.shiftKey) { e.preventDefault(); this.openFindBar(); }
      else if (k === '\\') { e.preventDefault(); this.toggleSidebar(); }
      else if (k === '/') { e.preventDefault(); updatePrefs({ formatBarOpen: !AppState.prefs.formatBarOpen }); }
      else if (k === '1') { e.preventDefault(); updatePrefs({ viewMode: 'edit' }); }
      else if (k === '2') { e.preventDefault(); updatePrefs({ viewMode: 'split' }); }
      else if (k === '3') { e.preventDefault(); updatePrefs({ viewMode: 'preview' }); }
      else if (k === 'p') {
        e.preventDefault();
        if (AppState.prefs.viewMode === 'edit') updatePrefs({ viewMode: 'preview' });
        setTimeout(() => window.print(), 100);
      }
    });

    // Prevent WebKit pinch-zoom gestures without adding a non-passive touchmove listener
    const preventGestureZoom = e => {
      if (e.target && e.target.closest && e.target.closest('#graph-canvas')) return;
      e.preventDefault();
    };
    document.addEventListener('gesturestart', preventGestureZoom, { passive: false });
    document.addEventListener('gesturechange', preventGestureZoom, { passive: false });

    // Tablet / mobile visualViewport keyboard sync (keeps bottom format bar above soft keyboard even in freeform windows)
    if (window.visualViewport) {
      const coarsePointer = window.matchMedia('(pointer: coarse)');
      const syncViewport = () => {
        if (window.innerWidth <= 768 || coarsePointer.matches) {
          document.documentElement.style.setProperty('--vvh', `${Math.round(window.visualViewport.height)}px`);
        } else {
          document.documentElement.style.removeProperty('--vvh');
        }
      };
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
      syncViewport();
    }

    // Edge swipe gestures for sidebar & inspector
    let touchStartX = 0;
    let touchStartY = 0;
    let trackingSwipe = false;
    document.addEventListener('touchstart', e => {
      if (window.innerWidth > 900 || e.touches.length !== 1) return;
      const t = e.touches[0];
      touchStartX = t.clientX;
      touchStartY = t.clientY;
      trackingSwipe =
        (window.innerWidth <= 768 && touchStartX < 28 && !this.el.sidebar.classList.contains('open')) ||
        this.el.sidebar.classList.contains('open') ||
        this.el.inspector.classList.contains('open');
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!trackingSwipe) return;
      trackingSwipe = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - touchStartX;
      const dy = Math.abs(t.clientY - touchStartY);
      if (dy > 60 || Math.abs(dx) < 60) return;
      if (dx > 60 && touchStartX < 28 && window.innerWidth <= 768 && !this.el.sidebar.classList.contains('open')) {
        this.toggleSidebar(true);
      } else if (dx < -60 && this.el.sidebar.classList.contains('open')) {
        this.toggleSidebar(false);
      } else if (dx > 60 && this.el.inspector.classList.contains('open')) {
        this.toggleInspector(false);
      }
    }, { passive: true });

    window.addEventListener('resize', () => {
      if (window.innerWidth <= 768 && AppState.prefs.viewMode === 'split') {
        updatePrefs({ viewMode: 'edit' });
      }
      if (window.innerWidth > 768) {
        document.documentElement.style.removeProperty('--vvh');
        this.el.overlay.classList.remove('active');
      }
      this.applyPrefs(AppState.prefs);
    });
  }
}
