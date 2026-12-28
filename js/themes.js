// =============================================================
// themes.js — the color themes (Settings → Appearance)
// -------------------------------------------------------------
// The colors are in css/app.css (dark, light) and css/themes.css.
//   light: dark text on a light background
//   paper: the theme's --panel-2, the hardest background to read a
//          person's color on (see readable in voices.js)
// Shared by all campaigns: state.settings.theme = id, or 'auto'.
// =============================================================

export const THEMES = [
  { id: 'dark', name: 'Dark', paper: '#312e42' },
  { id: 'light', name: 'Light', paper: '#efe9dd', light: true },
  { id: 'paper', name: 'Paper', paper: '#f1f3f5', light: true },
  { id: 'parchment', name: 'Parchment', paper: '#ead9b4', light: true },
  { id: 'forest', name: 'Deep forest', paper: '#2a3f30' },
  { id: 'island', name: 'Island', paper: '#dff1ef', light: true },
  { id: 'highfantasy', name: 'High fantasy', paper: '#2f2f5c' },
  { id: 'lowfantasy', name: 'Low fantasy', paper: '#3a312a' },
  { id: 'scifi', name: 'Sci-fi', paper: '#15303f' },
  { id: 'midnight', name: 'Midnight (black)', paper: '#1c1c22' },
];
export const themeById = (id) => THEMES.find((t) => t.id === id);
