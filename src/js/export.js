/* ==========================================================================
   Notes Pro — Portable Export, Copy & Vault Backup/Restore
   ========================================================================== */

import { AppState } from './state.js';
import { escapeHtml, sanitizeFilename, stripMarkdown } from './utils.js';
import { renderMarkdown } from './markdown.js';
import { db, getAllImages, getAllNotes } from './db.js';

const EXPORT_DOC_THEMES = {
  ios: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #FFFFFF; --doc-text: #111114; --doc-text-secondary: #5E5E66; --doc-tint: #D48A00; --doc-border: #E5E5EA; --doc-code-bg: #F3F4F6; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 11px; --doc-line-height: 1.66;`,
  academic: `--doc-font: 'Merriweather', Georgia, serif; --doc-bg: #FCFBF7; --doc-text: #1B1A17; --doc-text-secondary: #58544B; --doc-tint: #8B1E24; --doc-border: #DFD9C9; --doc-code-bg: #F3EFE5; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 5px; --doc-line-height: 1.82;`,
  notion: `--doc-font: -apple-system, BlinkMacSystemFont, 'Inter Tight', sans-serif; --doc-bg: #FFFFFF; --doc-text: #2F2E2B; --doc-text-secondary: #6F6D66; --doc-tint: #2F2E2B; --doc-border: #E8E7E4; --doc-code-bg: #F7F6F3; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 6px; --doc-line-height: 1.65;`,
  typewriter: `--doc-font: 'Courier Prime', Courier, monospace; --doc-bg: #F3F2EC; --doc-text: #222220; --doc-text-secondary: #5B5A53; --doc-tint: #1A3A8A; --doc-border: #3A3A35; --doc-code-bg: #E8E6DE; --doc-code-font: 'Courier Prime', monospace; --doc-radius: 2px; --doc-line-height: 1.6;`,
  sepia: `--doc-font: 'Merriweather', Georgia, serif; --doc-bg: #F6EFE2; --doc-text: #3B2E22; --doc-text-secondary: #75604B; --doc-tint: #A3551F; --doc-border: #DFD2BD; --doc-code-bg: #ECE3D3; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 8px; --doc-line-height: 1.78;`
};

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportMarkdown(note) {
  if (!note) return;
  let content = note.content || '';
  content = content.replace(/\]\(local:(\d+)\)/g, (match, idStr) => {
    const base64 = AppState.imageCache.get(parseInt(idStr, 10));
    return base64 ? `](${base64})` : match;
  });
  triggerDownload(content, `${sanitizeFilename(note.title)}.md`, 'text/markdown;charset=utf-8');
}

