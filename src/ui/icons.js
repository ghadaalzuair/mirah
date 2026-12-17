// مرآة icon family (approved custom set). 24 px grid, 1.6 stroke, round caps/joins, 3.5/2.5 px corners, and the
// solid "sample dot" signature. Active navigation fills each icon's key shape (class "f") — see .nav in app.css.
export const ICONS = {
  // Navigation
  scan: '<path d="M3.5 8.5V7A3.5 3.5 0 0 1 7 3.5h1.5M15.5 3.5H17A3.5 3.5 0 0 1 20.5 7v1.5M20.5 15.5V17a3.5 3.5 0 0 1-3.5 3.5h-1.5M8.5 20.5H7A3.5 3.5 0 0 1 3.5 17v-1.5"/><circle class="f" cx="12" cy="12" r="4.25"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  images: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path class="f" d="M3.5 16.2l4.6-4.1a1.4 1.4 0 0 1 1.9 0l3.4 3.1 2-1.7a1.4 1.4 0 0 1 1.8 0l3.3 2.9V16a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 16z"/><circle cx="15.6" cy="9" r="1.7" fill="currentColor" stroke="none"/>',
  compare: '<rect x="3.5" y="5" width="17" height="14" rx="3.5"/><path d="M12 5v14"/><path d="M12 5H7a3.5 3.5 0 0 0-3.5 3.5v7A3.5 3.5 0 0 0 7 19h5z" fill="currentColor" stroke="none"/><path class="f" d="M12 5h5a3.5 3.5 0 0 1 3.5 3.5v7A3.5 3.5 0 0 1 17 19h-5z" fill-opacity=".28"/>',
  library: '<path d="M7.5 3h9M5.5 5.5h13"/><rect class="f" x="3.5" y="8" width="17" height="12.5" rx="3.5"/><rect x="6.2" y="10.7" width="4.6" height="7.1" rx="1.2" fill="currentColor" stroke="none"/>',
  // Saved content kinds
  collections: '<path class="f" d="M3.5 8A2.5 2.5 0 0 1 6 5.5h3.4a1.6 1.6 0 0 1 1.2.5l1.4 1.5h6a2.5 2.5 0 0 1 2.5 2.5v7.5a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1-2.5-2.5z"/><circle cx="12" cy="13.6" r="1.6" fill="currentColor" stroke="none"/>',
  palettes: '<rect x="3.5" y="4" width="17" height="16" rx="3.5"/><path d="M3.5 9.5h17M3.5 14.5h17"/><path d="M7 4h10a3.5 3.5 0 0 1 3.5 3.5v2h-17v-2A3.5 3.5 0 0 1 7 4z" fill="currentColor" stroke="none"/>',
  colors: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2" fill="currentColor"/>',
  harmony: '<circle cx="12" cy="8" r="4"/><circle cx="8" cy="15" r="4"/><circle cx="16" cy="15" r="4"/><circle cx="12" cy="12.6" r="1.6" fill="currentColor" stroke="none"/>',
  // Actions
  settings: '<path d="M4 7h3.2M10.8 7H20M4 12h9.2M16.8 12H20M4 17h1.2M8.8 17H20"/><circle cx="9" cy="7" r="1.9" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="7" cy="17" r="1.9" fill="currentColor" stroke="none"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="3"/><path d="M15.5 5.2V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.2"/>',
  save: '<path d="M6.5 5A1.5 1.5 0 0 1 8 3.5h8A1.5 1.5 0 0 1 17.5 5v15l-5-3.6a.9.9 0 0 0-1 0l-5 3.6z"/>',
  saved: '<path d="M6.5 5A1.5 1.5 0 0 1 8 3.5h8A1.5 1.5 0 0 1 17.5 5v15l-5-3.6a.9.9 0 0 0-1 0l-5 3.6z" fill="currentColor"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  edit: '<path d="M5 19l.8-3.9L15.4 5.5a1.5 1.5 0 0 1 2.1 0l1 1a1.5 1.5 0 0 1 0 2.1L8.9 18.2z"/><path d="M13.6 7.3l3.1 3.1M5 19h14"/>',
  trash: '<path d="M4.5 7h15M9.6 7V5a1.2 1.2 0 0 1 1.2-1.2h2.4A1.2 1.2 0 0 1 14.4 5v2"/><path d="M6.5 7l.9 11.4a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8L17.5 7M10.4 11v5M13.6 11v5"/>',
  back: '<path d="M4.5 12h14.5M13.5 6l6 6-6 6"/>',
  forward: '<path d="M15 6l-6 6 6 6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  flash: '<path d="M7 7.5h10l-1.9 5.4a1 1 0 0 1-.9.6H9.8a1 1 0 0 1-.9-.6z"/><path d="M9.5 13.5h5v5.5A1.5 1.5 0 0 1 13 20.5h-2A1.5 1.5 0 0 1 9.5 19z"/><path d="M12 2.6v1.8M7.4 3.8l1 1.3M16.6 3.8l-1 1.3"/><circle cx="12" cy="16.4" r="1.1" fill="currentColor" stroke="none"/>',
  flashOff: '<path d="M7 7.5h10l-1.9 5.4a1 1 0 0 1-.9.6H9.8a1 1 0 0 1-.9-.6z"/><path d="M9.5 13.5h5v5.5A1.5 1.5 0 0 1 13 20.5h-2A1.5 1.5 0 0 1 9.5 19z"/><path d="M4 3.5l16 17"/>',
  check: '<path d="M5 12.6l4.4 4.4L19 7.4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.8 4.8"/>',
  hex: '<path d="M9.8 4L8.2 20M15.8 4l-1.6 16M4.8 9h15M4.2 15h15"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2"/><circle cx="12" cy="7.9" r="1.1" fill="currentColor" stroke="none"/>',
  install: '<path d="M12 3.5v11M7.8 10.3L12 14.5l4.2-4.2M4.5 15v2a3.5 3.5 0 0 0 3.5 3.5h8a3.5 3.5 0 0 0 3.5-3.5v-2"/>',
  paint: '<rect x="4" y="3.5" width="13" height="6.5" rx="2"/><path d="M17 6.8h1.5A1.5 1.5 0 0 1 20 8.3v2.5a1.5 1.5 0 0 1-1.5 1.5H12V15"/><rect x="10.4" y="15" width="3.2" height="5.5" rx="1.2"/>',
  chevron: '<path d="M6.5 9.5l5.5 5.5 5.5-5.5"/>',
  offline: '<path d="M3.5 9.2a13 13 0 0 1 17 0M6.8 12.6a8.2 8.2 0 0 1 10.4 0M9.9 16a3.4 3.4 0 0 1 4.2 0M4 4l16 16"/>',
  camera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/><circle cx="12" cy="13" r="1.3" fill="currentColor" stroke="none"/>',
  swap: '<path d="M4.5 8.5h14M15 5l3.5 3.5L15 12M19.5 15.5h-14M9 12l-3.5 3.5L9 19"/>',

  flip: '<path d="M4.5 9.5A7.5 7.5 0 0 1 18 6.8M19.5 14.5A7.5 7.5 0 0 1 6 17.2"/><path d="M18.6 3.6l-.6 3.2-3.2-.6M5.4 20.4l.6-3.2 3.2.6"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  board: '<rect x="3.5" y="3.5" width="7.5" height="10" rx="2.5"/><rect x="13" y="3.5" width="7.5" height="6" rx="2.5"/><rect x="3.5" y="15.5" width="7.5" height="5" rx="2.5"/><rect x="13" y="11.5" width="7.5" height="9" rx="2.5" fill="currentColor"/>',
  note: '<path d="M6 3.5h8.5l4 4V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M8 11h8M8 14.5h8M8 18h4.5"/>',
  sort: '<path d="M7 4.5v15M3.8 16.3L7 19.5l3.2-3.2M13 6h7.5M13 11h5.5M13 16h3.5"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  source: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><circle cx="12" cy="12" r="3.3"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  open: '<path d="M13.5 4.5h6v6M19.5 4.5L11 13"/><path d="M17.5 14v3.5a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3H10"/>',
  minus: '<path d="M5.5 12h13"/>',
  up: '<path d="M12 18.5V5.5M6.5 11L12 5.5l5.5 5.5"/>',
  down: '<path d="M12 5.5v13M6.5 13l5.5 5.5 5.5-5.5"/>',
  zoomIn: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.8 4.8M10.5 8v5M8 10.5h5"/>',
  upload: '<path d="M12 15V4.5M7.8 8.7L12 4.5l4.2 4.2M4.5 15v2a3.5 3.5 0 0 0 3.5 3.5h8a3.5 3.5 0 0 0 3.5-3.5v-2"/>',
  undo: '<path d="M18.5 18.5v-3a5.5 5.5 0 0 0-5.5-5.5H5.5M9.5 6L5.5 10l4 4"/>'
};
export function ic(name, size = 24, cls = '') {
  return `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
}
