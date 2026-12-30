// =============================================================
// swshallow.js — Sword World random Shallow Abyss (v0.8.18)
// -------------------------------------------------------------
// A dungeon of seven areas to explore without a GM. The app is the
// "acting GM": it keeps the map, the events and the enemies secret
// until you get there. No screen code here, and no book text: places,
// events, maps and enemy tables come from your private data file.
//
//   Global   : state.sw.extras.shallow = { intro, ending, lost,
//                control, reward, formRoll, forms, memory, enh, places }
//     form   = { at: { A: [row, col], … }, routes: [[from, to, 'u'|'d']] }
//              u = upward arc, d = downward arc (the common event)
//     place  = { id, name, r: [1, 2], nature, front, rules, bonus,
//                common: event, areas: { A: { front, events | foes }, … } }
//     event  = { r, title, when: once|until|always, front, steps, blocks }
//     step   = { say, time, fx, give, money, set, clear, to } and at most
//              one of: opts, check + pass/fail, table, join, trade, wait,
//              common. Steps start at 'a'. `to` missing or null = the end.
//     check  = { name, or, tn (AL is added) | fixed, who, … }
//              who: any (one success is enough), each, rest (all but the
//              lead), one, random, risk, until (again until all are out)
//     fx     = { dmg, kind, half } | { hp } | { mp } | { eff, n, on, min }
//              | { sleep, mp, over } | { steal } | { per: [[lo, hi, fx]] }
//     foe    = { n: number | 'n' | 'n-1' | 'n+1', id, name, boss, part }
//   Campaign : state.swPlay.shallow, made by begin() below.
//
// Page numbers are Abyss Breaker unless they say otherwise.
// =============================================================

import { save } from './state.js';
import { rollDie, pick, shuffle, uid } from './rng.js';
import * as SW from './swordworld.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as M from './swmonsters.js';
import * as A from './swalong.js';
import * as ST from './swstory.js';
import { gain } from './swabyss.js';
import { extras } from './swextras.js';

export const data = () => extras()?.shallow || null;
export const trip = () => SW.play().shallow || null;
export const MAX_AL = 7;          // the book's tables stop here (p. 64)
const SHARD = 'abyss-shard';
const keep = () => save('swPlay');

// ---------- the start ----------
export function begin({ pcs, n, al, first = false, place = '' }) {
  const d = data();
  const dice = [rollDie(6), rollDie(6)];
  const byDie = () => { const r = rollDie(6); return d.places.find((p) => r >= p.r[0] && r <= p.r[1]).id; };
  const one = place && place !== 'mix' ? place : byDie();
  const roll = +dice.join('');
  const areas = [...'ABCDEFG'];
  SW.play().shallow = {
    pcs, n: Math.max(n, pcs.length), al, first,
    form: d.formRoll.find(([to]) => roll <= to)[1] - 1,
    // Mixing the three places, one for each area, is a variant on p. 86.
    types: Object.fromEntries(areas.map((a) => [a, place === 'mix' ? pick(d.places).id : one])),
    food: rollDie(6) * 2,
    phase: 'intro', at: 'A', time: 0, seen: {}, haul: [], money: 0, eff: [], fly: {}, ev: null, notes: '',
  };
  keep();
  return trip();
}
export const quit = () => { delete SW.play().shallow; keep(); };
export function enter(z) { z.phase = 'free'; z.time += 10; arrive(z, 'A'); }

export const placeOf = (z, area = z.at) => data().places.find((p) => p.id === z.types[area]);
export const areaOf = (z, area = z.at) => placeOf(z, area).areas[area];
export const mixed = (z) => new Set(Object.values(z.types)).size > 1;
/** The party's characters that still exist in this campaign. */
export const party = (z) => z.pcs.map((id) => SW.play().pcs.find((c) => c.id === id)).filter((c) => c?.build);
const awake = (c) => { const v = P.vitals(c.build); return !v.out && !v.dead; };
export const able = (z) => party(z).filter(awake);
export const others = (z) => z.n - z.pcs.length; // characters without a sheet in the app

// ---------- numbers ----------
/** "2d+5+AL", "-AL", "1dx10", "1dxAL" or "3". */
export function amount(text, al) {
  let s = String(text);
  const neg = s[0] === '-';
  if (neg) s = s.slice(1);
  const dice = [];
  const one = (x) => {
    if (x === 'AL') return al;
    const m = /^(\d+)d$/.exec(x);
    if (!m) return +x;
    const r = Array.from({ length: +m[1] }, () => rollDie(6));
    dice.push(...r);
    return r.reduce((a, n) => a + n, 0);
  };
  const n = s.split('+').reduce((sum, t) => sum + t.split('x').reduce((p, x) => p * one(x), 1), 0);
  return { n: neg ? -n : n, dice };
}
/** How many: 2, "1d", or "AL:5:1:2" (1 up to AL 5, 2 above it). */
function count(n, al) {
  if (typeof n === 'number') return n;
  const m = /^AL:(\d+):(\d+):(\d+)$/.exec(n || '1');
  return m ? (al <= +m[1] ? +m[2] : +m[3]) : amount(n || 1, al).n;
}
export const clock = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);

