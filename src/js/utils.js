/* ==========================================================================
   Notes Pro — Pure Utilities (Escaping, Parsing, Formatting, Compression)
   ========================================================================== */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => HTML_ESCAPE_MAP[ch]);
}

export function slugify(text) {
  return String(text ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') || 'section';
}

export function sanitizeFilename(name) {
  return String(name ?? 'note')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 64) || 'document';
}

export function formatRelativeTime(timestamp) {
  if (!timestamp) return '';
  const diff = Date.now() - timestamp;
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day === 1) return 'Yesterday';
  if (day < 7) return `${day}d ago`;
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatTodayISO() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function stripMarkdown(md) {
  return String(md ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[\[([^|\]]+)\|?([^\]]*)\]\]/g, (_, target, alias) => alias || target)
    .replace(/^\s*>\s*\[![A-Z]+\]\s*/gm, '')
    .replace(/^[#>*\-+\d.]+\s+/gm, '')
    .replace(/[*_~=`]/g, '')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getSnippet(content, maxLen = 88) {
  const lines = String(content ?? '').split('\n');
  // Skip first heading line so snippet complements title
  const bodyLines = lines[0]?.trim().startsWith('#') ? lines.slice(1) : lines;
  const plain = stripMarkdown(bodyLines.join('\n'));
  if (!plain) return 'No additional text';
  return plain.length > maxLen ? plain.slice(0, maxLen).trim() + '...' : plain;
}

export function deriveTitleFromContent(content) {
  const lines = String(content ?? '').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === '#') continue;
    const cleaned = trimmed
      .replace(/^#{1,6}\s+/, '')
      .replace(/\[\[([^|\]]+)\|?([^\]]*)\]\]/g, (_, t, a) => a || t)
      .replace(/[*_~`]/g, '')
      .trim();
    if (cleaned) return cleaned.slice(0, 64);
  }
  return 'Untitled Note';
}

/* Strip fenced & inline code so tag/link extractors ignore code samples */
function stripCodeRegions(md) {
  return String(md ?? '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]+`/g, '');
}

export function extractTags(content) {
  const clean = stripCodeRegions(content);
  const tags = new Set();
  // Match #tag preceded by start or whitespace (ignore headings and hex colors)
  const regex = /(?:^|[\s(,])#([a-zA-Z][a-zA-Z0-9_/-]{0,28})/g;
  let match;
  while ((match = regex.exec(clean)) !== null) {
    const tag = match[1].toLowerCase();
    if (tag.length > 0) tags.add(tag);
  }
  return Array.from(tags);
}

export function extractWikiLinks(content) {
  const clean = stripCodeRegions(content);
  const links = new Set();
  const regex = /\[\[([^|\]]+)(?:\|[^\]]+)?\]\]/g;
  let match;
  while ((match = regex.exec(clean)) !== null) {
    const target = match[1].trim();
    if (target) links.add(target);
  }
  return Array.from(links);
}

export function extractHeadings(content) {
  const lines = String(content ?? '').split('\n');
  const headings = [];
  let inFence = false;
  const slugCounts = new Map();

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (m) {
      const level = m[1].length;
      const text = m[2].replace(/[*_~`]/g, '').trim();
      let id = slugify(text);
      const count = slugCounts.get(id) || 0;
      slugCounts.set(id, count + 1);
      if (count > 0) id = `${id}-${count}`;
      headings.push({ level, text, id });
    }
  }
  return headings;
}

export function getTaskProgress(content) {
  const clean = stripCodeRegions(content);
  const matches = clean.match(/^\s*[-*+]\s+\[([ xX])\]/gm);
  if (!matches) return { done: 0, total: 0 };
  const total = matches.length;
  const done = matches.filter(m => /\[[xX]\]/.test(m)).length;
  return { done, total };
}

export function getDocStats(content) {
  const raw = String(content ?? '');
  const plain = stripMarkdown(raw);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const chars = raw.length;
  const charsNoSpaces = raw.replace(/\s/g, '').length;
  const paragraphs = raw.split(/\n\s*\n/).filter(p => p.trim().length > 0).length;
  const readMin = Math.max(1, Math.ceil(words / 220));
  const tasks = getTaskProgress(raw);
  return { words, chars, charsNoSpaces, paragraphs, readMin, tasks };
}

export function toggleTaskInMarkdown(markdown, taskIndex) {
  const lines = String(markdown ?? '').split('\n');
  let inFence = false;
  let current = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = lines[i].match(/^(\s*[-*+]\s+\[)([ xX])(\].*)$/);
    if (match) {
      if (current === taskIndex) {
        const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
        lines[i] = `${match[1]}${nextMark}${match[3]}`;
        return lines.join('\n');
      }
      current++;
    }
  }
  return markdown;
}

/* Compress large uploaded/pasted images cleanly while preserving crisp quality */
export function compressImageFile(file, maxDim = 1600, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const dataUrl = reader.result;
      // Skip resizing for GIF/SVG to preserve animation/vectors
      if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        if (img.width <= maxDim && img.height <= maxDim && dataUrl.length < 700_000) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outType = file.type === 'image/png' && dataUrl.length < 1_500_000 ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(outType, quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function debounce(fn, ms) {
  let timer;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => clearTimeout(timer);
  return wrapped;
}
