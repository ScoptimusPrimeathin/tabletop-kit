// =============================================================
// swfield.js — Sword World Geomancers and Tacticians in combat (v0.8.14)
// -------------------------------------------------------------
// Counts what these two classes build up during a fight: a
// Geomancer's Qi with the Aspects that keep repeating, and a
// Tactician's Edge with the Stratagem ranks that are open. No screen
// code here; the Aspects and Stratagems come from your private file.
//
//   Campaign : on the character's sheet (build.now.field), until the
//              combat ends
//     up      the Geograph is deployed
//     qi      [heavenly, earthly, spirit]
//     asp     [{ id, n }]  Aspects in effect, and the Qi paid for each
//     used    an Aspect was used this turn
//     hit     the last random target, as text
//     edge    points of Edge
//     last    the Stratagem of the round before: { id, rank, group }
//     cur     the Stratagem of this round, the same way
//     man     ids of the Maneuvers used this round
//     once    ids of items already used in this combat
//
//   Fields in the data file: `geo` { range, limit } on a Geograph;
//   `insignia`, `area` and `edge` { n, once } on Tactician items;
//   `qi`, `min`, `max` on an Aspect; `rank`, `edge`, `gain`, `free`
//   on a Stratagem or Maneuver; builder.commandArea.
// =============================================================

import { rollDie } from './rng.js';
import * as B from './swbuilder.js';
import * as L from './swlibrary.js';
import { rank } from './swplay.js';

export const QI = ['Heavenly', 'Earthly', 'Spirit'];
const INDEX = { h: 0, e: 1, s: 2 };
const FREE_TYPE = 'Inspirational'; // follows, and is followed by, any type

export const field = (b) => b.now?.field || {};
/** The same, to write in. */
export const change = (b) => { b.now ??= {}; return (b.now.field ??= {}); };
const gear = (b, key) => b.gear.filter((g) => g.eq && B.itemOf(g)[key]).map(B.itemOf);

/** What this character has learned for a class, as library entries. */
export function entries(b, cls) {
  const names = String(b.learned?.[cls] || '').split('\n').map((x) => x.trim()).filter(Boolean);
  return names.map((n) => L.byName(cls, n)?.of).filter(Boolean);
}
const byId = (id) => L.library()?.entries.find((e) => e.id === id) || null;

// ---------- Geomancer: Qi and Aspects ----------
/** The Geograph in use: the one with the most room, if the level allows it. */
export function geograph(b) {
  const level = b.classes.Geomancer || 0;
  const size = (g) => g.geo.limit.reduce((n, x) => n + x, 0);
  return gear(b, 'geo').filter((g) => level >= (g.needs?.level || 1)).sort((x, y) => size(y) - size(x) || y.geo.range - x.geo.range)[0] || null;
}
/** Change one kind of Qi, between 0 and the Geograph's limit. */
export function addQi(b, i, n) {
  const limit = geograph(b)?.geo.limit[i] || 0;
  const f = change(b);
  f.qi = [0, 1, 2].map((k) => (k === i ? Math.max(0, Math.min(limit, (f.qi?.[k] || 0) + n)) : f.qi?.[k] || 0));
}
export function deploy(b) {
  const f = change(b);
  Object.assign(f, { up: true, qi: [0, 0, 0], asp: [], used: false, hit: '' });
  QI.forEach((_, i) => addQi(b, i, 1));
}
export const setHit = (b, text) => { change(b).hit = text; };
/** All Qi and every Aspect are lost. */
export function retract(b) { Object.assign(change(b), { up: false, qi: [0, 0, 0], asp: [], used: false, hit: '' }); }
/** Your next turn starts: +1 of each Qi, and one more Aspect may be used. */
export function nextTurn(b) { QI.forEach((_, i) => addQi(b, i, 1)); Object.assign(change(b), { used: false, hit: '' }); }

/** Why an Aspect can't be used now ('' = it can). */
export function aspectBlock(b, e) {
  const f = field(b);
  if (!f.up) return 'Deploy the Geograph first';
  if (f.used) return 'One Aspect per turn';
  return (f.qi?.[INDEX[e.qi]] || 0) < e.min ? `Needs ${e.min} ${QI[INDEX[e.qi]]} Qi` : '';
}
/** The most Qi that can go into it now. */
export const mostQi = (b, e) => Math.min(e.max, field(b).qi?.[INDEX[e.qi]] || 0);
/** Pay for an Aspect. The same one again replaces the old one. */
export function useAspect(b, e, n) {
  if (aspectBlock(b, e) || n < e.min || n > mostQi(b, e)) return false;
  addQi(b, INDEX[e.qi], -n);
  const f = change(b);
  f.asp = [...(f.asp || []).filter((a) => a.id !== e.id), { id: e.id, n }];
  f.used = true;
  return true;
}
/** Aspects in effect: [{ e, n, sum }], with the Qi filled in where the summary names it. */
export const running = (b) => (field(b).asp || []).map(({ id, n }) => ({ e: byId(id), n })).filter((a) => a.e).map((a) => ({ ...a, sum: filled(a.e.sum, a.n) }));
/** 'Deals "Spirit Qi consumed x 2" damage' with 3 Qi becomes 'Deals 6 damage'. */
export const filled = (sum, n) => String(sum).replace(/[“"]\w+ Qi consumed(?:\s*x\s*(\d+))?[”"]/gi, (_, times) => n * (times || 1));

