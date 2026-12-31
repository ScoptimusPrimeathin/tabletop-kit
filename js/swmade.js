// =============================================================
// swmade.js — golems, undead and familiars you make (v0.8.79)
// -------------------------------------------------------------
// Create Golem and Create Undead (Core Rulebook II p. 87-92 and 413,
// III p. 433), Instant Golem (Magus Arts p. 96) and the familiars of
// I p. 432 and III p. 430. No screen code here. The numbers come from the
// private file: extras.made = { items, golems, undead, familiars, familiar },
// and the creatures themselves are monsters of the library.
//
//   Campaign : on the character's sheet
//     build.now.made      [{ id, mon, how: 'golem' | 'undead' | 'instant', items, goods,
//                           cmd, type, hurt, old, state, low }]
//         items  Enhancing Items: [{ i, at }], at = label of the section, '' = the whole golem
//         goods  what can come back: [{ g: the gear, adv }], adv = the advanced material
//         cmd    'obey' | 'defend' | 'follow' | 'none'
//         type   what a Quartz Disruptor resists
//         hurt   { [label of the section]: HP missing }
//         old    a new day began since; state 'gone' = destroyed, 'over' = its time ran out
//         low    destroyed below 0 HP, so its material is lost
//     build.now.familiar  { id, spent, away }: MP used, and whether it left its master's side
//   They are in `now`, so Undo in a fight takes them back too.
//   Global   : nothing
// =============================================================

import { state } from './state.js';
import { uid } from './rng.js';
import * as B from './swbuilder.js';
import * as P from './swplay.js';
import * as M from './swmonsters.js';
import * as L from './swlibrary.js';

export const data = () => state.sw.extras?.made || null;
export const HOW = { golem: 'Create Golem', undead: 'Create Undead', instant: 'Instant Golem' };
export const COMMANDS = {
  obey: ['Obey', 'Acts when its creator tells it to with a Minor Action, right after the creator\'s turn. One creature a round, and only one may block enemies (p. 90).'],
  defend: ['Defend', 'Attacks what comes near one place or object, and stays within a normal move of it (p. 90).'],
  follow: ['Follow', 'Walks after its creator or someone else, and does nothing but move (p. 91).'],
  none: ['No command', 'Stands still until it gets a new command (p. 91).'],
};
const FIRST = 3; // class level of both spells
export const GRADES = ['Small', 'Medium', 'Large'];

export const itemById = (i) => data()?.items.find((x) => x.id === i) || null;
export const creatures = (b) => (data() && b?.now?.made) || [];
export const creature = (b, id) => creatures(b).find((x) => x.id === id) || null;
export const infoOf = (x) => data()?.golems.concat(data().undead).find((g) => g.mon === x.mon) || null;

// ---------- what someone can make ----------
/** The class level that counts: Instant Golem needs both classes (Magus Arts p. 96). */
export function levelFor(b, how) {
  const con = b?.classes?.Conjurer || 0;
  return how === 'instant' ? Math.min(con, b?.classes?.Sorcerer || 0) : con;
}
export const can = (b, how) => !!data() && levelFor(b, how) >= FIRST && (how !== 'instant' || L.listed().some((r) => r.of.name === HOW.instant));
/** Everything this class level allows, strongest last. */
export const choices = (b, how) => (how === 'undead' ? data().undead : data().golems).filter((g) => g.lvl <= levelFor(b, how) && M.byId(g.mon));

/** [{ label, part }], the sections as they are called in a fight. */
export function sections(m) {
  const many = m.parts.length > 1 || m.parts[0]?.qty > 1;
  return m.parts.flatMap((p, part) => Array.from({ length: p.qty }, (_, q) => ({ part, label: many ? `${p.name || p.attack}${p.qty > 1 ? ` ${q + 1}` : ''}` : '' })));
}
/** Where an Enhancing Item can go: labels, or [''] for the whole golem. */
export function places(g, x) {
  const all = sections(M.byId(g.mon));
  return x.on === 'all' || all.length === 1 ? [''] : all.filter((s) => !x.on || s.label.startsWith(x.on)).map((s) => s.label);
}
const lineOf = (g, i) => g.items.find((x) => x.i === i);
/** One that has to be on every section takes one piece for each of them. */
export const pieces = (g, y) => (lineOf(g, y.i)?.on === 'all' ? sections(M.byId(g.mon)).length : 1);
export const countItems = (g, items) => items.reduce((n, y) => n + pieces(g, y), 0);
/** Why this can't be added ('' = it can). */
export function itemBlock(g, items, i, at) {
  if (items.some((y) => y.i === i && y.at === at)) return 'Already on it';
  const need = itemById(i).after;
  if (need && !items.some((y) => y.i === need && y.at === at)) return `Needs ${itemById(need).name}`;
  if (countItems(g, items) + pieces(g, { i }) > g.max) return `No more than ${g.max}`;
  return '';
}
/** Take one off, with the ones that need it. */
export const without = (items, i, at) => items.filter((y) => !(y.at === at && (y.i === i || itemById(y.i).after === i)));

