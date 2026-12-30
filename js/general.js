// =============================================================
// general.js — uses the general tables that come with the app
// -------------------------------------------------------------
// The tables (data/general.js) are copied into Tables → General once.
// After that they are ordinary tables, shared by all campaigns: edit,
// rename, move or delete them. The NPC cards, conversations and the
// scene log roll YOUR copy; if you deleted it, the original is used.
// =============================================================

import { state, save, emit } from './state.js';
import { rollTable, columnTable, visibleTables } from './tables.js';
import { GENERAL_TABLES } from './data/general.js';
import { PEOPLE_TABLES, MORE_TABLES, LIFE_TABLES, LOVE_TABLES, POWER_TABLES, SW_TABLES } from './data/people.js';
import { JOB_TABLES } from './data/jobs.js';
import { PLACE_TABLES } from './data/places.js';
import { MAKER_TABLES, PART_TABLES } from './data/placemaker.js';
import { gameOn } from './games.js';

// Each set is added once: [the setting that remembers it, its tables]
const SETS = [['generalTables', () => GENERAL_TABLES], ['peopleTables', () => PEOPLE_TABLES], ['peopleMoreTables', () => MORE_TABLES], ['peopleLifeTables', () => LIFE_TABLES], ['peopleLoveTables', () => LOVE_TABLES], ['peoplePowerTables', () => POWER_TABLES], ['peopleSwTables', () => (gameOn('swordworld') ? SW_TABLES : [])],
  ['jobTables', () => (state.jobs?.on ? JOB_TABLES : [])],
  ['placeTables', () => (state.places?.on ? PLACE_TABLES : [])],
  ['placeMakerTables', () => (state.places?.on ? MAKER_TABLES : [])],
  ['placePartTables', () => (state.places?.on ? PART_TABLES : [])]];
const missing = (from = SETS.flatMap(([, list]) => list())) => from.filter((g) => !state.tables.some((t) => t.id === g.id));
export const anyMissing = () => missing().length > 0;

/** Put back the tables you don't have. Never touches ones you do. */
export function addGeneralTables(sets = SETS) {
  const add = missing(sets.flatMap(([, list]) => list()));
  state.tables.push(...structuredClone(add));
  for (const [flag, list] of sets) if (list().length) state.settings[flag] = true;
  save('tables', 'settings'); emit();
  return add.length;
}

/** At start-up and after restoring a backup: add them the first time only, so deleted ones stay deleted. */
export function installGeneralTables() {
  const fresh = SETS.filter(([flag, list]) => !state.settings[flag] && list().length);
  if (fresh.length) addGeneralTables(fresh);
}

/** A general table by id, or one column of it if it's a grid: your copy, or else the original. */
export function generalTable(id, col) {
  const t = visibleTables().find((x) => x.id === id && x.entries.length) || [...GENERAL_TABLES, ...JOB_TABLES, ...PLACE_TABLES, ...MAKER_TABLES, ...PART_TABLES].find((x) => x.id === id);
  return t.columns ? columnTable(t, col) : t;
}

export const rollGeneral = (id, col) => rollTable(generalTable(id, col));

// ---------------------------------------------------------------
// What an NPC says
// ---------------------------------------------------------------
export const SAY_MOODS = ['Warm', 'Curious', 'Guarded', 'Hostile', 'Troubled'];

/** Let's Talk reaction → column. */
const BY_REACTION = {
  Happy: 'Warm', Helpful: 'Warm', Satisfaction: 'Warm', Flirting: 'Warm', Romantic: 'Warm',
  Questioning: 'Curious', Surprised: 'Curious',
  Neutral: 'Guarded', Disagreement: 'Guarded', Reject: 'Guarded',
  Rude: 'Hostile', Hostile: 'Hostile', Malevolent: 'Hostile', Furious: 'Hostile',
  Sad: 'Troubled', Worried: 'Troubled',
};
export const moodForReaction = (reaction) => BY_REACTION[reaction] || 'Guarded';

/** Attitude (−2..+2) → the column a card starts with. */
export const moodForAttitude = (v) => (v >= 1 ? 'Warm' : v === 0 ? 'Curious' : v === -1 ? 'Guarded' : 'Hostile');
