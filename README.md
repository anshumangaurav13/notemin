# notemin

A fast, local-first Markdown notes app that lives in your browser. No accounts, no servers, no subscriptions — your notes stay on your device.

**Live app:** [anshumangaurav13.github.io/notemin](https://anshumangaurav13.github.io/notemin/)

---

## Why notemin?

- **Private by default** — Everything is stored locally in your browser's IndexedDB (`NotesProDB`). Nothing is uploaded anywhere.
- **Nothing to install** — Open the live link, or download `dist/notemin.html` and double-click it.
- **Made for real writing** — Split-screen editing, live preview, wiki-links, math, diagrams, task lists, and a knowledge graph in one clean interface.
- **You own your data** — Export any note as Markdown, standalone HTML, or PDF (via Print), or back up your entire vault as a single `.json` file.

---

## Features

- **Rich Markdown editor** — Headings, lists, tables (with visual size picker), footnotes, callouts (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`), syntax-highlighted code blocks, `==highlights==`, KaTeX math (`$$...$$`), and Mermaid diagrams.
- **Interactive checklists** — Click checkboxes right in Preview mode to toggle them in your Markdown.
- **Connections & organization** — Folders, `#tags`, pinned notes, Trash with recovery, `[[wiki-links]]` with autocomplete, and an interactive **Knowledge Graph** (`Ctrl/Cmd + G`).
- **Quick navigation** — Spotlight-style **Command Palette** (`Ctrl/Cmd + K`), `/` slash commands inside the editor, and in-note find (`Ctrl/Cmd + F`).
- **Attachments** — Drag and drop images or Markdown files straight into the editor; images are saved locally inside IndexedDB.
- **Version history** — Automatic/manual note snapshots (up to 15 per note) in the Inspector panel.
- **Templates** — Start from Blank, Meeting Notes, Daily Journal, Technical Spec, Research Paper, or Project Checklist.
- **Themes & mobile support** — Auto / Light / Dark appearance, 5 accent colors, 5 document reading themes (iOS Default, Academic, Editorial, Typewriter, Warm Paper), responsive sheets, thumb format bar, and swipe gestures on touch screens.

---

## Getting Started

### Option 1: Use it online
Visit **[https://anshumangaurav13.github.io/notemin/](https://anshumangaurav13.github.io/notemin/)**. That's it.

### Option 2: Run the prebuilt file locally
1. Download [`dist/notemin.html`](dist/notemin.html) from this repository.
2. Double-click it to open it in any modern browser.

### Option 3: Build from source
Requires Python 3 and Node.js (used by `build.py` for syntax checking).

```bash
git clone https://github.com/anshumangaurav13/notemin.git
cd notemin
python build.py
```

This compiles `src/` into `dist/notemin.html` and verifies the bundled JavaScript with `node --check`.

---

## Keyboard Shortcuts

Use `Cmd` on macOS or `Ctrl` on Windows/Linux.

| Shortcut | Action |
| :--- | :--- |
| `Mod + K` | Open Command Palette |
| `Mod + G` | Open Knowledge Graph |
| `Mod + N` | New note |
| `Mod + F` | Find in current note |
| `Mod + Shift + F` | Toggle Focus Mode |
| `Mod + \` | Toggle sidebar |
| `Mod + /` | Toggle formatting toolbar |
| `Mod + 1 / 2 / 3` | Switch to Edit / Split / Preview |
| `Mod + P` | Print / Save as PDF |
| `Mod + B` / `I` / `U` / `E` | Bold / Italic / Highlight / Inline code |
| `Mod + L` | Insert link |
| `Mod + Z` / `Mod + Shift + Z` | Undo / Redo (`Mod + Y` also redoes) |
| `Esc` | Close active modal or popover |

Inside the editor, type **`/`** for quick block commands or **`[[`** to link to another note.

---

## Backing Up Your Notes

Because notes are stored in your browser's local storage for a specific website address:
- Clearing site data in your browser will erase your notes.
- Notes saved on one browser, device, or URL do **not** automatically sync to another.

To back up or move your notes: click the **Share / Export** icon → **Export Vault (.json)**. To restore on another device or browser, use **Import .md or .json** from the sidebar footer or the Share menu.

---

## Offline Note

Your notes themselves are always stored locally, **but** the app currently loads a few libraries (`dexie`, `marked`, `katex`, `mermaid`, `lucide`) and optional Google Fonts from CDNs. An active internet connection is still recommended on first load until those dependencies are vendored locally.

---

## Project Structure

```text
notemin/
├── .github/workflows/pages.yml   # Builds and deploys to GitHub Pages
├── build.py                      # Bundles src/ into dist/notemin.html + runs node --check
├── dist/
│   └── notemin.html              # Single-file compiled app (staged as index.html on deploy)
├── legacy/
│   └── notemin.original.html     # Original baseline version
└── src/
    ├── index.html                # HTML shell with inline build placeholders
    ├── js/                       # Modular app code (db, editor, markdown, graph, export, ui…)
    └── styles/                   # CSS tokens, layout, editor, preview, overlays
```
