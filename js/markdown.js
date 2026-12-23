/* ==========================================================================
   notemin — Extended Markdown Renderer
   Supports GFM, Footnotes, KaTeX, Mermaid, Callouts, ==Mark==, [[WikiLinks]],
   Inline #Tags, Interactive Task Lists, Syntax Highlighting & Local Images.
   ========================================================================== */

import { AppState } from './state.js';
import { escapeHtml, slugify } from './utils.js';
import { highlightCode } from './highlighter.js';

const CALLOUT_META = {
  NOTE: { icon: 'info', label: 'Note', cls: 'callout-note' },
  TIP: { icon: 'lightbulb', label: 'Tip', cls: 'callout-tip' },
  IMPORTANT: { icon: 'bookmark', label: 'Important', cls: 'callout-important' },
  WARNING: { icon: 'triangle-alert', label: 'Warning', cls: 'callout-warning' },
  CAUTION: { icon: 'octagon-alert', label: 'Caution', cls: 'callout-caution' }
};

let configured = false;
let headingSlugCounts = new Map();
let taskCounter = 0;

function ensureMarkedConfigured() {
  if (configured || typeof marked === 'undefined') return;
  configured = true;

  marked.setOptions({ gfm: true, breaks: true });
  if (typeof markedFootnote === 'function') {
    marked.use(markedFootnote());
  }
  if (typeof markedKatex === 'function') {
    marked.use(markedKatex({ throwOnError: false }));
  }

  marked.use({
    renderer: {
      heading(arg1, arg2) {
        const isObj = typeof arg1 === 'object' && arg1 !== null;
        const rawText = isObj ? (this.parser.parseInline(arg1.tokens)) : arg1;
        const level = isObj ? arg1.depth : arg2;
        const plain = rawText.replace(/<[^>]+>/g, '');
        let id = slugify(plain);
        const count = headingSlugCounts.get(id) || 0;
        headingSlugCounts.set(id, count + 1);
        if (count > 0) id = `${id}-${count}`;
        return `<h${level} id="${id}">${rawText}</h${level}>\n`;
      },

      image(href, title, text) {
        const link = typeof href === 'object' ? href.href : href;
        const altText = typeof href === 'object' ? href.text : text;
        const imgTitle = typeof href === 'object' ? href.title : title;

        let src = link || '';
        if (src.startsWith('local:')) {
          const id = parseInt(src.split(':')[1], 10);
          const cached = AppState.imageCache.get(id);
          if (cached) src = cached;
          else {
            return `<span class="wiki-link missing">Missing image attachment (${escapeHtml(altText || id)})</span>`;
          }
        }
        return `<img src="${escapeHtml(src)}" alt="${escapeHtml(altText || '')}" title="${escapeHtml(imgTitle || '')}" loading="lazy" data-lightbox="true">`;
      },

      code(arg1, arg2) {
        const isObj = typeof arg1 === 'object' && arg1 !== null;
        const code = isObj ? arg1.text : arg1;
        const lang = (isObj ? arg1.lang : arg2) || '';
        const cleanLang = lang.trim().split(/\s+/)[0].toLowerCase();

        if (cleanLang === 'mermaid') {
          const encoded = escapeHtml(code);
          return `<div class="mermaid-wrap" data-mermaid="${encodeURIComponent(code)}"><pre class="mermaid-fallback">${encoded}</pre></div>\n`;
        }

        const label = cleanLang || 'text';
        const highlighted = highlightCode(code, cleanLang);
        return `
          <div class="code-block-wrap">
            <div class="code-block-header">
              <span>${escapeHtml(label)}</span>
              <button type="button" class="code-copy-btn" data-copy-code="true" title="Copy code">
                <i data-lucide="copy"></i><span>Copy</span>
              </button>
            </div>
            <pre><code class="language-${escapeHtml(label)}">${highlighted}</code></pre>
          </div>\n`;
      },

      table(arg1, arg2) {
        if (typeof arg1 === 'object' && arg1 !== null) {
          // Use marked's built-in table markup wrapped in scroll container
          let headerHtml = '<tr>';
          for (let i = 0; i < arg1.header.length; i++) {
            const cell = arg1.header[i];
            const align = arg1.align?.[i] ? ` style="text-align:${arg1.align[i]}"` : '';
            headerHtml += `<th${align}>${this.parser.parseInline(cell.tokens)}</th>`;
          }
          headerHtml += '</tr>';

          let bodyHtml = '';
          for (const row of arg1.rows) {
            bodyHtml += '<tr>';
            for (let i = 0; i < row.length; i++) {
              const cell = row[i];
              const align = arg1.align?.[i] ? ` style="text-align:${arg1.align[i]}"` : '';
              bodyHtml += `<td${align}>${this.parser.parseInline(cell.tokens)}</td>`;
            }
            bodyHtml += '</tr>';
          }
          return `<div class="table-scroll"><table><thead>${headerHtml}</thead><tbody>${bodyHtml}</tbody></table></div>\n`;
        }
        return `<div class="table-scroll"><table><thead>${arg1}</thead><tbody>${arg2}</tbody></table></div>\n`;
      },

      blockquote(arg1) {
        const isObj = typeof arg1 === 'object' && arg1 !== null;
        const inner = isObj ? this.parser.parse(arg1.tokens) : arg1;
        const match = inner.match(/^\s*<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s*<br\s*\/?>|\s+)?([\s\S]*)/i);
        if (match) {
          const key = match[1].toUpperCase();
          const meta = CALLOUT_META[key];
          const bodyHtml = `<p>${match[2]}`;
          return `
            <div class="callout ${meta.cls}">
              <div class="callout-title"><i data-lucide="${meta.icon}"></i><span>${meta.label}</span></div>
              <div class="callout-body">${bodyHtml}</div>
            </div>\n`;
        }
        return `<blockquote>${inner}</blockquote>\n`;
      },

      listitem(arg1) {
        const isObj = typeof arg1 === 'object' && arg1 !== null;
        if (isObj && arg1.task) {
          const idx = taskCounter++;
          const checked = Boolean(arg1.checked);
          // Parse item content without leading checkbox token
          const contentTokens = arg1.tokens.filter((t, i) => !(i === 0 && t.type === 'checkbox'));
          let textHtml = '';
          if (contentTokens.length === 1 && contentTokens[0].type === 'text' && contentTokens[0].tokens) {
            textHtml = this.parser.parseInline(contentTokens[0].tokens);
          } else {
            textHtml = this.parser.parse(contentTokens);
          }
          return `<li class="task-item ${checked ? 'checked' : ''}"><input type="checkbox" data-task-index="${idx}" ${checked ? 'checked' : ''}><span class="task-text">${textHtml}</span></li>\n`;
        }
        return false;
      }
    }
  });
}