// ---------- what it costs ----------
const gearId = (g, i) => `golem-${i}-${'sml'[g.grade]}`;
const shop = (id) => B.book()?.gear.find((x) => x.id === id) || null;
const owned = (b, id) => b.gear.filter((x) => x.id === id && !x.eq);
const have = (b, id) => owned(b, id).reduce((n, x) => n + (x.qty || 1), 0);
/** What goes in: [{ id, name, n, have, price for what is missing, adv, keep }]. o: { how, mon, adv, items, corpse } */
export function needs(b, o) {
  const g = infoOf(o);
  const list = o.how === 'undead' ? (o.corpse ? [] : [{ id: g.mat, n: 1 }]) : [{ id: o.adv ? g.adv : g.mat, n: 1, keep: !!o.adv, adv: !!o.adv }];
  for (const y of o.items || []) {
    const id = gearId(g, y.i); const old = list.find((x) => x.id === id);
    if (old) old.n += pieces(g, y); else list.push({ id, n: pieces(g, y), keep: true });
  }
  return list.map((x) => { const it = shop(x.id); const got = Math.min(x.n, have(b, x.id)); return { ...x, name: it?.name || x.id, have: got, price: (x.n - got) * (it?.price || 0) }; });
}
export const costOf = (list) => list.reduce((n, x) => n + x.price, 0);
/** Why it can't be made now ('' = it can). MP are paid by whoever calls create(). */
export function createBlock(b, o) {
  const v = P.vitals(b);
  if (v.out || v.dead) return 'Unconscious';
  if ((o.items || []).some((y) => itemById(y.i).types) && !o.type) return 'Choose what the Quartz Disruptor resists';
  const cost = costOf(needs(b, o));
  return cost > B.money(b).left ? `Costs ${cost.toLocaleString('en-US')}G, and there are ${Math.max(0, B.money(b).left).toLocaleString('en-US')}G` : '';
}

const worth = (b, g, sign) => { b.used = { ...b.used, g: (b.used?.g || 0) + sign * B.unitPrice(g), rep: (b.used?.rep || 0) + sign * B.unitRep(g) }; };
/** One out of the gear. Money left stays the same: what it cost is counted as used until it comes back. */
function takeOut(b, id) {
  const g = owned(b, id)[0] || B.buy(b, shop(id));
  const one = { ...structuredClone(g), qty: 1, uid: uid() };
  worth(b, g, 1);
  if ((g.qty || 1) > 1) g.qty -= 1; else b.gear = b.gear.filter((x) => x !== g);
  return one;
}
function putIn(b, one) {
  const g = { ...one, uid: uid() };
  worth(b, g, -1);
  b.gear.push(g);
  B.restack(b, g);
}
/** Make it, once the MP are paid. Returns the creature. o: see needs(), with cmd and type. */
export function create(b, o) {
  const goods = [];
  for (const x of needs(b, o)) for (let i = 0; i < x.n; i++) { const g = takeOut(b, x.id); if (x.keep) goods.push({ g, ...(x.adv ? { adv: true } : {}) }); }
  const x = { id: uid(), mon: o.mon, how: o.how, items: structuredClone(o.items || []), goods, cmd: o.how === 'instant' ? 'obey' : o.cmd || 'obey', ...(o.type ? { type: o.type } : {}), hurt: {} };
  (P.now(b).made ??= []).push(x);
  return x;
}
/** Its advanced material comes back, unless it fell below 0 HP (p. 88). */
export const matBack = (x) => !(x.state === 'gone' && x.low);
/** It is no more. found: what was on it could be picked up. Returns the names of what came back. */
export function dismiss(b, id, found = true) {
  const x = creature(b, id);
  b.now.made = b.now.made.filter((y) => y !== x);
  if (!b.now.made.length) delete b.now.made;
  const back = found ? x.goods.filter((y) => !y.adv || matBack(x)) : [];
  back.forEach((y) => putIn(b, y.g));
  return back.map((y) => B.itemOf(y.g).name);
}
/** A new command, with one of the character's Command Stones when there is one. Returns whether one was used up. */
export function command(b, id, cmd) {
  creature(b, id).cmd = cmd;
  const g = owned(b, 'command-stone')[0];
  if (g) P.part(b, g, 1, 'used');
  return !!g;
}
export const stoneCount = (b) => have(b, 'command-stone');