// ---------- skill checks (Core Rulebook I, p. 101) ----------
// ranger: 'nature' = Rangers can only do this in natural surroundings.
const SKILLS = {
  'Disable Device': { pack: 'Technique', cls: ['Scout', 'Ranger'], nature: true, tools: true },
  Acrobatics: { pack: 'Movement', cls: ['Scout', 'Ranger'], metal: true },
  Tumble: { pack: 'Movement', cls: ['Scout', 'Ranger'], metal: true },
  Climb: { pack: 'Movement', cls: ['Scout', 'Ranger'], metal: true, anyone: 'str' },
  'Danger Sense': { pack: 'Observation', cls: ['Scout', 'Ranger'] },
  Search: { pack: 'Observation', cls: ['Scout', 'Ranger'], nature: true },
  Notice: { pack: 'Observation', cls: ['Scout', 'Ranger'], nature: true },
  'Spot Trap': { pack: 'Observation', cls: ['Scout', 'Ranger'], nature: true },
  Insight: { pack: 'Knowledge', cls: ['Sage'] },
  Herbology: { pack: 'Knowledge', cls: ['Sage'], also: ['Ranger', 'Observation'] },
  Cartography: { pack: 'Observation', cls: ['Scout', 'Ranger'], nature: true, also: ['Sage', 'Knowledge'] },
  Literature: { pack: 'Knowledge', cls: ['Sage'] },
};
const RESIST = { Fortitude: 'fort', Willpower: 'will' };
const inUse = (b, test) => b.gear.some((g) => g.eq && test(B.itemOf(g)));

/** What a character adds to 2d here: { sv, from, parts: [[why, n]] }. */
export function skill(z, c, check) {
  const names = [check.name, check.or].filter(Boolean);
  return names.map((n) => skillOne(z, c, n, check)).sort((a, b) => b.sv - a.sv)[0];
}
/**
 * The best class for a skill check: { sv, from }. `nature` = in natural
 * surroundings, `only` = one class that may try it.
 */