const has = (b, id) => B.resolveFeats(b).known.some((k) => k.id === id);
/** Random targets among `count` characters and sections: one, or two with Spreading Triad. */
export function targets(b, count) {
  const first = rollDie(count);
  if (count < 2 || !has(b, 'spreading-triad')) return [first];
  const second = rollDie(count - 1);
  return [first, second >= first ? second + 1 : second];
}

// ---------- Tactician: Edge, Stratagems and Maneuvers ----------
export const insignia = (b) => gear(b, 'insignia');
/** The commanding area in metres (null = the data file doesn't say). */
export function area(b) {
  const table = B.book()?.commandArea;
  if (!table) return null;
  const list = ['None', ...(B.book().ranks || []).map((r) => r.name)];
  const at = Math.min(list.length - 1, list.indexOf(rank(b).name) + Math.max(0, ...insignia(b).map((g) => g.area || 0)));
  // A rank the table leaves out counts as the one below it.
  for (let i = at; i >= 0; i--) {
    if (table.ranks[list[i]]) return table.ranks[list[i]];
    const top = /Genesis(★(\d*))?$/.exec(list[i]);
    if (top) return table.top + table.star * (top[1] ? +(top[2] || 1) : 0);
  }
  return null;
}
export const edge = (b) => (b.now?.out || b.now?.dead ? 0 : field(b).edge || 0);
export function addEdge(b, n) { change(b).edge = Math.max(0, edge(b) + n); }

/** Highest rank open to a Stratagem, from the one of the round before. */
export function openRank(b, e) {
  const { last } = field(b);
  if (!last) return 1;
  if (last.group === e.group || last.group === FREE_TYPE) return last.rank + 1;
  return Math.max(1, e.group === FREE_TYPE ? last.rank : last.rank - 1);
}
/** A famed insignia keeps the rank through one change of type per combat. */
export const famedFree = (b) => insignia(b).some((g) => g.insignia > 1) && !field(b).once?.includes('famed');

/** Why a Stratagem or Maneuver can't be used now ('' = it can). */
export function orderBlock(b, e) {
  const f = field(b);
  if (!insignia(b).length) return 'Needs a Strategist Insignia in use';
  if (e.kind === 'stratagem') {
    if (f.cur) return 'One Stratagem per round';
    if (e.rank > openRank(b, e) && !(famedFree(b) && e.rank <= (f.last?.rank || 0))) return `Rank ${openRank(b, e)} is the highest open now`;
  } else if (!e.free && f.man?.some((id) => !byId(id)?.free)) return 'One Maneuver per round';
  return e.edge > edge(b) ? `Costs ${e.edge} Edge` : '';
}
/** Use one. `reached` = a Stratagem got to at least one ally, which is what gives Edge. */
export function order(b, e, reached = true) {
  if (orderBlock(b, e)) return false;
  const f = change(b);
  if (e.kind === 'stratagem') {
    if (e.rank > openRank(b, e)) f.once = [...(f.once || []), 'famed'];
    f.cur = { id: e.id, rank: e.rank, group: e.group };
  } else f.man = [...(f.man || []), e.id];
  addEdge(b, (reached ? e.gain || 0 : 0) - (e.edge || 0));
  return true;
}
/** Skipping a round without a Stratagem starts the ranks over. */
export function nextRound(b) { const f = change(b); f.last = f.cur || null; f.cur = null; f.man = []; }

/** Insignias that give Edge themselves: [{ item, done }]. */
export const edgeItems = (b) => insignia(b).filter((g) => g.edge).map((item) => ({ item, done: !!(item.edge.once && field(b).once?.includes(item.id)) }));
export function useEdgeItem(b, id) {
  const it = edgeItems(b).find((x) => x.item.id === id && !x.done);
  if (!it) return false;
  if (it.item.edge.once) { const f = change(b); f.once = [...(f.once || []), id]; }
  addEdge(b, it.item.edge.n);
  return true;
}

/** The combat is over: Edge, Qi and everything in effect are gone. */
export function endCombat(b) { if (b.now) delete b.now.field; }
export const active = (b) => !!b.now?.field;
