// =============================================================
// swtraps.js — Sword World traps for a dungeon (v0.8.19)
// -------------------------------------------------------------
// Target Numbers, checks and damage of the traps in Arcane Relic. No
// screen code here, and no book text: it comes from your private file.
//
//   Global   : state.sw.extras.traps = { src, list, chest, poison, notes }
//     trap   = { id, name, place, danger, sum, effect, deal, src,
//                search, spot, disable, scout, rolls, table, tables,
//                monsters: [[up to level, name]] }
//       search, spot and disable are added to the average level, or
//       'auto' (no check needed), 'none' or 'na' (not possible)
//       scout = only a Scout can disable it
//     roll   = { kind, name, … }
//       check  : stat, tn, poison (a failure poisons you)
//       damage : flat, or dice or power and crit, plus `al` times the
//                average level; type; half (a success halves it)
//       fall   : m [from, to] metres       heal : dice
//     poison = the six effects of a poisonous trap, in the order of 1d
//     chest  = ids of the traps a treasure chest can have
//   Nothing is saved. The average level is kept while the app is open.
// =============================================================

import { rollDie, pick } from './rng.js';
import { extras } from './swextras.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import { bestWay } from './swshallow.js';

const FALL = 3; // damage for each metre, Core Rulebook I p. 143

export const traps = () => extras()?.traps || null;
export const trapById = (id) => traps()?.list.find((t) => t.id === id) || null;
export const places = () => [...new Set(traps().list.map((t) => t.place))];

/** Average adventurer level of the characters with a sheet, rounded up (p. 124). */
export function partyLevel() {
  const levels = B.builtPcs().map((c) => B.adventurerLevel(c.build)).filter(Boolean);
  return levels.length ? Math.ceil(levels.reduce((n, x) => n + x, 0) / levels.length) : 1;
}
/** A Target Number in words: 9, or why there is none. */
export const target = (x, al) => (typeof x === 'number' ? x + al : null);
export const targetText = (x, al) => target(x, al) ?? { auto: 'Found without a check', none: 'None', na: 'Not possible' }[x];

const FIXED = { fort: 'fort', will: 'will', eva: 'eva' };
/** What the character adds to a check against a trap: { sv, from }. */
export function checkFor(c, name, scoutOnly = false) {
  if (!c.build?.done) return null;
  const d = B.derive(c.build);
  if (FIXED[name]) return { sv: d.stats[FIXED[name]].value, from: d.stats[FIXED[name]].name };
  // The book treats doors, passages and rooms as indoors, where Rangers can't look for traps.
  return bestWay(c.build, d, name, false, scoutOnly ? 'Scout' : '');
}

const dice = (n) => Array.from({ length: n }, () => rollDie(6));
const sum = (list) => list.reduce((n, x) => n + x, 0);

/** Damage or healing of a trap: { n, lines, half }. Null without the Power row. */
export function hurt(r, al) {
  const add = (r.al || 0) * al;
  if (r.flat != null) return { n: r.flat, lines: ['Fixed damage'] };
  if (r.dice) {
    const d = dice(r.dice);
    return { n: sum(d) + add, lines: [`[${d.join(', ')}]${add ? ` + ${add}` : ''}`], half: r.half };
  }
  const row = SW.powerRow(r.power);
  if (!row) return null;
  const x = SW.damage({ row, crit: r.crit ?? null, extra: add, magic: true });
  return { n: x.applied, lines: [...x.rolls.map((y) => `[${y.dice.join(', ')}] on Power ${r.power} = ${y.value}${y.crit ? '  CRITICAL' : ''}`), `+ level ${add}`], half: r.half };
}
/** A fall: how deep, and the damage before a Tumble check. */
export function fall(r) {
  const [from, to] = r.m;
  const m = from + rollDie(to - from + 1) - 1;
  return { m, n: m * FALL };
}
/** One of the six poisons, with its damage when it has a roll. */
export function poison(al) {
  const roll = rollDie(6);
  const p = traps().poison[roll - 1];
  return { roll, ...p, ...(p.dmg ? { hurt: hurt(p.dmg, al) } : {}) };
}
/** A trap for this place, or from the ones a treasure chest can have. */
export function randomTrap(place) {
  const t = traps();
  return pick(place === 'chest' ? t.chest.map(trapById) : t.list.filter((x) => x.place === place));
}
/** Which monster a trap holds, by its level. */
export const monsterAt = (t, al) => t.monsters?.find(([to]) => al <= to)?.[1] || null;
