// =============================================================
// swswarm.js — Daemon's Line: Combat Events, escaping, Guardian Fellows
// -------------------------------------------------------------
// The numbers behind them, without dice. swfight.js plays them.
//
//   Global   : state.sw.line.swarms = [{ id, n (name), p (page), type,
//                level, might: [1, 2, 3, 4 characters, each from 5 on],
//                v (Success Value of everything it resists or evades with),
//                dmg, def, loot, star (highest level that gets a ★), text,
//                targets: 1 to 3 | 'half' (of 1d) | 'each' (1d for everyone),
//                low, high: { min or max, plus }, weak: { plus, eq },
//                rider: { tn, n, mod or tired, text }, shock (Target Number),
//                cast: { on, n, power, mp }, flip }]
//              state.sw.line.guards = [{ n, p, mp: [level 4 or less, … 9 or
//                more], about, acts: [{ r (result), n, do: 'hit' | 'spell' |
//                'heal' | 'fx' | 'check' | 'weak' | 'snipe' | 'away' | 'note',
//                v, relic, … }] }]
//   Campaign : state.swPlay.line.guard = { name: { mp, day (its once-a-day action was used) } }
//
// A Combat Event looks like a monster to the rest of the app: byId() in
// swmonsters.js finds it, but no list shows it. Page numbers are Daemon's Line.
// =============================================================

import { state } from './state.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import { on } from './swbooks.js';

const line = () => state.sw.line;
export const swarms = () => line()?.swarms || [];
export const guards = () => line()?.guards || [];
export const guard = (n) => guards().find((g) => g.n === n) || null;

// ---------- Combat Events (p. 22) ----------
const made = new Map(); // the same object each time, as with monsters
/** A Combat Event as a monster, or null. */
export function asMonster(id) {
  const s = swarms().find((x) => x.id === id);
  if (!s) return null;
  if (made.get(id)?.swarm !== s) {
    const sv = s.v - 7; // the book gives Success Values
    made.set(id, {
      id, name: s.n, type: s.type, level: s.level, src: `DL p. ${s.p}`, init: s.v, fort: sv, will: sv, weakPoint: '', main: '', skills: s.text ? `◯Unique skill\n${s.text}` : '', loot: [], note: '',
      parts: [{ name: '', attack: 'Attack', qty: 1, acc: null, dmg: s.dmg, eva: sv, def: s.def, hp: null, mp: null }], swarm: s,
    });
  }
  return made.get(id);
}
/** Its Might against this many characters. */
export const might = (s, n) => (n > 4 ? s.might[4] * n : s.might[Math.max(1, n) - 1]);

/** The average level of the party, rounded up (p. 28). */
export function partyLevel(list = SW.party()) {
  const all = list.filter((c) => c.build).map((c) => B.adventurerLevel(c.build));
  return all.length ? Math.ceil(all.reduce((a, n) => a + n, 0) / all.length) : 1;
}

// ---------- escaping (p. 23) ----------
export const canFlee = () => on('line') && !!line();
export const ESCAPE = { power: 20, crit: 10, carry: -2, shoes: 2 };
/** Adventurer level + Agility modifier, in parts. */
export function escapeParts(c, carries = false) {
  const d = B.derive(c.build);
  const shoes = c.build.gear.some((g) => g.eq && g.id === 'dl-air-shoes');
  return [['Adventurer level', d.level], ['Agility modifier', d.mods.agi], ...(shoes ? [['Air Shoes', ESCAPE.shoes]] : []), ...(carries ? [['carrying someone', ESCAPE.carry]] : [])];
}

// ---------- Guardian Fellows (p. 25-26, 116-120) ----------
const ROWS = [[1, [7, 6]], [2, [7, 6]], [3, [8, 5]], [4, [8, 5]], [5, [9, 4]], [6, [10, 3]]];
export const rowOf = (die) => ROWS[die - 1][1];
export const maxMp = (g, al) => g.mp[Math.max(0, Math.min(g.mp.length - 1, al - 4))];
/** Those with a relic of theirs found (p. 25), and the one who comes along in the Prologue before that (p. 32). */
export const met = () => { const t = state.swPlay?.line; const have = t?.relics || []; return guards().filter((g) => g.n === t?.pro?.with || g.acts.some((a) => have.includes(a.relic))); };
/** One of them alone can come with two or more characters, two with a single one (p. 20). */
export const most = (pcs) => (pcs === 1 ? 2 : 1);
/** What a guardian can do now: the basic actions and those of the relics you found. `only`: these results. */
export function acts(g, al, only = null) {
  const have = state.swPlay?.line?.relics || [];
  return g.acts.filter((a) => (!a.relic || have.includes(a.relic)) && (!a.al || al >= a.al) && (!only || only.includes(a.r)));
}
/** What an action does, in a few words, with the numbers for this level. */
export function words(a, al) {
  const extra = a.x == null ? 0 : a.x + (a.flat ? 0 : al);
  const power = a.power == null ? '' : `Power ${a.power} ${extra < 0 ? '−' : '+'} ${Math.abs(extra)}${a.crit ? `, Crit ${a.crit}` : ''}`;
  return [
    a.sure ? 'can’t be evaded' : a.v ? `Value ${al + a.v}` : '',
    a.do === 'heal' ? (power ? `heals ${power}` : `heals ${extra}`) : power && `${power}${a.times ? { 2: ' twice', 3: ' three times' }[a.times] : ''}${a.magic || a.do === 'spell' ? ', magic' : ''}`,
    a.text, a.prone ? 'the enemy falls prone' : '', a.mp ? `${a.mp} MP${a.many ? ' for each target' : ''}` : '', a.once ? 'once a day' : '',
  ].filter(Boolean).join(' · ');
}
