// =============================================================
// swhand.js — changing any number of a character by hand (v0.8.84)
// -------------------------------------------------------------
// You type what a number should BE; this file works out what to store.
// No screen code here.
//
//   Campaign : on each character's sheet (pc.build)
//     adj     what you added to a number the app works out, by its key
//             (see swbuilder.js). `strMod` and so on are the ability
//             modifiers; `part:<section>:hp` and so on belong to a
//             section of the body. `acc` and `dmg` count for every attack.
//     ledger  money, reputation, XP, Sword Shards, growths and rank get a
//             "Changed by hand" line with the difference, so History shows
//             it and removing the line undoes it
//     scars   { add, text, hand: true } for soulscars
//
// A change by hand is a difference, never a fixed number: gear and
// level-ups still count on top of it.
// =============================================================

import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as X from './swextras.js';
import * as D from './swdisgrace.js';

const WHAT = 'Changed by hand';
const MOST = 999999999;
const PARTS = [['hp', 'maximum HP', 'maxHp'], ['mp', 'maximum MP', 'maxMp'], ['eva', 'Evasion', 'eva'], ['def', 'Defense', 'def']];
const grown = (b) => b.growth.reduce((n, x) => n + x, 0);

/** Read a number the app works out, by its key in `adj`. Null = this character has none. */
function read(b, key, d = B.derive(b)) {
  const part = /^part:(.*):(\w+)$/.exec(key);
  if (part) return d.sections.find((s) => s.name === part[1])?.[PARTS.find(([k]) => k === part[2])[2]] ?? null;
  if (key === 'acc' || key === 'dmg') return b.adj[key] || 0;
  if (d.scores[key] != null) return d.scores[key];
  if (key.endsWith('Mod') && d.mods[key.slice(0, -3)] != null) return d.mods[key.slice(0, -3)];
  return d.stats[key]?.value ?? null;
}

/**
 * Make such a number come out as `want`. Some effects halve a number or
 * keep it above a limit, so this steps closer until it fits. Returns
 * false, and changes nothing, when the rules never let it get there.
 */
export function make(b, key, want) {
  const was = b.adj[key];
  for (let i = 0; i < 20; i++) {
    const diff = want - read(b, key);
    if (!diff) { if (!b.adj[key]) delete b.adj[key]; return true; }
    b.adj[key] = (b.adj[key] || 0) + diff;
  }
  if (was) b.adj[key] = was; else delete b.adj[key];
  return false;
}

/**
 * Everything that can be changed:
 * [{ id, name, fields: [{ key, label, value, adj, sign, min, max, options }] }]
 *   adj   what is added by hand now (undefined when it isn't that kind)
 *   sign  a plus sign is normal here, as in a modifier of +3
 */
export function groups(c) {
  const b = c.build; const d = B.derive(b); const v = P.vitals(b, d); const m = B.money(b); const st = d.stats;
  const calc = (key, label, more = {}) => ({ key: `adj:${key}`, label, value: read(b, key, d), adj: b.adj[key] || 0, ...more });
  const level = (name) => ({ key: `class:${name}`, label: name, value: b.classes[name] || 0, min: 0, max: B.MAX_LEVEL });
  const ranks = B.book().ranks || [];
  const all = [
    { id: 'now', name: 'HP and MP now', fields: [
      { key: 'now:hp', label: `HP (of ${v.maxHp})`, value: v.hp }, { key: 'now:mp', label: `MP (of ${v.maxMp})`, value: v.mp, min: 0 }] },
    { id: 'own', name: 'Money and rewards', fields: [
      { key: 'own:g', label: 'Money (G)', value: m.left }, { key: 'own:rep', label: 'Reputation', value: m.repLeft },
      { key: 'own:xp', label: 'XP to spend', value: B.xp(b).left }, { key: 'own:shards', label: 'Sword Shards', value: B.earned(b, 'shards'), min: 0 },
      { key: 'own:growths', label: 'Ability growths to roll', value: B.growthsAllowed(b) - grown(b), min: 0 },
      { key: 'own:fails', label: 'Automatic failures', value: c.fails || 0, min: 0 },
      { key: 'own:scars', label: 'Soulscars', value: P.soulscars(b), min: 0 },
      X.work()?.most ? { key: 'own:workXp', label: 'Work XP', value: X.workXp(b), min: 0 } : null,
      D.on() ? { key: 'own:disgrace', label: 'Disgrace, without titles', value: D.other(b), min: 0 } : null,
      ranks.length ? { key: 'own:rank', label: 'Adventurer Rank', value: P.rank(b).name, options: ['None', ...ranks.map((r) => r.name)] } : null] },
    { id: 'scores', name: 'Abilities', fields: B.ABILITIES.flatMap(([k, n]) => [calc(k, n), calc(`${k}Mod`, `${n} modifier`, { sign: true })]) },
    { id: 'stats', name: 'HP, MP, defenses and magic', fields: [
      calc('hp', 'Maximum HP'), calc('mp', 'Maximum MP'), ...['fort', 'will', 'eva', 'def', 'move'].map((k) => calc(k, st[k].name)),
      ...d.magic.map((x) => calc(x.key, `${x.magic}, Magic Power`))] },
    ...d.sections.map((s) => ({ id: `part:${s.name}`, name: s.name, fields: PARTS.map(([k, label]) => calc(`part:${s.name}:${k}`, label[0].toUpperCase() + label.slice(1))) })),
    { id: 'attacks', name: 'Every attack', fields: [calc('acc', 'Added to Accuracy', { sign: true }), calc('dmg', 'Added to damage', { sign: true })] },
    { id: 'checks', name: 'Skill checks', fields: d.checks.map((k) => calc(k.key, k.name, { sign: true })) },
    { id: 'classes', name: 'Class levels', fields: d.cls.map((x) => level(x.name)) },
    { id: 'more', name: 'Classes you don\'t have', fields: B.classList(b).filter((x) => !b.classes[x.name]).map((x) => level(x.name)) },
  ];
  return all.map((g) => ({ ...g, fields: g.fields.filter((f) => f && f.value != null) })).filter((g) => g.fields.length);
}

