// =============================================================
// swfairy.js — a Fairy Tamer's types of the day (v0.8.51)
// -------------------------------------------------------------
// Core Rulebook II p. 96: each morning at 6:00 a Fairy Tamer picks four
// of the six types, and only those spells work that day. Basic Fairy
// Magic always does. Magus Arts p. 135-136 adds two more patterns:
// three types with higher ranks, or all six with lower ranks and the
// special Chaos spells.
//
//   Campaign : pc.build.fairy = { mode: 4 | 3 | 6, types: [names], old? }
//              old = a new day began since; it goes on until you choose again
//
// The ranks of the two patterns are not in here: they are read from the
// "Contract patterns" note of your library, and follow the Magus Arts
// switch of the campaign.
// =============================================================

import { state } from './state.js';
import { uid } from './rng.js';
import * as B from './swbuilder.js';
import { shown } from './swbooks.js';

export const CLS = 'Fairy Tamer';
export const TYPES = ['Earth', 'Water/Ice', 'Fire', 'Wind', 'Light', 'Dark'];
export const ICONS = { Earth: '🪨', 'Water/Ice': '💧', Fire: '🔥', Wind: '🍃', Light: '✨', Dark: '🌑' };

export const levelOf = (b) => b?.classes?.[CLS] || 0;

// ---------- patterns ----------
/** { 3: { level: rank }, 6: { level: rank } } out of the note's text. */
function readRanks(text) {
  const out = { 3: {}, 6: {} };
  for (const line of String(text || '').split('\n')) {
    const at = /^3 systems/i.test(line) ? out[3] : /^all systems/i.test(line) ? out[6] : null;
    if (!at) continue;
    for (const [, from, to, rank] of line.matchAll(/level (\d+)(?: to (\d+))?: (?:rank )?(\d+)/gi)) {
      for (let n = +from; n <= +(to || from); n++) at[n] = +rank;
    }
  }
  return out;
}
let read = { text: null, ranks: readRanks('') };
function ranks() {
  const note = (state.sw.library?.notes || []).find((n) => n.cls === CLS && n.title === 'Contract patterns' && shown(n));
  const text = note?.text || '';
  if (read.text !== text) read = { text, ranks: readRanks(text) };
  return read.ranks;
}
/** The patterns open to a Fairy Tamer of this level: [{ mode, rank }], rank = highest typed spell. */
export const patterns = (level) => [{ mode: 4, rank: level }, ...[3, 6].filter((m) => ranks()[m][level]).map((mode) => ({ mode, rank: ranks()[mode][level] }))];

/** What counts today: { mode, types, rank, old }, or null when there is no choice that fits. */
export function today(b) {
  const f = b?.fairy;
  const p = f && patterns(levelOf(b)).find((x) => x.mode === f.mode);
  return p && f.types.length === f.mode ? { ...p, types: f.types, old: !!f.old } : null;
}
export function choose(b, mode, types) { b.fairy = { mode, types: TYPES.filter((t) => types.includes(t)) }; }
/** Does this character still have to choose for today? */
export const due = (b) => !!b?.done && levelOf(b) > 0 && today(b)?.old !== false;

