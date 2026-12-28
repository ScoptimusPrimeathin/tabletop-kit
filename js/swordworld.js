// =============================================================
// swordworld.js — Sword World 2.5 rules for rolls (v0.8.1)
// -------------------------------------------------------------
// No screen code here, just rules. The numbers of the Power Table
// come from YOUR book: each Power has a row of ten values (2d = 3
// to 12), typed in or imported once and shared by all campaigns.
//
//   Global   : state.sw     = { powers: { '7': [ten numbers], … } }
//   Campaign : state.swPlay = { active, known, gmView, pcs: [{ id, name, fails,
//                know: { sv, sage } (Monster Knowledge, see swmonsters.js),
//                weapons: [{ id, name, power, crit, extra, acc,
//                            fencer, magic }],
//                checks:  [{ id, name, sv, kind }],
//                build: { … } (the character sheet, see swbuilder.js) }] }
//   Weapons and checks filled in by a sheet also have from: 'sheet',
//   and edited: true once you change them by hand.
//
// Page numbers in comments are Core Rulebook I.
// =============================================================

import { state, save } from './state.js';
import { rollDie, uid } from './rng.js';
import { on } from './swbooks.js';

export const XP_PER_FAIL = 50;   // p. 92 and 134
const MIN_CRIT = 8;              // p. 137: the final Critical Value is never below 8
const NO_CRIT = 13;              // p. 137: 13 or more never crits

export const KINDS = {
  check: 'Normal check (tie succeeds)',
  contest: 'Attack / active side (must beat it)',
  initiative: 'Initiative (double 6s are just 12)',
};

/** Whole number from a text box; '' or nonsense → fallback. */
export function num(v, fallback = 0) {
  const n = parseInt(String(v ?? '').replace('−', '-'), 10);
  return Number.isFinite(n) ? n : fallback;
}

export const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

// ---------- characters ----------
/** The character a campaign starts with, until it gets a name. */
export const FIRST_NAME = 'My character';
const newPc = (name) => ({ id: uid(), name, fails: 0, weapons: [], checks: [] });

/** This campaign's Sword World data, created on first use. */
export function play() {
  if (!state.swPlay) state.swPlay = {};
  const p = state.swPlay;
  p.pcs ??= [];
  if (!p.pcs.some((c) => !c.archived)) p.pcs.push(newPc(FIRST_NAME));
  if (!p.pcs.some((c) => c.id === p.active && !c.archived)) p.active = p.pcs.find((c) => !c.archived).id;
  return p;
}

/** The characters you're playing. Archived ones are only in the ⋯ menu. */
export const party = () => play().pcs.filter((c) => !c.archived);

/** The character whose weapons and checks are on screen. */
export function pc() {
  const p = play();
  return p.pcs.find((c) => c.id === p.active);
}

export function addPc(name) {
  const c = newPc(name);
  const p = play();
  p.pcs.push(c);
  p.active = c.id;
  save('swPlay');
  return c;
}

/** Delete a character. Returns a function that puts it back. */
export function removePc(id) {
  const p = play();
  const at = p.pcs.findIndex((c) => c.id === id);
  if (at < 0) return () => {};
  const [gone] = p.pcs.splice(at, 1);
  const fresh = p.pcs.some((c) => !c.archived) ? null : play().active; // a new, empty character took its place
  play(); // makes sure one character is left and selected
  save('swPlay');
  return () => {
    if (state.swPlay !== p) return; // another campaign is open now
    if (fresh) p.pcs = p.pcs.filter((c) => !(c.id === fresh && c.name === FIRST_NAME && !c.build && !c.weapons.length && !c.checks.length));
    p.pcs.splice(at, 0, gone);
    p.active = gone.archived ? p.active : gone.id;
    play();
    save('swPlay');
  };
}

/** A second copy of a character, sheet and all. */
export function copyPc(c) {
  const p = play();
  const twin = { ...structuredClone(c), id: uid(), name: `${c.name} (copy)` };
  delete twin.auto; // a color of its own in the log
  if (twin.build) delete twin.build.sentAt;
  for (const l of twin.build?.ledger || []) delete l.purse; // the party purse got that money once
  p.pcs.splice(p.pcs.indexOf(c) + 1, 0, twin);
  p.active = twin.id;
  save('swPlay');
  return twin;
}

export function archivePc(c, on) {
  if (on) c.archived = true; else { delete c.archived; play().active = c.id; }
  play();
  save('swPlay');
}

/** Add or replace a weapon/check. `list` is 'weapons' or 'checks'. */
export function putItem(list, item) {
  const items = pc()[list];
  const i = items.findIndex((x) => x.id === item.id);
  if (i >= 0) items[i] = items[i].from ? { ...item, from: items[i].from, edited: true } : item; else items.push({ ...item, id: uid() });
  save('swPlay');
}

export function removeItem(list, id) {
  const c = pc();
  // Remember a deleted sheet entry, so the sheet doesn't put it back.
  if (c.build && c[list].some((x) => x.id === id && x.from)) c.build.hidden.push(id);
  c[list] = c[list].filter((x) => x.id !== id);
  save('swPlay');
}

export function changeFails(c, d) {
  c.fails = Math.max(0, (c.fails || 0) + d);
  save('swPlay');
}

// ---------- Power rows ----------
export const powerRow = (power) => state.sw.powers?.[power] || null;

/** Ten whole numbers, for 2d results 3 to 12. */
const validRow = (r) => Array.isArray(r) && r.length === 10 && r.every((n) => Number.isInteger(n) && n >= 0);

export function setPowerRow(power, row) {
  if (!validRow(row)) throw new Error('A Power row needs ten numbers, for rolls 3 to 12.');
  state.sw.powers = { ...state.sw.powers, [power]: row };
  save('sw');
}

