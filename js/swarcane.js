// =============================================================
// swarcane.js — Sword World Bibliomancers (v0.8.20)
// -------------------------------------------------------------
// Arcane Magic: spells you buy or find one by one, the slots they are
// prepared in, and the critical failure of casting without a slot.
// No screen code here.
//
//   Global   : state.sw.arcane = { [id]: spell }  what you typed in
//     spell = { name, rank, mp, use, tar, range, dur, res, type,
//               power, crit, text }   anything may be blank (null / '')
//     The file with your book data can bring a few names to start with.
//     Yours are stored apart, so importing that file never touches them.
//   Campaign : on the character's sheet
//     build.arcane = { known: [{ id, paid?, found?, fresh?, wait? }],
//                      ready: [ids], crit }
//       paid   bought from the Guild for this much
//       found  a found Grimoire you kept: emergency casting only
//       fresh  the Guild doesn't know that spell yet
//       wait   sold, and the Guild is still analyzing it
//       ready  the prepared spells
//       crit   critical failure value of this session
//
//   Field in the data file: `arcane` on the class: { slots (one list for
//   each level: how many of rank 1, 2, …), price, sell, sellNew,
//   analyze, prepare (one for each rank), spells }.
//   Page numbers are the preview of Tyrants' Crypts.
// =============================================================

import { state, save } from './state.js';
import { rollDie, uid } from './rng.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import { speechBlock } from './swforms.js';

export const CLS = 'Bibliomancer';
export const RANKS = [1, 2, 3, 4, 5];
export const TEXTS = ['tar', 'range', 'dur', 'res', 'type', 'text'];
const MP_SAVE = 'mp-save';
/** The class's own numbers, or null without them. */
export const rules = () => B.classByName(CLS)?.arcane || null;

// ---------- the spells ----------
const mine = () => state.sw.arcane || {};
/** The first class level that can use a rank. */
export const levelFor = (rank) => rules().slots.findIndex((x) => x[rank - 1]) + 1;
let cache = null;
/** Every Arcane Magic spell, shaped like a Library entry. */
export function spells() {
  const r = rules();
  if (!r) return [];
  if (cache?.r === r && cache.own === state.sw.arcane) return cache.list;
  const seeds = Object.fromEntries((r.spells || []).map((s) => [s.id, s]));
  const list = Object.entries({ ...seeds, ...mine() }).map(([id, s]) => ({
    ...seeds[id], ...s, id, kind: 'arcane', cls: CLS, lvl: levelFor(s.rank), group: `Rank ${s.rank}`,
    src: mine()[id] ? 'Typed in by you' : seeds[id].src, given: !!seeds[id],
  }));
  cache = { r, own: state.sw.arcane, list };
  return list;
}
export const spellById = (id) => spells().find((s) => s.id === id) || null;
/** A spell nobody has filled in yet. */
export const blank = (s) => s.mp == null && s.power == null && !s.text;

