// =============================================================
// swabyss.js — Sword World and the Abyss (v0.8.17)
// -------------------------------------------------------------
// Three things from Abyss Breaker. No screen code here; names, texts
// and tables come from your private file.
//   1. Abyss Enhancement: better weapons and armor, each with a curse
//   2. Dark Hunters: Essence Weaving, paid for with HP
//   3. Abyss Gazers: materials that enhance a spell
//
//   Campaign : on the character's sheet
//     gear item .abyss  [{ id, pick?, curse, table, cursePick?, fee, lost? }]
//         id    the enhancement or Abyss Skill    pick  what it is for
//         curse the two dice, such as '16'        table 1, or 2 = additional
//         fee   what the work cost                lost  the curse is all that is left
//     build.curse       { curse, table, cursePick? }  one a race is born with
//     build.corrupt     [{ id, roll, by?, up?, down? }]  Abyss Corruption
//         by = uid of the item that brought it
//     build.now.weave   { weaving id: true }  Essence Weaving still going
//     build.now.shallow true while inside a Shallow Abyss
//     build.now.enh     { 'spell id:n': true }  enhancements that last
//
//   Fields in the data file: builder.abyss { prices, shard, shards, redo,
//   mats, classes, types, packages, enh, curses, curses2, corruption }.
//   An enhancement or curse has mod { min, acc, extra, crit, def, eva } for
//   the item itself and fx for whoever has it; ask = class | type | package.
//   Library entries of kind `weaving` have grow [{ level, fx }], state,
//   shallow (fx while inside), pay, and spectral = throw | far | melee |
//   heavy for the ones that throw with the mind. Spells have enh [{ mat,
//   dur, text, mp?, power? }]. `limited` marks a Monster Knowledge check
//   that only knows some classifications.
//   Page numbers are Abyss Breaker.
// =============================================================

import { rollDie, uid } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as L from './swlibrary.js';
import * as P from './swplay.js';

export const HUNTER = 'Dark Hunter';
const MAX_ENHANCEMENTS = 2;    // on one item, p. 38
const LOWEST_CRIT = 8;         // p. 39
const FAR = 20;                // metres added by one weaving, p. 32
const THROWN = 'Thrown Weapons';

export const rules = () => B.book()?.abyss || null;
const die = () => rollDie(6);
const two = () => `${die()}${die()}`;

// =============================================================
// 1. Abyss Enhancement (p. 38–46)
// =============================================================
export const enhancement = (r) => rules()?.enh.find((e) => e.id === r.id) || null;
export const curseOf = (r) => (r.table === 2 ? rules()?.curses2 : rules()?.curses)?.find((c) => c.roll === r.curse) || null;
/** An enhancement in words, with what it was chosen for. */
export const title = (r) => { const e = enhancement(r); return e?.short && r.pick ? e.short.replace('{}', r.pick) : e?.name || r.id; };

const canChange = (item) => ['weapon', 'armor', 'shield'].includes(item.kind) && !item.natural;
/** Can this item get an Abyss Enhancement at all? A Drake's own sword is left out. */
export const enhanceable = (g) => !!rules() && !g.sword && canChange(B.itemOf(g));

/** An item with its enhancements and curses worked in. */
export function enhanced(item, g) {
  if (!g.abyss?.length || !rules() || item.missing) return item;
  const parts = g.abyss.map((r) => ({ r, e: enhancement(r), c: curseOf(r) }));
  const mods = parts.flatMap(({ r, e, c }) => [r.lost ? null : e?.mod, c?.mod]).filter(Boolean);
  const plus = (key) => mods.reduce((n, m) => n + (m[key] || 0), 0);
  // "-2, but never below 1": an item that already needs less stays as it is.
  const min = (n) => { const x = (n || 0) + plus('min'); return x < 1 ? Math.min(n || 0, 1) : x; };
  const crit = (n) => (typeof n === 'number' && plus('crit') ? Math.max(Math.min(n, LOWEST_CRIT), n + plus('crit')) : n);
  const names = parts.map(({ c }) => c?.name).filter(Boolean);
  const before = names.filter((n) => !/^Of /.test(n));
  const after = names.filter((n) => /^Of /.test(n)).map((n) => n.slice(3));
  const out = {
    ...item,
    name: [...before, item.name, after.length && `of ${after.join(' and ')}`].filter(Boolean).join(' '),
    notes: [...(item.notes || []), ...parts.flatMap(({ r, e, c }) => [
      `Abyss Enhancement: ${title(r)}${r.lost ? ' (lost)' : e?.text && !e.skill ? `. ${e.text}` : ''}`,
      c && `Curse "${c.name}"${r.cursePick ? ` (${r.cursePick})` : ''}, ${c.on}: ${c.text}`])].filter(Boolean),
  };
  if (item.modes) out.modes = item.modes.map((m) => ({ ...m, min: min(m.min), acc: (m.acc || 0) + plus('acc'), extra: (m.extra || 0) + plus('extra'), crit: crit(m.crit) }));
  if (item.min != null) out.min = min(item.min);
  if (item.kind !== 'weapon') { out.def = (item.def || 0) + plus('def'); out.eva = (item.eva || 0) + plus('eva'); }
  return out;
}

