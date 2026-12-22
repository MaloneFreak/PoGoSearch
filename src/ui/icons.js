// Crisp inline SVG icons for PoGoSearch UI (no external icon CDN required for offline PWA).

const ICON_PATHS = {
  brand: `<rect x="2" y="2" width="36" height="36" rx="10" fill="#0F766E"/>
    <circle cx="18.5" cy="18.5" r="10.2" stroke="#FFFFFF" stroke-width="2.6" fill="none"/>
    <path d="M11.7 17.3A7 7 0 0 1 25.3 17.3H21.6A3.4 3.4 0 0 0 15.4 17.3H11.7Z" fill="#EF4444"/>
    <path d="M11.7 19.7A7 7 0 0 0 25.3 19.7H21.6A3.4 3.4 0 0 1 15.4 19.7H11.7Z" fill="#FFFFFF"/>
    <circle cx="18.5" cy="18.5" r="2.2" fill="#FFFFFF" stroke="#0F766E" stroke-width="1.3"/>
    <path d="M26 26L31.4 31.4" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>`,
  builder: `<path d="M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8L12 14.6l-5 3.6 1.9-5.8L4 8.8h6.1z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`,
  sliders: `<line x1="4" y1="6" x2="20" y2="6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="9" cy="6" r="2.4" fill="var(--surface)" stroke="currentColor" stroke-width="1.9"/>
    <line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="15" cy="12" r="2.4" fill="var(--surface)" stroke="currentColor" stroke-width="1.9"/>
    <line x1="4" y1="18" x2="20" y2="18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <circle cx="8" cy="18" r="2.4" fill="var(--surface)" stroke="currentColor" stroke-width="1.9"/>`,
  csv: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>
    <polyline points="14 2 14 8 20 8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>
    <line x1="8" y1="13" x2="16" y2="13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="8" y1="17" x2="16" y2="17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  presets: `<rect x="3" y="3" width="8" height="8" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <rect x="13" y="3" width="8" height="8" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <rect x="3" y="13" width="8" height="8" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <rect x="13" y="13" width="8" height="8" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/>`,
  saved: `<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`,
  copy: `<rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.9" fill="none"/>
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>`,
  check: `<polyline points="4 12.5 9.5 18 20 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  x: `<line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
    <line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>`,
  trash: `<polyline points="3 6 5 6 21 6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 0V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  undo: `<polyline points="9 14 4 9 9 4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M20 20v-7a4 4 0 0 0-4-4H4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  share: `<circle cx="18" cy="5" r="3" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <circle cx="6" cy="12" r="3" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <circle cx="18" cy="19" r="3" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" stroke="currentColor" stroke-width="1.8"/>
    <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" stroke="currentColor" stroke-width="1.8"/>`,
  sun: `<circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="1.9" fill="none"/>
    <line x1="12" y1="2.5" x2="12" y2="5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="12" y1="19" x2="12" y2="21.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="4.2" y1="4.2" x2="6" y2="6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="18" y1="18" x2="19.8" y2="19.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="2.5" y1="12" x2="5" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="19" y1="12" x2="21.5" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="4.2" y1="19.8" x2="6" y2="18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <line x1="18" y1="6" x2="19.8" y2="4.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`,
  moon: `<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" fill="none"/>`,
  upload: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>
    <polyline points="17 8 12 3 7 8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <line x1="12" y1="3" x2="12" y2="15" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`,
  download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>
    <polyline points="7 10 12 15 17 10" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <line x1="12" y1="15" x2="12" y2="3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`,
  search: `<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.9" fill="none"/>
    <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  translate: `<path d="M5 8h10M10 4v4m-3 0c0 4 2.5 7 6 9m-1-9c0 4-2.5 7-6 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M14 20l3.5-9L21 20m-6-3h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  shield: `<path d="M12 2l8 3.5v6c0 5-3.4 9-8 10.5C7.4 20.5 4 16.5 4 11.5v-6L12 2z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" fill="none"/>`,
  star: `<polygon points="12 2 15 8.6 22 9.3 16.8 14 18.2 21 12 17.3 5.8 21 7.2 14 2 9.3 9 8.6 12 2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`,
  sparkles: `<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/>
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" fill="currentColor"/>`,
  target: `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <circle cx="12" cy="12" r="5" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <circle cx="12" cy="12" r="1.5" fill="currentColor"/>`,
  compass: `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <polygon points="16 8 10 10 8 16 14 14 16 8" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/>`,
  zap: `<polygon points="13 2 3 14 11 14 10 22 21 10 13 10 13 2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`,
  repeat: `<polyline points="17 2 21 6 17 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M3 11V9a3 3 0 0 1 3-3h15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <polyline points="7 22 3 18 7 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M21 13v2a3 3 0 0 1-3 3H3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>`,
  flame: `<path d="M12 2c1 4 6 6.5 6 12a6 6 0 1 1-12 0c0-2.8 1.6-5.2 3.2-6.8-.1 1.6.7 2.8 1.8 3.2-.5-2.6.1-5.8 1-8.4z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`,
  warning: `<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>
    <line x1="12" y1="9" x2="12" y2="13.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <circle cx="12" cy="17" r="1" fill="currentColor"/>`,
  heart: `<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`,
  gift: `<rect x="3" y="8" width="18" height="4" rx="1" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <line x1="12" y1="8" x2="12" y2="21" stroke="currentColor" stroke-width="1.8"/>
    <path d="M12 8C10 3.5 6.5 4.5 7 7c.3 1.4 2.5 1 5 1zm0 0c2-4.5 5.5-3.5 5-1-.3 1.4-2.5 1-5 1z" stroke="currentColor" stroke-width="1.6" fill="none"/>`,
  chevronDown: `<polyline points="6 9 12 15 18 9" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  chevronLeft: `<polyline points="15 18 9 12 15 6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  chevronRight: `<polyline points="9 18 15 12 9 6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  plus: `<line x1="12" y1="5" x2="12" y2="19" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>
    <line x1="5" y1="12" x2="19" y2="12" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>`,
  qr: `<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <rect x="14" y="3.5" width="6.5" height="6.5" rx="1" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <rect x="3.5" y="14" width="6.5" height="6.5" rx="1" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <path d="M14 14h2.5v2.5M20.5 14v.01M14 20.5v-1M17.5 20.5h3v-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  swords: `<path d="M4 3.5h3.2L18 14.3M20 3.5h-3.2L6 14.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M14.5 17.5l5-5M17 15l3.8 3.8-2 2L15 17M9.5 17.5l-5-5M7 15l-3.8 3.8 2 2L9 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  install: `<rect x="4" y="3" width="16" height="14" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <polyline points="9 11 12 14 15 11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <line x1="12" y1="7" x2="12" y2="14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="8" y1="21" x2="16" y2="21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  edit: `<path d="M12 20h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`,
  info: `<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/>
    <line x1="12" y1="11" x2="12" y2="16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <circle cx="12" cy="7.5" r="1" fill="currentColor"/>`,
};

export function icon(name, size = 18, className = '') {
  const vb = name === 'brand' ? '0 0 40 40' : '0 0 24 24';
  const path = ICON_PATHS[name] || ICON_PATHS.info;
  return `<svg class="ico ${className}" width="${size}" height="${size}" viewBox="${vb}" aria-hidden="true">${path}</svg>`;
}