/** What you typed as a number, or the reason it isn't one. */
function parse(f, text) {
  const t = text.replace(/[\s,_]|G$/gi, '').replace('−', '-');
  if (!/^[+-]?\d{1,9}$/.test(t)) return `${f.label}: type a whole number`;
  if (t[0] === '+' && !f.sign) return `${f.label}: type the new total, not what to add`;
  const n = +t;
  if (f.min != null && n < f.min) return `${f.label}: ${f.min} is the lowest`;
  if (n > (f.max ?? MOST)) return `${f.label}: ${f.max ?? MOST} is the highest`;
  return n;
}

// Levels and abilities come first, because the other numbers follow from them.
const ORDER = ['class:', 'adj:', 'own:', 'now:'];
const orderOf = (key) => ORDER.findIndex((x) => key.startsWith(x)) * 10 + (/^adj:\w+Mod$/.test(key) ? 1 : key.startsWith('adj:') && !B.ABILITIES.some(([k]) => key === `adj:${k}`) ? 2 : 0);

/**
 * Change numbers: { key: text }, keys from groups(). Only what differs is
 * touched. An emptied box puts a worked-out number back to the rulebook's.
 * All or nothing: returns '' or the reason nothing was changed.
 */
export function change(c, typed) {
  const fields = new Map(groups(c).flatMap((g) => g.fields).map((f) => [f.key, f]));
  const todo = [];
  for (const [key, raw] of Object.entries(typed)) {
    const f = fields.get(key); const text = String(raw).trim();
    if (!f || text === String(f.value)) continue;
    if (f.options) { todo.push([key, text, f]); continue; }
    if (text === '' && f.adj != null) { todo.push([key, null, f]); continue; }
    const n = parse(f, text);
    if (typeof n === 'string') return n;
    if (n !== f.value) todo.push([key, n, f]);
  }
  if (!todo.length) return '';
  const x = { ...c, build: structuredClone(c.build) }; // tried on a copy first
  const line = {};
  for (const [key, n, f] of todo.sort((p, q) => orderOf(p[0]) - orderOf(q[0]))) {
    const no = setOne(x, key, n, f, line);
    if (no) return no;
  }
  if (!Object.keys(x.build.classes).length) return 'Keep at least one class';
  if (Object.values(line).some(Boolean)) P.post(x.build, { what: WHAT, ...line });
  c.build = x.build; c.fails = x.fails;
  // A check you once typed over on Rolls follows the sheet again when you change it here.
  for (const [key] of todo) { const k = key.startsWith('adj:') && c.checks.find((y) => y.id === `s-${key.slice(4)}`); if (k) delete k.edited; }
  return '';
}

/** One change on the copy. Ledger differences gather in `line`. Returns a reason when it can't be. */
function setOne(x, key, n, f, line) {
  const b = x.build;
  const [, kind, id] = /^(\w+):(.*)$/s.exec(key);
  if (kind === 'class') {
    if (n) b.classes[id] = n; else delete b.classes[id];
    if (b.floor?.[id] > n) b.floor[id] = n;
    b.said = { ...b.classes }; // not a level-up to tell the log about
    return '';
  }
  if (kind === 'adj') {
    if (n == null) { delete b.adj[id]; return ''; }
    if (read(b, id) == null) return ''; // went away with a class level
    return make(b, id, n) ? '' : `${f.label} can't be ${n} for this character`;
  }
  if (kind === 'now') {
    const v = P.vitals(b);
    if (v[id] == null) return '';
    const most = id === 'hp' ? v.maxHp : v.maxMp;
    if (n > most) return `The maximum is ${most}. Change the maximum first`;
    P.now(b)[id === 'hp' ? 'hurt' : 'spent'] = most - n;
    if (id === 'hp' && n <= 0) b.now.out = true;
    return '';
  }
  if (id === 'fails') x.fails = n;
  else if (id === 'scars') {
    const old = b.scars?.find((s) => s.hand); const add = (old?.add || 0) + n - P.soulscars(b);
    b.scars = (b.scars || []).filter((s) => s !== old);
    if (add) b.scars.push({ add, text: 'changed by hand', hand: true });
    if (P.soulscars(b) !== n) return `${f.label} can't be ${n} for this character`;
  } else if (id === 'disgrace') D.add(b, WHAT, n - D.other(b));
  else if (id === 'rank') P.post(b, { what: `${WHAT}: Adventurer Rank ${n}`, rankTo: n === 'None' ? '' : n });
  else {
    const have = { g: () => B.money(b).left, rep: () => B.money(b).repLeft, xp: () => B.xp(b).left, growths: () => B.growthsAllowed(b) - grown(b) }[id]?.() ?? B.earned(b, id);
    line[id] = n - have;
  }
  return '';
}

/** How many worked-out numbers differ from the rulebook's. */
export const count = (b) => Object.values(b.adj).filter(Boolean).length;
export const reset = (b) => { b.adj = {}; };
