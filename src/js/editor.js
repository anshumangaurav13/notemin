/* ==========================================================================
   Notes Pro — Smart Markdown Editor Engine
   Undo/Redo, Auto-lists, Auto-pairs, Slash Commands (/), Wiki-Links ([[),
   Image Compression/Drop/Paste, Find Bar, Typewriter Mode & Scroll Sync.
   ========================================================================== */

import { AppState, emit } from './state.js';
import { compressImageFile, formatTodayISO } from './utils.js';
import { saveImageForNote } from './db.js';

const MAX_HISTORY = 100;

export const SLASH_COMMANDS = [
  { id: 'h1', label: 'Heading 1', desc: 'Large section title', icon: 'heading-1', insert: '# ', mode: 'line' },
  { id: 'h2', label: 'Heading 2', desc: 'Medium section heading', icon: 'heading-2', insert: '## ', mode: 'line' },
  { id: 'h3', label: 'Heading 3', desc: 'Compact subsection', icon: 'heading-3', insert: '### ', mode: 'line' },
  { id: 'task', label: 'Task List', desc: 'Interactive checkbox item', icon: 'list-todo', insert: '- [ ] ', mode: 'line' },
  { id: 'bullet', label: 'Bullet List', desc: 'Simple unordered list', icon: 'list', insert: '- ', mode: 'line' },
  { id: 'number', label: 'Numbered List', desc: 'Ordered sequential list', icon: 'list-ordered', insert: '1. ', mode: 'line' },
  { id: 'note', label: 'Callout: Note', desc: 'Highlighted info block', icon: 'info', insert: '> [!NOTE]\n> ', mode: 'block' },
  { id: 'tip', label: 'Callout: Tip', desc: 'Helpful hint or advice', icon: 'lightbulb', insert: '> [!TIP]\n> ', mode: 'block' },
  { id: 'warn', label: 'Callout: Warning', desc: 'Caution callout block', icon: 'triangle-alert', insert: '> [!WARNING]\n> ', mode: 'block' },
  { id: 'quote', label: 'Quote', desc: 'Editorial blockquote', icon: 'text-quote', insert: '> ', mode: 'line' },
  { id: 'code', label: 'Code Block', desc: 'Fenced code with highlight', icon: 'code', insert: '```javascript\n\n```', cursorBack: 4, mode: 'block' },
  { id: 'math', label: 'Math Block', desc: 'KaTeX display equation', icon: 'sigma', insert: '$$\n\n$$', cursorBack: 3, mode: 'block' },
  { id: 'mermaid', label: 'Mermaid Diagram', desc: 'Flowchart or sequence', icon: 'git-fork', insert: '```mermaid\nflowchart LR\n  A[Start] --> B[End]\n```', mode: 'block' },
  { id: 'table', label: 'Table', desc: '3×3 Markdown table', icon: 'table', insert: '| Column 1 | Column 2 | Column 3 |\n| :--- | :--- | :--- |\n| Value | Value | Value |\n| Value | Value | Value |', mode: 'block' },
  { id: 'divider', label: 'Divider', desc: 'Horizontal rule', icon: 'minus', insert: '\n---\n', mode: 'block' },
  { id: 'date', label: 'Today Date', desc: `Insert ${formatTodayISO()}`, icon: 'calendar', insert: () => formatTodayISO(), mode: 'inline' },
  { id: 'wiki', label: 'Link Note', desc: 'Insert [[Wiki-Link]]', icon: 'link-2', insert: '[[', mode: 'triggerWiki' }
];

export class EditorController {
  constructor(editorEl, previewEl, autocompleteEl, callbacks) {
    this.editor = editorEl;
    this.preview = previewEl;
    this.acMenu = autocompleteEl;
    this.callbacks = callbacks; // { onChange, onOpenImagePicker, onImportMdFile, onNotify }

    this.history = [];
    this.historyIndex = -1;
    this.isNavigating = false;
    this.typingTimer = null;

    this.acState = null; // { type: 'slash'|'wiki', startIdx, query, items, selectedIdx }
    this.isSyncingLeft = false;
    this.isSyncingRight = false;

    this.bindEvents();
  }

