// =============================================================
// swgems.js — Fairy Tamer's Gems and what holds them (v0.8.87)
// -------------------------------------------------------------
// A gem works while it is worn, or while it sits in a Gem Case or the
// like that is worn (Core Rulebook II p. 95-96). No screen code here.
// Which gems today's spells need is in swfairy.js.
//
//   Campaign : on a character's sheet, or in the party bag
//     gear item .in     a gem: uid of what holds it (missing = loose)
//     gear item .own    Ornate Jewelry: true = holds gems of your own,
//                       missing = counts as made with its six gems
//     build.gemsIn      true once the loose gems of an older version got their
//                       places (every loose gem counted as inside then)
// Older versions ignore all of it: there a gem in a case is a loose gem.
//
// `b` is anything with a gear list: a character's build, or the bag.
// =============================================================

import * as B from './swbuilder.js';

export const TYPES = ['Earth', 'Water/Ice', 'Fire', 'Wind', 'Light', 'Dark'];
export const ICONS = { Earth: '🪨', 'Water/Ice': '💧', Fire: '🔥', Wind: '🍃', Light: '✨', Dark: '🌑' };

// n = places. pairs = six different elements, or two each of three (Battle Mastery p. 89).
const HOLD = {
  'gem-case': { n: 4 }, 'ornate-jewelry': { n: 6, made: true },
  'snow-moon-flower-jewelry': { n: 6, pairs: true }, 'dl-shield-of-the-great-sacred-tree': { n: 6 },
};
export const isGem = (g) => g.id === B.GEM || /^fairy tamer['’]s gem\b/i.test(B.itemOf(g).name || '');
/** Ornate Jewelry that counts as having the six gems it was made with. */
export const withOwnSix = (g) => !!HOLD[g.id]?.made && !g.own;
export const canOpen = (g) => !!HOLD[g.id]?.made;
/** How many gems it has places for. 0 = it holds none. */
export const room = (g) => (withOwnSix(g) ? 0 : HOLD[g.id]?.n || 0);
/** What holds this gem, or null. */
export const home = (gear, g) => (g.in && gear.find((x) => x.uid === g.in && room(x))) || null;
export const inside = (gear, h) => (room(h) ? gear.filter((g) => g.in === h.uid) : []);
/** The elements in it, as little pictures. */
export const pictures = (gear, h) => inside(gear, h).map((g) => ICONS[g.fairy] || '💎').join('');

function fits(h, types) {
  if (types.length > room(h)) return false;
  if (!HOLD[h.id].pairs) return true;
  const named = types.filter(Boolean); const kinds = new Set(named);
  return kinds.size === named.length || (kinds.size <= 3 && named.every((t) => named.filter((x) => x === t).length <= 2));
}
const typesIn = (gear, h, but = null) => inside(gear, h).filter((g) => g !== but).map((g) => g.fairy || '');
/** Why a gem of this element can't go in, or ''. `but` = a gem that leaves its place for it. */
export function refuses(gear, h, type, but = null) {
  const have = typesIn(gear, h, but);
  if (fits(h, [...have, type || ''])) return '';
  return have.length >= room(h) ? 'It is full' : 'It takes six different elements, or two each of three';
}

// ---------- in and out ----------
/** Put one gem in. Returns what is left of its stack, or null. */
function insert(b, h, g) {
  if ((h.qty || 1) > 1) B.splitOff(b, h);
  const rest = (g.qty || 1) > 1 ? B.splitOff(b, g) : null;
  if (rest) delete rest.in;
  g.in = h.uid; g.eq = null;
  return rest;
}
/** Put one gem in by hand. Returns why not, or ''. */
export function put(b, h, g) {
  const why = refuses(b.gear, h, g.fairy);
  if (!why) insert(b, h, g);
  return why;
}
/** Take a gem out. Returns the stack it is in now. */
export function takeOut(b, g) { delete g.in; return B.restack(b, g); }
/** Ornate Jewelry: gems of your own in it, or the six it was made with. */
export function setOwn(b, h, on) {
  if (on && (h.qty || 1) > 1) B.splitOff(b, h);
  if (on) h.own = true; else { const out = inside(b.gear, h); delete h.own; out.forEach((g) => takeOut(b, g)); }
}

/** After any change: a gem leaves what is gone, full or worn without it, and one place holds one gem. */
export function tidy(b) {
  if (!B.book() || !b.gear.some((g) => g.in)) return;
  const loose = []; const seen = new Map();
  for (const g of [...b.gear]) {
    if (!g.in) continue;
    const h = home(b.gear, g); const have = seen.get(h) || [];
    if (!h || g.eq || !isGem(g) || !fits(h, [...have, g.fairy || ''])) { delete g.in; loose.push(g); continue; }
    seen.set(h, [...have, g.fairy || '']);
    if (g.qty > 1) { const rest = B.splitOff(b, g); delete rest.in; loose.push(rest); }
  }
  for (const h of seen.keys()) if (h.qty > 1) B.splitOff(b, h);
  for (const g of loose) B.restack(b, g);
}

// ---------- filling ----------
export const reach = (g) => { const n = B.gemGrade(g); return n ? B.gemReach(n) : Infinity; }; // nothing tells its grade: it hides nothing
export const cases = (b) => B.inUse(b).filter(room);
/** Loose gems into free places, the useful ones first. spares: also a second one of an element. */
function fill(b, list, types, spares) {
  const there = (t) => b.gear.some((g) => g.fairy === t && isGem(g) && (g.eq || list.some((h) => h.uid === g.in)));
  const loose = () => b.gear.filter((g) => isGem(g) && !g.eq && !home(b.gear, g));
  const rank = (g) => (!g.fairy ? 1 : there(g.fairy) ? 3 : types.includes(g.fairy) ? 0 : 2);
  for (const h of list) {
    for (;;) {
      const g = loose().filter((x) => (spares || rank(x) < 3) && !refuses(b.gear, h, x.fairy)).sort((x, y) => rank(x) - rank(y) || reach(y) - reach(x) || 0)[0];
      if (!g) break;
      insert(b, h, g);
    }
  }
}
export const fillOne = (b, h, types = []) => fill(b, [h], types, true);
export const couldFill = (b, h) => room(h) > 0 && b.gear.some((g) => isGem(g) && !g.eq && !home(b.gear, g) && !refuses(b.gear, h, g.fairy));
/**
 * Get what you wear ready for these elements. Only swaps a gem out when its
 * place is needed; free places take whatever else is loose.
 */
export function pack(b, types, level) {
  const list = cases(b);
  if (!list.length) return;
  const at = (g) => list.find((h) => h.uid === g.in);
  const best = (l) => l.reduce((a, g) => (!a || reach(g) > reach(a) ? g : a), null);
  for (const t of types) {
    const mine = b.gear.filter((g) => isGem(g) && g.fairy === t);
    const now = best(mine.filter((g) => g.eq || at(g)));
    const g = best(mine.filter((x) => !x.eq && !at(x)));
    if (!g || (now && reach(now) >= Math.min(level, reach(g)))) continue;
    // How little a gem in a place is missed: 0 least. null = it stays.
    const spare = (x) => (x.fairy === t ? 0 : !x.fairy ? 3 : !types.includes(x.fairy) ? 1
      : b.gear.some((y) => y !== x && isGem(y) && y.fairy === x.fairy && (y.eq || at(y)) && reach(y) >= reach(x)) ? 2 : null);
    const ways = list.flatMap((h) => [...(refuses(b.gear, h, t) ? [] : [{ h, n: -1 }]),
      ...inside(b.gear, h).filter((x) => spare(x) != null && !refuses(b.gear, h, t, x)).map((out) => ({ h, out, n: spare(out) }))]).sort((x, y) => x.n - y.n);
    if (!ways.length) continue;
    const { h, out } = ways[0];
    if (out) takeOut(b, out);
    insert(b, h, g);
  }
  fill(b, list, types, false);
}
/** The same character with that done, to look ahead. Nothing is saved. */
export function packed(b, types, level) {
  const z = { ...b, gear: structuredClone(b.gear) };
  pack(z, types, level);
  return z;
}
/** Once for characters from before v0.8.87, where every loose gem counted as inside a worn case. */
export function settle(b, types, level) {
  if (b.gemsIn || !b.done || !B.book()) return;
  B.splitWorn(b);
  pack(b, types, level);
  b.gemsIn = true;
}
