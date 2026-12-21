/* ==========================================================================
   Notes Pro — Note Templates & Starter Welcome Vault
   ========================================================================== */

import { formatTodayISO } from './utils.js';

export const NOTE_TEMPLATES = [
  {
    id: 'blank',
    name: 'Blank Note',
    icon: 'file',
    description: 'Clean empty canvas ready for writing.',
    folder: 'General',
    content: () => `# Untitled Note\n\n`
  },
  {
    id: 'meeting',
    name: 'Meeting Notes',
    icon: 'users',
    description: 'Agenda, attendees, decisions, and action items.',
    folder: 'Work',
    content: () => `# Meeting Notes — ${formatTodayISO()}

#meeting #work

**Attendees:** 
**Goal:** 

## Agenda
- Review progress since last sync
- Discuss blockers and open questions
- Confirm next steps and owners

## Decisions
> [!IMPORTANT]
> Summarize key decisions agreed upon during the meeting.

## Action Items
- [ ] Draft follow-up summary
- [ ] Share updated timeline with team
- [ ] Schedule next checkpoint
`
  },
  {
    id: 'journal',
    name: 'Daily Journal',
    icon: 'sun',
    description: 'Top priorities, notes, and evening reflection.',
    folder: 'Personal',
    content: () => `# Daily Log — ${formatTodayISO()}

#journal #daily

## Top 3 Priorities
- [ ] Priority one
- [ ] Priority two
- [ ] Priority three

## Scratchpad
Capture quick thoughts, links, or ideas here.

## Reflection
- **Highlight of the day:** 
- **What I learned:** 
- **Tomorrow's focus:** 
`
  },
  {
    id: 'spec',
    name: 'Technical Spec',
    icon: 'cpu',
    description: 'Architecture, API flow diagram, and rollout checklist.',
    folder: 'Work',
    content: () => `# Technical Specification

#spec #engineering

## Overview
Describe the problem, user impact, and core design goals.

## Architecture

\`\`\`mermaid
flowchart LR
  Client[iOS Client] --> Store[(IndexedDB)]
  Client --> Parser[Markdown Engine]
  Parser --> View[Live Preview]
\`\`\`

## Data Model

| Field | Type | Description |
| :--- | :--- | :--- |
| \`id\` | integer | Auto-increment primary key |
| \`title\` | string | Display title |
| \`updatedAt\` | timestamp | Last modified epoch ms |

## Rollout Checklist
- [ ] Implement core state transitions
- [ ] Add error handling and offline fallback
- [ ] Verify mobile and dark mode layouts
`
  },
  {
    id: 'research',
    name: 'Research Paper',
    icon: 'book-open',
    description: 'Structured note with KaTeX math, citations, and footnotes.',
    folder: 'Research',
    content: () => `# Research Note

#research #notes

## Abstract
Concise summary of the hypothesis, method, and core findings.[^1]

## Mathematical Model

$$
\\mathcal{L}(\\theta) = \\frac{1}{N} \\sum_{i=1}^{N} \\left( y_i - f_\\theta(x_i) \\right)^2 + \\lambda \\|\\theta\\|_2^2
$$

## Key Findings
> [!NOTE]
> Highlight the most surprising or actionable insight here.

- ==Main claim== backed by empirical data
- Open limitation to revisit later

## Follow-Up Reading
- [[Welcome to Notes Pro]]

[^1]: Add primary paper or dataset citation here.
`
  },
  {
    id: 'kanban',
    name: 'Project Checklist',
    icon: 'list-checks',
    description: 'Track milestones, deliverables, and risks.',
    folder: 'Work',
    content: () => `# Project Roadmap

#project #planning

## Phase 1: Foundation
- [x] Scope requirements and constraints
- [ ] Design core interface architecture
- [ ] Build prototype

## Phase 2: Polish
- [ ] Audit accessibility and contrast
- [ ] Test offline persistence
- [ ] Prepare release notes

> [!TIP]
> Click any circle checkbox in Preview mode to toggle it directly inside your Markdown.
`
  }
];