/** What the work cost, which counts toward the item's price (p. 40). */
export const fees = (g) => (g.abyss || []).reduce((n, r) => n + (r.fee || 0), 0);
export const feeFor = (g) => rules().prices[B.itemOf(g).rank] ?? null;
/** One curse makes an item sell for half of what it otherwise would. */
export const saleFactor = (g) => Math.min(1, ...(g.abyss || []).map((r) => (curseOf(r)?.sell ? curseOf(r).sell * 2 : 1)));

// ---------- a curse someone was born with (Arcane Relic p. 18) ----------
/** Does this race come with an Abyss Curse of its own? */
export const bornCursed = (b) => !!rules() && !!B.raceOf(b)?.curse;
/** The curse that counts now, or null. It sleeps inside a Shallow Abyss, and with a closed eye. */
export function ownCurse(b) {
  if (!bornCursed(b) || !b.curse || b.now?.shallow) return null;
  const s = B.raceOf(b).curseState;
  return s && !b.now?.on?.[s] ? null : curseOf(b.curse);
}
/** A curse from the first table: rolled, or the one with these dice. */
export function newCurse(b, curse = null) {
  if (!curse) return rollCurse(b, false, false);
  const r = { table: 1, curse };
  return curseOf(r)?.ask ? { ...r, cursePick: rollClass() } : r;
}
/** Pay the shards for another roll. You may keep the old curse, but the shards are gone. */
export const redoOwn = (b) => (take(b, rules().shard, B.raceOf(b).curse.redo) ? newCurse(b) : null);

/** Curses of gear that count now: carried ones always, the others while the item is in use. */
export const activeCurses = (b) => b.gear.flatMap((g) => (g.abyss || []).map((r, i) => ({ g, r, i, c: curseOf(r) })).filter(({ c }) => c && (c.on === 'carried' || g.eq)));

/** What everything here adds to the character, as [label, fx, key]. */
export function extraFx(b) {
  if (!rules()) return [];
  const out = [];
  for (const g of b.gear) {
    if (!g.abyss || !g.eq) continue;
    for (const r of g.abyss) {
      const e = enhancement(r);
      if (r.lost || !e) continue;
      if (e.fx && (!e.implement || g.implement || B.isStaff(g))) out.push([e.name, e.fx, `abyss-${e.id}`]);
      if (e.ask === 'package') out.push([title(r), [{ stat: 'package', n: 1, only: r.pick }], `abyss-${e.id}-${r.pick}`]);
    }
  }
  for (const { g, i, c } of activeCurses(b)) if (c.fx) out.push([`Curse: ${c.name}`, c.fx, `curse-${g.uid}-${i}`]);
  const mine = ownCurse(b);
  if (mine?.fx) out.push([`Curse: ${mine.name}`, mine.fx, 'curse-own']);
  for (const x of b.corrupt || []) {
    const row = corruptionRow(x);
    if (row?.fx) out.push(['Abyss Corruption', row.fx, `corrupt-${x.id}`]);
    if (x.up) out.push(['Abyss Corruption', [{ stat: x.up, n: row.swap }, { stat: x.down, n: -row.swap }], `corrupt-${x.id}`]);
  }
  for (const e of weavings(b)) {
    const grown = (e.grow || []).filter((x) => x.level <= level(b)).pop();
    if (grown) out.push([e.name, grown.fx]);
    if (e.shallow && b.now?.shallow) out.push([`${e.name} (Shallow)`, e.shallow]);
    else if (e.fx && b.now?.weave?.[e.id]) out.push([e.name, e.fx]);
  }
  return out;
}
export const hasFx = (b, stat) => [...activeCurses(b).map(({ c }) => c), ownCurse(b)].some((c) => c?.fx?.some((e) => e.stat === stat));

