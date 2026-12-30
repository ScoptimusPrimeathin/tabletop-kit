// =============================================================
// placesw.js — what Sword World adds to the places generator (v0.8.64)
// -------------------------------------------------------------
// Which races live in a town, which god a temple serves, and the books'
// townsfolk as someone in charge of a building. Only descriptions: no
// rule and no number. All names come from your data file, and only from
// books that are on in this campaign. No screen code.
//
//   Campaign : swPlay.places = its own switch, missing = off
//              `race` and `god` in a place's `about` (placemaker.js)
// =============================================================

import { state, save, emit } from './state.js';
import { pick, rollDie } from './rng.js';
import { gameOn } from './games.js';
import * as SW from './swordworld.js';
import * as P from './places.js';
import { book, raceList } from './swbuilder.js';
import { people } from './swextras.js';
import { bookOf, shown } from './swbooks.js';

export const on = () => gameOn('swordworld') && P.on() && !!book() && !!state.swPlay?.places;
export function setOn(value) {
  SW.play().places = value;
  save('swPlay');
  if (value) P.setOn(true); else emit();
}

const races = () => raceList().filter((r) => !r.barbarous);
/** Gods by the name their Priests' spells are listed under. The gods of the Barbarous have no temples in town. */
const gods = () => [...new Set((state.sw.library?.entries || []).filter((e) => e.cls === 'Priest' && shown(e)).map((e) => e.group))].filter((g) => g && !/^(Barbarous\b|Basic$|Cantrips$)/.test(g)).sort();
/** Townsfolk by the name people know them by. What they hide is on their page, not here. */
const label = (p) => (p.nick ? `${p.name}, ${p.nick}` : p.name);
const folk = () => people().filter(shown);
/** Those not in charge somewhere yet. */
const free = () => { const busy = new Set(P.data().list.map((p) => p.about?.boss)); return folk().filter((p) => !busy.has(label(p))); };
export const personIn = (text) => folk().find((p) => label(p) === text) || null;

const holy = (what) => /\b(temple|shrine|church|chapel)\b/i.test(what || '');

/** Mostly people of the core rules, now and then with others. */
function rollRaces() {
  const all = races(), core = all.filter((r) => !bookOf(r.src));
  const main = rollDie(2) === 1 ? all.find((r) => r.id === 'human') : null;
  const first = main || pick(core.length ? core : all);
  const others = all.filter((r) => r !== first), some = [];
  for (let n = rollDie(3) - 1; n > 0 && others.length; n--) some.push(others.splice(rollDie(others.length) - 1, 1)[0].name);
  return `mostly ${first.name}${some.length ? `, also ${some.join(' and ')}` : ''}`;
}

/** Roll a line, or null when Sword World has nothing to say about it. asked: you tapped its own 🎲. */
export function roll(kind, key, values, asked) {
  if (key === 'race') return races().length ? rollRaces() : '';
  if (key === 'god') return gods().length && (asked || kind === 'town' || holy(values.what)) ? pick(gods()) : '';
  if (kind === 'building' && key === 'boss' && free().length && rollDie(4) === 1) return label(pick(free()));
  return null;
}
/** What it adds to the list to pick from. */
export function options(kind, key) {
  if (key === 'race') return races().map((r) => `mostly ${r.name}`);
  if (key === 'god') return gods();
  return kind === 'building' && key === 'boss' ? folk().map(label) : [];
}