// ---------- spells ----------
/** The type of a spell: one of TYPES, 'Special', or '' for Basic. A cantrip names its type in its text. */
export const typeOf = (e) => (TYPES.includes(e.group) || e.group === 'Special' ? e.group : TYPES.find((t) => String(e.text || '').startsWith(`Typed Fairy Magic: ${t},`)) || '');
/** Why the day's contract leaves a spell out, or ''. Gems come after this. */
function notToday(b, e, type, level, t) {
  if (!type) return e.lvl > level ? 'above your level' : '';
  if (type === 'Special') return e.lvl > level ? 'above your level' : t?.mode === 6 ? '' : 'only on a day with all six elements';
  if (!t) return e.lvl > Math.max(...patterns(level).map((p) => p.rank)) ? 'above your level' : 'no elements chosen yet';
  if (!t.types.includes(type)) return `${type} is not one of today's elements`;
  return e.lvl > t.rank ? `above rank ${t.rank}, the highest today` : '';
}
/** Why a gem leaves a spell out, or ''. */
function noGem(b, e, type, level, t) {
  // One that fits your class level is enough for all you can cast, also for the higher ranks of three elements (III p. 113).
  const need = Math.min(e.lvl, level);
  const buy = `needs a gem for ${B.gradeText(B.gradeFor(need))} (${gemPrice(need)}G)`;
  if (type && type !== 'Special') {
    const n = gemCheck(b, t.types).reach[type];
    return !n ? `no ${type} gem equipped` : n < need ? `${buy}, your ${type} gem is for level ${n} at most` : '';
  }
  if (!type) { const n = bestReach(b); return !n ? "no Fairy Tamer's Gem equipped" : n < need ? `${buy}, your best one is for level ${n} at most` : ''; }
  const { reach } = gemCheck(b, TYPES);
  const lacking = TYPES.filter((x) => !(reach[x] >= need));
  return lacking.length ? `Chaos spells take a gem for level ${need} or higher of every element, and ${lacking.join(', ')} ${lacking.length === 1 ? "doesn't" : "don't"} have one ready` : '';
}
/** Why a spell can't be cast today, or ''. Spells of other classes always pass. */
export function block(b, e) {
  if (e.cls !== CLS || !levelOf(b)) return '';
  const type = typeOf(e); const level = levelOf(b); const t = today(b);
  return notToday(b, e, type, level, t) || noGem(b, e, type, level, t);
}
/** Spells the day's contract allows and the gems don't: { n, noBasic }. */
export function hiddenByGems(b) {
  const level = levelOf(b); const t = today(b);
  const list = (state.sw.library?.entries || []).filter((e) => e.kind === 'spell' && e.cls === CLS && shown(e) && !notToday(b, e, typeOf(e), level, t) && noGem(b, e, typeOf(e), level, t));
  return { n: list.length, basic: list.some((e) => !typeOf(e)) };
}
/** Spells that call a fairy, which has to be of today's types. */
export const summons = (e) => e.cls === CLS && /^(Summon Fairy|Fairy Lord)\b/.test(e.name);