// ---------- shards and other materials ----------
const stacks = (b, id) => b.gear.filter((g) => g.id === id);
export const have = (b, id) => stacks(b, id).reduce((n, g) => n + (g.qty || 1), 0);
export const shards = (b) => have(b, rules().shard);
/** Something found or handed over: it cost nothing. */
export function gain(b, id, n = 1) {
  const g = stacks(b, id).find((x) => x.found);
  if (g) g.qty = (g.qty || 1) + n; else b.gear.push({ uid: uid(), id, qty: n, found: true, paid: 0 });
}
/** Use some up, found ones first. Returns false, and takes nothing, when there are too few. */
export function take(b, id, n) {
  if (have(b, id) < n) return false;
  for (const g of [...stacks(b, id)].sort((x, y) => !!y.found - !!x.found)) {
    const part = Math.min(n, g.qty || 1);
    if (part) P.part(b, g, part, 'used');
    n -= part;
  }
  return true;
}

// ---------- the work itself ----------
export const choices = (g) => rules().enh.filter((e) => e.on.includes(B.itemOf(g).kind));
export const shardCost = (g) => rules().shards[g.abyss?.length || 0] ?? null;
/** Why this can't be done to an item ('' = it can). `ready` = bought with it already done. */
export function enhanceBlock(b, g, e, ready = false) {
  const done = g.abyss || [];
  if (done.length >= MAX_ENHANCEMENTS) return 'Two enhancements is the most an item can have';
  if (done.some((r) => r.id === e.id)) return 'It already has this one';
  if (e.oneHand && !B.itemOf(g).modes?.some((m) => /^1H/.test(m.stance))) return 'Only for one-handed weapons';
  if (!ready && shards(b) < shardCost(g)) return `Needs ${shardCost(g)} Abyss Shards, you have ${shards(b)}`;
  return '';
}
/** Roll a curse this character doesn't have yet (p. 40). `both` = choose between the two tables. */
function rollCurse(b, skill, both) {
  const mine = new Set([...(b.curse ? [b.curse] : []), ...b.gear.flatMap((g) => g.abyss || [])].map((r) => `${r.table}:${r.curse}`));
  let r;
  do r = { table: skill || (both && die() > 3) ? 2 : 1, curse: two() }; while (mine.has(`${r.table}:${r.curse}`));
  const ask = curseOf(r)?.ask;
  if (ask) r.cursePick = rollClass();
  return r;
}
/** A random classification, from the two halves of a d66 table. */
const rollClass = () => { const roll = `${rollDie(2)}${die()}`; return rules().classes.find(([n]) => n === roll)[1]; };
/** Enhance one item. Returns its record, or null when it can't be done. */
export function enhance(b, g, id, { pick = '', fee = 0, ready = false, both = false } = {}) {
  const e = rules().enh.find((x) => x.id === id);
  if (!e || (e.ask && !pick) || enhanceBlock(b, g, e, ready)) return null;
  let one = g;
  if (g.qty > 1) { // only one of a stack changes
    g.qty -= 1;
    one = { ...structuredClone(g), uid: uid(), qty: 1, eq: null };
    b.gear.push(one);
  }
  if (!ready) take(b, rules().shard, shardCost(one));
  const r = { id, ...(pick ? { pick } : {}), fee, ...rollCurse(b, e.skill, both) };
  one.abyss = [...(one.abyss || []), r];
  return { g: one, r };
}
/** Shards to roll new curses: `all` = both at once. */
export const redoCost = (g, all = false) => rules().redo[g.abyss.length - 1] * (all ? g.abyss.length : 1);
export function redo(b, g, which, { both = false } = {}) {
  const list = which == null ? g.abyss.map((_, i) => i) : [which];
  if (!take(b, rules().shard, redoCost(g, list.length > 1))) return false;
  for (const i of list) {
    const r = g.abyss[i];
    const fresh = rollCurse(b, r.table === 2 && enhancement(r)?.skill, both);
    delete r.cursePick;
    Object.assign(r, fresh);
  }
  return true;
}

// ---------- Abyss Skills ----------
/** Skills on the items in use, with their numbers. */
export function skills(b, d = B.derive(b)) {
  return b.gear.filter((g) => g.eq && g.abyss).flatMap((g) => g.abyss.filter((r) => !r.lost && enhancement(r)?.skill).map((r) => {
    const e = enhancement(r);
    return { g, e, sv: e.check ? d.level + d.mods[e.check] : null, extra: e.dmg?.add ? d.level + d.mods[e.dmg.add] : 0 };
  }));
}

