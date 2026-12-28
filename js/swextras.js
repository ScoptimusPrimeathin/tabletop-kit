// =============================================================
// swextras.js — Sword World optional rules and mounts (v0.8.11)
// -------------------------------------------------------------
// Work skills, daily events between adventures, treasure drops and
// a Rider's mounts, townsfolk and connections with them. (Buying ability scores with points is part of
// the builder, see pointCost() in swbuilder.js.) No screen code
// here, and no book text: it all comes from your private data file.
//
//   Global   : state.sw.extras = { pointBuy, work, days, treasure,
//                people, scenarios (see swquest.js) }
//              Mounts are library entries with kind 'mount'.
//              A work skill's `more` has its checks and level bonuses.
//   Campaign : pc.build.work = [{ name, level, stat }]
//              lines in pc.build.ledger: workXp (gained or spent),
//                workUp + to (a level bought with it), job (work done
//                between sessions), tie + stage (a connection)
//              on a mount in pc.build.gear: rented, and
//                parts = [{ hurt, weapon, armor }], one per section
//                (weapon and armor are ids of mount gear)
//              state.swPlay.treasure = { points, finds: [find] }
//
// Page numbers are Epic Treasury, or Raxia Life where it says RL.
// =============================================================

import { state, save } from './state.js';
import { rollDie, uid, pick } from './rng.js';
import { play } from './swordworld.js';
import * as B from './swbuilder.js';
import { library } from './swlibrary.js';
import { post, unpost } from './swplay.js';
import { on } from './swbooks.js';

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
/** What this campaign's books say about work, or null. Raxia Life adds levels for Work XP, more skills and a bigger table. */
export function work() {
  const w = extras()?.work;
  if (!w || !(on('treasury') || on('raxia'))) return null;
  return on('raxia') ? w : { ...w, most: undefined, table9: undefined, income: undefined, skills: w.skills.filter((s) => !s.src.startsWith('Raxia')) };
}
export const workTotal = (b) => (b.work || []).reduce((n, w) => n + w.level, 0);
export const workInfo = (name) => extras()?.work.skills.find((s) => s.name === name) || null;

/** Work XP left to spend (RL p. 48). */
export const workXp = (b) => B.earned(b, 'workXp');

/** Levels a character gets for free: more for a race with a gift for it. */
export const freeWork = (b) => B.raceOf(b)?.workTotal || extras()?.work.total;

/**
 * What the next level costs in Work XP: 0 while the free levels last,
 * then the level you have now. `w` is null for a new skill, which
 * costs 1 (the book gives no price for it).
 */
export function workCost(b, w = null) {
  const { each, most } = work() || {};
  const total = freeWork(b);
  if (b.free || !each || !most) return 0;
  return (w?.level || 0) < each && workTotal(b) < total ? 0 : w?.level || 1;
}

/** Why a work skill can't go up ('' = it can). `w` is null for a new one. */
export function workBlock(b, w = null) {
  const { each, most } = work() || {};
  const total = freeWork(b);
  if (b.free || !each) return '';
  if (w && w.level >= (most || each)) return `${most || each} is the highest level${most ? '' : ' for an adventurer'}`;
  const cost = workCost(b, w);
  if (cost > workXp(b)) return `The next level costs ${cost} Work XP`;
  return !most && workTotal(b) >= total ? `${total} levels in all is the most` : '';
}
/** Pay for a level, so that taking it away gives the points back. */
function payWork(b, name, to, cost) {
  if (cost) post(b, { what: `${name} to level ${to}`, workXp: -cost, workUp: name, to });
}
export function addWork(b, name) {
  const n = name.trim();
  if (!n || (b.work || []).some((w) => w.name.toLowerCase() === n.toLowerCase()) || workBlock(b)) return null;
  const w = { name: n, level: 1, stat: '' };
  payWork(b, n, 1, workCost(b));
  (b.work ??= []).push(w);
  return w;
}
export function stepWork(b, i, d) {
  const w = b.work[i];
  if (d > 0 && workBlock(b, w)) return;
  if (d > 0) payWork(b, w.name, w.level + 1, workCost(b, w));
  else {
    const paid = (b.ledger || []).findLast((l) => l.workUp === w.name && l.to === w.level);
    if (paid) unpost(b, paid.id);
  }
  w.level += d;
  if (w.level < 1) b.work.splice(i, 1);
}
/** A random work skill: a D66 for the row and one for the column (RL p. 51), or the smaller table (p. 68). */
export function rollWork() {
  const { table9, tables } = work();
  if (table9) {
    const dice = Array.from({ length: 4 }, () => rollDie(6));
    // Each row and column covers four of the 36 results.
    const at = (tens, ones) => Math.floor(((tens - 1) * 6 + ones - 1) / 4);
    return { dice, name: table9[at(dice[0], dice[1])][at(dice[2], dice[3])] };
  }
  const dice = [rollDie(6), rollDie(6), rollDie(6)];
  return { dice, name: tables[dice[0] <= 3 ? 0 : 1][dice[1] - 1][dice[2] - 1] };
}

