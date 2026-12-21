/* ==========================================================================
   Notes Pro — Interactive Force-Directed Knowledge Graph (Canvas 2D)
   Visualizes Notes, [[Wiki-Links]], and #Tags with drag, zoom, pan & hover.
   ========================================================================== */

import { AppState } from './state.js';
import { extractWikiLinks } from './utils.js';

export class KnowledgeGraph {
  constructor(canvas, { onOpenNote, onFilterTag }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onOpenNote = onOpenNote;
    this.onFilterTag = onFilterTag;

    this.nodes = [];
    this.edges = [];
    this.rafId = null;
    this.running = false;
    this.hovered = null;
    this.dragging = null;
    this.panning = false;
    this.panStart = { x: 0, y: 0 };
    this.cam = { x: 0, y: 0, zoom: 1 };
    this.movedDuringDrag = false;
    this.showTags = true;

    this.bindEvents();
  }

  build() {
    const activeNotes = AppState.notes.filter(n => !n.trashed);
    const noteByTitle = new Map();
    const nodes = [];
    const edges = [];

    const cx = 0;
    const cy = 0;
    activeNotes.forEach((n, i) => {
      const angle = (i / Math.max(1, activeNotes.length)) * Math.PI * 2;
      const r = 110 + (i % 3) * 38;
      const node = {
        id: `note:${n.id}`,
        noteId: n.id,
        type: 'note',
        label: n.title || 'Untitled Note',
        active: n.id === AppState.activeNoteId,
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        vx: 0,
        vy: 0,
        degree: 0
      };
      nodes.push(node);
      noteByTitle.set((n.title || '').trim().toLowerCase(), node);
    });

    // Wiki-link edges
    const edgeSet = new Set();
    for (const n of activeNotes) {
      const source = noteByTitle.get((n.title || '').trim().toLowerCase());
      if (!source) continue;
      for (const link of extractWikiLinks(n.content)) {
        const target = noteByTitle.get(link.toLowerCase());
        if (target && target.id !== source.id) {
          const key = [source.id, target.id].sort().join('|');
          if (!edgeSet.has(key)) {
            edgeSet.add(key);
            edges.push({ source, target, kind: 'link' });
            source.degree++;
            target.degree++;
          }
        }
      }
    }

    // Tag nodes & edges
    if (this.showTags) {
      const tagNodes = new Map();
      for (const n of activeNotes) {
        const source = noteByTitle.get((n.title || '').trim().toLowerCase());
        if (!source) continue;
        for (const tag of n.tags || []) {
          let tNode = tagNodes.get(tag);
          if (!tNode) {
            const angle = Math.random() * Math.PI * 2;
            tNode = {
              id: `tag:${tag}`,
              tag,
              type: 'tag',
              label: `#${tag}`,
              x: Math.cos(angle) * 200,
              y: Math.sin(angle) * 200,
              vx: 0,
              vy: 0,
              degree: 0
            };
            tagNodes.set(tag, tNode);
            nodes.push(tNode);
          }
          edges.push({ source, target: tNode, kind: 'tag' });
          source.degree++;
          tNode.degree++;
        }
      }
    }

    this.nodes = nodes;
    this.edges = edges;
    this.cam = { x: 0, y: 0, zoom: 1 };
  }