export const STARTER_NOTES = [
  {
    title: 'Welcome to Notes Pro',
    folder: 'General',
    pinned: 1,
    titleLocked: true,
    content: `# Welcome to Notes Pro

A fast, offline-first Markdown workspace designed with authentic iOS clarity. Everything stays locally in your browser via IndexedDB. #guide #welcome

> [!TIP]
> Press \`⌘K\` (or \`Ctrl+K\`) anytime to open the **Command Palette**, search across every note, jump to headings, or switch themes.

## Try These Features

- **Interactive tasks:** Click the circular checkboxes right here in Preview!
- **Slash commands:** Type \`/\` in the editor to insert headings, callouts, tables, diagrams, or math.
- **Connected notes:** Type \`[[\` to link notes together, like [[Keyboard Shortcuts]] or [[Math & Diagrams]].
- **Knowledge Graph:** Press \`⌘G\` to explore your notes and \`#tags\` visually.
- **Highlights & Callouts:** Wrap text in \`==double equals==\` for ==instant emphasis==.

## Quick Checklist
- [x] Open Notes Pro
- [ ] Click this checkbox in Preview mode
- [ ] Try \`⌘K\` to jump between notes
- [ ] Open the Inspector drawer on the right for Outline & Version History
- [ ] Pick an accent color in the sidebar footer

## Code with Built-in Highlighting

\`\`\`javascript
// Zero-dependency offline syntax highlighter
function greet(name) {
  const message = \`Ready to write, \${name}.\`;
  return { message, timestamp: Date.now() };
}
\`\`\`

## Math & Flowcharts

Inline math like $E = mc^2$ and block equations render with KaTeX:

$$
\\int_{0}^{\\infty} e^{-x^2} \\, dx = \\frac{\\sqrt{\\pi}}{2}
$$

\`\`\`mermaid
flowchart LR
  Write[Write Markdown] --> Sync[(IndexedDB)]
  Sync --> Link[Wiki-Links & Tags]
  Link --> Graph[Knowledge Graph]
\`\`\`

Footnotes work smoothly too.[^1]

[^1]: Every note, image attachment, and version snapshot exports cleanly as Markdown, standalone HTML, PDF, or a full JSON vault backup.
`
  },
  {
    title: 'Keyboard Shortcuts',
    folder: 'General',
    pinned: 0,
    titleLocked: true,
    content: `# Keyboard Shortcuts

Quick reference to keep your hands on the keyboard. Linked from [[Welcome to Notes Pro]]. #guide #productivity

| Shortcut | Action |
| :--- | :--- |
| \`⌘ / Ctrl + K\` | Open Command Palette |
| \`⌘ / Ctrl + N\` | Create new note |
| \`⌘ / Ctrl + G\` | Open Knowledge Graph |
| \`⌘ / Ctrl + F\` | Find inside current note |
| \`⌘ / Ctrl + B\` | Bold selection |
| \`⌘ / Ctrl + I\` | Italic selection |
| \`⌘ / Ctrl + E\` | Inline code |
| \`⌘ / Ctrl + U\` | ==Highlight== selection |
| \`⌘ / Ctrl + \\\\\` | Toggle sidebar |
| \`⌘ / Ctrl + Shift + F\` | Toggle Focus Mode |
| \`⌘ / Ctrl + 1 / 2 / 3\` | Edit / Split / Preview view |
| \`Tab / Shift + Tab\` | Indent / unindent lines |

> [!NOTE]
> Inside the editor, press \`/\` to trigger Slash Commands or \`[[\` to autocomplete links to other notes.
`
  },
  {
    title: 'Math & Diagrams',
    folder: 'Research',
    pinned: 0,
    titleLocked: true,
    content: `# Math & Diagrams

Reference playground for KaTeX formulas and Mermaid diagrams. #research #math #guide

Back to [[Welcome to Notes Pro]].

## Euler's Identity

$$
e^{i\\pi} + 1 = 0
$$

## Quadratic Formula

$$
x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
$$

## Sample Architecture Diagram

\`\`\`mermaid
sequenceDiagram
  actor U as User
  participant E as Editor
  participant P as Parser
  participant V as Preview
  participant D as IndexedDB
  U->>E: Type Markdown
  E->>P: Parse GFM and KaTeX
  P->>V: Render live pane
  E->>D: Auto-save note
\`\`\`

> [!IMPORTANT]
> Export to standalone \`.html\` preserves your chosen document theme, syntax highlighting, callouts, and KaTeX styling.
`
  }
];
