# notemin

A fast, local-first Markdown notes app that lives in your browser. No accounts, no servers, no subscriptions — your notes stay on your device.

**Live app:** [anshumangaurav13.github.io/notemin](https://anshumangaurav13.github.io/notemin/)

---

## Why notemin?

- **Private by default** — Everything is stored locally in your browser's IndexedDB (`NotesProDB`). Nothing is uploaded anywhere.
- **Works fully offline** — Installable PWA with a Service Worker and locally vendored libraries. After your first visit, zero internet connection is required.
- **No build step** — Standard HTML, CSS, and native ES modules served straight to the browser.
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
- **Themes & mobile support** — Auto / Light / Dark appearance, 5 accent colors, 16 dual-mode document reading themes (Default, Academic, Editorial, Typewriter, Warm Paper, Broadsheet, Swiss Grid, Solarized, Nord, Gruvbox, Catppuccin, Everforest, Rosé Pine, Tokyo Night, Dracula, Terminal), responsive sheets, thumb format bar, and swipe gestures on touch screens.

---

## Getting Started

### Option 1: Use it online
Visit **[https://anshumangaurav13.github.io/notemin/](https://anshumangaurav13.github.io/notemin/)**. That's it.

### Option 2: Run locally
Because `notemin` uses native ES modules (`<script type="module">`), serve the folder over a local HTTP server rather than opening `index.html` via `file://`:

```bash
git clone https://github.com/anshumangaurav13/notemin.git
cd notemin
python3 -m http.server 8000
```

Then open **http://localhost:8000** in your browser. (VS Code Live Server or `npx serve` also work.)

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

## Offline & Install as an App

After visiting the live link once, `notemin` caches itself locally via a Service Worker (`sw.js`) and runs completely offline — including Markdown rendering, icons, KaTeX math (+ `woff2` fonts), and Mermaid diagrams. All third-party libraries are pinned and vendored under `vendor/`, with zero external font or CDN requests on load:

- `marked` `18.4.4`, `marked-footnote` `1.4.0`, `marked-katex-extension` `5.1.13`
- `dexie` `4.4.7`, `katex` `0.16.8` (`woff2` fonts only), `lucide` `1.96.0`, `mermaid` `11.17.2`

To install it like a native app:
- **Desktop (Chrome / Edge):** Click the install icon in the address bar.
- **Safari (mobile):** Tap **Share → Add to Home Screen**.
- **Android (Chrome):** Tap **⋮ → Install app**.

---

## Project Structure

```text
notemin/
├── .github/workflows/pages.yml   # Checks syntax, verifies SW assets, deploys to GitHub Pages
├── index.html                    # App shell linking CSS, manifest, vendor libs, and ES modules
├── manifest.webmanifest          # PWA manifest
├── sw.js                         # Offline-first Service Worker (cache-first vendor, SWR app code)
├── icons/                        # SVG + PNG app icons (including maskable & apple-touch-icon)
├── js/                           # Native ES modules (db, editor, markdown, graph, export, ui…)
├── styles/                       # Modular CSS (tokens, layout, editor, preview, overlays)
├── vendor/                       # Locally vendored, pinned JS/CSS/font dependencies
└── legacy/
    └── notemin.original.html     # Original single-file baseline
```
