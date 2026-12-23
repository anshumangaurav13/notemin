/* ==========================================================================
   notemin — Single Source of Truth for Preview Document Themes
   Every theme defines both Light and Dark mode rules in styles/preview.css
   and light-mode CSS variables here for standalone HTML exports.
   ========================================================================== */

export const DEFAULT_DOC_THEME = 'default';

export const DOC_THEMES = Object.freeze([
  // Classic & Editorial
  {
    id: 'default',
    label: 'Default',
    group: 'Editorial',
    icon: 'file-text',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #FFFFFF; --doc-text: #111114; --doc-text-secondary: #5E5E66; --doc-tint: #D48A00; --doc-border: #E5E5EA; --doc-code-bg: #F3F4F6; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 11px; --doc-line-height: 1.66;`
  },
  {
    id: 'academic',
    label: 'Academic',
    group: 'Editorial',
    icon: 'book-open',
    exportVars: `--doc-font: 'Merriweather', Georgia, serif; --doc-bg: #FCFBF7; --doc-text: #1B1A17; --doc-text-secondary: #58544B; --doc-tint: #8B1E24; --doc-border: #DFD9C9; --doc-code-bg: #F3EFE5; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 5px; --doc-line-height: 1.82;`
  },
  {
    id: 'notion',
    label: 'Editorial',
    group: 'Editorial',
    icon: 'align-left',
    exportVars: `--doc-font: -apple-system, BlinkMacSystemFont, 'Inter Tight', sans-serif; --doc-bg: #FFFFFF; --doc-text: #2F2E2B; --doc-text-secondary: #6F6D66; --doc-tint: #2F2E2B; --doc-border: #E8E7E4; --doc-code-bg: #F7F6F3; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 6px; --doc-line-height: 1.65;`
  },
  {
    id: 'typewriter',
    label: 'Typewriter',
    group: 'Editorial',
    icon: 'type',
    exportVars: `--doc-font: 'Courier Prime', Courier, monospace; --doc-bg: #F3F2EC; --doc-text: #222220; --doc-text-secondary: #5B5A53; --doc-tint: #1A3A8A; --doc-border: #3A3A35; --doc-code-bg: #E8E6DE; --doc-code-font: 'Courier Prime', monospace; --doc-radius: 2px; --doc-line-height: 1.6;`
  },
  {
    id: 'sepia',
    label: 'Warm Paper',
    group: 'Editorial',
    icon: 'scroll-text',
    exportVars: `--doc-font: 'Merriweather', Georgia, serif; --doc-bg: #F6EFE2; --doc-text: #3B2E22; --doc-text-secondary: #75604B; --doc-tint: #A3551F; --doc-border: #DFD2BD; --doc-code-bg: #ECE3D3; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 8px; --doc-line-height: 1.78;`
  },
  {
    id: 'newspaper',
    label: 'Broadsheet',
    group: 'Editorial',
    icon: 'newspaper',
    exportVars: `--doc-font: 'Merriweather', Georgia, serif; --doc-bg: #F8F7F4; --doc-text: #141413; --doc-text-secondary: #52504A; --doc-tint: #141413; --doc-border: #C9C5BB; --doc-code-bg: #ECEAE4; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 0px; --doc-line-height: 1.68;`
  },
  {
    id: 'swiss',
    label: 'Swiss Grid',
    group: 'Editorial',
    icon: 'layout-grid',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #FFFFFF; --doc-text: #0F0F10; --doc-text-secondary: #555558; --doc-tint: #D92B2B; --doc-border: #D4D4D8; --doc-code-bg: #F4F4F5; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 2px; --doc-line-height: 1.6;`
  },
  // Color Palettes
  {
    id: 'solarized',
    label: 'Solarized',
    group: 'Palettes',
    icon: 'sun-dim',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #FDF6E3; --doc-text: #586E75; --doc-text-secondary: #839496; --doc-tint: #268BD2; --doc-border: #E4DCBF; --doc-code-bg: #EEE8D5; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 6px; --doc-line-height: 1.68;`
  },
  {
    id: 'nord',
    label: 'Nord',
    group: 'Palettes',
    icon: 'snowflake',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #F4F6FA; --doc-text: #2E3440; --doc-text-secondary: #4C566A; --doc-tint: #5E81AC; --doc-border: #D8DEE9; --doc-code-bg: #E5E9F0; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 8px; --doc-line-height: 1.68;`
  },
  {
    id: 'gruvbox',
    label: 'Gruvbox',
    group: 'Palettes',
    icon: 'flame',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #FBF1C7; --doc-text: #3C3836; --doc-text-secondary: #665C54; --doc-tint: #AF3A03; --doc-border: #D5C4A1; --doc-code-bg: #EBDBB2; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 6px; --doc-line-height: 1.68;`
  },
  {
    id: 'catppuccin',
    label: 'Catppuccin',
    group: 'Palettes',
    icon: 'coffee',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #EFF1F5; --doc-text: #4C4F69; --doc-text-secondary: #6C6F85; --doc-tint: #8839EF; --doc-border: #CCD0DA; --doc-code-bg: #E6E9EF; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 10px; --doc-line-height: 1.68;`
  },
  {
    id: 'everforest',
    label: 'Everforest',
    group: 'Palettes',
    icon: 'trees',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #F8F5EB; --doc-text: #3F4C46; --doc-text-secondary: #6B786F; --doc-tint: #4A7C59; --doc-border: #DCE0D2; --doc-code-bg: #EFF1E6; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 8px; --doc-line-height: 1.7;`
  },
  {
    id: 'rosepine',
    label: 'Rosé Pine',
    group: 'Palettes',
    icon: 'flower-2',
    exportVars: `--doc-font: 'Merriweather', Georgia, serif; --doc-bg: #FAF4ED; --doc-text: #575279; --doc-text-secondary: #797593; --doc-tint: #B4637A; --doc-border: #DFDAD9; --doc-code-bg: #F2E9E1; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 10px; --doc-line-height: 1.76;`
  },
  {
    id: 'tokyonight',
    label: 'Tokyo Night',
    group: 'Palettes',
    icon: 'moon-star',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #E6E7ED; --doc-text: #343B58; --doc-text-secondary: #565F89; --doc-tint: #2959AA; --doc-border: #C9CCD8; --doc-code-bg: #D8DAE3; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 8px; --doc-line-height: 1.66;`
  },
  {
    id: 'dracula',
    label: 'Dracula',
    group: 'Palettes',
    icon: 'sparkles',
    exportVars: `--doc-font: 'Inter Tight', -apple-system, sans-serif; --doc-bg: #F8F8FA; --doc-text: #282A36; --doc-text-secondary: #5A5E75; --doc-tint: #7C3AED; --doc-border: #DCDDE8; --doc-code-bg: #EFEFF5; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 9px; --doc-line-height: 1.66;`
  },
  {
    id: 'terminal',
    label: 'Terminal',
    group: 'Palettes',
    icon: 'terminal',
    exportVars: `--doc-font: 'JetBrains Mono', ui-monospace, monospace; --doc-bg: #F2F6F2; --doc-text: #0F2A1A; --doc-text-secondary: #3D624B; --doc-tint: #0B7A3B; --doc-border: #B9CEC0; --doc-code-bg: #E4ECE5; --doc-code-font: 'JetBrains Mono', ui-monospace, monospace; --doc-radius: 3px; --doc-line-height: 1.6;`
  }
]);

const DOC_THEME_MAP = new Map(DOC_THEMES.map(t => [t.id, t]));

const LEGACY_THEME_ALIASES = Object.freeze({
  ios: DEFAULT_DOC_THEME
});

export function normalizeDocTheme(id) {
  if (!id || typeof id !== 'string') return DEFAULT_DOC_THEME;
  const mapped = LEGACY_THEME_ALIASES[id] || id;
  return DOC_THEME_MAP.has(mapped) ? mapped : DEFAULT_DOC_THEME;
}

export function getExportThemeVars(id) {
  const theme = DOC_THEME_MAP.get(normalizeDocTheme(id)) || DOC_THEME_MAP.get(DEFAULT_DOC_THEME);
  return theme.exportVars;
}

export function populateDocThemeSelect(selectEl) {
  if (!selectEl) return;
  const groups = new Map();
  for (const theme of DOC_THEMES) {
    if (!groups.has(theme.group)) groups.set(theme.group, []);
    groups.get(theme.group).push(theme);
  }
  selectEl.innerHTML = '';
  for (const [groupName, items] of groups.entries()) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = groupName;
    for (const item of items) {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.label;
      optgroup.appendChild(option);
    }
    selectEl.appendChild(optgroup);
  }
}
