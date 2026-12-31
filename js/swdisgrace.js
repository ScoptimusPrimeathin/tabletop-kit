// =============================================================
// swdisgrace.js — Disgrace, Dishonor Marks, Infamous Jockeys (v0.8.83)
// -------------------------------------------------------------
// Core Rulebook II p. 118-120, III p. 100-102. The marks, titles and
// their numbers are in your private data file. No screen code.
//
//   Global    : state.sw.extras.disgrace = {
//     src, marks: [{ from, name, mult?, stop?, prevent }]   mult = what the Guild charges, stop = no
//          service at all, prevent = the Adventurer Rank that keeps you from it ('' = none)
//     jockey: { src, titles: [{ name, fee?, add, stop? }] }  fee = more for a mount, add = Disgrace }
//   Campaign  : state.swPlay.disgrace = { on }
//   Character : build.disgrace = { log: [line], jockey }
//     line   = { id, ts, what, n, back?, led? }   n = Disgrace, below zero is paid off;
//              back = it can be brought back; led = the ledger line it goes with: when one goes, so does the other
//     jockey = titles earned, 0 to 5. Their Disgrace comes from the list, not from the log
//     a ledger line with `over` = what a shop charged on top; with `rankTo` = a rank lost;
//     with `titled` = a title paid off
// =============================================================

import { state, save, emit } from './state.js';
import { uid } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import { typeOf } from './swbag.js';

export const data = () => state.sw.extras?.disgrace || null;
export const on = () => !!data() && !!state.swPlay?.disgrace?.on;
export function setOn(value) {
  if (value) SW.play().disgrace = { on: true }; else delete SW.play().disgrace;
  save('swPlay'); emit();
}
const counts = (b) => on() && !!b?.done && !b.free;
const log = (b) => b.disgrace?.log || [];
const own = (b) => (b.disgrace ??= { log: [], jockey: 0 });

// ---------- how much ----------
export const titles = () => data()?.jockey.titles || [];
export const titleNo = (b) => Math.min(b.disgrace?.jockey || 0, titles().length);
export const title = (b) => titles()[titleNo(b) - 1] || null;
/** Disgrace from everything but mounts. */
export const other = (b) => Math.max(0, log(b).reduce((n, l) => n + l.n, 0));
export const total = (b) => other(b) + titles().slice(0, titleNo(b)).reduce((n, t) => n + t.add, 0);

/** The Dishonor Mark, or null. safe = the rank keeps you from what it does (all or nothing). */
export function mark(b) {
  const n = total(b);
  const m = data()?.marks.findLast((x) => n >= x.from);
  if (!m) return null;
  const list = B.book()?.ranks || [];
  const need = list.findIndex((r) => r.name === m.prevent);
  return { ...m, safe: need >= 0 && list.findIndex((r) => r.name === P.rank(b).name) >= need };
}
/** What stands between this character and the Guild now, or null. */
export const trouble = (b) => { const m = counts(b) ? mark(b) : null; return m && !m.safe ? m : null; };

// ---------- shops ----------
const isMount = (item) => !!item.mount;
const up = (n) => Math.ceil(Math.round(n * 100) / 100);
/** What comes on top of a price. guild = bought through the Adventurers' Guild; mounts are the Riders' Guild's. */
export function extra(b, item, cost, guild = true) {
  if (!counts(b)) return 0;
  return up(cost * (isMount(item) ? title(b)?.fee || 0 : guild ? (trouble(b)?.mult || 1) - 1 : 0));
}
/** Why nobody sells it ('' = they do). */
export function refused(b, item, guild = true) {
  if (!counts(b)) return '';
  if (isMount(item)) return title(b)?.stop ? `The Riders' Guild has banned a ${title(b).name}` : '';
  return guild && trouble(b)?.stop ? `The Adventurers' Guild has suspended a ${trouble(b).name}` : '';
}
export const charge = (b, item, g) => { if (g) P.post(b, { what: `More for ${item.name}: ${isMount(item) ? title(b).name : mark(b).name}`, g: -g, over: item.id }); };
/** A purchase is taken back: so is what came on top. */
export function uncharge(b, id, n = 1) {
  for (let i = 0; i < n; i += 1) { const l = (b.ledger || []).findLast((x) => x.over === id); if (l) P.unpost(b, l.id); }
}

// ---------- gaining it ----------
export function add(b, what, n, more = {}) {
  const l = { id: uid(), ts: Date.now(), what, n, ...more };
  own(b).log.push(l);
  return l;
}
/** Called for everything that leaves: a Renowned Item sold or lost counts what it takes to get it. */
export function lost(b, g, n, sold) {
  if (!counts(b) || g.rented) return;
  const item = B.itemOf(g); const each = B.unitRep(g);
  if (!each || (!sold && ['use', 'ammo'].includes(typeOf(item)))) return;
  add(b, `${sold ? 'Sold' : 'Lost'} ${item.name}${n > 1 ? ` ×${n}` : ''}`, each * n, { back: true });
}
/** One rank down, or all of them. Returns the Disgrace. */
export function loseRank(b, all) {
  const list = B.book()?.ranks || [];
  const at = list.findIndex((r) => r.name === P.rank(b).name);
  if (at < 0) return 0;
  const to = all ? -1 : at - 1;
  const n = list.slice(to + 1, at + 1).reduce((x, r) => x + r.cost, 0);
  const what = `Adventurer Rank lost: ${list[at].name}`;
  add(b, what, n, { led: P.post(b, { what, rankTo: list[to]?.name || '' }).id });
  return n;
}
/** A rented mount was lost, or came back dead, broken or with a section disabled. */
export function loseMount(b, id) {
  const g = b.gear.find((x) => x.uid === id);
  if (g) P.part(b, g, 1, 'used');
  setTitle(b, titleNo(b) + 1);
}
export const rented = (b) => b.gear.filter((g) => g.rented);

// ---------- getting rid of it ----------
/** Pay Reputation, one for one. Returns how much was paid. */
export function pay(b, want) {
  const n = Math.min(want, other(b), Math.max(0, B.money(b).repLeft));
  if (!(n > 0)) return 0;
  add(b, 'Paid off', -n, { led: P.post(b, { what: 'Disgrace paid off', rep: -n }).id });
  return n;
}
/** Pay for the worst Infamous Jockey title. */
export function payTitle(b) {
  const t = title(b);
  if (!t || B.money(b).repLeft < t.add) return false;
  P.post(b, { what: `Title paid off: ${t.name}`, rep: -t.add, titled: true });
  own(b).jockey = titleNo(b) - 1;
  return true;
}
/** Take a line out: the item came back, or it was a mistake. */
export function drop(b, id) {
  const l = log(b).find((x) => x.id === id);
  if (!l) return;
  if (l.led) P.unpost(b, l.led);
  b.disgrace.log = log(b).filter((x) => x !== l);
}
/** The character's ledger lost a line: what went with it is gone too. */
export function unposted(b, l) {
  if (log(b).some((x) => x.led === l.id)) b.disgrace.log = log(b).filter((x) => x.led !== l.id);
  if (l.titled) setTitle(b, titleNo(b) + 1);
}
export const lines = (b) => [...log(b)].reverse();
/** Titles by hand, for what was a mistake or happened on paper. */
export const setTitle = (b, n) => { own(b).jockey = Math.max(0, Math.min(titles().length, n)); };
