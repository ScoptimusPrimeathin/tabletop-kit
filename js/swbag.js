// =============================================================
// swbag.js — the party bag and what everyone carries (v0.8.41)
// -------------------------------------------------------------
// The bag holds things that no single character keeps, and a purse
// for shared money. No screen code here.
//
//   Campaign : state.swPlay.bag = { gear: [same shape as build.gear, never
//                worn], g: money in the purse, log: [{ ts, what, g }],
//                off: true when the bag is switched off,
//                carrier: id of who has it in a fight (missing = the first
//                character), all: true = house rule, everyone reaches it }
//              missing = never used
//   On a character's ledger, `purse` is what a line put in the purse.
//
// A character's money is the sum of what they earned minus what their
// gear cost, so an item can't simply change lists. Whoever gives it away
// keeps its cost in `build.used`, and whoever gets it has the same
// amount taken off theirs: nobody's money or reputation changes.
//
// A place is 'bag' or the id of a character.
// =============================================================

import { state, save, emit } from './state.js';
import { uid } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import { stuck } from './swabyss.js';
import { fees, reps } from './swupgrade.js';
import * as A from './swalong.js';
import * as D from './swdisgrace.js';
import * as H from './swgems.js';

const KEEP = 60; // lines of purse history

const EMPTY = { gear: [], g: 0, log: [] };
/** The bag, to look at. */
export const bag = () => SW.play().bag || EMPTY;
/** The bag, to change. */
export const open = () => (SW.play().bag ??= { gear: [], g: 0, log: [] });
export const isOn = () => !bag().off;
export function setOn(value) {
  if (value) delete open().off; else open().off = true;
  save('swPlay'); emit();
}

/** Characters who can carry something. */
export const people = () => SW.party().filter((c) => c.build?.done);
/** Who has the bag in a fight. It counts as theirs there: handing something over takes time (Core I p. 140). */
export const carrier = () => people().find((c) => c.id === bag().carrier) || people()[0] || null;
export function setCarrier(id) { open().carrier = id; save('swPlay'); emit(); }
/** House rule: in a fight everyone reaches into the bag as if it were theirs. */
export const forAll = () => !!bag().all;
export function setForAll(on) { if (on) open().all = true; else delete open().all; save('swPlay'); emit(); }
/** Is it (still) in the bag? */
export const inBag = (g) => bag().gear.includes(g);
const pcOf = (place) => SW.play().pcs.find((c) => c.id === place);
/** What has a gear list: the bag itself, or a character's sheet. */
const holder = (place) => (place === 'bag' ? open() : pcOf(place)?.build);
export const placeName = (place) => (place === 'bag' ? 'Party bag' : pcOf(place)?.name || '');
export const places = () => [...(isOn() ? ['bag'] : []), ...people().map((c) => c.id)];
export const find = (place, id) => (place === 'bag' ? bag() : pcOf(place)?.build)?.gear.find((g) => g.uid === id) || null;

// ---------- lists ----------
const TYPES = [
  ['use', 'To use up'], ['weapon', 'Weapons'], ['ammo', 'Ammunition'], ['armor', 'Armor and shields'], ['accessory', 'Accessories'],
  ['tool', 'Tools and other things'], ['material', 'Materials'], ['mount', 'Mounts'], ['loot', 'Loot to sell'],
];
const GROUPS = {
  Herbs: 'use', Potions: 'use', 'Adventure Tools (Consumables)': 'use', Chemicals: 'use', 'Food/Drink': 'use',
  'Enhancement Materials': 'material', 'Golem Materials': 'material', 'Golem Enhancing Items': 'material',
  Mounts: 'mount', 'Mount Armor': 'mount', 'Mount Items': 'mount', 'Mount Weapons': 'mount', 'Work Animals': 'mount',
};
export function typeOf(item) {
  if (item.card) return 'use'; // an Alchemist's cards, crude ones too
  if (item.sell && GROUPS[item.group] !== 'material') return 'loot'; // Abyss Shards sell too, but they are mostly for using
  if (item.kind === 'shield') return 'armor';
  if (item.kind !== 'item') return item.kind;
  return /^Mako Stone/.test(item.name) ? 'use' : GROUPS[item.group] || 'tool';
}
/**
 * What these places hold, by type and name:
 * [{ type, label, rows: [{ name, n, held: [{ place, g, n }] }] }]
 * Gems in a Gem Case are not in it: they show with the case, which has a row of its own then.
 */
