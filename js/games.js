// =============================================================
// games.js — game modules you can switch on and off
// -------------------------------------------------------------
// Each game-specific feature (Apothecaria now; Shadowdark, Iron
// Valley… later) gets an entry here. Settings → Game modules shows
// a toggle per entry, and the module's tab only appears when on.
// Stored in state.settings.games = { apothecaria: true, … }.
// =============================================================

import { state } from './state.js';

export const GAMES = [
  { id: 'apothecaria', name: 'Apothecaria', icon: '🌿',
    desc: 'Patients, foraging, brewing, reputation and calendar; reagent and ailment library you paste from your book.' },
  { id: 'swordworld', name: 'Sword World 2.5', icon: '⚔️',
    desc: 'Accuracy and damage rolls with critical chains, 2d checks, 50 XP failures, a monster library with its own creator, a character builder, and HP, MP and level-up tracking.' },
];

/** Is this game module switched on? */
export const gameOn = (id) => !!state.settings.games?.[id];
