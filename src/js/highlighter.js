/* ==========================================================================
   Notes Pro — Lightweight Offline Syntax Highlighter
   Zero CDN dependencies; single-pass tokenizer avoiding nested replacements.
   ========================================================================== */

import { escapeHtml } from './utils.js';

const KEYWORDS_BY_FAMILY = {
  js: /\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|super|import|export|from|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|this|true|false|null|undefined|void|yield|static|get|set|type|interface|enum|implements|public|private|readonly|as)\b/,
  py: /\b(def|class|return|if|elif|else|for|while|break|continue|import|from|as|pass|raise|try|except|finally|with|lambda|yield|async|await|global|nonlocal|assert|del|True|False|None|and|or|not|in|is)\b/,
  sql: /\b(SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|DROP|ALTER|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP|BY|ORDER|ASC|DESC|LIMIT|OFFSET|AS|AND|OR|NOT|NULL|IS|IN|LIKE|DISTINCT|COUNT|SUM|AVG|MAX|MIN|INDEX|PRIMARY|KEY|FOREIGN|REFERENCES)\b/i,
  sh: /\b(if|then|else|elif|fi|for|do|done|while|case|esac|function|return|exit|export|local|echo|cd|ls|rm|cp|mv|mkdir|grep|awk|sed|cat|curl|git|npm|node|python|sudo|chmod)\b/,
  sys: /\b(fn|let|mut|pub|struct|enum|impl|trait|use|mod|match|if|else|for|while|loop|return|break|continue|where|async|await|move|ref|func|package|defer|go|chan|map|range|type|interface|int|int64|float64|string|bool|void|const|auto|true|false|nil|null|nullptr|sizeof|include|define)\b/
};

function resolveFamily(lang) {
  const l = String(lang || '').toLowerCase().trim();
  if (['js', 'jsx', 'ts', 'tsx', 'javascript', 'typescript', 'mjs', 'cjs'].includes(l)) return 'js';
  if (['py', 'python', 'py3'].includes(l)) return 'py';
  if (['sql', 'postgres', 'sqlite', 'mysql'].includes(l)) return 'sql';
  if (['sh', 'bash', 'zsh', 'shell', 'console', 'powershell', 'ps1'].includes(l)) return 'sh';
  if (['rs', 'rust', 'go', 'golang', 'c', 'cpp', 'cc', 'h', 'java', 'kotlin', 'swift', 'cs'].includes(l)) return 'sys';
  if (['json', 'jsonc'].includes(l)) return 'json';
  if (['html', 'xml', 'svg', 'htm'].includes(l)) return 'html';
  if (['css', 'scss', 'less'].includes(l)) return 'css';
  return 'plain';
}

function highlightHtml(code) {
  const re = /(<!--[\s\S]*?-->|<\/?[a-zA-Z][\w:-]*|\/>|>|[\w-]+(?=\s*=)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    out += escapeHtml(code.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('<!--')) out += `<span class="hl-comment">${escapeHtml(tok)}</span>`;
    else if (tok.startsWith('<')) out += `<span class="hl-keyword">${escapeHtml(tok)}</span>`;
    else if (tok === '>' || tok === '/>') out += `<span class="hl-keyword">${escapeHtml(tok)}</span>`;
    else if (tok.startsWith('"') || tok.startsWith("'")) out += `<span class="hl-string">${escapeHtml(tok)}</span>`;
    else out += `<span class="hl-prop">${escapeHtml(tok)}</span>`;
    last = re.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

function highlightCss(code) {
  const re = /(\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[0-9a-fA-F]{3,8}\b|[.#@][\w-]+|--[\w-]+|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|dvh|ms|s|deg)?\b|[\w-]+(?=\s*:))/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    out += escapeHtml(code.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('/*')) out += `<span class="hl-comment">${escapeHtml(tok)}</span>`;
    else if (tok.startsWith('"') || tok.startsWith("'")) out += `<span class="hl-string">${escapeHtml(tok)}</span>`;
    else if (tok.startsWith('--') || /:$/.test(code.slice(re.lastIndex).trimStart().charAt(0) === ':' ? ':' : '')) {
      out += `<span class="hl-prop">${escapeHtml(tok)}</span>`;
    } else if (/^\d/.test(tok) || /^#[0-9a-fA-F]{3,8}$/.test(tok)) {
      out += `<span class="hl-number">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith('.') || tok.startsWith('#') || tok.startsWith('@')) {
      out += `<span class="hl-keyword">${escapeHtml(tok)}</span>`;
    } else {
      out += `<span class="hl-prop">${escapeHtml(tok)}</span>`;
    }
    last = re.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

function highlightJson(code) {
  const re = /("(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(code)) !== null) {
    out += escapeHtml(code.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('"')) {
      const isKey = /^\s*:/.test(code.slice(re.lastIndex));
      out += `<span class="${isKey ? 'hl-prop' : 'hl-string'}">${escapeHtml(tok)}</span>`;
    } else if (tok === 'true' || tok === 'false' || tok === 'null') {
      out += `<span class="hl-keyword">${escapeHtml(tok)}</span>`;
    } else {
      out += `<span class="hl-number">${escapeHtml(tok)}</span>`;
    }
    last = re.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

export function highlightCode(code, lang) {
  const source = String(code ?? '');
  const family = resolveFamily(lang);
  if (family === 'plain') return escapeHtml(source);
  if (family === 'html') return highlightHtml(source);
  if (family === 'css') return highlightCss(source);
  if (family === 'json') return highlightJson(source);

  const kw = KEYWORDS_BY_FAMILY[family];
  const commentPattern = family === 'py' || family === 'sh'
    ? '#[^\\n]*'
    : family === 'sql'
      ? '--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/'
      : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/';

  const tokenRe = new RegExp(
    `(${commentPattern}|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`|\\b\\d+(?:\\.\\d+)?\\b|\\b[A-Z][a-zA-Z0-9_]*\\b|\\b[a-zA-Z_][a-zA-Z0-9_]*(?=\\s*\\()|\\b[a-zA-Z_][a-zA-Z0-9_]*\\b)`,
    'g'
  );

  let out = '';
  let last = 0;
  let m;
  while ((m = tokenRe.exec(source)) !== null) {
    out += escapeHtml(source.slice(last, m.index));
    const tok = m[0];
    if (
      (family === 'py' || family === 'sh') && tok.startsWith('#') ||
      (family === 'sql' && tok.startsWith('--')) ||
      tok.startsWith('//') || tok.startsWith('/*')
    ) {
      out += `<span class="hl-comment">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      out += `<span class="hl-string">${escapeHtml(tok)}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="hl-number">${escapeHtml(tok)}</span>`;
    } else if (kw.test(tok)) {
      out += `<span class="hl-keyword">${escapeHtml(tok)}</span>`;
    } else if (/^\s*\(/.test(source.slice(tokenRe.lastIndex))) {
      out += `<span class="hl-fn">${escapeHtml(tok)}</span>`;
    } else if (/^[A-Z]/.test(tok) && family !== 'sql') {
      out += `<span class="hl-type">${escapeHtml(tok)}</span>`;
    } else {
      out += escapeHtml(tok);
    }
    last = tokenRe.lastIndex;
  }
  out += escapeHtml(source.slice(last));
  return out;
}