const whole = (v) => (v == null || String(v).trim() === '' ? null : Math.max(0, Math.round(Number(v)) || 0));
/** Save a spell you typed. Returns its id, or throws with what is wrong. */
export function saveSpell(id, f) {
  const name = String(f.name || '').trim();
  if (!name) throw new Error('Give the spell a name');
  if (spells().some((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) throw new Error('You already have a spell with that name');
  if (!RANKS.includes(+f.rank)) throw new Error('Choose its rank');
  const key = id || `arc-${uid()}`;
  const s = { name, rank: +f.rank, use: f.use === 'heal' ? 'heal' : 'damage', mp: whole(f.mp), power: whole(f.power), crit: whole(f.crit) };
  for (const k of TEXTS) s[k] = String(f[k] || '').trim();
  state.sw.arcane = { ...mine(), [key]: s };
  save('sw');
  return key;
}
/** Remove your spell. A name from the data file goes back to being blank. */
export function removeSpell(id) {
  const { [id]: gone, ...rest } = mine();
  state.sw.arcane = rest;
  save('sw');
}

// ---------- slots (p. 18) ----------
export const level = (b) => b.classes?.[CLS] || 0;
/** Prepared slots by rank: [rank 1, rank 2, …]. */
export const slots = (b) => { const row = rules()?.slots[level(b) - 1] || []; return RANKS.map((r) => row[r - 1] || 0); };
/** The highest rank this character can prepare, buy, or cast without a slot. */
export const maxRank = (b) => slots(b).reduce((top, n, i) => (n ? i + 1 : top), 0);
const own = (b) => (b.arcane ??= { known: [], ready: [] });
/** The character's spells with their data: [{ k, s, ready }], lowest rank first. */
export function known(b) {
  return (b.arcane?.known || []).map((k) => ({ k, s: spellById(k.id), ready: b.arcane.ready.includes(k.id) })).filter((x) => x.s)
    .sort((x, y) => x.s.rank - y.s.rank || x.s.name.localeCompare(y.s.name));
}
export const learned = (k) => !k.found && !k.wait;
/** Do these spells fit in the slots? A slot also takes a lower rank. */
function fits(b, ranks) {
  const have = slots(b);
  return RANKS.every((r) => ranks.filter((x) => x >= r).length <= have.slice(r - 1).reduce((n, x) => n + x, 0));
}
const readyRanks = (b) => known(b).filter((x) => x.ready).map((x) => x.s.rank);
/** Why a spell can't be prepared ('' = it can). */
export function readyBlock(b, id) {
  const x = known(b).find((y) => y.k.id === id);
  if (!x || !learned(x.k)) return 'Not learned yet';
  if (x.s.rank > maxRank(b)) return `Needs ${CLS} level ${levelFor(x.s.rank)}`;
  return fits(b, [...readyRanks(b), x.s.rank]) ? '' : 'No free slot for this rank';
}
/** Prepare a spell, or take it out of its slot. */
export function setReady(b, id, on) {
  const a = own(b);
  if (on && (a.ready.includes(id) || readyBlock(b, id))) return false;
  a.ready = on ? [...a.ready, id] : a.ready.filter((x) => x !== id);
  return true;
}

// ---------- getting spells (p. 17) ----------
const has = (b, id) => (b.arcane?.known || []).some((k) => k.id === id);
export const missing = (b) => spells().filter((s) => !has(b, s.id)).sort((x, y) => x.rank - y.rank || x.name.localeCompare(y.name));
export const price = (s) => rules().price[s.rank - 1];
export const sellPrice = (s, k) => rules()[k.fresh ? 'sellNew' : 'sell'][s.rank - 1];
/** Why a spell can't be bought ('' = it can). */
export function buyBlock(b, s) {
  if (s.rank > maxRank(b)) return `Needs ${CLS} level ${levelFor(s.rank)}`;
  return B.money(b).left < price(s) ? 'Not enough money' : '';
}
/** Buy it from the Guild; it can be used at once. */
export function buy(b, s) {
  if (has(b, s.id) || buyBlock(b, s)) return false;
  own(b).known.push({ id: s.id, paid: price(s) });
  setReady(b, s.id, true); // when there is room
  return true;
}
/** Found on an adventure. `fresh`: the Guild has never seen it. */
export function find(b, s, fresh = false) {
  if (!has(b, s.id)) own(b).known.push({ id: s.id, found: true, ...(fresh ? { fresh: true } : {}) });
}
/** Drop a spell from the sheet. A bought one gives its price back, since this undoes a mistake. */
export function drop(b, id) {
  const a = own(b);
  a.known = a.known.filter((k) => k.id !== id);
  a.ready = a.ready.filter((x) => x !== id);
}
/**
 * Sell a found spell to the Guild. Returns { g, learned, wait }: it is
 * taught for free when your level allows the rank, at once or, for a
 * spell new to the Guild, after `wait`.
 */
export function sell(b, id) {
  const x = known(b).find((y) => y.k.id === id && y.k.found);
  if (!x) return null;
  const g = sellPrice(x.s, x.k);
  P.post(b, { what: `Sold to the Guild: ${x.s.name}`, g });
  const taught = x.s.rank <= maxRank(b);
  const wait = taught && x.k.fresh ? rules().analyze[x.s.rank - 1] : '';
  if (!taught) drop(b, id);
  else b.arcane.known = b.arcane.known.map((k) => (k.id === id ? { id, ...(wait ? { wait } : {}) } : k));
  return { g, learned: taught && !wait, wait };
}
/** The Guild has finished analyzing it. */
export const taught = (b, id) => { b.arcane.known = b.arcane.known.map((k) => (k.id === id ? { id } : k)); };

// ---------- casting (p. 18-19) ----------
/** MP it costs, or null when that is still blank. MP Save lowers it, but never below 1. */
export function mpCost(b, s, d = B.derive(b)) {
  if (s.mp == null) return null;
  return d.known.some((k) => k.id === MP_SAVE && k.pick === CLS) ? Math.max(Math.min(1, s.mp), s.mp - 1) : s.mp;
}
/** Why it can't be cast ('' = it can). */
export function castBlock(b, x) {
  if (x.k.wait) return 'The Guild is still analyzing it';
  if (speechBlock(b, CLS)) return `Can't be cast now: ${speechBlock(b, CLS)}`; // the spell's name is said in Arcana, p. 16
  return x.s.rank > maxRank(b) ? `Needs ${CLS} level ${levelFor(x.s.rank)}` : '';
}
export const critValue = (b) => b.arcane?.crit ?? null;
/** Roll the critical failure value: 3 to 11, and never the same one twice in a row. */
export function rollCrit(b, roll = () => rollDie(6) + rollDie(6)) {
  const old = critValue(b);
  let n;
  do n = roll(); while (n < 3 || n > 11 || n === old);
  own(b).crit = n;
  return n;
}
/** A new session starts without a value. */
export const forgetCrit = (b) => { if (b.arcane) delete b.arcane.crit; };

/** Things to check on the sheet. */
export function problems(b) {
  if (!rules() || !level(b)) return [];
  const out = [];
  if (!fits(b, readyRanks(b))) out.push(['feats', 'More Arcane Magic prepared than you have slots for']);
  if (!known(b).length) out.push(['feats', 'No Arcane Magic yet: buy a spell from the Guild', true]);
  return out;
}
