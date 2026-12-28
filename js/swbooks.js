// =============================================================
// swbooks.js — which Sword World books a campaign uses (v0.8.33)
// -------------------------------------------------------------
// Core Rulebooks I to III are always on. Every other book has a
// switch per campaign, and a new campaign starts with all of them
// off. Off only hides a book's things from lists and random rolls:
// nothing is deleted, and characters keep what they already have.
//
//   Campaign : campaign.books = { magus: true, … }   (in `campaigns`)
//              missing = a campaign from before v0.8.33, where every
//              book of that time is on
//
// A thing belongs to the book its `src` names. Look things up by id
// or name in the full data; filter only what is offered.
// =============================================================

import { state, activeCampaign, updateCampaign } from './state.js';

/**
 * name = how `src` starts, code = the same for monsters, what = shown
 * under the switch, needs = books it leans on. A book added later gets
 * `late: true`, so that it starts off in old campaigns too.
 */
export const BOOKS = [
  { id: 'character', name: 'Character Building Book', what: 'Life stories, name ideas, creeds, Sword\'s Grace' },
  { id: 'treasury', name: 'Epic Treasury', what: 'More gear and mounts, buying ability scores, work skills, daily events, treasure drops' },
  { id: 'raxia', name: 'Raxia Life', what: 'Quests without a GM, townsfolk, work between sessions' },
  { id: 'rage', name: 'Barbarous Rage', what: 'Barbarous characters, Heritor' },
  { id: 'battle', name: 'Battle Mastery', code: 'BM', what: 'Battle Dancer, schools and Secrets, feats, gear, monsters' },
  { id: 'magus', name: 'Magus Arts', what: 'Geomancer, Tactician, Deep Magic, more spells' },
  { id: 'lore', name: 'Monstrous Lore', code: 'ML', what: 'Druid, Daemonologist, monsters' },
  { id: 'outlaw', name: 'Outlaw Profile', what: 'Vagrants, four races, more life stories', needs: ['lore'] },
  { id: 'abyss', name: 'Abyss Breaker', code: 'AB', what: 'Abyss Gazer, Dark Hunter, Abyss Enhancement, random Shallow Abyss, monsters' },
  { id: 'relic', name: 'Arcane Relic', code: 'AR', what: 'Five races, rare species, gear, traps, bosses' },
  { id: 'saga', name: 'Barbarous Saga (preview)', what: 'Broken Drake', needs: ['rage'] },
  { id: 'crypts', name: "Tyrants' Crypts (preview)", what: 'Bibliomancer' },
  { id: 'line', name: "Daemon's Line", code: 'DL', what: 'Campaign: travel over the maps, events, cities, Combat Events, Guardian Fellows, monsters and items. The book suggests Epic Treasury and the Character Building Book with it', late: true },
];
export const bookById = (id) => BOOKS.find((b) => b.id === id);

// Every `src` met so far and its book, because long lists ask again on every key press.
const seen = new Map();
/** The book a `src` like "Magus Arts, p. 95" or "BM p. 3" names. null = the core rules, or your own. */
export function bookOf(src) {
  if (!src) return null;
  if (!seen.has(src)) seen.set(src, BOOKS.find((b) => src.startsWith(b.name) || (b.code && src.startsWith(`${b.code} `)))?.id || null);
  return seen.get(src);
}

// ---------- on and off ----------
/** Is a book on in this campaign (the current one unless you name another)? */
export function on(id, c = activeCampaign()) {
  if (!id) return true;
  return c?.books ? !!c.books[id] : !bookById(id)?.late;
}
/** Switch a book for the current campaign. */
export function setBook(id, value) {
  const c = activeCampaign();
  const books = Object.fromEntries(BOOKS.filter((b) => on(b.id, c)).map((b) => [b.id, true]));
  if (value) books[id] = true; else delete books[id];
  updateCampaign(c.id, { books });
}

/**
 * Epic Treasury repeats the mounts and golem materials of the core
 * books. A data file marks those with `core`; older files don't, so
 * there the pages decide.
 */
function inCore(x) {
  if (x.core || state.sw.builder?.coreMarks) return !!x.core;
  const page = +(/^Epic Treasury, p\. (\d+)/.exec(x.src)?.[1] || 0);
  return page === 119 || page === 165 || (page === 166 && !x.mountGear) || (page >= 169 && page <= 176);
}
/** Is this thing on offer in this campaign? */
export const shown = (x) => on(bookOf(x?.src)) || inCore(x);

// ---------- what the switches show ----------
let found = null;
/** Books your data file has something of, in the order above. */
export function present() {
  const { builder, library, monsters, story, story2, extras, line } = state.sw;
  const from = [builder, library, monsters, story, story2, extras, line];
  if (found?.from.every((x, i) => x === from[i])) return found.list;
  const ids = new Set([story && 'character', story2 && 'outlaw', extras?.shallow && 'abyss', extras?.traps && 'relic', line && 'line'].filter(Boolean));
  const lists = [builder?.races, builder?.classes, builder?.feats, builder?.gear, library?.entries, monsters, extras?.people, extras?.work?.skills];
  for (const x of lists.flatMap((l) => l || [])) { const id = bookOf(x.src); if (id) ids.add(id); }
  found = { from, list: BOOKS.filter((b) => ids.has(b.id)) };
  return found.list;
}
/** How many books are off, in words, for under a list. '' when none are. */
export function offText() {
  const all = present(); const off = all.filter((b) => !on(b.id)).length;
  return !off ? '' : off === all.length ? 'Only the Core Rulebooks are on in this campaign.' : `${off} book${off === 1 ? ' is' : 's are'} off in this campaign.`;
}
