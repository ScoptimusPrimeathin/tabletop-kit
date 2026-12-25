// =============================================================
// swextras.js — Sword World optional rules and mounts (v0.8.10)
// -------------------------------------------------------------
// Work skills, daily events between adventures, treasure drops and
// a Rider's mounts. (Buying ability scores with points is part of
// the builder, see pointCost() in swbuilder.js.) No screen code
// here, and no book text: it all comes from your private data file.
//
//   Global   : state.sw.extras = { pointBuy, work, days, treasure }
//              Mounts are library entries with kind 'mount'.
//   Campaign : pc.build.work = [{ name, level, stat }]
//              on a mount in pc.build.gear: rented, and
//                parts = [{ hurt, weapon, armor }], one per section
//                (weapon and armor are ids of mount gear)
//              state.swPlay.treasure = { points, finds: [find] }
//
// Page numbers are Epic Treasury.
// =============================================================

import { state, save } from './state.js';
import { rollDie, uid, pick } from './rng.js';
import { play } from './swordworld.js';
import * as B from './swbuilder.js';
import { library } from './swlibrary.js';

export const extras = () => state.sw.extras || null;

/** Import the optional rules of a private data file. True when there were any. */
export function importExtras(x) {
  if (!x?.pointBuy?.d1 || !x.pointBuy.d2 || !x.pointBuy.base) return false;
  if (!x.work?.skills?.length || !(x.days?.table?.length === 6) || !x.treasure?.tables?.length) return false;
  state.sw.extras = x;
  save('sw');
  return true;
}

// ---------- work skills (p. 65) ----------
export const workTotal = (b) => (b.work || []).reduce((n, w) => n + w.level, 0);
export const workInfo = (name) => extras()?.work.skills.find((s) => s.name === name) || null;

/** Why a work skill can't go up ('' = it can). `w` is null for a new one. */
export function workBlock(b, w = null) {
  const { each, total } = extras()?.work || {};
  if (b.free || !each) return '';
  if (w && w.level >= each) return `${each} is the highest level for an adventurer`;
  return workTotal(b) >= total ? `${total} levels in all is the most` : '';
}
export function addWork(b, name) {
  const n = name.trim();
  if (!n || (b.work || []).some((w) => w.name.toLowerCase() === n.toLowerCase()) || workBlock(b)) return null;
  const w = { name: n, level: 1, stat: '' };
  (b.work ??= []).push(w);
  return w;
}
export function stepWork(b, i, d) {
  const w = b.work[i];
  if (d > 0 && workBlock(b, w)) return;
  w.level += d;
  if (w.level < 1) b.work.splice(i, 1);
}
/** A random work skill (p. 68): one die picks the table, two more the row and column. */
export function rollWork() {
  const dice = [rollDie(6), rollDie(6), rollDie(6)];
  return { dice, name: extras().work.tables[dice[0] <= 3 ? 0 : 1][dice[1] - 1][dice[2] - 1] };
}

// ---------- daily events (p. 76) ----------
export const dayEvent = (row, col) => extras().days.table[row - 1][col - 1];

/**
 * What a random event does to the purse. Returns { g, note }: g is the
 * money gained or lost (null when the event leaves money alone).
 */
export function dayMoney(event, level) {
  const f = event.fx;
  if (!f) return { g: null, note: '' };
  if (f.win) { const d = rollDie(6); return { g: d === 6 ? level * f.win : 0, note: `Rolled ${d}: ${d === 6 ? 'you won' : 'no prize'}` }; }
  if (f.cat) { const d = rollDie(6); return { g: null, note: `Rolled ${d}: ${d >= f.cat ? 'very friendly' : 'not so friendly'}` }; }
  if (f.ask) return { g: f.ask, note: 'Change the amount to what you gave' };
  if (f.dice === '2d') { const d = [rollDie(6), rollDie(6)]; return { g: level * f.per * (d[0] + d[1]), note: `Rolled ${d.join(' + ')}` }; }
  if (f.dice === '1d-4') { const d = rollDie(6); return { g: level * f.per * (d - 4), note: `Rolled ${d}` }; }
  return { g: level * f.per, note: '' };
}

// ---------- treasure drops (p. 69) ----------
/** This campaign's treasure points and what they turned into. */
export function hoard() { return (play().treasure ??= { points: 0, finds: [] }); }

/** Treasure Points the book suggests for the party's adventurer levels added up. */
export const suggestPoints = (levels) => (levels > 0 && extras().treasure.estimate.find(([to]) => levels <= to)?.[1]) || '';

