// =============================================================
// swuse.js — using items: potions, herbs, Mako Stones (v0.8.42)
// -------------------------------------------------------------
// What an item does when it is used, and taking it out of the gear.
// No screen code here: ./views/swuse.js for the sheet, swfight.js for fights.
//
//   Campaign : on a stone in the gear (pc.build.gear)
//     pts   how many points it was made with, when its name only gives a range
//     left  points still in it, once some are used (not there = full)
//   The party bag counts as at hand: whoever `b` is, an item that isn't in
//   their gear is taken from the bag, and nobody's money changes (v0.8.46).
//   pc.build.now.plus = a raised maximum HP (Scarlet Potion), until it ends
//
// Rules: herbs Core Rulebook I p. 293, potions p. 294, Mako Stones p. 158.
// Someone without the Ranger class adds nothing, not even the ability
// modifier (straight rolls, p. 91).
// =============================================================

import { uid } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as I from './swbag.js';

/** What the data file can't say in numbers, by the item's id. to: 'touch' = also on someone else in a fight. */
const SPECIAL = {
  'magic-perfume': { what: 'MP', flat: 0, by: 'int', user: true },
  'awake-potion': { wake: true, words: 'Wakes someone up, at 1 HP if they had 0 or less' },
  'dexterity-potion': { fx: { left: 3, mod: { acc: 2 } }, words: 'Accuracy +2 for 3 rounds' },
  'speed-potion': { fx: { left: 6, text: 'movement +5' }, words: 'Movement +5 for 6 rounds' },
  'anti-magic-potion': { fx: { left: 6, mod: { mdef: 3 } }, words: '3 less magic damage for 6 rounds' },
  'scarlet-potion': { what: 'HP', flat: 10, by: 'int', max: 10, fx: { left: 6, text: 'maximum HP +10' }, words: 'Maximum HP +10 for 6 rounds' },
  'unicorn-horn': { what: 'HP', flat: 50, by: '', to: 'touch' },
  'tinted-potion': { scars: true },
};
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const STONE = /^Mako (?:Stone|(Charge Crystal)) \((\d+)(?:\s*[-–]\s*(\d+))?\s*pts/i;

/**
 * What using one does, or null when it isn't something you use up.
 *   { item, take: 'potion' | 'herb' | 'other', what: 'HP' | 'MP', power, plus, flat,
 *     by: 'int' | 'dex' (added to the Ranger level), user: the user's bonus counts,
 *     to: 'touch', wake, fx, max, scars, words, stone }
 */
export function useOf(g) {
  let item = B.itemOf(g);
  if (item.kind !== 'item') return null;
  if (STONE.test(item.name)) return { item, stone: true };
  // Loot and treasure may only have the name of something from the shop.
  if (g.custom) item = B.book()?.gear.find((x) => x.kind === 'item' && same(x.name, item.name)) || item;
  const take = item.group === 'Potions' ? 'potion' : item.group === 'Herbs' ? 'herb' : /consumables/i.test(item.group || '') ? 'other' : '';
  if (!take) return null;
  const note = item.note || '';
  const out = { item, take, ...(/can be sprinkled/i.test(note) ? { to: 'touch' } : {}) };
  if (item.power != null) {
    Object.assign(out, { what: /Power [\d+]+.*\bMP\b/.test(note) ? 'MP' : 'HP', power: item.power, plus: +(note.match(/Power \d+\+(\d+)/)?.[1] || 0), by: take === 'herb' ? 'dex' : 'int' });
  }
  return { ...out, ...(SPECIAL[item.id] || {}) };
}
/** Everything in the gear that can be used, stones last. */
export const usable = (b) => b.gear.map((g) => ({ g, use: useOf(g) })).filter((x) => x.use).sort((x, y) => !!x.use.stone - !!y.use.stone);
export const things = (b) => usable(b).filter((x) => !x.use.stone);

/** Their own gear and what is in the party bag, like a build: { gear }. bag: false = only their own. */
export const atHand = (b, bag = true) => ({ gear: bag && I.isOn() ? [...b.gear, ...I.bag().gear] : b.gear });
export const findAt = (b, id) => atHand(b).gear.find((g) => g.uid === id);

/** What this character's Ranger class adds: { n, text }. */
export function skill(c, by) {
  const level = c.build.classes?.Ranger || 0;
  if (!by || !level) return { n: 0, name: 'no Ranger class' };
  const mod = B.derive(c.build).mods[by];
  return { n: level + mod, name: `Ranger level + ${by === 'int' ? 'Intelligence' : 'Dexterity'} modifier` };
}
/** Fluorites take nothing by mouth (their race's text says so). */
export const immune = (b, use) => ['potion', 'herb'].includes(use.take) && /not affected by items classified/i.test(JSON.stringify(B.raceOf(b) || ''));

/** A few words on what it does, with the bonus of `c`. */
export function words(use, c) {
  if (use.stone) return 'Pays for spells';
  const s = c && use.by ? skill(c, use.by).n : 0;
  const got = !use.what ? '' : use.power != null ? `Restores ${use.what}: Power ${use.power} roll${use.plus + s ? ` ${SW.signed(use.plus + s)}` : ''}` : `Restores ${use.flat + s} ${use.what}`;
  return [got, use.words].filter(Boolean).join('. ') || use.item.note || '';
}

/**
 * How much it restores.
 *   o: { by: whose Ranger skill, on: who takes it, more: added by you, roll(i): dice, turned(i),
 *        tools: 1d+4 instead of 2d, pipe: +1, crit: rolls again from 10 }
 * Returns { n, parts, args, roll } (args and roll only with a Power roll).
 */
export function recover(use, o) {
  const s = skill(o.by, use.by);
  const parts = [[use.item.name, use.plus || use.flat || 0], [`${o.by.name}: ${s.name}`, s.n], ['soulscars', use.scars ? P.soulscars(o.on.build) : 0], ['Magic Pipe', o.pipe ? 1 : 0], ['set by you', o.more || 0]];
  const sum = parts.reduce((n, [, x]) => n + x, 0);
  if (use.power == null) return { n: Math.max(0, sum), parts };
  const row = SW.powerRow(use.power);
  if (!row) throw new Error(`Add the numbers for Power ${use.power} first (Rolls, at the bottom).`);
  const args = { row, crit: o.crit ? 10 : null, extra: sum };
  const roll = SW.damage({ ...args, roll: o.tools ? (i) => [o.roll(i)[0], 4] : o.roll, turned: o.turned });
  return { n: Math.max(0, roll.total), parts, args, roll };
}

// ---------- out of the gear, and back ----------
const cost = (b) => ({ g: b.used?.g || 0, rep: b.used?.rep || 0 });
function taking(b, g, fn) {
  const was = cost(b);
  const bag = !b.gear.includes(g);
  const from = bag ? I.open() : b;
  const rec = { at: from.gear.indexOf(g), before: structuredClone(g), ...(bag ? { bag } : {}) };
  fn(rec, from);
  const now = cost(b);
  rec.used = { g: now.g - was.g, rep: now.rep - was.rep };
  return rec;
}
/** Take one away. Returns what putBack() needs. */
export const take = (b, g) => taking(b, g, (rec, from) => gone(from, g));
/** One less. Only a character has a cost to remember. */
const gone = (from, g) => P.part(from, g, 1, from === SW.play().bag ? 'undo' : 'used');
export function putBack(b, rec) {
  const own = [rec.before.uid, rec.made];
  const from = rec.bag ? I.open() : b;
  from.gear = from.gear.filter((g) => !own.includes(g.uid));
  from.gear.splice(rec.at, 0, structuredClone(rec.before));
  if (rec.used.g || rec.used.rep) b.used = { g: cost(b).g - rec.used.g, rep: cost(b).rep - rec.used.rep };
}

// ---------- Mako Stones ----------
/** { full, left, from, to, each, charge }. full and left are null until you say how many points are in it. */
export function stoneOf(g) {
  const item = B.itemOf(g);
  const m = item.name.match(STONE);
  if (!m) return null;
  const from = +m[2]; const to = +(m[3] || m[2]);
  const each = item.priceFrom || /per point/i.test(item.priceText || '') ? item.price : null;
  const paid = each && g.paid ? g.paid / each : null; // the price says it, when you typed one
  const full = g.pts ?? (from === to ? from : paid >= from && paid <= to && Number.isInteger(paid) ? paid : null);
  return { full, left: g.left ?? full, from, to, each, charge: !!m[1] };
}
export const stones = (b) => b.gear.filter((g) => B.itemOf(g).kind === 'item' && stoneOf(g));
export const stoneName = (g) => { const s = stoneOf(g); return `${s.charge ? 'Mako Charge Crystal' : 'Mako Stone'}, ${s.left == null ? `${s.from} to ${s.to} points` : s.left === s.full ? `${s.full} point${s.full === 1 ? '' : 's'}` : `${s.left} of ${s.full} points left`}`; };
/** Say how many points are in it. charge: the price follows (100G a point and so on). */
export function setPoints(g, n, charge = true) {
  g.pts = n; delete g.left;
  const { each } = stoneOf(g);
  if (charge && each && !g.found) g.paid = each * n;
}
/** Take n points out. An empty stone shatters, a Charge Crystal stays. lose: it breaks whatever is left. */
export const drain = (b, g, n, lose = false) => taking(b, g, (rec, from) => {
  const s = stoneOf(g);
  let one = g;
  if ((g.qty || 1) > 1) { // one out of the stack
    one = { ...structuredClone(g), uid: uid(), qty: 1 };
    rec.made = one.uid;
    g.qty -= 1;
    from.gear.splice(from.gear.indexOf(g) + 1, 0, one);
  }
  const left = Math.max(0, s.left - n);
  if (lose || (!left && !s.charge)) { rec.broke = true; gone(from, one); } else Object.assign(one, { pts: s.full, left });
});
/** How many stones may pay for one spell: 1, or 2 with Mako Stones Master (Core II p. 204). */
export const stoneLimit = (b) => (B.derive(b).known.some((k) => k.id === 'mako-stones-master') ? 2 : 1);
/** A spell that eats a stone (Summon Fairy): the points it has to have, or 0. */
export const eats = (e) => +(e?.cost?.match(/\+ Mako Stone (\d+)/i)?.[1] || 0);

/**
 * Share a cost out. picked: gear, in order. want: points you chose, or null for as many as fit.
 * Returns { list: [{ uid, n: points taken, pays: MP it pays, lose }], n: MP the stones pay, own: MP that are left to pay, max, problem }.
 */
export function shareOut(picked, mp, need = 0, want = null) {
  const list = need ? picked.slice(0, 1) : picked;
  const has = (g) => Math.max(0, (stoneOf(g).left || 0) - need);
  const max = Math.min(mp, list.reduce((n, g) => n + has(g), 0));
  let todo = want == null ? max : Math.min(want, max);
  const n = todo;
  const out = list.map((g) => { const k = Math.min(todo, has(g)); todo -= k; return { uid: g.uid, pays: k, n: k + need, lose: !!need }; }).filter((x) => x.n);
  const small = need && (!list.length || stoneOf(list[0]).left < need);
  return { list: small ? [] : out, n: small ? 0 : n, own: mp - (small ? 0 : n), max: small ? 0 : max, problem: small ? `This spell also uses up a Mako Stone with at least ${need} points.` : '' };
}
/** The character's own part of a cost. */
export const ownPart = (mp, list = []) => (mp || 0) - list.reduce((n, x) => n + x.pays, 0);
export const canPay = (b, mp, list) => { const own = ownPart(mp, list); return own <= 0 || (P.vitals(b).mp != null && P.mpToPay(b) >= own); };
/** Pay with what shareOut() gave, after canPay(). Returns the records for putBack(). */
export function pay(b, mp, list = []) {
  const own = ownPart(mp, list);
  if (own > 0) P.spendMp(b, own);
  return list.map((x) => drain(b, findAt(b, x.uid), x.n, x.lose));
}
/** "3 from a Mako Stone, which shatters". Call it after pay(). */
export const stoneWords = (list, recs) => list.map((x, i) => `${x.lose ? `with a Mako Stone, which is used up${x.pays ? `, ${x.pays} MP from it` : ''}` : `${x.pays} from a ${stoneOf(recs[i].before).charge ? 'Mako Charge Crystal' : 'Mako Stone'}${recs[i].broke ? ', which shatters' : ''}`}`).join(', ');