// ---------- its numbers ----------
const cache = new WeakMap();
const HEADING = /^[●◯〇○►▶⏩🗨△]/u;
/** The skills without the one whose name has this word in it. */
function dropSkill(text, word) {
  const out = []; let off = false;
  for (const l of text.split('\n')) { if (HEADING.test(l)) off = l.replace(/\W+$/u, '').endsWith(word); if (!off) out.push(l); }
  return out.join('\n');
}
const upgrade = (move, n) => move.replace(/(^|\/)(\d+)/g, (_, a, x) => a + (+x + n));
/** The items that count for one section: its own and those of the whole golem. */
const itemsAt = (x, label) => (x.items || []).filter((y) => !y.at || y.at === label);
/** The monster with its Enhancing Items worked in. label: the section whose numbers are asked for. */
export function version(m, x, label = '') {
  if (!m || !x.items?.length) return m;
  const key = JSON.stringify([x.items, x.type, label]);
  if (!cache.has(m)) cache.set(m, new Map());
  const mine = cache.get(m);
  if (mine.has(key)) return mine.get(key);
  const g = infoOf({ mon: m.id }); const grade = g?.grade || 0;
  const out = { ...m, parts: m.parts.map((p) => ({ ...p })) };
  const lines = [];
  for (const y of x.items) {
    const it = itemById(y.i); if (!it) continue;
    if (it.weak) out.weakPoint = it.weak;
    if (it.drops) out.skills = dropSkill(out.skills, it.drops);
    if (it.move) out.move = upgrade(out.move, it.move);
    if (it.walk) out.move = out.move.replace(/^-/, it.walk);
    if (x.items.some((z) => z.at === y.at && itemById(z.i)?.after === y.i && !itemById(z.i).adds)) continue; // replaced by the better one
    const own = g?.items.find((z) => z.i === y.i);
    let skill = own?.skill || (Array.isArray(it.skill) ? it.skill[grade] : it.skill);
    if (skill) { skill = skill.replace('{type}', x.type || '').replace('{n}', own?.n ?? ''); lines.push(`●${y.at || 'All Sections'}\n${skill}`); }
  }
  for (const y of itemsAt(x, label)) {
    const it = itemById(y.i);
    out.parts.forEach((p) => { if (it?.acc && p.acc != null) p.acc += it.acc; if (it?.hp && p.hp != null) p.hp += it.hp[grade]; });
  }
  if (lines.length) out.skills = [out.skills, ...lines].filter(Boolean).join('\n');
  mine.set(key, out);
  return out;
}
/** What the magic damage on this section is less by. */
export const coating = (x, label) => Math.max(0, ...itemsAt(x, label).map((y) => itemById(y.i)?.mdef || 0));
/** [{ label, part, hp, maxHp }], as it stands now. */
export function bodyOf(x) {
  const m = M.byId(x.mon);
  return !m ? [] : sections(m).map((s) => { const maxHp = version(m, x, s.label).parts[s.part].hp; return { ...s, maxHp, hp: Math.max(0, maxHp - (x.hurt?.[s.label] || 0)) }; });
}
export const setHp = (x, label, hp) => { const s = bodyOf(x).find((y) => y.label === label); (x.hurt ??= {})[label] = Math.max(0, s.maxHp - Math.max(0, hp)); };
export const nameOf = (x) => M.byId(x.mon)?.name || 'Creature';
/** Fit for a fight. */
export const ready = (x) => !x.state && bodyOf(x).some((s) => s.hp > 0);

// ---------- familiars ----------
export const familiarLevel = (b) => { const n = b?.classes?.Sorcerer || 0; const [one, two] = data()?.familiar.lvl || [99, 99]; return n >= two ? 2 : n >= one ? 1 : 0; };
export const forms = (v) => data().familiars.filter((x) => x.v === v);
export const familiar = P.familiarOf;
export const familiarCost = (v) => data().familiar.cost[v - 1];
export const familiarName = (f) => `${f.name}${f.v === 2 ? ' (Familiar II)' : ''}`;
/** Only one at a time: a new one takes the place of the old. */
export function contract(b, id) { P.now(b).familiar = { id, spent: 0 }; }
export const release = (b) => { delete b.now.familiar; };
/** A familiar as a monster, for the fight. */
export function asMonster(id) {
  const f = data()?.familiars.find((x) => x.id === id); if (!f) return null;
  if (!cache.has(f)) {
    const both = data().familiar;
    cache.set(f, { id: `familiar:${id}`, name: familiarName(f), level: f.v === 2 ? 7 : 0, type: 'Construct', src: f.src, init: f.init, move: f.move, fort: null, will: null, weakPoint: 'None', main: '', loot: [], soulscars: null,
      intellect: f.v === 2 ? 'Average' : 'None', perception: 'Shared with its Master', disposition: 'Instructed', language: f.v === 2 ? 'Arcana' : 'None', habitat: 'Various', rep: f.v === 2 ? 12 : 8, weak: null, note: '',
      parts: [{ attack: f.attack, name: '', acc: f.acc, dmg: f.dmg, eva: f.eva, def: f.def, hp: null, mp: null, qty: 1 }], skills: [f.skills, both.skills, f.v === 2 ? both.more : ''].filter(Boolean).join('\n') });
  }
  return cache.get(f);
}