/** Pull ten numbers out of pasted text; null if there aren't exactly ten. */
export function parseRow(text) {
  const nums = (String(text).match(/\d+/g) || []).map(Number);
  return nums.length === 10 ? nums : null;
}

/** Import the Power rows of a private data file. Returns how many it held. */
export function importPowers(obj) {
  const rows = Object.entries(obj.powers || {}).filter(([p, r]) => /^\d+$/.test(p) && validRow(r));
  if (!rows.length) return 0;
  state.sw.powers = { ...state.sw.powers, ...Object.fromEntries(rows) };
  save('sw');
  return rows.length;
}

// ---------- 2d checks (p. 90–92) ----------
const twoDice = () => [rollDie(6), rollDie(6)];

/**
 * Judge a 2d roll.
 *   sv     Standard Value (class level + ability modifier)
 *   mod    bonus or penalty for this roll
 *   target number to reach, or null to just see the Success Value
 *   kind   see KINDS
 * Returns { dice, value, auto: 'success'|'failure'|null, success: true|false|null }
 */
export function judge(dice, { sv = 0, mod = 0, target = null, kind = 'check' }) {
  const sum = dice[0] + dice[1];
  if (sum === 2) return { dice, value: 0, auto: 'failure', success: false };
  // Double 6s always succeed, and count as 5 higher if a value is
  // needed (p. 92). Initiative is the exception (p. 105).
  if (sum === 12 && kind !== 'initiative') {
    return { dice, value: Math.max(0, sv + 12 + 5 + mod), auto: 'success', success: true };
  }
  const value = Math.max(0, sv + sum + mod); // never below 0 (p. 95)
  const success = target == null ? null : kind === 'contest' ? value > target : value >= target;
  return { dice, value, auto: null, success };
}

/** What Fatigue takes off every 2d check (Daemon's Line p. 17, see swline.js). */
export const tiredMod = (c) => (c.tired >= 2 && on('line') ? -Math.min(2, c.tired - 1) : 0);
/** The same for the line that shows a finished check. */
export const tiredText = (r) => (r.tired ? ` ${signed(r.tired)} (Fatigue)` : '');

/** Roll a check for a character; an Automatic Failure earns 50 XP. opts.dice: already rolled. `tired` in the result = what Fatigue took off. */
export function rollCheck(c, opts) {
  const tired = tiredMod(c);
  const r = judge(opts.dice || twoDice(), { ...opts, mod: (opts.mod || 0) + tired });
  if (tired) r.tired = tired;
  if (r.auto === 'failure') changeFails(c, 1);
  return r;
}

// ---------- damage (p. 133–138) ----------
/** Final Critical Value after modifiers, or null when it can't crit. */
export function finalCrit(crit, mod = 0, lowest = MIN_CRIT) {
  if (crit == null || crit === '') return null;
  const c = Math.max(lowest, crit + mod);
  return c >= NO_CRIT ? null : c;
}

/** The weapon's Critical Value; attacking with Fencer levels lowers it by 1. A `lowCrit` weapon may start below the usual limit. */
export const weaponCrit = (w, mod = 0) => finalCrit(w.crit, (w.fencer ? -1 : 0) + mod, w.lowCrit ? Math.min(MIN_CRIT, w.crit) : MIN_CRIT);

/**
 * Work out damage.
 *   row     the Power row
 *   crit    final Critical Value (null = never)
 *   extra   Extra Damage, added once however long the chain
 *   bonus   other damage increases (feats, spells, a Weak Point…)
 *   defense the target's Defense; `magic` damage ignores it
 *   lethal  Lethal Strike I: rolls of 3–11 count as 1 higher (p. 259)
 *   roll    function giving two dice for roll number i (swapped out by the tests)
 *   turned  what Change Fate adds to roll number i, up to 12 (Core II p. 37)
 *   most    stop after this many rolls, whatever they show
 * Returns { rolls: [{ dice, sum, value, crit, turned }], fumble, table, total, applied }
 */
export function damage({ row, crit, extra = 0, bonus = 0, defense = 0, magic = false, lethal = false, roll = twoDice, turned = () => 0, most = Infinity }) {
  const rolls = [];
  let table = 0;
  for (;;) {
    const dice = roll(rolls.length);
    let sum = dice[0] + dice[1];
    if (sum === 2) {
      rolls.push({ dice, sum, value: 0, crit: false });
      // Double 1s on the first roll: no damage at all. On a critical
      // reroll the chain simply ends and earlier damage stays.
      if (rolls.length === 1) return { rolls, fumble: true, table: 0, total: 0, applied: 0 };
      break;
    }
    const more = Math.min(12 - sum, turned(rolls.length));
    sum += more;
    if (lethal && sum <= 11) sum += 1;
    const isCrit = crit != null && sum >= crit;
    rolls.push({ dice, sum, value: row[sum - 3], crit: isCrit, ...(more ? { turned: more } : {}) });
    table += row[sum - 3];
    if (!isCrit || rolls.length >= most) break;
  }
  const total = table + extra + bonus;
  const applied = Math.max(0, total - (magic ? 0 : defense));
  return { rolls, fumble: false, table, total, applied };
}

/** Roll a weapon's damage for a character. Double 1s earn 50 XP. */
/** `power` is only needed for guns, whose Power comes from the bullet. */
export function rollDamage(c, w, { bonus = 0, defense = 0, critMod = 0, lethal = false, power = w.power, ...rest } = {}) {
  const row = powerRow(power);
  if (!row) throw new Error(`Add the numbers for Power ${power} first.`);
  const r = damage({ row, crit: weaponCrit(w, critMod), extra: w.extra, bonus, defense, magic: w.magic, lethal, ...rest });
  if (r.fumble) changeFails(c, 1);
  return r;
}