  resetHistory(content) {
    this.isNavigating = true;
    this.editor.value = content;
    this.history = [{ value: content, start: 0, end: 0 }];
    this.historyIndex = 0;
    this.isNavigating = false;
    this.closeAutocomplete();
    emit('history:changed', { canUndo: false, canRedo: false });
  }

  saveState() {
    if (this.isNavigating) return;
    const state = {
      value: this.editor.value,
      start: this.editor.selectionStart,
      end: this.editor.selectionEnd
    };
    const curr = this.history[this.historyIndex];
    if (curr && curr.value === state.value) return;

    if (this.historyIndex < this.history.length - 1) {
      this.history = this.history.slice(0, this.historyIndex + 1);
    }
    this.history.push(state);
    if (this.history.length > MAX_HISTORY) {
      this.history.shift();
    } else {
      this.historyIndex++;
    }
    emit('history:changed', {
      canUndo: this.historyIndex > 0,
      canRedo: this.historyIndex < this.history.length - 1
    });
  }

  undo() {
    if (this.historyIndex <= 0) return;
    this.isNavigating = true;
    this.historyIndex--;
    this.applyState(this.history[this.historyIndex]);
    this.isNavigating = false;
  }

  redo() {
    if (this.historyIndex >= this.history.length - 1) return;
    this.isNavigating = true;
    this.historyIndex++;
    this.applyState(this.history[this.historyIndex]);
    this.isNavigating = false;
  }

  applyState(state) {
    this.editor.value = state.value;
    this.editor.setSelectionRange(state.start, state.end);
    this.editor.focus();
    emit('history:changed', {
      canUndo: this.historyIndex > 0,
      canRedo: this.historyIndex < this.history.length - 1
    });
    this.callbacks.onChange(this.editor.value, { immediate: true });
  }

  execute(fn) {
    this.saveState();
    fn();
    this.saveState();
    this.callbacks.onChange(this.editor.value, { immediate: true });
    this.maybeTypewriterScroll();
  }

  wrap(prefix, suffix) {
    this.execute(() => {
      const { selectionStart: s, selectionEnd: e, value } = this.editor;
      const selected = value.slice(s, e);
      // Toggle off if already wrapped with identical markers
      if (s >= prefix.length && value.slice(s - prefix.length, s) === prefix && value.slice(e, e + suffix.length) === suffix) {
        this.editor.value = value.slice(0, s - prefix.length) + selected + value.slice(e + suffix.length);
        this.editor.setSelectionRange(s - prefix.length, e - prefix.length);
        return;
      }
      this.editor.value = value.slice(0, s) + prefix + selected + suffix + value.slice(e);
      this.editor.focus();
      this.editor.setSelectionRange(s + prefix.length, e + prefix.length);
    });
  }