// ---------- Abyss Corruption (p. 44–45) ----------
export const corruptionRow = (x) => rules()?.corruption.rows.find((r) => r.roll === x.roll) || null;
export const corruptionLevel = (b) => (b.corrupt || []).reduce((n, x) => n + (corruptionRow(x)?.level || 0), 0);
/** Items that brought corruption stay with you until it is all gone. */
export const stuck = (b, g) => (b.corrupt || []).some((x) => x.by === g.uid);
/** Roll on the table and apply it. Returns { dice, row, note }. */
export function corrupt(b, by = null) {
  const dice = [die(), die()];
  const roll = dice[0] + dice[1];
  const row = rules().corruption.rows.find((r) => r.roll === roll);
  // Two results only last until the next corruption, and some don't stack.
  b.corrupt = (b.corrupt || []).filter((x) => !corruptionRow(x)?.until && !(row.once && x.roll === roll));
  const x = { id: uid(), roll, ...(by ? { by } : {}) };
  let note = '';
  if (row.hurt) {
    const n = Math.ceil(P.vitals(b).maxHp * row.hurt / 100);
    P.harm(b, n); note = `${n} damage`;
  }
  if (row.lose) {
    const all = b.gear.flatMap((g) => (g.abyss || []).filter((r) => !r.lost).map((r) => ({ g, r })));
    if (all.length) { const { g, r } = all[rollDie(all.length) - 1]; note = `${B.itemOf(g).name} loses ${title(r)}`; r.lost = true; }
  }
  if (row.swap) {
    const keys = B.ABILITIES.map(([k]) => k);
    x.up = keys.splice(die() - 1, 1)[0];
    x.down = keys[rollDie(5) - 1];
    const name = (k) => B.ABILITIES.find(([y]) => y === k)[1];
    note = `${name(x.up)} +${row.swap}, ${name(x.down)} −${row.swap}`;
  }
  if (note) x.note = note;
  // Damage and a lost enhancement happen at once, so nothing of them can be removed later.
  if (!row.hurt && !row.lose) b.corrupt.push(x);
  return { dice, roll, row, note, level: corruptionLevel(b) };
}
/** Take one away with shards, or for free when an Abyss Core was destroyed. */
export function cleanse(b, id, free = false) {
  if (!free && !take(b, rules().shard, rules().corruption.cost)) return false;
  b.corrupt = b.corrupt.filter((x) => x.id !== id);
  return true;
}

// =============================================================
// 2. Dark Hunter (p. 28–35)
// =============================================================
const level = (b) => b.classes[HUNTER] || 0;
/** Essence Weavings this character has learned, as Library entries. */
export function weavings(b) {
  if (!level(b) || !L.library()) return [];
  return String(b.learned?.[HUNTER] || '').split('\n').map((x) => x.trim()).filter(Boolean)
    .map((n) => L.byName(HUNTER, n)?.of).filter((e, i, all) => e?.kind === 'weaving' && all.indexOf(e) === i);
}
/** What is still missing to learn one ('' = nothing). */
export function weaveBlock(b, e) {
  if (e.lvl > level(b)) return `level ${e.lvl}`;
  const names = weavings(b).map((x) => x.name);
  return !e.prer || e.prer.split(' or ').some((n) => names.includes(n)) ? '' : e.prer;
}
/** Learned weavings whose needs aren't met. */
export const weaveProblems = (b) => weavings(b).map((e) => [e, weaveBlock(b, e)]).filter(([, why]) => why);
export const mental = (d) => d.stats[`check:${HUNTER}:Mental Power`]?.value ?? 0;

/** Rolls and pays the HP. `cap` = the most a Major Action costs. */
export const majorCap = (e) => { const m = /^2d(?:\((\d+)\))?/.exec(e.cost || ''); return m ? +(m[1] || 12) : 0; };
export const weaveUseBlock = (b) => { const v = P.vitals(b); return v.out || v.dead ? 'You are unconscious' : ''; };
/** A Minor Action weaving: pay, and keep it going when it lasts. */
export function weave(b, e) {
  const cost = e.cost || e.pay || '';
  const n = /^1d/.test(cost) ? die() : parseInt(cost, 10) || 0;
  P.harm(b, n);
  if (e.state) (P.now(b).weave ??= {})[e.id] = true;
  return n;
}
export const going = (b, e) => !!b.now?.weave?.[e.id];
export const stopWeave = (b, id) => { delete b.now?.weave?.[id]; };
/** The HP a Major Action costs: the dice of its own check, nothing on double 1s (p. 29). */
export function payMajor(b, cap, dice, fumble) {
  const n = fumble ? 0 : Math.min(cap, dice[0] + dice[1]);
  P.harm(b, n);
  return n;
}

