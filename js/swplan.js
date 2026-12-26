// =============================================================
// swplan.js — Sword World: planning a character ahead (v0.8.21)
// -------------------------------------------------------------
// A list of class levels to take one after the other, up to level 15,
// and the combat feats to learn on the way. No screen code here.
//
//   Campaign : on the character's sheet
//     build.plan = { steps: [{ cls, lvl }], feats: { [slot level]:
//                    { id, pick, vagrant? } } }
//
// Nothing calculated is saved. A step the character has reached, on
// this page or anywhere else, simply drops out. Every step is worked
// out by the builder itself on a copy of the character, so the numbers
// follow the same rules as the sheet.
// =============================================================

import * as B from './swbuilder.js';

const own = (b) => (b.plan ??= { steps: [], feats: {} });
const now = (b, cls) => b.classes[cls] || 0;

/** The steps still ahead. */
export const steps = (b) => (b.plan?.steps || []).filter((s) => s.lvl > now(b, s.cls) && B.classByName(s.cls));
/** The level a class has at the end of the plan. */
export const planned = (b, cls) => Math.max(now(b, cls), ...steps(b).filter((s) => s.cls === cls).map((s) => s.lvl));
/** The highest level this character can reach in a class: 0 when it can't be learned. */
export function ceiling(b, cls) {
  const r = B.raceById(b.race);
  if (!b.free && r?.restricted?.includes(cls)) return 0;
  return b.free ? B.MAX_LEVEL : Math.min(B.MAX_LEVEL, r?.cap || B.MAX_LEVEL);
}

/** Plan a class up to a level. Returns how many steps were added. */
export function add(b, cls, to) {
  const from = planned(b, cls);
  const top = Math.min(to, ceiling(b, cls));
  const list = steps(b); // drops what is done
  for (let lvl = from + 1; lvl <= top; lvl++) list.push({ cls, lvl });
  own(b).steps = list;
  return Math.max(0, top - from);
}
/** Take a step out, with the higher levels of the same class. */
export function remove(b, i) {
  const list = steps(b);
  const s = list[i];
  if (s) own(b).steps = list.filter((x) => x.cls !== s.cls || x.lvl < s.lvl);
}
/** Can a step trade places with the one before (-1) or after (1)? Levels of one class stay in order. */
export function canMove(b, i, by) {
  const list = steps(b);
  return !!list[i] && !!list[i + by] && list[i].cls !== list[i + by].cls;
}
export function move(b, i, by) {
  if (!canMove(b, i, by)) return;
  const list = steps(b);
  [list[i], list[i + by]] = [list[i + by], list[i]];
  own(b).steps = list;
}
export const clear = (b) => { delete b.plan; };
/** Choose the feat for a learning slot ahead, or null to leave it open. */
export function setFeat(b, level, choice) {
  const { feats } = own(b);
  if (choice) feats[level] = choice; else delete feats[level];
}

/** The character without a form or anything else that passes. */
function copy(b) {
  const x = structuredClone(b);
  delete x.now; delete x.plan;
  return x;
}
/** Fill the learning slots a copy has with the feats of the plan. */
function fill(x, b) {
  B.featSlots(x).forEach((level, i) => { x.feats[i] ??= b.plan?.feats[level] || null; });
}

/**
 * Work out every step. Returns { start, end, total, rows }, where start
 * and end are what B.derive gives, and each row is
 *   { cls, lvl, cost, total, need, build, was, d, slot }
 *     total  XP for this step and all before it
 *     need   XP still to earn for that
 *     build  the character after the step, d its numbers, was those before
 *     slot   the learning slot that comes with it, if any
 */
export function walk(b) {
  const left = B.xp(b).left;
  let x = copy(b);
  const start = B.derive(x);
  let was = start; let total = 0;
  const rows = steps(b).map(({ cls, lvl }) => {
    const cost = B.xpCost(cls, lvl - 1, lvl);
    total += cost;
    x = structuredClone(x);
    x.classes[cls] = lvl;
    fill(x, b);
    const d = B.derive(x);
    const row = { cls, lvl, cost, total, need: Math.max(0, total - left), build: x, was, d, slot: d.slots.length > was.slots.length ? d.slots[d.slots.length - 1] : null };
    was = d;
    return row;
  });
  return { start, end: was, total, rows };
}

/** Why the first step can't be taken now ('' = it can). */
export function takeBlock(b) {
  const [s] = steps(b);
  return s ? B.classBlock(b, s.cls) : 'Nothing planned';
}
/** Take the first step for real, with its feat if that fits. Returns the row, or null. */
export function take(b) {
  if (takeBlock(b)) return null;
  const [row] = walk(b).rows;
  B.setClass(b, row.cls, row.lvl);
  const { slot } = row;
  if (slot?.feat && !slot.problems.length) {
    const i = B.featSlots(b).length - 1;
    for (let k = 0; k < i; k++) b.feats[k] ??= null; // no holes in saved lists
    b.feats[i] = slot.choice;
    delete b.plan.feats[slot.level];
  }
  own(b).steps = steps(b);
  return row;
}