  insertLinePrefix(prefix) {
    this.execute(() => {
      const { selectionStart: s, selectionEnd: e, value } = this.editor;
      const lineStart = value.lastIndexOf('\n', s - 1) + 1;
      const lineEnd = value.indexOf('\n', e);
      const end = lineEnd === -1 ? value.length : lineEnd;
      const block = value.slice(lineStart, end);
      const lines = block.split('\n').map(line => {
        // Strip existing heading prefix when inserting heading
        if (/^#{1,6}\s$/.test(prefix)) {
          const stripped = line.replace(/^#{1,6}\s+/, '');
          return line.startsWith(prefix) ? stripped : prefix + stripped;
        }
        return line.startsWith(prefix) ? line.slice(prefix.length) : prefix + line;
      });
      const replaced = lines.join('\n');
      this.editor.value = value.slice(0, lineStart) + replaced + value.slice(end);
      this.editor.focus();
      this.editor.setSelectionRange(lineStart + replaced.length, lineStart + replaced.length);
    });
  }

  insertText(text, cursorBack = 0) {
    this.execute(() => {
      const { selectionStart: s, selectionEnd: e, value } = this.editor;
      this.editor.value = value.slice(0, s) + text + value.slice(e);
      const pos = s + text.length - cursorBack;
      this.editor.focus();
      this.editor.setSelectionRange(pos, pos);
    });
  }

  insertBlock(text, cursorBack = 0) {
    this.execute(() => {
      const { selectionStart: s, selectionEnd: e, value } = this.editor;
      const before = value.slice(0, s);
      const needsLead = before.length > 0 && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
      const after = value.slice(e);
      const needsTrail = after.length > 0 && !after.startsWith('\n') ? '\n' : '';
      const payload = needsLead + text + needsTrail;
      this.editor.value = before + payload + after;
      const pos = before.length + needsLead.length + text.length - cursorBack;
      this.editor.focus();
      this.editor.setSelectionRange(pos, pos);
    });
  }

  insertTable(rows, cols) {
    const r = Math.max(1, Math.min(30, rows));
    const c = Math.max(1, Math.min(12, cols));
    let md = '| ' + Array.from({ length: c }, (_, i) => `Col ${i + 1}`).join(' | ') + ' |\n';
    md += '| ' + Array(c).fill(':---').join(' | ') + ' |\n';
    for (let i = 0; i < r; i++) {
      md += '| ' + Array(c).fill(' ').join(' | ') + ' |\n';
    }
    this.insertBlock(md.trimEnd());
  }

  async handleImageFiles(files) {
    if (!AppState.activeNoteId || !files.length) return;
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await compressImageFile(file);
        const imageId = await saveImageForNote(AppState.activeNoteId, dataUrl);
        AppState.imageCache.set(imageId, dataUrl);
        const alt = (file.name || 'Image').replace(/\.[^.]+$/, '').slice(0, 40) || 'Image';
        this.insertBlock(`![${alt}](local:${imageId})`);
        this.callbacks.onNotify?.(`Embedded image "${alt}"`);
      } catch {
        this.callbacks.onNotify?.('Could not attach image');
      }
    }
  }

  maybeTypewriterScroll() {
    if (!AppState.prefs.typewriterMode) return;
    const textBefore = this.editor.value.slice(0, this.editor.selectionStart);
    const lineCount = textBefore.split('\n').length;
    const lineHeight = parseFloat(getComputedStyle(this.editor).lineHeight) || 24;
    const target = Math.max(0, lineCount * lineHeight - this.editor.clientHeight * 0.44);
    this.editor.scrollTop = target;
  }

  /* ---------- Autocomplete (Slash Commands & Wiki-Links) ---------- */
  checkAutocomplete() {
    const pos = this.editor.selectionStart;
    if (pos !== this.editor.selectionEnd) {
      this.closeAutocomplete();
      return;
    }
    const val = this.editor.value;
    const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
    const beforeCursor = val.slice(lineStart, pos);

    // 1. Wiki-Link trigger: [[query
    const wikiMatch = beforeCursor.match(/\[\[([^\[\]\n]{0,40})$/);
    if (wikiMatch) {
      const query = wikiMatch[1].toLowerCase();
      const notes = AppState.notes
        .filter(n => !n.trashed && n.id !== AppState.activeNoteId)
        .filter(n => !query || (n.title || '').toLowerCase().includes(query))
        .slice(0, 8)
        .map(n => ({
          id: n.id,
          label: n.title || 'Untitled Note',
          desc: n.folder || 'General',
          icon: 'file-text',
          target: n.title || 'Untitled Note'
        }));

      if (query.trim() && !notes.some(n => n.target.toLowerCase() === query.trim())) {
        notes.push({
          id: 'create',
          label: `Create "${wikiMatch[1].trim()}"`,
          desc: 'Link to a new note',
          icon: 'plus',
          target: wikiMatch[1].trim()
        });
      }

      if (notes.length) {
        this.openAutocomplete('wiki', pos - wikiMatch[1].length - 2, notes);
        return;
      }
    }

    // 2. Slash Command trigger: start of line or after space
    const slashMatch = beforeCursor.match(/(?:^|\s)\/([a-z0-9]*)$/i);
    if (slashMatch) {
      const query = slashMatch[1].toLowerCase();
      const items = SLASH_COMMANDS.filter(cmd =>
        !query || cmd.label.toLowerCase().includes(query) || cmd.id.includes(query)
      ).slice(0, 9);
      if (items.length) {
        this.openAutocomplete('slash', pos - slashMatch[1].length - 1, items);
        return;
      }
    }

    this.closeAutocomplete();
  }

  openAutocomplete(type, startIdx, items) {
    this.acState = { type, startIdx, items, selectedIdx: 0 };
    this.renderAutocomplete();
    this.positionAutocomplete();
    this.acMenu.classList.add('active');
  }

  closeAutocomplete() {
    this.acState = null;
    this.acMenu.classList.remove('active');
  }

  renderAutocomplete() {
    if (!this.acState) return;
    const header = this.acState.type === 'wiki' ? 'Link to Note' : 'Insert Block';
    this.acMenu.innerHTML = `<div class="ac-header">${header}</div>` + this.acState.items.map((item, i) => `
      <button type="button" class="ac-item ${i === this.acState.selectedIdx ? 'selected' : ''}" data-ac-idx="${i}">
        <span class="ac-icon"><i data-lucide="${item.icon}"></i></span>
        <span class="ac-text">
          <span class="ac-title">${escapeSimple(item.label)}</span>
          <span class="ac-desc">${escapeSimple(item.desc)}</span>
        </span>
      </button>
    `).join('');
    if (window.lucide) lucide.createIcons({ nodes: [this.acMenu] });

    const active = this.acMenu.querySelector('.ac-item.selected');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  positionAutocomplete() {
    const rect = this.editor.getBoundingClientRect();
    const lines = this.editor.value.slice(0, this.editor.selectionStart).split('\n');
    const lineHeight = parseFloat(getComputedStyle(this.editor).lineHeight) || 24;
    const padTop = parseFloat(getComputedStyle(this.editor).paddingTop) || 24;
    const padLeft = parseFloat(getComputedStyle(this.editor).paddingLeft) || 24;
    const approxTop = rect.top + padTop + (lines.length * lineHeight) - this.editor.scrollTop + 6;
    const approxLeft = rect.left + padLeft + Math.min(lines[lines.length - 1].length * 8, rect.width - 300);

    const menuH = 290;
    const clampedTop = approxTop + menuH > window.innerHeight ? Math.max(12, approxTop - menuH - 24) : Math.max(60, approxTop);
    const clampedLeft = Math.max(12, Math.min(approxLeft, window.innerWidth - 284));
    this.acMenu.style.top = `${clampedTop}px`;
    this.acMenu.style.left = `${clampedLeft}px`;
  }

  commitAutocomplete(idx) {
    if (!this.acState) return;
    const item = this.acState.items[idx ?? this.acState.selectedIdx];
    if (!item) return;
    const { type, startIdx } = this.acState;
    const endIdx = this.editor.selectionStart;
    this.closeAutocomplete();

    this.execute(() => {
      const val = this.editor.value;
      if (type === 'wiki') {
        const insertStr = `[[${item.target}]]`;
        this.editor.value = val.slice(0, startIdx) + insertStr + val.slice(endIdx);
        const pos = startIdx + insertStr.length;
        this.editor.setSelectionRange(pos, pos);
      } else {
        const text = typeof item.insert === 'function' ? item.insert() : item.insert;
        this.editor.value = val.slice(0, startIdx) + text + val.slice(endIdx);
        const pos = startIdx + text.length - (item.cursorBack || 0);
        this.editor.setSelectionRange(pos, pos);
        if (item.mode === 'triggerWiki') {
          setTimeout(() => this.checkAutocomplete(), 10);
        }
      }
      this.editor.focus();
    });
  }

  bindEvents() {
    this.acMenu.addEventListener('mousedown', e => {
      const btn = e.target.closest('[data-ac-idx]');
      if (!btn) return;
      e.preventDefault();
      this.commitAutocomplete(parseInt(btn.dataset.acIdx, 10));
    });

    this.editor.addEventListener('input', () => {
      this.callbacks.onChange(this.editor.value, { immediate: false });
      this.checkAutocomplete();
      clearTimeout(this.typingTimer);
      this.typingTimer = setTimeout(() => this.saveState(), 550);
    });

    this.editor.addEventListener('blur', () => {
      setTimeout(() => this.closeAutocomplete(), 120);
    });

    this.editor.addEventListener('keydown', e => {
      // Handle active autocomplete navigation
      if (this.acState) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          this.acState.selectedIdx = (this.acState.selectedIdx + 1) % this.acState.items.length;
          this.renderAutocomplete();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          this.acState.selectedIdx = (this.acState.selectedIdx - 1 + this.acState.items.length) % this.acState.items.length;
          this.renderAutocomplete();
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          this.commitAutocomplete();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          this.closeAutocomplete();
          return;
        }
      }

      const start = this.editor.selectionStart;
      const end = this.editor.selectionEnd;
      const value = this.editor.value;

      // Formatting hotkeys
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
        if (key === 'y') { e.preventDefault(); this.redo(); return; }
        if (key === 'b') { e.preventDefault(); this.wrap('**', '**'); return; }
        if (key === 'i') { e.preventDefault(); this.wrap('*', '*'); return; }
        if (key === 'u') { e.preventDefault(); this.wrap('==', '=='); return; }
        if (key === 'e') { e.preventDefault(); this.wrap('`', '`'); return; }
        if (key === 'l') { e.preventDefault(); this.wrap('[', '](https://)'); return; }
      }

      // 1. Auto-continue lists & blockquotes
      if (e.key === 'Enter' && !e.shiftKey) {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const currentLine = value.slice(lineStart, start);
        const match = currentLine.match(/^(\s*)([*+-]|\d+\.|>)\s+(\[[ xX]\]\s+)?(.*)$/);
        if (match) {
          e.preventDefault();
          const [, indent, marker, isTask, content] = match;
          if (!content.trim()) {
            this.execute(() => {
              this.editor.value = value.slice(0, lineStart) + '\n' + value.slice(end);
              this.editor.setSelectionRange(lineStart + 1, lineStart + 1);
            });
            return;
          }
          const nextMarker = /^\d+\.$/.test(marker) ? `${parseInt(marker, 10) + 1}.` : marker;
          const prefix = `\n${indent}${nextMarker} ${isTask ? '[ ] ' : ''}`;
          this.execute(() => {
            this.editor.value = value.slice(0, start) + prefix + value.slice(end);
            const p = start + prefix.length;
            this.editor.setSelectionRange(p, p);
          });
          return;
        }
      }

      // 2. Smart Tab indent / unindent
      if (e.key === 'Tab') {
        e.preventDefault();
        this.execute(() => {
          if (start === end) {
            if (e.shiftKey) {
              const lineStart = value.lastIndexOf('\n', start - 1) + 1;
              if (value.slice(lineStart, lineStart + 2) === '  ') {
                this.editor.value = value.slice(0, lineStart) + value.slice(lineStart + 2);
                this.editor.setSelectionRange(Math.max(lineStart, start - 2), Math.max(lineStart, start - 2));
              }
            } else {
              this.editor.value = value.slice(0, start) + '  ' + value.slice(end);
              this.editor.setSelectionRange(start + 2, start + 2);
            }
          } else {
            const selLineStart = value.lastIndexOf('\n', start - 1) + 1;
            const before = value.slice(0, selLineStart);
            const selected = value.slice(selLineStart, end);
            const after = value.slice(end);
            if (e.shiftKey) {
              const unindented = selected.replace(/^  /gm, '');
              this.editor.value = before + unindented + after;
              this.editor.setSelectionRange(selLineStart, selLineStart + unindented.length);
            } else {
              const indented = selected.replace(/^/gm, '  ');
              this.editor.value = before + indented + after;
              this.editor.setSelectionRange(start + 2, end + (indented.length - selected.length));
            }
          }
        });
        return;
      }

      // 3. Auto-pair brackets / quotes
      const pairs = { '{': '}', '[': ']', '(': ')', '"': '"', "'": "'", '`': '`' };
      if (pairs[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const nextChar = value[end] || '';
        if (start !== end) {
          e.preventDefault();
          this.execute(() => {
            const sel = value.slice(start, end);
            this.editor.value = value.slice(0, start) + e.key + sel + pairs[e.key] + value.slice(end);
            this.editor.setSelectionRange(start + 1, end + 1);
          });
          return;
        }
        if (!/^\w$/.test(nextChar)) {
          e.preventDefault();
          this.execute(() => {
            this.editor.value = value.slice(0, start) + e.key + pairs[e.key] + value.slice(end);
            this.editor.setSelectionRange(start + 1, start + 1);
          });
          return;
        }
      }

      // 4. Skip over closing pair
      if (['}', ']', ')', '"', "'", '`'].includes(e.key) && start === end && value[start] === e.key) {
        e.preventDefault();
        this.editor.setSelectionRange(start + 1, start + 1);
      }
    });

    // Smart paste: images OR URL wrapping selected text
    this.editor.addEventListener('paste', e => {
      const cd = e.clipboardData || window.clipboardData;
      if (!cd) return;

      const imageFiles = [];
      for (const item of cd.items || []) {
        if (item.type && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length) {
        e.preventDefault();
        this.handleImageFiles(imageFiles);
        return;
      }

      const pasted = cd.getData('text/plain')?.trim();
      if (pasted && /^https?:\/\/\S+$/i.test(pasted) && this.editor.selectionStart !== this.editor.selectionEnd) {
        e.preventDefault();
        const s = this.editor.selectionStart;
        const end = this.editor.selectionEnd;
        const label = this.editor.value.slice(s, end);
        this.execute(() => {
          const md = `[${label}](${pasted})`;
          this.editor.value = this.editor.value.slice(0, s) + md + this.editor.value.slice(end);
          this.editor.setSelectionRange(s, s + md.length);
        });
      }
    });

    // Drag & drop images or .md files
    const dropOverlay = document.getElementById('drop-overlay');
    let dragCounter = 0;
    const editorWrap = this.editor.closest('#editor-container');

    editorWrap?.addEventListener('dragenter', e => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragCounter++;
      dropOverlay?.classList.add('active');
    });
    editorWrap?.addEventListener('dragover', e => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
    });
    editorWrap?.addEventListener('dragleave', () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) dropOverlay?.classList.remove('active');
    });
    editorWrap?.addEventListener('drop', async e => {
      e.preventDefault();
      dragCounter = 0;
      dropOverlay?.classList.remove('active');
      const files = Array.from(e.dataTransfer?.files || []);
      const imgs = files.filter(f => f.type.startsWith('image/'));
      const mds = files.filter(f => /\.(md|markdown|txt)$/i.test(f.name));
      if (imgs.length) await this.handleImageFiles(imgs);
      for (const md of mds) {
        this.callbacks.onImportMdFile?.(md);
      }
    });

    // Bidirectional proportional scroll sync
    this.editor.addEventListener('scroll', () => {
      if (!AppState.prefs.scrollSync || AppState.prefs.viewMode !== 'split' || window.innerWidth <= 768) return;
      if (this.isSyncingLeft) { this.isSyncingLeft = false; return; }
      const maxEd = this.editor.scrollHeight - this.editor.clientHeight;
      const maxPr = this.preview.scrollHeight - this.preview.clientHeight;
      if (maxEd <= 0 || maxPr <= 0) return;
      this.isSyncingRight = true;
      this.preview.scrollTop = (this.editor.scrollTop / maxEd) * maxPr;
    });

    this.preview.addEventListener('scroll', () => {
      if (!AppState.prefs.scrollSync || AppState.prefs.viewMode !== 'split' || window.innerWidth <= 768) return;
      if (this.isSyncingRight) { this.isSyncingRight = false; return; }
      const maxPr = this.preview.scrollHeight - this.preview.clientHeight;
      const maxEd = this.editor.scrollHeight - this.editor.clientHeight;
      if (maxEd <= 0 || maxPr <= 0) return;
      this.isSyncingLeft = true;
      this.editor.scrollTop = (this.preview.scrollTop / maxPr) * maxEd;
    });
  }
}

function escapeSimple(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