// ---------- gems ----------
// Each gem belongs to one element (Magus Arts p. 137): gear.fairy = its name,
// missing = not said yet, like every gem from before v0.8.51.
// What holds gems, and how many. Ornate Jewelry is made with its six (II p. 223).
const CASES = { 'gem-case': 4, 'snow-moon-flower-jewelry': 6, 'dl-shield-of-the-great-sacred-tree': 6 };
export const isGem = (g) => /^fairy tamer['’]s gem\b/i.test(B.itemOf(g).name || '');
/** Every gem on its own: [{ g, worn, type, grade, at (in its stack) }]. A stack gives one for each piece. */
export const gems = (b) => b.gear.filter(isGem).flatMap((g) => Array.from({ length: g.qty || 1 }, (_, i) => ({ g, worn: !!g.eq && !i, type: g.fairy || '', grade: B.gemGrade(g), at: i })));
/** Say which element a gem is. One out of a stack becomes an item of its own, in its place. */
export function nameGem(b, id, at, type) {
  const g = b.gear.find((x) => x.uid === id);
  if (!g) return;
  if (at > 0 && g.qty > 1) b.gear.splice(b.gear.indexOf(g), 0, { ...structuredClone(g), uid: uid(), qty: at });
  if (g.qty > 1) { g.qty -= at || 0; if (g.qty > 1) B.splitOff(b, g); }
  if (type) g.fairy = type; else delete g.fairy;
  B.restack(b, g);
}
const gemPrice = (level) => (B.gearById(B.GEM)?.price || 0) * B.gradeFor(level);
const reachOf = (x) => (x.grade ? B.gemReach(x.grade) : Infinity); // nothing tells its grade: it hides nothing
const roomIn = (used) => used.reduce((n, id) => n + (CASES[id] || 0), 0);
/** How high the best gem you have ready goes, whatever its element: for Basic Fairy Magic. 0 = none. */
function bestReach(b) {
  const used = B.inUse(b).map((g) => B.itemOf(g).id);
  if (used.includes('ornate-jewelry')) return Infinity;
  return Math.max(0, ...gems(b).filter((x) => x.worn || roomIn(used)).map(reachOf));
}
/**
 * Which of these elements have their gem ready: { ok, low, away, unsure, none, spare, reach }.
 * Loose gems count as inside a case you wear, the needed ones first.
 *   reach = the highest spell each element's gem is good for, 0 without one
 *   low = ready, but of a grade below your level (an unknown grade isn't)
 *   away = you own the gem but don't wear it, none = no gem of that element
 *   unsure = none known, while `spare` gems that are ready have no element yet
 */
export function gemCheck(b, types) {
  const out = { ok: [], low: [], away: [], none: [], unsure: [], spare: 0, reach: Object.fromEntries(types.map((t) => [t, 0])) };
  const used = B.inUse(b).map((g) => B.itemOf(g).id);
  if (used.includes('ornate-jewelry')) return { ...out, ok: [...types], reach: Object.fromEntries(types.map((t) => [t, Infinity])) };
  const level = levelOf(b);
  const best = (list) => list.reduce((a, x) => (!a || reachOf(x) > reachOf(a) ? x : a), null);
  const all = gems(b);
  let room = roomIn(used);
  const open = [];
  for (const t of types) {
    const mine = all.filter((x) => x.type === t);
    const worn = best(mine.filter((x) => x.worn)); const loose = room ? best(mine.filter((x) => !x.worn)) : null;
    // The case only gives up a place when the gem in it is needed.
    const x = worn && (!loose || reachOf(worn) >= Math.min(level, reachOf(loose))) ? worn : loose;
    if (!x) { open.push(t); continue; }
    if (x === loose) room--;
    out.reach[t] = reachOf(x);
    (reachOf(x) < level ? out.low : out.ok).push(t);
  }
  const blank = all.filter((x) => !x.type);
  const worn = blank.filter((x) => x.worn).length;
  out.spare = worn + Math.min(room, blank.length - worn);
  // Which element a gem without one has is anyone's guess, so it counts for each of them.
  const guess = out.spare ? Math.max(...blank.filter((x) => x.worn || room).map(reachOf)) : 0;
  for (const t of open) {
    const kind = out.spare ? 'unsure' : all.some((x) => x.type === t) ? 'away' : 'none';
    out[kind].push(t);
    out.reach[t] = guess;
  }
  return out;
}
/** What is missing for these elements, in sentences, or ''. */
export function gemWarning(b, types) {
  const { away, none, unsure, low, spare } = gemCheck(b, types);
  const list = (x) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0]);
  const s = (n) => (n === 1 ? '' : 's');
  return [none.length && `No gem for ${list(none)}.`,
    away.length && `The gem${s(away.length)} for ${list(away)} ${away.length === 1 ? "isn't" : "aren't"} equipped.`,
    unsure.length && `${list(unsure)} ${unsure.length === 1 ? 'has' : 'have'} no gem of their own yet, and ${spare} equipped gem${s(spare)} ${spare === 1 ? 'has' : 'have'} no element set.`.replace('has no gem of their own', 'has no gem of its own'),
    low.length && `The gem${s(low.length)} for ${list(low)} ${low.length === 1 ? 'is' : 'are'} below your level: get ${B.gradeText(B.gradeFor(levelOf(b)))}, ${gemPrice(levelOf(b))}G each.`,
  ].filter(Boolean).join(' ');
}