export function exportHtml(note) {
  if (!note) return;
  const theme = EXPORT_DOC_THEMES[AppState.prefs.docTheme] || EXPORT_DOC_THEMES.ios;
  const bodyHtml = renderMarkdown(note.content || '', { forExport: true });
  const safeTitle = escapeHtml(note.title || 'Exported Document');

  const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${safeTitle}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&family=Inter+Tight:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Merriweather:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.8/dist/katex.min.css">
<style>
  :root { ${theme} --hl-comment: #6E7781; --hl-keyword: #AF00DB; --hl-string: #0A7B3E; --hl-number: #B45309; --hl-fn: #005CC5; --hl-type: #0E7490; --hl-prop: #9A3412; }
  * { box-sizing: border-box; }
  body { font-family: var(--doc-font); line-height: var(--doc-line-height); color: var(--doc-text); background: var(--doc-bg); max-width: 780px; margin: 0 auto; padding: 3rem 1.5rem 5rem; -webkit-font-smoothing: antialiased; }
  h1, h2, h3, h4 { font-weight: 700; letter-spacing: -0.02em; line-height: 1.25; margin: 1.2em 0 0.45em; }
  h1 { font-size: 2.1em; margin-top: 0; }
  h2 { font-size: 1.5em; padding-bottom: 0.25em; border-bottom: 1px solid var(--doc-border); }
  p { margin: 0 0 1em; }
  a { color: var(--doc-tint); text-decoration: none; }
  a:hover { text-decoration: underline; }
  mark { background: rgba(255, 214, 10, 0.42); padding: 1px 4px; border-radius: 4px; }
  .inline-tag { font-size: 0.88em; padding: 1px 7px; border-radius: 999px; background: rgba(118,118,128,0.1); color: var(--doc-tint); }
  .wiki-link { padding: 1px 6px; border-radius: 6px; background: rgba(212,138,0,0.12); color: var(--doc-tint); }
  code { background: var(--doc-code-bg); padding: 2px 6px; border-radius: 5px; font-family: var(--doc-code-font); font-size: 0.88em; }
  .code-block-wrap { margin: 1.2em 0; border-radius: var(--doc-radius); border: 1px solid var(--doc-border); background: var(--doc-code-bg); overflow: hidden; }
  .code-block-header { display: flex; justify-content: space-between; padding: 6px 12px; font-size: 12px; font-family: sans-serif; border-bottom: 1px solid var(--doc-border); color: var(--doc-text-secondary); }
  .code-copy-btn { display: none; }
  pre { margin: 0; padding: 14px 16px; overflow-x: auto; font-size: 0.88em; }
  pre code { background: none; padding: 0; }
  .hl-comment { color: var(--hl-comment); font-style: italic; } .hl-keyword { color: var(--hl-keyword); } .hl-string { color: var(--hl-string); } .hl-number { color: var(--hl-number); } .hl-fn { color: var(--hl-fn); } .hl-type { color: var(--hl-type); } .hl-prop { color: var(--hl-prop); }
  blockquote { border-left: 3px solid var(--doc-tint); padding-left: 16px; margin: 1.1em 0; color: var(--doc-text-secondary); }
  .callout { margin: 1.1em 0; padding: 12px 15px; border-radius: var(--doc-radius); border-left: 3.5px solid #007AFF; background: rgba(0,122,255,0.08); }
  .callout-tip { border-left-color: #34C759; background: rgba(52,199,89,0.09); }
  .callout-warning { border-left-color: #FF9500; background: rgba(255,149,0,0.1); }
  .callout-caution { border-left-color: #FF3B30; background: rgba(255,59,48,0.1); }
  .callout-important { border-left-color: #8944AB; background: rgba(137,68,171,0.1); }
  .callout-title { font-weight: 700; font-size: 13px; margin-bottom: 4px; }
  .table-scroll { overflow-x: auto; margin: 1.1em 0; border-radius: var(--doc-radius); border: 1px solid var(--doc-border); }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 9px 13px; border-bottom: 1px solid var(--doc-border); }
  th { background: var(--doc-code-bg); }
  img { max-width: 100%; border-radius: var(--doc-radius); margin: 14px 0; }
  .task-item { list-style: none; margin-left: -20px; }
  .task-item.checked .task-text { text-decoration: line-through; opacity: 0.7; }
  .footnotes { margin-top: 2.2em; padding-top: 1em; border-top: 1px solid var(--doc-border); font-size: 0.88em; color: var(--doc-text-secondary); }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;

  triggerDownload(doc, `${sanitizeFilename(note.title)}.html`, 'text/html;charset=utf-8');
}

export async function copyToClipboard(mode, note) {
  if (!note) return;
  const text = mode === 'md'
    ? note.content || ''
    : mode === 'html'
      ? renderMarkdown(note.content || '', { forExport: true })
      : stripMarkdown(note.content || '');
  await navigator.clipboard.writeText(text);
}

export async function exportVaultJson() {
  const [notes, images, folders] = await Promise.all([
    getAllNotes(),
    getAllImages(),
    db.folders.toArray()
  ]);
  const payload = {
    app: 'Notes Pro',
    version: 3,
    exportedAt: new Date().toISOString(),
    notes,
    images,
    folders
  };
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerDownload(JSON.stringify(payload, null, 2), `notes-pro-vault-${dateTag}.json`, 'application/json');
}

export async function importVaultJson(file) {
  const text = await file.text();
  const data = JSON.parse(text);
  if (!Array.isArray(data.notes)) throw new Error('Invalid vault backup file');

  let imported = 0;
  await db.transaction('rw', db.notes, db.images, db.folders, async () => {
    const idMap = new Map();
    for (const f of data.folders || []) {
      if (f?.name) {
        const exists = await db.folders.where('name').equals(f.name).first();
        if (!exists) await db.folders.add({ name: f.name });
      }
    }
    for (const n of data.notes) {
      const oldId = n.id;
      const copy = {
        title: n.title || 'Imported Note',
        content: n.content || '',
        folder: n.folder || 'General',
        pinned: n.pinned ? 1 : 0,
        trashed: n.trashed ? 1 : 0,
        titleLocked: Boolean(n.titleLocked),
        tags: Array.isArray(n.tags) ? n.tags : [],
        createdAt: n.createdAt || Date.now(),
        updatedAt: n.updatedAt || Date.now()
      };
      const newId = await db.notes.add(copy);
      if (oldId !== undefined) idMap.set(oldId, newId);
      imported++;
    }
    for (const img of data.images || []) {
      const mappedNoteId = idMap.get(img.noteId);
      if (mappedNoteId && img.data) {
        await db.images.add({ noteId: mappedNoteId, data: img.data });
      }
    }
  });
  return imported;
}