export function bestWay(b, d, name, nature = false, only = '') {
  const s = SKILLS[name];
  const cls = only ? [only] : s.cls;
  const ways = d.checks.filter((k) => (cls.includes(k.cls) && k.key.endsWith(`:${s.pack}`) && !(s.nature && k.cls === 'Ranger' && !nature)) || (s.also && k.cls === s.also[0] && k.key.endsWith(`:${s.also[1]}`)))
    .map((k) => ({ sv: k.sv, from: k.name.includes('(') ? k.name : `${k.name} (${k.cls})`, cls: k.cls }))
    .map((k) => (s.tools && k.cls === 'Scout' && !b.gear.some((g) => /^Scout's Tools/.test(B.itemOf(g).name)) ? { ...k, sv: k.sv - 4, from: `${k.from}, no Scout's Tools −4` } : k));
  if (s.anyone) ways.push({ sv: d.level + d.mods[s.anyone], from: 'Adventurer level + Strength' });
  return ways.sort((x, y) => y.sv - x.sv)[0] || { sv: 0, from: `straight roll, no ${[...cls, ...(s.also && !only ? [s.also[0]] : [])].join(' or ')}${s.nature && !nature && !only && b.classes.Ranger ? ' (Rangers need natural surroundings)' : ''}` };
}
function skillOne(z, c, name, check) {
  const b = c.build;
  const d = B.derive(b);
  const place = placeOf(z);
  const parts = [];
  let base; let from;
  if (RESIST[name]) {
    base = d.stats[RESIST[name]].value; from = name;
    if (place.bonus[RESIST[name]]) parts.push([place.name, place.bonus[RESIST[name]]]);
  } else {
    const s = SKILLS[name];
    const best = bestWay(b, d, name, place.nature);
    base = best.sv; from = check.or ? `${name}: ${best.from}` : best.from;
    if (s.metal && inUse(b, (i) => i.cat === 'Metal Armor')) parts.push(['metal armor', -4]);
    if (check.swim && /Underwater Aptitude|Gentle Water/i.test(JSON.stringify(B.raceOf(b)))) parts.push(['at home in water', check.swim]);
  }
  for (const e of effects(z, c.id)) {
    // "Action checks" leave out Fortitude and Willpower (Core Rulebook I, p. 114).
    if (e.n && (RESIST[name] ? e.on.includes(RESIST[name]) : e.on.includes('all'))) parts.push([e.t, e.n]);
  }
  const ev = z.ev;
  if (check.if && ev?.flags[check.if[0]]) parts.push([check.if[0] === 'lead' ? 'the lead showed the way' : 'you saw it coming', check.if[1]]);
  if (check.help && ev?.out && ev.out.length < able(z).length) parts.push(['help from the others', check.help]);
  return { sv: base + parts.reduce((a, [, n]) => a + n, 0), from, parts };
}
export const target = (z, check) => (check.fixed ?? (check.tn == null ? null : check.tn + z.al));

// ---------- effects that last ----------
export const effects = (z, id) => z.eff.filter((e) => e.end > z.time && (!id || e.who === id));

/** Apply effects to characters. Returns a line for each. */
function apply(z, ids, list = [], { soak = 0, skipFly = false } = {}) {
  const lines = [];
  const say = (c, t) => lines.push(`${c.name}: ${t}`);
  for (const id of ids) {
    const c = SW.play().pcs.find((x) => x.id === id);
    if (!c?.build || P.vitals(c.build).dead) continue;
    const b = c.build;
    for (const f of list) {
      if (f.dmg) {
        if (f.exempt && z.fly[id]) { if (!skipFly) say(c, 'flying, no damage'); continue; }
        const r = amount(f.dmg, z.al);
        // A Tumble check softens a fall (Core Rulebook I, p. 143).
        const less = f.fall ? SW.rollCheck(c, { sv: skill(z, c, { name: 'Tumble' }).sv }).value : soak;
        const raw = Math.max(0, (f.half ? Math.ceil(r.n / 2) : r.n) - less);
        const v = P.harm(b, raw, { physical: f.kind === 'physical' });
        const kind = f.fall ? 'falling' : f.kind === 'magic' ? `${f.type} magic` : f.kind === 'fixed' ? 'fixed' : 'physical';
        say(c, `${v.dealt} ${kind} damage${v.dealt === r.n ? '' : ` (rolled ${r.n}${f.half ? ', half' : ''}${less ? `, Tumble −${less}` : ''}${f.kind === 'physical' ? ', minus Defense' : ''})`}, HP ${v.hp}/${v.maxHp}${v.out ? ' and unconscious!' : ''}`);
      }
      if (f.hp) {
        const n = amount(f.hp, z.al).n + (placeOf(z).bonus.heal || 0);
        const v = P.heal(b, n);
        say(c, `regains ${n} HP, HP ${v.hp}/${v.maxHp}`);
      }
      if (f.mp && !f.sleep) lines.push(...mp(z, c, amount(f.mp, z.al).n));
      if (f.sleep) {
        const min = amount(f.sleep, z.al).n;
        z.ev.asleep[id] = { min, mp: min > f.over };
        say(c, `asleep for ${min} minutes`);
      }
      if (f.eff) {
        // The same effect again starts over, it doesn't add up.
        z.eff = z.eff.filter((e) => !(e.who === id && e.t === f.eff));
        z.eff.push({ who: id, t: f.eff, n: f.n || 0, on: f.on || [], end: z.time + f.min });
        say(c, `${f.eff} for ${clock(f.min)}`);
      }
      if (f.steal) {
        const n = amount(f.steal, z.al).n;
        const food = b.gear.find((g) => g.id === 'preserved-food-1-day');
        if (B.money(b).left >= n) { P.post(b, { what: 'Stolen in the Shallow Abyss', g: -n }); say(c, `loses ${n}G`); }
        else if (food) { P.part(b, food, 1, 'used'); say(c, "loses a day's worth of food"); }
        else { const v = P.harm(b, 2); say(c, `bitten for 2 fixed damage, HP ${v.hp}/${v.maxHp}`); }
      }
      if (f.per) {
        const r = rollDie(6);
        const row = f.per.find(([lo, hi]) => r >= lo && r <= hi);
        say(c, `rolled ${r}`);
        lines.push(...apply(z, [id], row[2]));
      }
    }
    B.touch(c);
  }
  return lines;
}
/** Regain (or lose, down to 0) MP. */
function mp(z, c, n) {
  const v = P.vitals(c.build);
  if (v.mp == null) return [];
  if (n >= 0) P.gainMp(c.build, n); else P.spendMp(c.build, Math.min(-n, v.mp));
  const now = P.vitals(c.build);
  B.touch(c);
  return [`${c.name}: ${n >= 0 ? `regains ${n}` : `loses ${Math.min(-n, v.mp)}`} MP, MP ${now.mp}/${now.maxMp}`];
}

// ---------- what the party finds ----------
/** Put something in the haul. A party of one just gets it. */
function give(z, g) {
  const n = count(g.n ?? 1, z.al);
  const h = { uid: uid(), n, name: g.name || g.loot || B.gearById(g.id)?.name || g.id };
  if (g.id) h.id = g.id;
  if (g.note) h.note = g.note;
  if (g.worth) h.worth = amount(g.worth, z.al).n;
  if (g.loot) h.loot = true;
  z.haul.push(h);
  if (z.n === 1) handOver(z, h.uid, z.pcs[0], h.n);
  return `Found: ${h.name}${n > 1 ? ` ×${n}` : ''}${h.loot ? ` (${h.worth}G${h.note ? `, ${h.note}` : ''})` : ''}`;
}
export const addLoot = (z, name, worth) => { const line = give(z, { loot: name, worth, n: 1 }); keep(); return line; };
/** Move part of the haul to a character's gear. */
export function handOver(z, id, pcId, n = 1) {
  const h = z.haul.find((x) => x.uid === id);
  const c = SW.play().pcs.find((x) => x.id === pcId);
  if (!h || !c?.build) return null;
  const k = Math.min(n, h.n);
  if (h.id && !h.worth) gain(c.build, h.id, k);
  else {
    const g = { uid: uid(), id: h.id || `own-${uid()}`, qty: k, found: true, paid: 0 };
    const { priceText, priceFrom, ...item } = h.id ? B.itemOf(g) : {};
    // Loot sells for its full price, so it is kept as `sell`.
    g.custom = h.loot ? { id: g.id, name: h.name, kind: 'item', group: 'Loot', sell: h.worth, note: `Loot worth ${h.worth}G${h.note ? `, ${h.note}` : ''}`, src: 'Shallow Abyss' } : { ...item, name: h.name, price: h.worth };
    c.build.gear.push(g);
  }
  h.n -= k;
  if (h.n <= 0) z.haul = z.haul.filter((x) => x !== h);
  B.touch(c); keep();
  return c;
}
/** Abyss Shards the party can pay with: the haul first, then everyone's gear. */
export const shardsLeft = (z) => z.haul.filter((h) => h.id === SHARD).reduce((a, h) => a + h.n, 0) + party(z).reduce((a, c) => a + owned(c.build), 0);
const owned = (b) => b.gear.filter((g) => g.id === SHARD).reduce((a, g) => a + (g.qty || 1), 0);
export function payShards(z, n) {
  if (shardsLeft(z) < n) return false;
  for (const h of [...z.haul].filter((x) => x.id === SHARD)) { const k = Math.min(n, h.n); h.n -= k; n -= k; }
  z.haul = z.haul.filter((h) => h.n > 0);
  for (const c of party(z)) {
    while (n && owned(c.build)) { P.part(c.build, c.build.gear.find((g) => g.id === SHARD), 1, 'used'); n -= 1; }
    B.touch(c);
  }
  return true;
}

// ---------- moving ----------
/** Routes from here. The one to the Abyss Core is shut until the door opens. */
export function routes(z, from = z.at) {
  const f = data().forms[z.form];
  return f.routes.filter((r) => r[0] === from || r[1] === from).map(([a, b, arc]) => {
    const to = a === from ? b : a;
    const dy = f.at[to][0] - f.at[from][0]; const dx = f.at[to][1] - f.at[from][1];
    return { to, arc, seen: !!z.seen[to], shut: to === 'G' && !z.door, dir: `${dy < 0 ? 'up' : 'down'} and ${dx < 0 ? 'left' : 'right'}` };
  });
}
export function move(z, to) {
  const r = routes(z).find((x) => x.to === to);
  if (!r || r.shut || z.phase !== 'free') return false;
  z.time += 10;
  z.news = null; z.before = null; z.fled = null;
  if (r.arc === 'd') { // the common event of the place you leave (p. 86 for mixed ones)
    z.knowsArc = true;
    run(z, 'common', to);
  } else arrive(z, to);
  keep();
  return true;
}
function arrive(z, to) {
  z.at = to;
  z.ev = null;
  const first = !z.seen[to];
  const s = (z.seen[to] ??= { visits: 0 });
  s.visits += 1;
  z.news = [];
  if ((to === 'E' || to === 'F') && z.mem == null) {
    const [a, b] = [rollDie(6), rollDie(6)];
    z.mem = (a - 1) * 3 + Math.floor((b - 1) / 2);
  }
  if (to === 'E' && first) { z.remnant = true; z.news.push(`You take it with you. It is faintly translucent and weighs almost nothing: ${data().memory[z.mem][0]}.`); }
  if (to === 'D' || to === 'G') {
    if (!s.foes) encounter(z, s);
    z.phase = s.won ? 'free' : 'battle';
    return;
  }
  s.die ??= rollDie(6);
  const e = eventAt(z);
  if (s.done && e.when !== 'always') { z.phase = 'free'; return; }
  if (e.when === 'once') s.done = true;
  run(z, 'area');
}
export const eventAt = (z, area = z.at) => areaOf(z, area).events?.find((e) => z.seen[area]?.die >= e.r[0] && z.seen[area].die <= e.r[1]) || null;

// ---------- the door (p. 71) ----------
export const memory = (z) => (z.mem == null ? null : data().memory[z.mem]);
export const doorBlocked = (z) => !!eventAt(z, 'F')?.blocks && !z.seen.F?.done;
export const canOpen = (z) => z.at === 'F' && z.phase === 'free' && z.remnant && !z.door && !doorBlocked(z);
export function openDoor(z) { if (canOpen(z)) { z.door = true; keep(); } return z.door; }

// ---------- events ----------
export const evOf = (z) => (z.ev ? (z.ev.src === 'common' ? placeOf(z).common : eventAt(z)) : null);
/** The step you are at. "c#1" is the second row of the table in step c. */
export function stepOf(z) {
  if (!z.ev) return null;
  const [k, i] = z.ev.at.split('#');
  const s = evOf(z).steps[k];
  return i == null ? s : s.table[i][2];
}
function run(z, src, then = null) {
  z.phase = 'event';
  z.ev = { src, then, log: z.ev?.log && src === 'common' && !then ? z.ev.log : [], flags: {}, asleep: {} };
  go(z, 'a');
}
const tell = (z, ...lines) => z.ev.log.push(...lines.filter(Boolean));

/** Take the next step, and go on until there is something to choose or roll. */
function go(z, key) {
  if (!key) { finish(z); return; }
  const ev = z.ev;
  ev.at = key;
  const s = stepOf(z);
  tell(z, ...(s.say || []));
  delete ev.join; delete ev.ready; delete ev.out;
  if (s.random) ev.random = shuffle(able(z).map((c) => c.id)).slice(0, s.random);
  if (s.risk) {
    ev.risk = [];
    for (const c of able(z)) { const r = rollDie(6); if (r <= s.risk) ev.risk.push(c.id); tell(z, `${c.name}: rolled ${r}${r <= s.risk ? ', at risk' : ''}`); }
  }
  if (s.join) { ev.join = []; return; } // the rest waits until you say who
  settleStep(z, s);
}
/** Time, finds and effects of a step, then its question or the next step. */
function settleStep(z, s) {
  const ev = z.ev;
  const who = ev.join || ev.random || able(z).map((c) => c.id);
  if (s.time && !(s.unless === 'exempt' && ev.random?.every((id) => z.fly[id]))) { z.time += s.time; tell(z, `Time: +${clock(s.time)}`); }
  if (s.common) { run(z, 'common'); return; }
  if (s.check) {
    // Nobody is left to roll, for example when everyone flies.
    if (!rollers(z).length) go(z, s.to ?? s.pass?.to);
    return;
  }
  if (s.fx) tell(z, ...apply(z, who, s.fx));
  loot(z, s);
  if (s.clear) z.seen[z.at].done = true;
  if (s.opts || s.trade) return;
  if (s.wait && Object.keys(ev.asleep).length) return;
  if (s.table) {
    const r = rollDie(6);
    tell(z, `Rolled ${r}`);
    go(z, `${ev.at.split('#')[0]}#${s.table.findIndex(([lo, hi]) => r >= lo && r <= hi)}`);
    return;
  }
  go(z, s.to);
}
function loot(z, s) {
  if (s.unless === 'exempt' && z.ev.random?.every((id) => z.fly[id])) return;
  for (const g of s.give || []) tell(z, give(z, g));
  if (s.money) { const m = amount(s.money, z.al).n; z.money += m; tell(z, `Found: ${m}G for the party`); }
}
function finish(z) {
  const { then, src } = z.ev;
  if (src === 'common' && then) {
    const { log } = z.ev;
    const { title } = placeOf(z).common;
    arrive(z, then);
    z.before = { title, log };
    return;
  }
  z.phase = 'free';
}
/** Pick one of a step's options. */
export function choose(z, i) {
  const o = stepOf(z).opts[i];
  if (o.shards && !payShards(z, o.shards)) return false;
  z.before = null;
  tell(z, `› ${o.t}`);
  if (o.time) { z.time += o.time; tell(z, `Time: +${clock(o.time)}`); }
  go(z, o.to);
  keep();
  return true;
}
/** Say who takes part in a step. */
export function toggleJoin(z, id) {
  const { join } = z.ev; const { max } = stepOf(z).join;
  if (join.includes(id)) z.ev.join = join.filter((x) => x !== id);
  else if (!max || join.length < max) join.push(id);
  keep();
}
export function confirmJoin(z, pay = '') {
  const s = stepOf(z); const ids = z.ev.join; const { cost } = s.join;
  if (cost && ids.length) {
    if (pay === 'shard' && !payShards(z, cost.shard * ids.length)) return 'Not enough Abyss Shards';
    if (pay === 'g') {
      const poor = party(z).find((c) => ids.includes(c.id) && B.money(c.build).left < cost.g);
      if (poor) return `${poor.name} doesn't have ${cost.g}G`;
      for (const c of party(z)) if (ids.includes(c.id)) { P.post(c.build, { what: 'Meal in the Shallow Abyss', g: -cost.g }); B.touch(c); }
    }
  }
  tell(z, ids.length ? `› ${party(z).filter((c) => ids.includes(c.id)).map((c) => c.name).join(', ')}` : '› Nobody');
  if (s.left && s.left.of > ids.length) tell(z, give(z, { ...s.left.give, n: s.left.of - ids.length }));
  if (!ids.length) { go(z, s.left ? s.to : null); keep(); return ''; }
  if (s.giveEach) tell(z, give(z, { ...s.giveEach, n: ids.length }));
  z.ev.ready = true;
  settleStep(z, s);
  keep();
  return '';
}

// ---------- checks in events ----------
/** Who rolls now. For "one" this is everyone you can choose from. */
export function rollers(z) {
  const ev = z.ev; const { check } = stepOf(z);
  if (ev.join && !ev.join.length) return [];
  let list = able(z);
  if (ev.join) list = list.filter((c) => ev.join.includes(c.id));
  if (check.who === 'random') list = list.filter((c) => ev.random.includes(c.id));
  if (check.who === 'risk') list = list.filter((c) => ev.risk.includes(c.id));
  if (check.who === 'rest') list = list.filter((c) => c.id !== ev.lead);
  if (check.who === 'until' && ev.out) list = list.filter((c) => ev.out.includes(c.id));
  if (check.exempt && check.who !== 'one') list = list.filter((c) => !z.fly[c.id]);
  return list;
}
/**
 * Roll the step's check. `ids` limits it to one character, `mods` are
 * your own bonuses, `safe` lists who can't be affected at all.
 */
export function roll(z, { ids = null, mods = {}, safe = [], tn = null, helped = false } = {}) {
  const ev = z.ev; const s = stepOf(z); const { check } = s;
  z.before = null;
  const list = rollers(z).filter((c) => !ids || ids.includes(c.id));
  if (!list.length) return [];
  const goal = target(z, check) ?? tn;
  if (check.each) { z.time += check.each; tell(z, `Time: +${clock(check.each)}`); }
  const results = list.map((c) => {
    if (safe.includes(c.id)) { tell(z, `${c.name}: not affected`); return { c, good: true, value: 0 }; }
    const k = skill(z, c, check);
    const grace = ST.graceReady(c) && c.grace?.armed ? ST.GRACE_OWN : 0;
    const r = SW.rollCheck(c, { sv: k.sv, mod: (mods[c.id] || 0) + grace, target: goal });
    if (grace) ST.setGrace(c, { armed: false, spent: r.success !== false });
    const good = r.success ?? r.auto !== 'failure';
    tell(z, `${c.name}: ${check.name}${check.or ? ` or ${check.or}` : ''} [${r.dice.join(', ')}] ${SW.signed(k.sv + (mods[c.id] || 0) + grace)} = ${r.value}${goal == null ? '' : ` against ${goal}`}${check.soak ? '' : `, ${good ? 'success' : 'failure'}`}${r.auto === 'failure' ? ' (double 1s: +50 XP)' : r.auto ? ' (double 6s)' : ''}`);
    return { c, good, value: r.value };
  });
  settle(z, s, results, helped);
  keep();
  return results;
}
function settle(z, s, results, helped) {
  const ev = z.ev; const { check } = s;
  if (check.who === 'any') {
    const good = helped || results.some((r) => r.good);
    if (helped) tell(z, 'Someone else in the party succeeds');
    const best = Math.max(...results.map((r) => r.value));
    if (good && check.more && best >= check.more[0] + z.al) { go(z, check.more[1]); return; }
    next(z, s, good ? 'pass' : 'fail', able(z).map((c) => c.id));
    return;
  }
  if (check.who === 'until') {
    ev.out = results.filter((r) => !r.good).map((r) => r.c.id);
    if (ev.out.length) return;
    tell(z, 'Everyone is out');
    go(z, s.to);
    return;
  }
  if (check.who === 'one') {
    const [{ c, good, value }] = results;
    ev.lead = c.id;
    next(z, s, good ? 'pass' : 'fail', [c.id], { soak: check.soak ? value : 0, skipFly: true });
    return;
  }
  for (const { c, good } of results) {
    const p = s[good ? 'pass' : 'fail'];
    if (p.fx || p.say) tell(z, ...(p.say || []).map((t) => `${c.name}: ${t}`), ...apply(z, [c.id], p.fx, { skipFly: true }));
  }
  if (s.clear) z.seen[z.at].done = true;
  go(z, s.to ?? (results.length === 1 ? s[results[0].good ? 'pass' : 'fail'].to : null));
}
/** One outcome for the whole party. */
function next(z, s, branch, ids = [], opts = {}) {
  const p = s[branch] || {};
  tell(z, ...(p.say || []));
  if (p.time) { z.time += p.time; tell(z, `Time: +${clock(p.time)}`); }
  if (p.set) z.ev.flags[p.set] = true;
  if (p.fx) tell(z, ...apply(z, ids, p.fx, opts));
  loot(z, p);
  go(z, p.to ?? s.to);
}

/** Wait for sleepers, or wake them another way. */
export function wake(z, wait) {
  const { asleep } = z.ev;
  if (wait) {
    const min = Math.max(...Object.values(asleep).map((x) => x.min));
    z.time += min;
    tell(z, `Time: +${clock(min)}. Everyone is awake again.`);
    for (const [id, x] of Object.entries(asleep)) if (x.mp) tell(z, ...mp(z, SW.play().pcs.find((c) => c.id === id), z.al));
  } else tell(z, `› ${stepOf(z).wait.t}`);
  z.ev.asleep = {};
  go(z, stepOf(z).to);
  keep();
}

/** Trade with the merchant: a stone for a shard, or loot for twice its price. */
export function trade(z, what) {
  const s = z.seen[z.at]; const t = stepOf(z).trade;
  let line;
  if (what === 'mako') {
    // Whoever has the stone hands it over. If it isn't on a sheet, you do.
    const own = party(z).map((c) => [c, c.build.gear.find((g) => new RegExp(`^Mako Stone \\(${t.mako} pts`).test(B.itemOf(g).name) && g.left == null)]).find(([, g]) => g);
    if (own) { P.part(own[0].build, own[1], 1, 'used'); B.touch(own[0]); }
    line = `Traded a Mako Stone (${t.mako} pts.)${own ? ` from ${own[0].name}` : ''}. ${give(z, { id: SHARD })}`;
  } else {
    const h = z.haul.find((x) => x.uid === what);
    const g = !h && lootOf(z).find((x) => x.uid === what);
    if (!h && !g) return false;
    const worth = 2 * (h ? h.worth ?? B.gearById(h.id).sell : g.worth);
    if (h) { h.n -= 1; z.haul = z.haul.filter((x) => x.n > 0); } else { P.part(g.c.build, g.g, 1, 'used'); B.touch(g.c); }
    z.money += worth;
    line = `Traded ${(h || g).name} for ${worth}G`;
  }
  z.time += 10;
  s.trades = (s.trades || 0) + 1;
  tell(z, line, 'Time: +10 min');
  if (s.trades >= t.max) { s.done = true; tell(z, t.bye); go(z, null); }
  keep();
  return true;
}
/** Loot the merchant would take: from the haul, and from the characters. */
export const lootOf = (z) => [
  ...z.haul.filter((h) => h.loot || B.gearById(h.id)?.sell).map((h) => ({ uid: h.uid, name: h.name, worth: h.worth ?? B.gearById(h.id).sell })),
  ...party(z).flatMap((c) => c.build.gear.filter((g) => B.itemOf(g).sell).map((g) => ({ uid: g.uid, name: B.itemOf(g).name, worth: B.itemOf(g).sell, c, g }))),
];
/** Go back to something you left alone in this area, without moving. */
export function again(z) { run(z, 'area'); keep(); }
export function leave(z) { tell(z, '› Go on'); go(z, null); keep(); }

// ---------- battles (p. 69) ----------
const howMany = (n, pcs) => (typeof n === 'number' ? n : Math.max(0, pcs + +(n.slice(1) || 0)));
const column = (z) => (z.first ? 'F' : z.al <= 2 ? '1' : String(Math.min(z.al, MAX_AL)));
function encounter(z, s) {
  s.die = rollDie(6);
  const row = areaOf(z).foes[column(z)][Math.ceil(s.die / 2) - 1];
  s.foes = row.map((f) => {
    const m = M.byId(f.id);
    const out = { id: f.id, name: f.name, n: howMany(f.n, z.n), level: m?.level ?? null, sections: (m?.parts || [{}]).reduce((a, p) => a + (p.qty || 1), 0) };
    if (f.part) { // so many of one section, always at least one
      out.part = [f.part[0], Math.max(1, howMany(f.part[1], z.n))];
      out.sections = (m?.parts.length || 2) - 1 + out.part[1];
    }
    if (f.note) out.note = f.note;
    if (f.boss) out.boss = true;
    if (data().enh.includes(f.id)) out.enh = true;
    return out;
  });
  // The tables expect 3 to 5 characters. With fewer, someone must still be there.
  if (!s.foes.some((f) => f.n)) s.foes[0].n = 1;
  s.foes = s.foes.filter((f) => f.n);
}
/** The boss's Sword Shards grow with the time you took (p. 69). */
export const bossShards = (z) => Math.max(0, z.time < 300 ? z.n - 1 : z.n + Math.floor((z.time - 300) / 100));
export function won(z, beaten) {
  const s = z.seen[z.at];
  s.foes.forEach((f, i) => { f.beaten = Math.min(f.n, beaten?.[i] ?? f.n); if (f.boss) f.shards = bossShards(z); });
  s.won = true;
  if (z.at === 'G') {
    z.phase = 'won';
    z.core = coreShards(z);
    give(z, { id: SHARD, n: z.core });
  } else z.phase = 'free';
  z.news = null;
  keep();
}
const beatenFoes = (z) => Object.values(z.seen).filter((s) => s.won).flatMap((s) => s.foes);
/** 2 from the Abyss Core, and 1 for every 5 levels of monsters the Abyss made stronger (p. 69, 88). */
export const coreShards = (z) => 2 + Math.ceil(beatenFoes(z).filter((f) => f.enh).reduce((a, f) => a + (f.level || 0) * f.sections * f.beaten, 0) / 5);
/** Flee at the end of a round: everyone is hurt, and you go back the way you know (p. 70). */
export function flee(z, to) {
  const lines = apply(z, able(z).map((c) => c.id), [{ dmg: '2d+AL', kind: 'fixed' }]);
  z.phase = 'free';
  move(z, to);
  z.fled = lines;
  keep();
  return lines;
}
export function lose(z) { z.phase = 'lost'; z.ev = null; keep(); }

// ---------- resting (p. 68) ----------
export const spend = (z, min) => { z.time += min; keep(); };
/** Sleep here: recovery as usual, but Abyss Night Terrors may cost MP. */
export function sleep(z, hours, { safe = false } = {}) {
  z.time += hours * 60;
  const lines = [];
  for (const c of party(z)) {
    if (!P.canSleep(c.build) || P.vitals(c.build).dead) continue;
    const got = P.sleep(c.build, hours);
    lines.push(got ? `${c.name}: +${got.hp} HP, +${got.mp} MP` : `${c.name}: no more recovery from sleep today`);
    if (!safe) {
      const k = skill(z, c, { name: 'Willpower' });
      const tn = (hours > 3 ? 11 : 9) + z.al;
      const r = SW.rollCheck(c, { sv: k.sv, target: tn });
      lines.push(`${c.name}: Willpower ${r.value} against ${tn}, ${r.success ? 'sleeps well' : 'Abyss Night Terrors'}`);
      if (!r.success) lines.push(...mp(z, c, -amount(hours > 3 ? '2d+AL' : 'AL', z.al).n));
    }
    B.touch(c);
  }
  lines.push(...A.sleepAll(hours));
  keep();
  return lines;
}

// ---------- the end ----------
/** What each character gets, for the end of the session. */
export function rewards(z) {
  const d = data();
  const foes = beatenFoes(z);
  return {
    goal: z.phase === 'won' ? 'met' : 'missed',
    levels: foes.reduce((a, f) => a + (f.level || 0) * f.sections * f.beaten, 0),
    g: (z.phase === 'won' ? d.reward[column(z)] : 0) + Math.floor(z.money / (z.n + A.along().length)), // each Fellow counts as one (Core I p. 198)
    shards: foes.reduce((a, f) => a + (f.beaten && f.shards || 0), 0),
  };
}