/** Extra ways to attack: throwing with the mind (p. 30, 32, 34). `help` = tools of attacks() in swbuilder.js. */
export function spectral(b, d, help) {
  const know = Object.fromEntries(weavings(b).filter((e) => e.spectral).map((e) => [e.spectral, e]));
  if (!know.throw) return [];
  const power = mental(d);
  const cost = majorCap(know.throw);
  const out = [];
  for (const g of b.gear) {
    const item = B.itemOf(g);
    if (item.kind !== 'weapon' || item.natural || !item.modes) continue;
    item.modes.forEach((m, i) => {
      const melee = B.book().weaponCats.find((c) => c.name === m.cat)?.use === 'melee' && m.cat !== 'Wrestling';
      const ok = m.cat === THROWN ? m.stance === '1H*' || (know.heavy && /^2H/.test(m.stance))
        : melee && ((know.melee && /^1H(?!R)/.test(m.stance)) || (know.heavy && /^2H/.test(m.stance)));
      // Stones and the like are the same thrown or swung: one entry for each grip is enough.
      if (!ok || out.some((a) => a.uid === g.uid && a.mode.power === m.power && a.mode.cat === m.cat)) return;
      const mode = { ...m, cat: THROWN };
      const near = m.cat === THROWN ? parseInt(/\((\d+)m/.exec(m.range || '')?.[1] || 10, 10) : 10;
      const reach = know.far ? near + FAR : near;
      out.push({
        ...help.numbers(item, mode, power, d.stats[`check:${HUNTER}:Mental Power`]?.parts),
        key: `${g.uid}:sp${i}`, uid: g.uid, item, mode, cls: HUNTER, options: [HUNTER], hpCost: cost,
        name: `${know.throw.name}: ${item.name}${item.modes.length > 1 ? ` (${m.stance.replace('*', '')})` : ''}`,
        crit: m.crit, critDown: false, magic: false, range: `${know.far ? 2 : near > 10 ? 2 : 1}(${reach}m)`,
        why: !help.rank(mode, item) ? `rank ${m.rank} needs a proficiency feat for thrown weapons`
          : (m.min || 0) > d.scores.spi ? `Minimum Strength ${m.min}, your Spirit is ${d.scores.spi}` : '',
      });
    });
  }
  return out;
}

// =============================================================
// 3. Materials for Abyssal Magic (p. 18–19)
// =============================================================
const KIND = { blood: 0, crystal: 1, great: 2 };
/** Items that pay for an enhancement, cheapest first. Shards only by shards. */
export const materials = (x) => (x.mat === 'shard' ? [rules().shard] : rules().mats.slice(KIND[x.mat]));
export const matName = (x) => B.gearById(materials(x)[0])?.name || x.mat;
const lasting = (b, e, i) => !!b.now?.enh?.[`${e.id}:${i}`];
export const lasts = (x) => !/^one time$/i.test(x.dur);
/** What a cast needs with these enhancements chosen: { mp, power, use: { item: n }, missing }. */
export function castWith(b, e, chosen, mp) {
  const out = { mp, power: null, use: {}, missing: '' };
  for (const i of [...chosen].sort()) {
    const x = e.enh[i];
    if (x.mp != null) out.mp = x.mp;
    if (x.power != null) out.power = x.power;
    if (lasting(b, e, i)) continue; // paid for already
    const id = materials(x).find((m) => have(b, m) > (out.use[m] || 0));
    if (id) out.use[id] = (out.use[id] || 0) + 1; else out.missing ||= matName(x);
  }
  return out;
}
export function payMaterials(b, e, chosen, plan) {
  for (const [id, n] of Object.entries(plan.use)) take(b, id, n);
  for (const i of chosen) if (lasts(e.enh[i])) (P.now(b).enh ??= {})[`${e.id}:${i}`] = true;
}
export const running = (b, e, i) => lasting(b, e, i);
export const stopEnh = (b, e, i) => { delete b.now?.enh?.[`${e.id}:${i}`]; };
/** Materials worth showing: those this character has or could use. */
export const kit = (b) => [...rules().mats, rules().shard].map((id) => ({ id, name: B.gearById(id)?.name || id, n: have(b, id) }));
