const s = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
export const ICON = {
  coffee: s('<path d="M4 9h13v2h1.500a3.500 3.500 0 0 1 0 7H16a6 6 0 0 1-12-2zm13 4v3h1.500a1.500 1.500 0 0 0 0-3zM7 2h2v5H7zm5 0h2v5h-2z"/>'),
  ext: s('<path d="M8 9h8v13H8zM10 4h4v4h-4zM14 4h6v2h-6zM4 5l5-1v2L5 7v6H3V6z"/><path d="M9.500 13h5v4h-5z" fill="#0006"/>'),
  stap: s('<path d="M2 15 20 6c2 0 2 3 1 4L6 16h16v4H2z"/>'),
  ban: s('<path d="M5 3c1 8 5 13 16 14-2 4-8 5-12 3C4 17 2 10 3 4z"/>'),
  fold: s('<path d="M2 5h7l2 2h11v13H2z"/><path d="M12 9.500l5 1.500c0 4-2 6-5 7.500-3-1.500-5-3.500-5-7.500z" fill="#0007"/>'),
  sk0: s('<path d="M8 8a4 4 0 0 1 8 0zm-2 2h12v5a6 6 0 0 1-12 0zM2 9h3v2H2zm17 0h3v2h-3zM2 14h3v2H2zm17 0h3v2h-3zM3 19l3-2 1 2-3 2zm18 0-3-2-1 2 3 2zM7 2l2 3-1 1-3-3zm10 0-2 3 1 1 3-3z"/>'),
  sk1: s('<path d="M4 2h16v20H4zm3 3v4h10V5zm0 6v3h3v-3zm4 0v3h3v-3zm4 0v3h2v-3zm-8 5v3h3v-3zm4 0v3h6v-3z" fill-rule="evenodd"/>'),
  sk2: s('<path d="M13 2 4 13h6l-2 9 11-13h-7z"/>'),
  sk3: s('<path d="M3 9v6h4l8 5V4L7 9zm14-1a5 5 0 0 1 0 8zm0-5a10 10 0 0 1 0 18v-2.500a7.500 7.500 0 0 0 0-13z"/>'),
  boss: s('<path d="M6.600 2 10 6.500 8 9.500c1 2.500 4 5.500 6.500 6.500l3-2L22 17.400 19.500 22C10 21.500 2.500 14 2 4.500z"/>'),
  print: s('<path d="M6 2h12v5H6zM2 8h20v9h-4v-3H6v3H2zm6 8h8v6H8z"/>'),
  zoom: s('<path d="M2 6h13v12H2zm14 4 6-4v12l-6-4z"/>'),
  lock: s('<path d="M6 10V7a6 6 0 0 1 12 0v3h2v12H4V10zm3 0h6V7a3 3 0 0 0-6 0z"/>'),
  none: s('<path d="M11 17h3v3h-3zM12.500 4C9 4 7 6 7 9h3c0-1.500 1-2.300 2.500-2.300S15 7.500 15 9c0 2-4 2.500-4 6h3c0-2 4-3 4-6.500C18 6 16 4 12.500 4z" opacity=".5"/>'),
  jump: s('<path d="M12 1 4 10h5v5h6v-5h5zM5 17h14v2.500H5zm2 4h10v2H7z"/>'),
  drift: s('<path d="M4 20C4 11 9 6 15 6V2l7 6-7 6v-4c-5 0-7 4-7 10z"/>'),
};