/* Safe inline preprocessing outside fenced & inline code blocks */
function preprocessInlineSyntax(markdown, existingTitlesSet) {
  const segments = [];
  const fenceRe = /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]*?\$\$)/g;
  let last = 0;
  let m;

  while ((m = fenceRe.exec(markdown)) !== null) {
    segments.push({ text: markdown.slice(last, m.index), code: false });
    segments.push({ text: m[0], code: true });
    last = fenceRe.lastIndex;
  }
  segments.push({ text: markdown.slice(last), code: false });

  return segments.map(seg => {
    if (seg.code) return seg.text;
    let s = seg.text;

    // Highlight syntax: ==important==
    s = s.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');

    // Wiki-links: [[Note Title]] or [[Note Title|Display Alias]]
    s = s.replace(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g, (_, rawTarget, rawAlias) => {
      const target = rawTarget.trim();
      const label = (rawAlias || target).trim();
      const exists = existingTitlesSet.has(target.toLowerCase());
      const cls = exists ? 'wiki-link' : 'wiki-link missing';
      return `<a href="#wiki" class="${cls}" data-wiki-target="${escapeHtml(target)}" title="${exists ? 'Open note' : 'Create note'}: ${escapeHtml(target)}">${escapeHtml(label)}</a>`;
    });

    // Inline #tags (avoid headings & HTML entities & URLs)
    s = s.replace(/(^|[\s(,])#([a-zA-Z][a-zA-Z0-9_/-]{0,28})\b/g, (full, prefix, tag) => {
      return `${prefix}<span class="inline-tag" data-filter-tag="${escapeHtml(tag.toLowerCase())}">#${escapeHtml(tag)}</span>`;
    });

    return s;
  }).join('');
}

export function renderMarkdown(markdown, { forExport = false } = {}) {
  if (typeof marked === 'undefined') {
    return `<pre class="mermaid-fallback">${escapeHtml(String(markdown ?? ''))}</pre>`;
  }
  ensureMarkedConfigured();
  headingSlugCounts = new Map();
  taskCounter = 0;

  const existingTitles = new Set(
    AppState.notes
      .filter(n => !n.trashed)
      .map(n => String(n.title || '').trim().toLowerCase())
  );

  let source = String(markdown ?? '');
  if (forExport) {
    // Re-inject embedded images directly for standalone export
    source = source.replace(/\]\(local:(\d+)\)/g, (match, idStr) => {
      const base64 = AppState.imageCache.get(parseInt(idStr, 10));
      return base64 ? `](${base64})` : match;
    });
  }

  const processed = preprocessInlineSyntax(source, existingTitles);
  return marked.parse(processed);
}

/* Render Mermaid diagrams when the local Mermaid bundle is available */
let mermaidSeq = 0;
export async function hydrateMermaidDiagrams(container) {
  const blocks = container.querySelectorAll('.mermaid-wrap[data-mermaid]');
  if (!blocks.length) return;
  if (typeof window.mermaid === 'undefined') return;

  const isDark =
    document.documentElement.getAttribute('data-theme') === 'dark' ||
    (!document.documentElement.hasAttribute('data-theme') &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  try {
    window.mermaid.initialize({
      startOnLoad: false,
      theme: isDark ? 'dark' : 'default',
      securityLevel: 'strict',
      fontFamily: 'Inter Tight, -apple-system, sans-serif'
    });
  } catch {
    return;
  }

  for (const block of blocks) {
    const code = decodeURIComponent(block.dataset.mermaid || '').trim();
    const id = `mmd-${++mermaidSeq}`;
    try {
      const { svg } = await window.mermaid.render(id, code);
      block.innerHTML = svg;
      block.dataset.mermaidRendered = 'true';
    } catch (err) {
      console.warn('Mermaid render error:', err?.message || err);
      block.innerHTML = `<pre class="mermaid-fallback">${escapeHtml(code)}</pre>`;
    }
  }
}