/** The choices to spend points on. Table A is two half tables sharing one price. */
export function dropTables() {
  const out = [];
  for (const t of extras().treasure.tables) {
    const id = t.id[0];
    const have = out.find((x) => x.id === id);
    if (have) have.halves.push(t); else out.push({ id, points: t.points, halves: [t] });
  }
  return out;
}

/** Roll on a table. Returns the find, or null without enough points. */
export function rollDrop(id) {
  const h = hoard();
  const t = dropTables().find((x) => x.id === id);
  if (h.points < t.points) return null;
  const dice = [];
  const die = () => { const n = rollDie(6); dice.push(n); return n; };
  const half = t.halves.length > 1 ? t.halves[die() <= 3 ? 0 : 1] : t.halves[0];
  const sub = die();
  const group = half.groups.find((g) => sub >= g.r[0] && sub <= g.r[1]);
  const row = group.rows[die() - 1];
  const gear = pick(row.gear);
  const item = B.itemOf({ id: gear });
  const find = {
    id: uid(), table: half.id, dice, gear, src: half.src,
    name: row.random && !item.missing ? item.name : row.name,
    qty: row.qty === '1d' ? rollDie(6) : row.qty || 1,
  };
  if (row.worth) find.worth = row.worth;
  if (row.note) find.note = row.note;
  if (row.pick) find.pick = pick(row.pick);
  h.points -= t.points;
  h.finds.unshift(find);
  save('swPlay');
  return find;
}

/** Put a find in a character's gear. It cost nothing, but keeps its value for selling. */
export function giveFind(b, find) {
  const g = { uid: uid(), id: find.gear, qty: find.qty, paid: 0, found: true };
  if (find.pick) g.pick = find.pick;
  // A certain grade of an item sold in several, such as a 10-point stone.
  if (find.worth) {
    const { priceText, priceFrom, ...item } = B.itemOf(g);
    g.custom = { ...item, name: find.name, price: find.worth };
  }
  b.gear.push(g);
  return g;
}

// ---------- mounts (p. 165) ----------
export const mountById = (id) => library()?.entries.find((e) => e.kind === 'mount' && e.id === id) || null;

/** The rows of a mount for a jockey of this adventurer level (null = not strong enough yet). */
export function mountAt(m, level) {
  if (level < m.lvl) return null;
  return m.table.find((t) => t.level === Math.min(level, m.maxLvl)) || null;
}

/** Mount weapons or armor in this character's gear that fit the mount. */
export function mountGear(b, m, slot) {
  const seen = new Set();
  return b.gear.map(B.itemOf).filter((x) => x.mountGear?.slot === slot && x.mountGear.for.includes(m.group) && !seen.has(x.id) && seen.add(x.id));
}

const plus = (dmg, n) => {
  const m = /^(\d+d)(?:\+(\d+))?$/.exec(dmg || '');
  if (!m) return dmg;
  const sum = +(m[2] || 0) + n;
  return m[1] + (sum ? (sum > 0 ? `+${sum}` : sum) : '');
};

/**
 * A character's mounts, ready to show: { g, m, level, riderLevel, rows }.
 * rows = one per section, with what it wears already added up; null
 * while the Rider level is too low.
 */
export function mountsOf(b) {
  const rider = b.classes.Rider || 0;
  const level = B.adventurerLevel(b);
  return b.gear.map((g) => ({ g, m: B.itemOf(g).mount && mountById(B.itemOf(g).mount) })).filter((x) => x.m).map(({ g, m }) => {
    const at = rider >= m.lvl ? mountAt(m, level) : null;
    const rows = at && at.rows.map((r, i) => {
      const part = g.parts?.[i] || {};
      const worn = ['weapon', 'armor'].map((s) => mountGear(b, m, s).find((x) => x.id === part[s])).filter(Boolean);
      const add = (k) => worn.reduce((n, x) => n + (x.mountGear.fx?.[k] || 0), 0);
      const some = (n, k) => (n == null ? null : n + add(k));
      const hp = r.hp + add('hp');
      return { ...r, acc: some(r.acc, 'acc'), dmg: plus(r.dmg, add('dmg')), eva: some(r.eva, 'eva'), def: some(r.def, 'def'), hp, mp: some(r.mp, 'mp'), now: Math.min(hp, hp - (part.hurt || 0)), worn };
    });
    return { g, m, level: at?.level || null, rider, rows };
  });
}

/** Change one section: { hurt } or { weapon } or { armor }. */
export function setPart(g, i, change) {
  g.parts ??= [];
  for (let k = 0; k <= i; k++) g.parts[k] ??= {};
  Object.assign(g.parts[i], change);
}