export function listed(where) {
  const all = new Map();
  for (const place of where) {
    const gear = (place === 'bag' ? bag() : pcOf(place)?.build)?.gear || [];
    for (const g of gear) {
      if (H.home(gear, g)) continue;
      const item = B.itemOf(g); const type = typeOf(item); const n = g.qty || 1;
      const key = `${type} ${item.name}${H.inside(gear, g).length ? ` ${g.uid}` : ''}`;
      if (!all.has(key)) all.set(key, { type, name: item.name, n: 0, held: [] });
      const row = all.get(key);
      row.n += n; row.held.push({ place, g, n });
    }
  }
  const rows = [...all.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  return TYPES.map(([type, label]) => ({ type, label, rows: rows.filter((r) => r.type === type) })).filter((t) => t.rows.length);
}

/** The gems in something. */
export const gemsIn = (place, g) => H.inside((place === 'bag' ? bag() : pcOf(place)?.build)?.gear || [], g);

// ---------- moving ----------
/** Why this can't leave where it is ('' = it can). */
export function blocked(place, g) {
  if (place === 'bag') return '';
  const b = pcOf(place).build;
  if (g.sword) return 'This magic sword belongs to its owner.';
  if (stuck(b, g)) return "It brought Abyss Corruption, so it can't go until all of that is removed.";
  if (g.eq) return 'In use. Take it off first.';
  if (JSON.stringify(b.now || {}).includes(g.uid)) return 'It fell off when this character transformed. Put it back on or change back first.';
  return '';
}
/** Add to (sign 1) or take off (−1) what a character has spent on things they no longer have. */
function settle(b, g, n, sign) {
  b.used = { ...b.used, g: (b.used?.g || 0) + sign * B.unitPrice(g) * n, rep: (b.used?.rep || 0) + sign * B.unitRep(g) * n };
}
const keep = (place) => { if (place === 'bag') { H.tidy(open()); save('swPlay'); } else B.touch(pcOf(place)); };

/** Move n of something; what is in a Gem Case goes along. Returns the id of the stack it is in now, or false when it can't. */
export function move(from, to, id, n = Infinity) {
  const g = find(from, id); const a = holder(from); const z = holder(to);
  if (!g || !z || from === to || blocked(from, g)) return false;
  const have = g.qty || 1; const k = Math.max(1, Math.min(n, have));
  const copy = (x, qty) => ({ ...structuredClone(x), qty, ...(x.id === B.GEM && B.gemGrade(x) ? { grade: B.gemGrade(x) } : {}) }); // its price may stay behind
  const along = H.inside(a.gear, g);
  const it = copy(g, k);
  if (from !== 'bag') settle(a, g, k, 1);
  if (k === have) a.gear = a.gear.filter((x) => x !== g); else { g.qty = have - k; it.uid = uid(); }
  delete it.eq; delete it.owner; delete it.in;
  if (to === 'bag' && B.unitRep(g)) it.owner = from; // whose Disgrace it is when it is lost
  z.gear.push(it);
  if (to !== 'bag') settle(z, it, k, -1);
  for (const x of along) {
    const y = copy(x, x.qty || 1);
    if (from !== 'bag') settle(a, x, y.qty, 1);
    a.gear = a.gear.filter((q) => q !== x);
    z.gear.push(y);
    if (to !== 'bag') settle(z, y, y.qty, -1);
  }
  const now = B.restack(z, it);
  keep(from); keep(to);
  return now.uid;
}

/** A character stops wearing or holding something. */
export function takeOff(place, id) {
  const g = find(place, id); if (!g) return;
  g.eq = null;
  B.restack(pcOf(place).build, g);
  keep(place);
}

/** Put something found straight in the bag, or with a character. It cost nobody anything. */
export function add(g, place = 'bag') {
  const it = { uid: uid(), qty: 1, found: true, paid: 0, ...g };
  const to = holder(place);
  to.gear.push(it);
  B.restack(to, it);
  keep(place);
}
/** Something with a name of its own. worth: what it sells for. */
export function addOwn(name, qty, worth, place = 'bag') {
  const id = `own-${uid()}`;
  add({ id, qty, custom: { id, name, kind: 'item', group: 'Other', ...(worth ? { sell: worth } : {}), src: 'Your own' } }, place);
}
/** Take up to n of an item out of the bag. Returns how many there were. */
export function takeOut(itemId, n) {
  let left = n;
  for (const g of bag().gear.filter((x) => x.id === itemId)) { const k = Math.min(left, g.qty || 1); if (k) remove('bag', g.uid, k); left -= k; }
  return n - left;
}

/** Take one thing out again, by its uid. */
export function lose(id) { if (!find('bag', id)) return; open().gear = bag().gear.filter((g) => g.uid !== id); save('swPlay'); }

/** Used up, lost or thrown away. */
export function remove(place, id, n = 1, sold = false) {
  const g = find(place, id); if (!g) return;
  if (place !== 'bag') { P.part(pcOf(place).build, g, n, 'used'); keep(place); return; }
  const who = g.owner && pcOf(g.owner);
  if (who?.build) { D.lost(who.build, g, Math.min(n, g.qty || 1), sold); B.touch(who); }
  if (n >= (g.qty || 1)) open().gear = bag().gear.filter((x) => x !== g); else g.qty -= n;
  keep('bag');
}
/** What one brings when sold. */
export const price = (g) => Math.floor(B.saleValue(g) / 2);
/** Sell. From the bag the money goes in the purse. Returns the money. */
export function sell(place, id, n = 1) {
  const g = find(place, id); if (!g) return 0;
  const k = Math.min(n, g.qty || 1); const got = price(g) * k;
  if (place !== 'bag') { P.part(pcOf(place).build, g, k, 'sold'); keep(place); return got; }
  note(`Sold ${B.itemOf(g).name}${k > 1 ? ` ×${k}` : ''}`, got);
  remove('bag', id, k, true);
  return got;
}
export const lootInBag = () => bag().gear.filter((g) => typeOf(B.itemOf(g)) === 'loot' && !H.home(bag().gear, g));
export const sellLoot = () => lootInBag().reduce((n, g) => n + sell('bag', g.uid, g.qty || 1), 0);

/** Take a purchase back: the money returns in full. */
export function unbuy(place, id, n = 1) { const g = find(place, id); if (!g || place === 'bag') return; P.part(pcOf(place).build, g, n, 'undo'); keep(place); }

// ---------- wearing ----------
/**
 * What a character could put in one line of B.outfit(): [{ place, g }], what is there now first,
 * then their own, then what the bag and the others can spare.
 */
export function fitting(c, id) {
  const b = c.build; const at = B.outfit(b).find((r) => r.id === id)?.g || null;
  const own = b.gear.filter((g) => B.markFor(b, g, id) && (!g.eq || g === at) && !H.home(b.gear, g));
  const rest = places().filter((p) => p !== c.id).flatMap((p) => (p === 'bag' ? bag() : pcOf(p).build).gear.filter((g, _, gear) => !g.eq && !H.home(gear, g) && !blocked(p, g) && B.markFor(b, g, id)).map((g) => ({ place: p, g })));
  return [...own.sort((x, y) => (y === at) - (x === at)).map((g) => ({ place: c.id, g })), ...rest];
}
/** The character with this on (or off, when it is on there now), to compare. Nothing is saved. */
export function trying(c, id, { place, g }) {
  const b = structuredClone(c.build);
  if (place !== c.id) b.gear.push({ ...structuredClone(g), eq: null });
  const it = b.gear.find((x) => x.uid === g.uid);
  if (it.eq && B.outfit(b).find((r) => r.id === id)?.g === it) { it.eq = null; B.tidySlots(b); } else B.equip(b, it, id);
  return b;
}
/** Change the gems of a character or the bag: fn(b), where b has the gear list. */
export function gems(place, fn) { const r = fn(holder(place)); keep(place); return r; }
/** Put it on. Something from the bag or someone else changes hands first, one of it. */
export function putOn(c, id, { place, g }) {
  let at = g.uid;
  if (place !== c.id) at = move(place, c.id, g.uid, 1);
  const it = at && find(c.id, at);
  if (!it) return;
  B.equip(c.build, it, id);
  keep(c.id);
}

// ---------- the purse ----------
function note(what, g) {
  const b = open();
  b.g += g;
  b.log = [...b.log, { ts: Date.now(), what, g }].slice(-KEEP);
}
/**
 * Buy something from the shop.
 *   o: { purse: the purse pays, bag: it goes in the bag, guild: through the Adventurers' Guild }
 * Returns why not, or ''. Reputation is always the character's own.
 */
export function buy(c, item, o = {}) {
  const no = D.refused(c.build, item, o.guild);
  if (no) return no;
  const plain = (item.price || 0) + fees({ up: item.up });
  const more = D.extra(c.build, item, plain, o.guild); const cost = plain + more; // Disgrace
  if (o.purse && bag().g < cost) return `The purse has only ${bag().g.toLocaleString('en-US')}G`;
  if (o.purse && o.bag && !item.rep && !reps({ up: item.up })) { // nothing to do with the character
    if (cost) note(`Bought ${item.name}`, -cost);
    add({ id: item.id, ...(item.grade ? { grade: item.grade } : {}), ...(item.up?.length ? { up: item.up } : {}) }); // like something found: no character paid for it
    return '';
  }
  if (o.purse && cost) {
    note(`${item.name} for ${c.name}`, -cost);
    P.post(c.build, { what: `From the party purse, for ${item.name}`, g: cost, purse: -cost });
  }
  const g = B.buy(c.build, item);
  D.charge(c.build, item, more);
  if (o.bag) { g.eq = null; move(c.id, 'bag', g.uid, 1); }
  return '';
}
/** Money from a character into the purse; below zero it goes the other way. Returns why not, or ''. */
export function pay(place, n) {
  const c = pcOf(place);
  if (!n || !c?.build) return '';
  if (n > 0 && B.money(c.build).left < n) return `${c.name} doesn't have that much`;
  if (n < 0 && bag().g < -n) return "The purse doesn't have that much";
  note(n > 0 ? `From ${c.name}` : `To ${c.name}`, n);
  P.post(c.build, { what: n > 0 ? 'Into the party purse' : 'From the party purse', g: -n, purse: n });
  keep(place);
  return '';
}
/** Share the purse equally. What doesn't divide stays. Returns the share. fellows: they take a share too, and `earned(fellow, g)` is told. */
export function share(fellows = [], earned = () => {}) {
  const who = people(); const each = who.length ? Math.floor(bag().g / (who.length + fellows.length)) : 0;
  if (each > 0) { who.forEach((c) => pay(c.id, -each)); fellows.forEach((n) => { note(`To ${n.name}`, -each); earned(n, each); }); }
  return Math.max(0, each);
}
/** Found or lost money that goes straight in or out. */
export function purseChange(n) {
  if (!n) return '';
  if (bag().g + n < 0) return "The purse doesn't have that much";
  note(n > 0 ? 'Added' : 'Spent', n); save('swPlay');
  return '';
}

/** The purse pays for something a step in Daemon's Line may take back. Returns its line for refund(). */
export function spend(n, what) { note(what, -n); return bag().log.at(-1); }
export function refund(line) {
  const b = open();
  b.g -= line.g;
  b.log = b.log.filter((x) => x.ts !== line.ts || x.what !== line.what || x.g !== line.g);
}

// ---------- undo ----------
const PARTS = ['gear', 'used', 'ledger', 'disgrace'];
const now = () => JSON.stringify([SW.play().bag ?? null, SW.play().pcs.map((c) => [c.id, c.build ? PARTS.map((k) => c.build[k] ?? null) : null]), A.snap()]);
/** Do something, and return a function that takes it back. That one returns false when more has changed since. */
export function withUndo(run) {
  const before = now(); run(); const after = now(); const at = state.campaigns.active;
  return () => {
    if (state.campaigns.active !== at || now() !== after) return false;
    const [b, pcs, fellows] = JSON.parse(before);
    A.putBack(fellows);
    if (b) SW.play().bag = b; else delete SW.play().bag;
    for (const [id, parts] of pcs) {
      const c = pcOf(id);
      if (!parts || !c?.build) continue;
      PARTS.forEach((k, i) => { if (parts[i] == null) delete c.build[k]; else c.build[k] = parts[i]; });
      B.touch(c);
    }
    save('swPlay'); emit();
    return true;
  };
}