/** The checks a work skill gives, with the bonuses its level has reached. */
export function workChecks(w) {
  const of = workInfo(w.name)?.more;
  return (of?.checks || []).map((k, i) => ({ ...k, bonus: (of.fx || []).filter((f) => f.check === i && w.level >= f.lvl).reduce((n, f) => n + f.n, 0) }));
}
/** Bonuses for reaching level 5, 10 and 15 that this skill has now. */
export const workBonuses = (w) => (workInfo(w.name)?.more?.bonus || []).filter(([lvl]) => w.level >= lvl);

/**
 * Work between two sessions (RL p. 49): roll 2d for money or XP.
 * `w` is null for someone without work skills. Returns { dice, line, text }.
 */
export function doJob(b, w, want) {
  const { income } = extras().work;
  const name = w?.name || income.none.name;
  const level = w?.level || income.none.level;
  const dice = [rollDie(6), rollDie(6)];
  const [, times, gain, text] = income[want].find(([to]) => dice[0] + dice[1] <= to);
  const more = workInfo(name)?.more?.income;
  const amount = level * times * (want === 'g' && more && level >= more.lvl ? more.x : 1);
  const line = post(b, { what: `Work: ${name}`, [want]: amount, workXp: gain, job: true });
  return { dice, line, text };
}
/** Did this character already work since their last session? (One roll before each session.) */
export function hasWorked(b) {
  const lines = b.ledger || [];
  return lines.findLastIndex((l) => l.job) > lines.findLastIndex((l) => l.session);
}

// ---------- townsfolk and connections (RL p. 110, Core Rulebook III p. 125) ----------
export const people = () => extras()?.people || [];
export const personById = (id) => people().find((p) => p.id === id) || null;
export const STAGES = ['Acquaintance', 'Friend', 'Confidant'];

/** How close this character is to someone: 0 (nothing) to 3 (confidant). */
export const tieStage = (b, id) => (b.ledger || []).findLast((l) => l.tie === id)?.stage || 0;
/** Reputation for the next stage: only the difference. Null at the top. */
export function tieCost(b, p) {
  const at = tieStage(b, p.id);
  return at >= STAGES.length ? null : p.rep[at] - (p.rep[at - 1] || 0);
}
export function buildTie(b, p) {
  const cost = tieCost(b, p);
  if (cost == null || (!b.free && B.money(b).repLeft < cost)) return null;
  const stage = tieStage(b, p.id) + 1;
  return post(b, { what: `${STAGES[stage - 1]}: ${p.name}`, rep: -cost, tie: p.id, stage });
}
/** Trust lost: one stage down, and the Reputation stays spent. */
export function loseTie(b, p) {
  const stage = tieStage(b, p.id) - 1;
  return stage < 0 ? null : post(b, { what: `Lost trust: ${p.name}`, tie: p.id, stage });
}
/** Everyone this character has a connection with: [{ p, stage }]. */
export const tiesOf = (b) => people().map((p) => ({ p, stage: tieStage(b, p.id) })).filter((x) => x.stage);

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
