/* ==========================================================================
   Notes Pro — Dexie IndexedDB v3 Persistence & Migration
   Backward-compatible with existing NotesProDB v1/v2 notes & images.
   ========================================================================== */

import { extractTags } from './utils.js';

export const db = new Dexie('NotesProDB');

db.version(1).stores({
  notes: '++id, title, updatedAt'
});

db.version(2).stores({
  notes: '++id, title, updatedAt',
  images: '++id, noteId'
});

db.version(3).stores({
  notes: '++id, title, folder, pinned, trashed, updatedAt, createdAt',
  images: '++id, noteId',
  snapshots: '++id, noteId, createdAt',
  folders: '++id, &name'
}).upgrade(tx => {
  return tx.table('notes').toCollection().modify(note => {
    if (note.folder === undefined) note.folder = 'General';
    if (note.pinned === undefined) note.pinned = 0;
    if (note.trashed === undefined) note.trashed = 0;
    if (note.titleLocked === undefined) note.titleLocked = note.title && note.title !== 'New Note';
    if (note.createdAt === undefined) note.createdAt = note.updatedAt || Date.now();
    if (!Array.isArray(note.tags)) note.tags = extractTags(note.content || '');
  });
});

export const MAX_SNAPSHOTS_PER_NOTE = 15;

export async function getAllNotes() {
  return db.notes.toArray();
}

export async function getNoteById(id) {
  return db.notes.get(id);
}

export async function createNoteRecord(overrides = {}) {
  const now = Date.now();
  const content = overrides.content ?? '# Untitled Note\n\n';
  const note = {
    title: overrides.title || 'Untitled Note',
    content,
    folder: overrides.folder || 'General',
    pinned: overrides.pinned ? 1 : 0,
    trashed: 0,
    titleLocked: Boolean(overrides.titleLocked),
    tags: extractTags(content),
    createdAt: now,
    updatedAt: now
  };
  const id = await db.notes.add(note);
  return { ...note, id };
}

export async function updateNoteRecord(id, patch) {
  const update = { ...patch };
  if (typeof patch.content === 'string') {
    update.tags = extractTags(patch.content);
  }
  await db.notes.update(id, update);
  return db.notes.get(id);
}

export async function permanentlyDeleteNote(id) {
  await db.transaction('rw', db.notes, db.images, db.snapshots, async () => {
    await db.images.where('noteId').equals(id).delete();
    await db.snapshots.where('noteId').equals(id).delete();
    await db.notes.delete(id);
  });
}

export async function emptyTrashNotes() {
  const trashed = await db.notes.filter(n => Boolean(n.trashed)).toArray();
  const ids = trashed.map(n => n.id);
  if (!ids.length) return 0;
  await db.transaction('rw', db.notes, db.images, db.snapshots, async () => {
    for (const id of ids) {
      await db.images.where('noteId').equals(id).delete();
      await db.snapshots.where('noteId').equals(id).delete();
      await db.notes.delete(id);
    }
  });
  return ids.length;
}

export async function getImagesForNote(noteId) {
  return db.images.where('noteId').equals(noteId).toArray();
}

export async function saveImageForNote(noteId, dataUrl) {
  return db.images.add({ noteId, data: dataUrl });
}

export async function getAllImages() {
  return db.images.toArray();
}

export async function getFolders() {
  const stored = await db.folders.toArray();
  const names = new Set(['General', ...stored.map(f => f.name)]);
  const notes = await db.notes.toArray();
  notes.forEach(n => { if (n.folder) names.add(n.folder); });
  return Array.from(names).sort((a, b) => {
    if (a === 'General') return -1;
    if (b === 'General') return 1;
    return a.localeCompare(b);
  });
}

export async function addFolder(name) {
  const trimmed = String(name || '').trim().slice(0, 32);
  if (!trimmed) return null;
  const existing = await db.folders.where('name').equals(trimmed).first();
  if (!existing) await db.folders.add({ name: trimmed });
  return trimmed;
}

export async function saveSnapshot(noteId, title, content, reason = 'Auto snapshot') {
  if (!noteId) return null;
  const existing = await db.snapshots.where('noteId').equals(noteId).sortBy('createdAt');
  const last = existing[existing.length - 1];
  if (last && last.content === content) return last;

  const snap = {
    noteId,
    title: title || 'Untitled Note',
    content,
    reason,
    createdAt: Date.now()
  };
  const id = await db.snapshots.add(snap);

  if (existing.length + 1 > MAX_SNAPSHOTS_PER_NOTE) {
    const excess = existing.slice(0, existing.length + 1 - MAX_SNAPSHOTS_PER_NOTE);
    await db.snapshots.bulkDelete(excess.map(s => s.id));
  }
  return { ...snap, id };
}

export async function getSnapshotsForNote(noteId) {
  const snaps = await db.snapshots.where('noteId').equals(noteId).toArray();
  return snaps.sort((a, b) => b.createdAt - a.createdAt);
}