  start() {
    this.resize();
    this.build();
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this.step();
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    loop();
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, rect.width * dpr);
    this.canvas.height = Math.max(1, rect.height * dpr);
    this.width = rect.width;
    this.height = rect.height;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width / 2 - this.cam.x) / this.cam.zoom,
      y: (sy - this.height / 2 - this.cam.y) / this.cam.zoom
    };
  }

  findNodeAt(wx, wy) {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      const r = this.getNodeRadius(n) + 6;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  }

  getNodeRadius(n) {
    if (n.type === 'tag') return Math.min(11, 5 + n.degree * 1.1);
    return Math.min(18, 8 + n.degree * 1.8 + (n.active ? 2 : 0));
  }

  step() {
    const repulsion = 2400;
    const kCenter = 0.008;
    const damping = 0.84;

    // Pairwise repulsion
    for (let i = 0; i < this.nodes.length; i++) {
      const a = this.nodes[i];
      for (let j = i + 1; j < this.nodes.length; j++) {
        const b = this.nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distSq = dx * dx + dy * dy + 25;
        let force = repulsion / distSq;
        let dist = Math.sqrt(distSq);
        let fx = (dx / dist) * force;
        let fy = (dy / dist) * force;
        a.vx -= fx; a.vy -= fy;
        b.vx += fx; b.vy += fy;
      }
    }

    // Spring edges
    for (const e of this.edges) {
      const dx = e.target.x - e.source.x;
      const dy = e.target.y - e.source.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const desired = e.kind === 'link' ? 115 : 95;
      const strength = e.kind === 'link' ? 0.045 : 0.022;
      const force = (dist - desired) * strength;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      e.source.vx += fx; e.source.vy += fy;
      e.target.vx -= fx; e.target.vy -= fy;
    }

    // Integrate + gentle pull to center
    for (const n of this.nodes) {
      if (n === this.dragging) continue;
      n.vx -= n.x * kCenter;
      n.vy -= n.y * kCenter;
      n.vx *= damping;
      n.vy *= damping;
      n.x += Math.max(-8, Math.min(8, n.vx));
      n.y += Math.max(-8, Math.min(8, n.vy));
    }
  }

  draw() {
    const ctx = this.ctx;
    const cs = getComputedStyle(document.documentElement);
    const bg = cs.getPropertyValue('--ios-bg').trim() || '#F2F2F7';
    const text = cs.getPropertyValue('--ios-text').trim() || '#111114';
    const textSec = cs.getPropertyValue('--ios-text-secondary').trim() || '#5E5E66';
    const tint = cs.getPropertyValue('--ios-tint').trim() || '#D48A00';
    const sep = cs.getPropertyValue('--ios-separator').trim() || 'rgba(60,60,67,0.2)';
    const surface = cs.getPropertyValue('--ios-surface').trim() || '#FFFFFF';

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(this.width / 2 + this.cam.x, this.height / 2 + this.cam.y);
    ctx.scale(this.cam.zoom, this.cam.zoom);

    const connected = new Set();
    if (this.hovered) {
      connected.add(this.hovered.id);
      for (const e of this.edges) {
        if (e.source.id === this.hovered.id) connected.add(e.target.id);
        if (e.target.id === this.hovered.id) connected.add(e.source.id);
      }
    }

    // Draw Edges
    for (const e of this.edges) {
      const highlight = this.hovered && (e.source.id === this.hovered.id || e.target.id === this.hovered.id);
      const dimmed = this.hovered && !highlight;
      ctx.beginPath();
      ctx.moveTo(e.source.x, e.source.y);
      ctx.lineTo(e.target.x, e.target.y);
      if (e.kind === 'tag') ctx.setLineDash([4, 4]);
      else ctx.setLineDash([]);
      ctx.strokeStyle = highlight ? tint : sep;
      ctx.globalAlpha = dimmed ? 0.16 : highlight ? 0.9 : 0.7;
      ctx.lineWidth = highlight ? 2 : e.kind === 'link' ? 1.5 : 1;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw Nodes
    for (const n of this.nodes) {
      const r = this.getNodeRadius(n);
      const isFocused = !this.hovered || connected.has(n.id);
      ctx.globalAlpha = isFocused ? 1 : 0.22;

      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      if (n.type === 'tag') {
        ctx.fillStyle = surface;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = tint;
        ctx.stroke();
      } else {
        ctx.fillStyle = n.active || n === this.hovered ? tint : text;
        ctx.fill();
        if (n.active) {
          ctx.lineWidth = 3;
          ctx.strokeStyle = surface;
          ctx.stroke();
        }
      }

      // Label
      ctx.font = n.type === 'note'
        ? `${n.active || n === this.hovered ? 700 : 500} 12px "Inter Tight", -apple-system, sans-serif`
        : `500 11px "Inter Tight", -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = n.type === 'tag' ? textSec : text;
      const lbl = n.label.length > 26 ? n.label.slice(0, 24) + '...' : n.label;
      ctx.fillText(lbl, n.x, n.y + r + 5);
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  bindEvents() {
    window.addEventListener('resize', () => { if (this.running) this.resize(); });

    this.canvas.addEventListener('pointerdown', e => {
      const rect = this.canvas.getBoundingClientRect();
      const pt = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const node = this.findNodeAt(pt.x, pt.y);
      this.movedDuringDrag = false;
      this.canvas.setPointerCapture(e.pointerId);
      if (node) {
        this.dragging = node;
      } else {
        this.panning = true;
        this.panStart = { x: e.clientX - this.cam.x, y: e.clientY - this.cam.y };
      }
    });

    this.canvas.addEventListener('pointermove', e => {
      const rect = this.canvas.getBoundingClientRect();
      const pt = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      if (this.dragging) {
        this.dragging.x = pt.x;
        this.dragging.y = pt.y;
        this.dragging.vx = 0;
        this.dragging.vy = 0;
        this.movedDuringDrag = true;
      } else if (this.panning) {
        this.cam.x = e.clientX - this.panStart.x;
        this.cam.y = e.clientY - this.panStart.y;
        this.movedDuringDrag = true;
      } else {
        const hit = this.findNodeAt(pt.x, pt.y);
        this.hovered = hit;
        this.canvas.style.cursor = hit ? 'pointer' : 'grab';
      }
    });

    this.canvas.addEventListener('pointerup', e => {
      const clicked = !this.movedDuringDrag ? this.dragging : null;
      this.dragging = null;
      this.panning = false;
      try { this.canvas.releasePointerCapture(e.pointerId); } catch {}
      if (clicked) {
        if (clicked.type === 'note') this.onOpenNote?.(clicked.noteId);
        else if (clicked.type === 'tag') this.onFilterTag?.(clicked.tag);
      }
    });

    this.canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      this.cam.zoom = Math.max(0.4, Math.min(2.6, this.cam.zoom * factor));
    }, { passive: false });
  }
}
